/*
 * The noise-driven aquifer of packages/worldgen/src/chunk/Aquifer.ts (NoiseBasedAquifer). Its six
 * density functions are point programs from density.c, its cell locations come from Java's
 * Xoroshiro128++ positional random, and every step follows the TypeScript's arithmetic in doubles,
 * so each block gets the same substance and the same fluid-update flag.
 *
 * A cell's location and fluid, and a column's surface level, are the seed's and no chunk's, so the
 * caches that hold them last as long as the aquifer.
 */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "aquifer.h"
#include "density.h"
#include "xoroshiro.h"

#define X_RANGE 10
#define Y_RANGE 9
#define Z_RANGE 10
#define X_SPACING 16
#define Y_SPACING 12
#define Z_SPACING 16
#define SAMPLE_OFFSET_X -5
#define SAMPLE_OFFSET_Y 1
#define SAMPLE_OFFSET_Z -5
#define SURFACE_LEVEL_ADJUSTMENT 8
#define SIMILARITY_THRESHOLD 25.0
/* The gap between two squared distances up to which Java's similarity reaches FLOWING_UPDATE_SIMILARITY. */
#define FLOWING_UPDATE_GAP (Y_SPACING * Y_SPACING - X_RANGE * X_RANGE)
#define FLUID_LEVEL_CELL_WIDTH 16
#define FLUID_LEVEL_CELL_HEIGHT 40
#define FLUID_LEVEL_CELL_MIDDLE 20
#define FLUID_LEVEL_SPREAD 10
#define FLUID_LEVEL_SPREAD_RESOLUTION 3
#define LAVA_CELL_WIDTH 64
#define LAVA_SURFACE_CEILING -10
#define LAVA_NOISE_THRESHOLD 0.3
#define FLOODEDNESS_DEPTH 64
#define PARTIAL_FLOODEDNESS_FROM -0.8
#define PARTIAL_FLOODEDNESS_TO 0.4
#define FULL_FLOODEDNESS_FROM -0.3
#define FULL_FLOODEDNESS_TO 0.8
#define WAY_BELOW_MIN_Y -32512
#define NEIGHBORS 12
#define SURFACE_SLOTS 1024
/* The grid cells the aquifer keeps, direct-mapped by this many low bits of each grid coordinate. */
#define GRID_XZ_BITS 3
#define GRID_Y_BITS 6
#define GRID_SLOTS (1 << (2 * GRID_XZ_BITS + GRID_Y_BITS))

enum { PROGRAM_BARRIER, PROGRAM_FLOODEDNESS, PROGRAM_SPREAD, PROGRAM_LAVA, PROGRAM_EXCLUSION, PROGRAM_SURFACE };

/* One cell of the aquifer's jittered grid. */
typedef struct {
    int32_t grid_x, grid_y, grid_z;
    /* Where its center lies, and the fluid there. */
    int32_t x, y, z;
    FluidStatus status;
    uint8_t filled;
} GridCell;

struct Aquifer {
    Program *programs[JWG_AQUIFER_PROGRAMS];
    uint64_t seed_lo, seed_hi;
    GlobalFluid global;
    int32_t skip_sampling_above_y;
    GridCell grid[GRID_SLOTS];
    /* Surface levels, direct-mapped by the low bits of a column's quart coordinates. */
    int32_t surface_x[SURFACE_SLOTS], surface_z[SURFACE_SLOTS], surface_level[SURFACE_SLOTS];
    uint8_t surface_known[SURFACE_SLOTS];
    /* The cells around the anchor of the last block that asked for them, in Java's order. */
    int has_anchor;
    int32_t anchor_x, anchor_y, anchor_z;
    const GridCell *neighbors[NEIGHBORS];
    /* Whether those cells hold one and the same fluid. */
    int uniform;
    /* The block aquifer_place asked the density of, its closest cells' fluids and their squared distances. */
    int32_t x, y, z;
    FluidStatus closest[4];
    int32_t distance[4];
    /* The barrier noise there, sampled at most once a block. */
    double barrier_value;
    int barrier_known;
};

