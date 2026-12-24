/*
 * A chunk's terrain: every block of the cells packages/worldgen/src/chunk/ChunkSampler.ts walks
 * (forEachCellBlock), in that order, from the final density's cell program (cell.c), the point
 * programs of its interpolated inputs (density.c) and the aquifer (aquifer.c).
 *
 * A cell takes no more work than its blocks need. The ranges its corners can take often show that
 * it is all open before any of its noise is sampled, and its corners' values show whether it is
 * all open or all solid for most of the others. The density is filled in for a cell they leave
 * undecided, and for an open one where the aquifer asks for it.
 */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "aquifer.h"
#include "cell.h"
#include "density.h"
#include "jsp_native_worldgen.h"

#define CHUNK_SIZE 16

/* What is known of a corner: nothing yet, a range that holds its value, or the value. */
enum { CORNER_UNKNOWN = 0, CORNER_BOUNDED = 1, CORNER_SAMPLED = 2 };

typedef struct {
    double value;
    Range range;
    int known;
} Corner;

typedef struct {
    /* First, so the cell program's calls lead back here. */
    CellInputs inputs;
    CellProgram *cells;
    /* The program of each interpolated cell's input. */
    Program **programs;
    /* NULL in a dimension without one, which holds the global fluid alone. */
    Aquifer *aquifer;
    GlobalFluid global;
    int32_t min_y, layers;
    uint8_t default_block;
    /* How many corners there are along the chunk. */
    int32_t side;
    /* The corners at the bottom and the top of a layer of cells, by input, then x, then z. */
    Corner *lower, *upper;
    double *corner_values;
    double *beard;
    /* What the corners said of the layer above, by cell. */
    uint8_t *above;
    /* The walked cell's place in the layer, its lowest block, and which corners its ranges read. */
    int32_t cell_x, cell_z;
    int32_t x0, y0, z0;
    int sampled;
} Terrain;

/* Where a fill writes, and what it has written. */
typedef struct {
    int32_t min_y, height;
    uint16_t *blocks;
    int32_t *tops, *ticks;
    int32_t tick_count;
    /* The number each JWG_FLUID_ code took on its first block, 0 before that, and the codes by number. */
    uint16_t numbers[JWG_FLUID_NONE + 1];
    int32_t *codes;
    int32_t code_count;
    /* How many cells had their density filled in. */
    int32_t filled;
} Target;

/* The walked cell's corner `i` of one input, in CellProgram's order, known at least as well as asked. */
static const Corner *corner_of(Terrain *t, int32_t input, int i, int known) {
    const int right = i & 1, up = (i >> 1) & 1, front = i >> 2;
    Corner *c = (up ? t->upper : t->lower) + (input * t->side + t->cell_x + right) * t->side + t->cell_z + front;
    if (c->known >= known) return c;
    const double x = t->x0 + right * t->cells->xz, y = t->y0 + up * t->cells->y, z = t->z0 + front * t->cells->xz;
    if (known == CORNER_SAMPLED) {
        c->value = program_value(t->programs[input], x, y, z);
        c->range = range_of(c->value, c->value);
    } else {
        c->range = program_range(t->programs[input], x, y, z);
    }
    c->known = known;
    return c;
}

static const double *cell_corners(CellInputs *inputs, int32_t cell) {
    Terrain *t = (Terrain *)inputs;
    double *values = t->corner_values + (size_t)cell * 8;
    for (int i = 0; i < 8; i++) values[i] = corner_of(t, cell, i, CORNER_SAMPLED)->value;
    return values;
}

static Range cell_corner_range(CellInputs *inputs, int32_t cell) {
    Terrain *t = (Terrain *)inputs;
    const int known = t->sampled ? CORNER_SAMPLED : CORNER_BOUNDED;
    Range all = corner_of(t, cell, 0, known)->range;
    for (int i = 1; i < 8; i++) all = either_range(all, corner_of(t, cell, i, known)->range);
    return all;
}

/* Reads what the beardifier gives the walked cell's blocks from a volume of `rows` rows a column from `min_y`. */
static void read_beard(Terrain *t, const float *volume, int32_t min_y, int32_t rows) {
    const int32_t xz = t->cells->xz, height = t->cells->y;
    t->inputs.beard = NULL;
    if (t->y0 + height <= min_y || t->y0 >= min_y + rows) return;
    Range all = {0, 0};
    double *out = t->beard;
    for (int32_t x = t->cell_x * xz; x < (t->cell_x + 1) * xz; x++) {
        for (int32_t z = t->cell_z * xz; z < (t->cell_z + 1) * xz; z++) {
            const float *column = volume + (size_t)(x * CHUNK_SIZE + z) * rows;
            for (int32_t row = t->y0 - min_y; row < t->y0 - min_y + height; row++) {
                const double value = row >= 0 && row < rows ? column[row] : 0;
                all = either_range(all, range_of(value, value));
                *out++ = value;
            }
        }
    }
    if (all.lo != 0 || all.hi != 0) t->inputs.beard = t->beard;
    t->inputs.beard_range = all;
}