static const int32_t SURFACE_OFFSETS[13][2] = {
    {0, 0}, {-2, -1}, {-1, -1}, {0, -1}, {1, -1}, {-3, 0}, {-2, 0}, {-1, 0}, {1, 0}, {-2, 1}, {-1, 1}, {0, 1}, {1, 1}};

/* math.ts: floorDiv by a positive integer, floor as `Math.floor(v) | 0`, and the maps. */
static inline int32_t floor_div(int32_t a, int32_t b) { return a / b - (a % b < 0); }
static inline int32_t floor_int(double v) { return (int32_t)floor(v); }
static inline double lerp_d(double alpha, double from, double to) { return from + alpha * (to - from); }
static inline double map_d(double value, double from_min, double from_max, double to_min, double to_max) {
    return lerp_d((value - from_min) / (from_max - from_min), to_min, to_max);
}
static inline double clamped_map(double value, double from_min, double from_max, double to_min, double to_max) {
    const double factor = (value - from_min) / (from_max - from_min);
    if (factor < 0) return to_min;
    if (factor > 1) return to_max;
    return lerp_d(factor, to_min, to_max);
}
static inline double clamp_d(double value, double min, double max) { return value < min ? min : value > max ? max : value; }

static inline double similarity(int32_t first, int32_t second) { return 1 - (second - first) / SIMILARITY_THRESHOLD; }

static inline int status_equal(FluidStatus a, FluidStatus b) { return a.level == b.level && a.type == b.type; }

static inline double sample(const Aquifer *a, int program, double x, double y, double z) {
    return program_value(a->programs[program], x, y, z);
}

static inline FluidStatus global_fluid(const Aquifer *a, int32_t y) { return global_status(a->global, y); }

static inline int32_t grid_x(int32_t block) { return floor_div(block, X_SPACING); }
static inline int32_t grid_y(int32_t block) { return floor_div(block, Y_SPACING); }
static inline int32_t grid_z(int32_t block) { return floor_div(block, Z_SPACING); }

static int32_t surface_level(Aquifer *a, int32_t block_x, int32_t block_z) {
    const int32_t x = (block_x >> 2) << 2;
    const int32_t z = (block_z >> 2) << 2;
    const uint32_t slot = ((uint32_t)(x >> 2) & 31u) | (((uint32_t)(z >> 2) & 31u) << 5);
    if (a->surface_known[slot] && a->surface_x[slot] == x && a->surface_z[slot] == z) return a->surface_level[slot];
    const int32_t level = floor_int(sample(a, PROGRAM_SURFACE, x, 0, z));
    a->surface_known[slot] = 1;
    a->surface_x[slot] = x;
    a->surface_z[slot] = z;
    a->surface_level[slot] = level;
    return level;
}

static int32_t randomized_surface_level(Aquifer *a, int32_t x, int32_t y, int32_t z, int32_t lowest_surface) {
    const int32_t cell_x = floor_div(x, FLUID_LEVEL_CELL_WIDTH);
    const int32_t cell_y = floor_div(y, FLUID_LEVEL_CELL_HEIGHT);
    const int32_t cell_z = floor_div(z, FLUID_LEVEL_CELL_WIDTH);
    const int32_t middle = cell_y * FLUID_LEVEL_CELL_HEIGHT + FLUID_LEVEL_CELL_MIDDLE;
    const double spread = sample(a, PROGRAM_SPREAD, cell_x, cell_y, cell_z) * FLUID_LEVEL_SPREAD;
    const int32_t quantized = floor_int(spread / FLUID_LEVEL_SPREAD_RESOLUTION) * FLUID_LEVEL_SPREAD_RESOLUTION;
    const int32_t level = middle + quantized;
    return lowest_surface < level ? lowest_surface : level;
}

static int32_t fluid_surface_level(
    Aquifer *a, int32_t x, int32_t y, int32_t z, FluidStatus global, int32_t lowest_surface, int center_under_fluid) {
    double partially, fully;
    if (sample(a, PROGRAM_EXCLUSION, x, y, z) > 0) {
        partially = -1;
        fully = -1;
    } else {
        const double below_surface = (double)(lowest_surface + SURFACE_LEVEL_ADJUSTMENT) - y;
        const double factor = center_under_fluid ? clamped_map(below_surface, 0, FLOODEDNESS_DEPTH, 1, 0) : 0;
        const double floodedness = clamp_d(sample(a, PROGRAM_FLOODEDNESS, x, y, z), -1, 1);
        partially = floodedness - map_d(factor, 1, 0, PARTIAL_FLOODEDNESS_FROM, PARTIAL_FLOODEDNESS_TO);
        fully = floodedness - map_d(factor, 1, 0, FULL_FLOODEDNESS_FROM, FULL_FLOODEDNESS_TO);
    }
    if (fully > 0) return global.level;
    if (partially > 0) return randomized_surface_level(a, x, y, z, lowest_surface);
    return WAY_BELOW_MIN_Y;
}

static uint8_t fluid_type(Aquifer *a, int32_t x, int32_t y, int32_t z, FluidStatus global, int32_t surface_level) {
    if (surface_level <= LAVA_SURFACE_CEILING && surface_level != WAY_BELOW_MIN_Y && global.type != JWG_FLUID_LAVA) {
        const double lava = sample(a, PROGRAM_LAVA, floor_div(x, LAVA_CELL_WIDTH), floor_div(y, FLUID_LEVEL_CELL_HEIGHT),
                                   floor_div(z, LAVA_CELL_WIDTH));
        if (fabs(lava) > LAVA_NOISE_THRESHOLD) return JWG_FLUID_LAVA;
    }
    return global.type;
}

static FluidStatus compute_fluid(Aquifer *a, int32_t x, int32_t y, int32_t z) {
    const FluidStatus global = global_fluid(a, y);
    int32_t lowest = INT32_MAX;
    const int32_t top = y + Y_SPACING;
    const int32_t bottom = y - Y_SPACING;
    int center_under_fluid = 0;
    for (int offset = 0; offset < 13; offset++) {
        const int32_t sample_x = x + (SURFACE_OFFSETS[offset][0] << 4);
        const int32_t sample_z = z + (SURFACE_OFFSETS[offset][1] << 4);
        const int32_t level = surface_level(a, sample_x, sample_z);
        const int32_t adjusted = level + SURFACE_LEVEL_ADJUSTMENT;
        const int start = offset == 0;
        if (start && bottom > adjusted) return global;
        const int pokes_above = top > adjusted;
        if (pokes_above || start) {
            const FluidStatus at_surface = global_fluid(a, adjusted);
            if (status_at(at_surface, adjusted) != JWG_FLUID_AIR) {
                if (start) center_under_fluid = 1;
                if (pokes_above) return at_surface;
            }
        }
        if (level < lowest) lowest = level;
    }
    const int32_t surface = fluid_surface_level(a, x, y, z, global, lowest, center_under_fluid);
    const FluidStatus status = {surface, fluid_type(a, x, y, z, global, surface)};
    return status;
}

/* A cell of the grid, placed by Java's positional random and filled the first time it is seen. */
static const GridCell *grid_cell(Aquifer *a, int32_t gx, int32_t gy, int32_t gz) {
    const uint32_t along_xz = (1u << GRID_XZ_BITS) - 1, along_y = (1u << GRID_Y_BITS) - 1;
    GridCell *c = &a->grid[(((uint32_t)gy & along_y) << (2 * GRID_XZ_BITS)) | (((uint32_t)gz & along_xz) << GRID_XZ_BITS) |
                           ((uint32_t)gx & along_xz)];
    if (c->filled && c->grid_x == gx && c->grid_y == gy && c->grid_z == gz) return c;
    Xoroshiro r = xoroshiro_at(a->seed_lo, a->seed_hi, gx, gy, gz);
    c->grid_x = gx;
    c->grid_y = gy;
    c->grid_z = gz;
    c->x = gx * X_SPACING + xoroshiro_next_int(&r, X_RANGE);
    c->y = gy * Y_SPACING + xoroshiro_next_int(&r, Y_RANGE);
    c->z = gz * Z_SPACING + xoroshiro_next_int(&r, Z_RANGE);
    c->status = compute_fluid(a, c->x, c->y, c->z);
    c->filled = 1;
    return c;
}