/* What the corners say of a cell's blocks: that the density of each is above 0, that none is, or neither. */
enum { CELL_UNDECIDED, CELL_SOLID, CELL_OPEN };

/*
 * Reads the walked cell's corners, by their ranges first only where the cell above is open: what
 * the ranges can show by themselves is the sky, and hardly anything below the ground.
 */
static int verdict(Terrain *t, int above) {
    for (t->sampled = above != CELL_OPEN; t->sampled <= 1; t->sampled++) {
        const Range density = cell_range(t->cells, &t->inputs);
        if (density.lo > 0) return CELL_SOLID;
        if (density.hi <= 0) return CELL_OPEN;
    }
    return CELL_UNDECIDED;
}

static const double *fill_cell(Terrain *t, Target *to) {
    to->filled++;
    return cell_values(t->cells, &t->inputs);
}

/* Writes the walked cell's rows from `last` down to `first`, x by x and z by z. */
static void write_cell(Terrain *t, Target *to, int verdict, int32_t skip_above, int32_t first, int32_t last) {
    /* From the sea level up the global fluid is air. */
    if (verdict == CELL_OPEN && first > skip_above && first >= t->global.sea.level) return;
    const int32_t xz = t->cells->xz, cell_y = t->cells->y;
    const double *densities = verdict == CELL_UNDECIDED ? fill_cell(t, to) : NULL;
    for (int32_t x = 0; x < xz; x++) {
        for (int32_t z = 0; z < xz; z++) {
            const int32_t column = (t->cell_x * xz + x) * CHUNK_SIZE + t->cell_z * xz + z;
            const int32_t at = column * to->height - to->min_y;
            const int32_t in_cell = (x * xz + z) * cell_y - t->y0;
            for (int32_t y = last; y >= first; y--) {
                uint8_t code;
                if (verdict == CELL_SOLID || (verdict == CELL_UNDECIDED && densities[in_cell + y] > 0)) {
                    code = JWG_FLUID_NONE;
                } else if (y > skip_above) {
                    code = status_at(global_status(t->global, y), y);
                } else {
                    code = aquifer_place(t->aquifer, t->x0 + x, y, t->z0 + z);
                    if (code == AQUIFER_ASKS_DENSITY) {
                        if (densities == NULL) densities = fill_cell(t, to);
                        code = aquifer_press(t->aquifer, densities[in_cell + y]);
                    }
                }
                if (code == JWG_FLUID_NONE) code = t->default_block;
                if (code == JWG_FLUID_AIR) continue;
                const uint8_t block = code & ~JWG_FLUID_SCHEDULE;
                if (to->numbers[block] == 0) {
                    to->codes[to->code_count++] = block;
                    to->numbers[block] = (uint16_t)to->code_count;
                }
                to->blocks[at + y] = to->numbers[block];
                if (y > to->tops[column]) to->tops[column] = y;
                if (code & JWG_FLUID_SCHEDULE) to->ticks[to->tick_count++] = at + y;
            }
        }
    }
}

static void terrain_free(Terrain *t) {
    if (t == NULL) return;
    if (t->aquifer != NULL) aquifer_free(t->aquifer);
    free(t->programs);
    free(t->lower);
    free(t->upper);
    free(t->corner_values);
    free(t->beard);
    free(t->above);
    free(t);
}