/* The twelve cells around an anchor, which take twelve slots, so none of them evicts another. */
static void load_neighbors(Aquifer *a, int32_t x_anchor, int32_t y_anchor, int32_t z_anchor) {
    int neighbor = 0;
    a->uniform = 1;
    for (int dx = 0; dx <= 1; dx++) {
        for (int dy = -1; dy <= 1; dy++) {
            for (int dz = 0; dz <= 1; dz++) {
                const GridCell *c = grid_cell(a, x_anchor + dx, y_anchor + dy, z_anchor + dz);
                a->neighbors[neighbor++] = c;
                a->uniform = a->uniform && status_equal(c->status, a->neighbors[0]->status);
            }
        }
    }
    a->has_anchor = 1;
    a->anchor_x = x_anchor;
    a->anchor_y = y_anchor;
    a->anchor_z = z_anchor;
}

static double pressure(Aquifer *a, FluidStatus first, FluidStatus second) {
    const int32_t y = a->y;
    const uint8_t type1 = status_at(first, y), type2 = status_at(second, y);
    if ((type1 == JWG_FLUID_LAVA && type2 == JWG_FLUID_WATER) || (type1 == JWG_FLUID_WATER && type2 == JWG_FLUID_LAVA))
        return 2;
    const double level_diff = fabs((double)first.level - second.level);
    if (level_diff == 0) return 0;
    const double average = 0.5 * ((double)first.level + second.level);
    const double above_average = y + 0.5 - average;
    const double from_edge = level_diff / 2 - fabs(above_average);
    double gradient;
    if (above_average > 0) {
        gradient = from_edge > 0 ? from_edge / 1.5 : from_edge / 2.5;
    } else {
        const double center = 3 + from_edge;
        gradient = center > 0 ? center / 3 : center / 10;
    }
    if (gradient < -2 || gradient > 2) return 2 * (0 + gradient);
    if (!a->barrier_known) {
        a->barrier_value = sample(a, PROGRAM_BARRIER, a->x, y, a->z);
        a->barrier_known = 1;
    }
    return 2 * (a->barrier_value + gradient);
}

/* What an open block holds, and whether a fluid there wants a tick. */
static inline uint8_t with_tick(uint8_t fluid, int tick) {
    return tick && fluid != JWG_FLUID_AIR ? fluid | JWG_FLUID_SCHEDULE : fluid;
}

/* NoiseBasedAquifer.computeSubstance for an open block, up to where it reads the density. */
uint8_t aquifer_place(Aquifer *a, int32_t x, int32_t y, int32_t z) {
    const uint8_t global = status_at(global_fluid(a, y), y);
    if (y > a->skip_sampling_above_y || global == JWG_FLUID_LAVA) return global;
    const int32_t xa = grid_x(x + SAMPLE_OFFSET_X), ya = grid_y(y + SAMPLE_OFFSET_Y), za = grid_z(z + SAMPLE_OFFSET_Z);
    if (!a->has_anchor || xa != a->anchor_x || ya != a->anchor_y || za != a->anchor_z) load_neighbors(a, xa, ya, za);

    const int over_lava = status_at(global_fluid(a, y - 1), y - 1) == JWG_FLUID_LAVA;
    /* Between cells that hold one fluid there is no pressure and nothing to flow, whichever are the closest. */
    if (a->uniform && !over_lava) return status_at(a->neighbors[0]->status, y);

    int32_t d1 = INT32_MAX, d2 = INT32_MAX, d3 = INT32_MAX, d4 = INT32_MAX;
    const GridCell *c1 = NULL, *c2 = NULL, *c3 = NULL, *c4 = NULL;
    /* The neighbors in Java's order; of two as close, the later one goes first. */
    for (int n = 0; n < NEIGHBORS; n++) {
        const GridCell *c = a->neighbors[n];
        const int32_t ox = c->x - x, oy = c->y - y, oz = c->z - z;
        const int32_t distance = ox * ox + oy * oy + oz * oz;
        if (d1 >= distance) {
            c4 = c3; c3 = c2; c2 = c1; c1 = c;
            d4 = d3; d3 = d2; d2 = d1; d1 = distance;
        } else if (d2 >= distance) {
            c4 = c3; c3 = c2; c2 = c;
            d4 = d3; d3 = d2; d2 = distance;
        } else if (d3 >= distance) {
            c4 = c3; c3 = c;
            d4 = d3; d3 = distance;
        } else if (d4 >= distance) {
            c4 = c;
            d4 = distance;
        }
    }

    const uint8_t fluid = status_at(c1->status, y);
    if (similarity(d1, d2) <= 0) {
        return with_tick(fluid, d2 - d1 <= FLOWING_UPDATE_GAP && !status_equal(c1->status, c2->status));
    }
    if (fluid == JWG_FLUID_WATER && over_lava) return with_tick(fluid, 1);

    a->x = x;
    a->y = y;
    a->z = z;
    a->closest[0] = c1->status;
    a->closest[1] = c2->status;
    a->closest[2] = c3->status;
    a->closest[3] = c4->status;
    a->distance[0] = d1;
    a->distance[1] = d2;
    a->distance[2] = d3;
    a->distance[3] = d4;
    return AQUIFER_ASKS_DENSITY;
}