double jwg_terrain_create(
    double cells, const double *inputs, const double *aquifer, const double *seed, const int32_t *settings) {
    CellProgram *program = cell_program_of(cells);
    const int32_t min_y = settings[0], height = settings[1], sea_level = settings[2];
    const int32_t default_fluid = settings[3], default_block = settings[4];
    if (program == NULL || height <= 0 || default_fluid < JWG_FLUID_AIR || default_fluid > JWG_FLUID_OTHER ||
        default_block < JWG_FLUID_AIR || default_block > JWG_FLUID_NONE)
        return 0;
    /* The corners of whole cells, which have to line up with the chunk and with the world's floor and top. */
    if (CHUNK_SIZE % program->xz != 0 || min_y % program->y != 0 || height % program->y != 0) return 0;
    for (int32_t i = 0; i < program->cell_count; i++) {
        if (inputs[i] == 0) return 0;
    }
    Terrain *t = calloc(1, sizeof(Terrain));
    if (t == NULL) return 0;
    t->inputs.corners = cell_corners;
    t->inputs.corner_range = cell_corner_range;
    t->cells = program;
    t->global = (GlobalFluid){
        .sea = {sea_level, (uint8_t)default_fluid},
        .lava = {LAVA_LEVEL, JWG_FLUID_LAVA},
        .threshold = sea_level < LAVA_LEVEL ? sea_level : LAVA_LEVEL
    };
    t->min_y = min_y;
    t->layers = height / program->y;
    t->default_block = (uint8_t)default_block;
    t->side = CHUNK_SIZE / program->xz + 1;
    const size_t count = program->cell_count > 0 ? (size_t)program->cell_count : 1;
    t->programs = malloc(count * sizeof(Program *));
    t->lower = malloc(count * t->side * t->side * sizeof(Corner));
    t->upper = malloc(count * t->side * t->side * sizeof(Corner));
    t->corner_values = malloc(count * 8 * sizeof(double));
    t->beard = malloc((size_t)program->size * sizeof(double));
    t->above = malloc((size_t)(t->side - 1) * (t->side - 1));
    int ok = t->programs != NULL && t->lower != NULL && t->upper != NULL && t->corner_values != NULL && t->beard != NULL &&
             t->above != NULL;
    for (int32_t i = 0; ok && i < program->cell_count; i++) t->programs[i] = program_of(inputs[i]);
    if (ok && aquifer[0] != 0) {
        t->aquifer = aquifer_create(aquifer, seed, t->global);
        ok = t->aquifer != NULL;
    }
    if (!ok || (double)(uintptr_t)t >= 9007199254740992.0) {
        terrain_free(t);
        return 0;
    }
    return (double)(uintptr_t)t;
}

void jwg_terrain_destroy(double handle) {
    if (handle != 0) terrain_free((Terrain *)(uintptr_t)handle);
}

int32_t jwg_terrain_fill(
    double handle,
    const int32_t *frame,
    const float *beard,
    uint16_t *blocks,
    int32_t *tops,
    int32_t *ticks,
    int32_t *report
) {
    Terrain *t = (Terrain *)(uintptr_t)handle;
    const int32_t min_x = frame[0], min_z = frame[1], beard_min_y = frame[4], beard_rows = frame[5];
    const int32_t xz = t->cells->xz, cell_y = t->cells->y;
    const size_t corners = (size_t)t->cells->cell_count * t->side * t->side;
    Target to = {.min_y = frame[2], .height = frame[3], .blocks = blocks, .tops = tops, .ticks = ticks,
                 .codes = report + JWG_TERRAIN_REPORT_CODES};
    memset(blocks, 0, (size_t)CHUNK_SIZE * CHUNK_SIZE * to.height * sizeof(uint16_t));
    memset(report, 0, JWG_TERRAIN_REPORT_WORDS * sizeof(int32_t));
    for (int32_t column = 0; column < CHUNK_SIZE * CHUNK_SIZE; column++) tops[column] = to.min_y - 1;
    const int32_t skip_above = t->aquifer == NULL ? INT32_MIN : aquifer_enter(t->aquifer, min_x, min_z);

    memset(t->upper, 0, corners * sizeof(Corner));
    memset(t->above, CELL_OPEN, (size_t)(t->side - 1) * (t->side - 1));
    /* ChunkSampler.forEachCellBlock's order: the layers from the top down, x by x and z by z. */
    for (int32_t layer = t->layers - 1; layer >= 0; layer--) {
        memset(t->lower, 0, corners * sizeof(Corner));
        t->y0 = t->min_y + layer * cell_y;
        const int32_t first = t->y0 < to.min_y ? to.min_y : t->y0;
        const int32_t last = t->y0 + cell_y > to.min_y + to.height ? to.min_y + to.height - 1 : t->y0 + cell_y - 1;
        for (t->cell_x = 0; first <= last && t->cell_x < t->side - 1; t->cell_x++) {
            for (t->cell_z = 0; t->cell_z < t->side - 1; t->cell_z++) {
                t->x0 = min_x + t->cell_x * xz;
                t->z0 = min_z + t->cell_z * xz;
                read_beard(t, beard, beard_min_y, beard_rows);
                uint8_t *above = t->above + t->cell_x * (t->side - 1) + t->cell_z;
                const int cell = verdict(t, *above);
                *above = (uint8_t)cell;
                if (cell != CELL_UNDECIDED) report[cell]++;
                write_cell(t, &to, cell, skip_above, first, last);
            }
        }
        Corner *walked = t->upper;
        t->upper = t->lower;
        t->lower = walked;
    }
    report[0] = to.filled;
    report[JWG_TERRAIN_REPORT_CODE_COUNT] = to.code_count;
    return to.tick_count;
}