/* The rest of NoiseBasedAquifer.computeSubstance. */
uint8_t aquifer_press(Aquifer *a, double density) {
    const FluidStatus s1 = a->closest[0], s2 = a->closest[1], s3 = a->closest[2], s4 = a->closest[3];
    const int32_t d1 = a->distance[0], d2 = a->distance[1], d3 = a->distance[2], d4 = a->distance[3];
    const double sim12 = similarity(d1, d2);
    a->barrier_known = 0;
    if (density + sim12 * pressure(a, s1, s2) > 0) return JWG_FLUID_NONE;
    const double sim13 = similarity(d1, d3);
    if (sim13 > 0 && density + sim12 * sim13 * pressure(a, s1, s3) > 0) return JWG_FLUID_NONE;
    const double sim23 = similarity(d2, d3);
    if (sim23 > 0 && density + sim12 * sim23 * pressure(a, s2, s3) > 0) return JWG_FLUID_NONE;

    const int flows = !status_equal(s1, s2) || (d3 - d2 <= FLOWING_UPDATE_GAP && !status_equal(s2, s3)) ||
                      (d3 - d1 <= FLOWING_UPDATE_GAP && !status_equal(s1, s3)) ||
                      (d4 - d1 <= FLOWING_UPDATE_GAP && !status_equal(s1, s4));
    return with_tick(status_at(s1, a->y), flows);
}

int32_t aquifer_enter(Aquifer *a, int32_t min_x, int32_t min_z) {
    /* NoiseBasedAquifer's constructor: the quart columns the cells around the chunk can lie in. */
    const int32_t first_x = grid_x(min_x + SAMPLE_OFFSET_X) * X_SPACING, first_z = grid_z(min_z + SAMPLE_OFFSET_Z) * Z_SPACING;
    const int32_t last_x = (grid_x(min_x + 15 + SAMPLE_OFFSET_X) + 1) * X_SPACING + Y_RANGE;
    const int32_t last_z = (grid_z(min_z + 15 + SAMPLE_OFFSET_Z) + 1) * Z_SPACING + Y_RANGE;
    int32_t highest = INT32_MIN;
    for (int32_t z = first_z; z <= last_z; z += 4) {
        for (int32_t x = first_x; x <= last_x; x += 4) {
            const int32_t level = surface_level(a, x, z);
            if (level > highest) highest = level;
        }
    }
    a->skip_sampling_above_y = (grid_y(highest + SURFACE_LEVEL_ADJUSTMENT + Y_SPACING) + 1) * Y_SPACING + Y_SPACING - 2;
    return a->skip_sampling_above_y;
}

Aquifer *aquifer_create(const double *programs, const double *seed, GlobalFluid global) {
    Aquifer *a = calloc(1, sizeof(Aquifer));
    if (a == NULL) return NULL;
    for (int i = 0; i < JWG_AQUIFER_PROGRAMS; i++) a->programs[i] = program_of(programs[i]);
    a->seed_lo = ((uint64_t)(uint32_t)seed[0] << 32) | (uint32_t)seed[1];
    a->seed_hi = ((uint64_t)(uint32_t)seed[2] << 32) | (uint32_t)seed[3];
    a->global = global;
    return a;
}

void aquifer_free(Aquifer *a) { free(a); }
