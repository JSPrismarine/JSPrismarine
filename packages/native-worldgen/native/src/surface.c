/*
 * The surface pass of packages/worldgen/src/surface/SurfaceSystem.ts over a whole chunk, in the
 * chunk's own array of block slots: each column walked from the top down as buildColumn walks it,
 * and each solid block run through the material rule program of surface/MaterialRuleProgram.ts. The
 * biome of a block comes from its jittered lookup as biome/BiomeManager.ts makes it, the ore veins
 * from chunk/oreVein.ts. A block that reaches a condition the C does not answer is handed back,
 * with its counters, for the TypeScript interpreter.
 *
 * Most blocks get the answer of the block above them. Each test therefore also says how far down
 * its answer holds, and the rule runs once for all the blocks that every test on its way agrees on.
 */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "jsp_native_worldgen.h"
#include "legacy_random.h"
#include "xoroshiro.h"

/* MaterialRuleProgram's opcodes. */
enum { OP_TEST = 0, OP_TEST_NOT = 1, OP_BLOCK = 2, OP_BANDLANDS = 3, OP_ORE_VEIN = 4, OP_END = 5 };
#define OP_WORDS 3

/* The block categories the walk reads, one for each slot of the chunk. Solid ones sort last. */
enum { BLOCK_AIR = 0, BLOCK_FLUID = 1, BLOCK_SOLID = 2, BLOCK_PLACEHOLDER = 3 };

#define NO_WATER INT32_MIN
/* How far down an answer holds that no block below in the column can change. */
#define WHOLE_COLUMN INT32_MIN
/* Java's DimensionType.WAY_BELOW_MIN_Y, the ceiling height of a run with no opening below it. */
#define WAY_BELOW_MIN_Y (-2048)
/* The ints of one span: its lowest and highest block, counted from min y, and its result. */
#define SPAN_FIELDS 3
#define JITTER_SIDE 16
#define JITTER_HEIGHT 128
#define JITTER_SLOTS (JITTER_SIDE * JITTER_SIDE * JITTER_HEIGHT)

typedef struct {
    double values[JWG_SURFACE_CONDITION_DOUBLES];
} Condition;

typedef struct {
    double density, richness, gap;
    double raw_ore_chance;
    int32_t ore, raw_ore, filler;
    uint64_t seed_lo, seed_hi;
    int has_verdicts;
} Vein;

typedef struct {
    int32_t *ops;
    int32_t op_count;
    Condition *conditions;
    int32_t condition_count;
    uint32_t *biome_sets;
    int32_t biome_words;
    Vein *veins;
    int32_t vein_count;
    uint64_t zoom_hi, zoom_lo;
    /* The state of a placeholder that no rule replaced, or -1 where the terrain holds none. */
    int32_t empty_state;
    /* 1 when a stone_depth ceiling counts the world's floor as an opening (26.3), 0 for 26.4. */
    int32_t floor_is_opening;
    /* Each lattice point's jitter, as BiomeManager.jitterAt caches it. */
    int32_t jitter_x[JITTER_SLOTS], jitter_y[JITTER_SLOTS], jitter_z[JITTER_SLOTS];
    double jitter[JITTER_SLOTS * 3];
    uint8_t jitter_filled[JITTER_SLOTS];
    /* Each condition's last answer in the column being walked, and the lowest y it holds for. */
    uint8_t *answers;
    int32_t *answer_lows;
} Surface;

/* One cell of the biome window: its biome, and the lowest row of its column with that biome all the
   way up to it. */
typedef struct {
    int32_t id, low;
} BiomeCell;

/* What one chunk call reads; the fields its frame and buffers carry. */
typedef struct {
    int32_t chunk_x, chunk_z, min_y, height;
    int32_t biome_x0, biome_y0, biome_z0, biome_sx, biome_sy, biome_sz;
    int32_t cell_x0, cell_y0, cell_z0, cell_sx, cell_sy, cell_sz, cell_xz, cell_y;
    const BiomeCell *biomes;
    const uint8_t *verdicts;
    const double *column;
    /* The block being run. */
    int32_t x, y, z;
    /* The run of solid blocks it is in: the lowest one, y plus the stone depth above y, which is the
       same for the whole run, the lowest block above the next opening, and the water over it. */
    int32_t run_low, depth_top, ceiling, water_height;
    /* The biome last looked up in this column, and the lowest y it holds for. */
    int32_t biome, biome_low;
    int fallback;
} Frame;

static inline int32_t floor_div(int32_t a, int32_t b) { return a / b - (a % b != 0 && (a < 0) != (b < 0)); }

/* A y the caller found by arithmetic, or the bottom of the run when it lies below that. */
static inline int32_t in_run(const Frame *f, double y) { return y > f->run_low ? (int32_t)y : f->run_low; }

/* Whether y >= limit, and the lowest y with the same answer. */
static inline int at_or_above(int32_t y, double limit, int32_t *low) {
    const int holds = y >= limit;
    *low = holds && limit > WHOLE_COLUMN ? (int32_t)ceil(limit) : WHOLE_COLUMN;
    return holds;
}

/* BiomeManager.jitterAt: a lattice point's three jitter offsets, from the native jitter bits. */
static const double *jitter_at(Surface *s, int32_t x, int32_t y, int32_t z) {
    const int32_t slot = (x & (JITTER_SIDE - 1)) | ((z & (JITTER_SIDE - 1)) << 4) | ((y & (JITTER_HEIGHT - 1)) << 8);
    double *out = s->jitter + (size_t)slot * 3;
    if (s->jitter_filled[slot] && s->jitter_x[slot] == x && s->jitter_y[slot] == y && s->jitter_z[slot] == z) return out;
    const uint32_t bits = (uint32_t)jwg_biome_jitter((double)s->zoom_hi, (double)s->zoom_lo, x, y, z);
    out[0] = ((bits & 1023u) / 1024.0 - 0.5) * 0.9;
    out[1] = (((bits >> 10) & 1023u) / 1024.0 - 0.5) * 0.9;
    out[2] = (((bits >> 20) & 1023u) / 1024.0 - 0.5) * 0.9;
    s->jitter_filled[slot] = 1;
    s->jitter_x[slot] = x;
    s->jitter_y[slot] = y;
    s->jitter_z[slot] = z;
    return out;
}

/*
 * BiomeManager.getBiome: the nearest of the eight cells around the block after the jitter. Where
 * those cells agree the jitter cannot change the answer, and it holds down to the last row on which
 * the four columns still do.
 */
static void find_biome(Surface *s, Frame *f) {
    const int32_t abs_x = f->x - 2, abs_y = f->y - 2, abs_z = f->z - 2;
    const int32_t px = abs_x >> 2, py = abs_y >> 2, pz = abs_z >> 2;
    const int32_t qx = px - f->biome_x0, qy = py - f->biome_y0, qz = pz - f->biome_z0;
    if (qx < 0 || qx + 1 >= f->biome_sx || qy < 0 || qy + 1 >= f->biome_sy || qz < 0 || qz + 1 >= f->biome_sz) {
        f->fallback = 1;
        return;
    }
    /* The upper cell of each column: two in z, then the two next in x. */
    const BiomeCell *upper[4];
    int agree = 1;
    int32_t low = 0;
    for (int i = 0; i < 4; i++) {
        upper[i] = f->biomes + ((size_t)(qx + (i >> 1)) * f->biome_sz + qz + (i & 1)) * f->biome_sy + qy + 1;
        agree &= upper[i]->id == upper[0]->id;
        if (upper[i]->low > low) low = upper[i]->low;
    }
    if (agree && low <= qy) {
        f->biome = upper[0]->id;
        f->biome_low = (f->biome_y0 + low) * 4 + 2;
        return;
    }

    const double fract_x = (abs_x & 3) / 4.0, fract_y = (abs_y & 3) / 4.0, fract_z = (abs_z & 3) / 4.0;
    int best_corner = 0;
    double best = INFINITY;
    for (int corner = 0; corner < 8; corner++) {
        const int x_even = (corner & 4) == 0, y_even = (corner & 2) == 0, z_even = (corner & 1) == 0;
        const double *j = jitter_at(s, x_even ? px : px + 1, y_even ? py : py + 1, z_even ? pz : pz + 1);
        const double dx = (x_even ? fract_x : fract_x - 1) + j[0];
        const double dy = (y_even ? fract_y : fract_y - 1) + j[1];
        const double dz = (z_even ? fract_z : fract_z - 1) + j[2];
        /* Java's grouping: (dz^2 + dy^2) + dx^2. */
        const double distance = dz * dz + dy * dy + dx * dx;
        if (best > distance) {
            best = distance;
            best_corner = corner;
        }
    }
    const BiomeCell *cell = upper[(best_corner & 4) / 2 + (best_corner & 1)];
    f->biome = (best_corner & 2) == 0 ? cell[-1].id : cell->id;
    f->biome_low = f->y;
}

/* A vertical gradient: true up to one height, false from another, and one draw a block between. */
static int gradient_holds(const Frame *f, const double *v, int32_t *low) {
    const double true_y = v[1], false_y = v[2];
    if (f->y <= true_y) {
        *low = WHOLE_COLUMN;
        return 1;
    }
    if (f->y >= false_y) {
        *low = (int32_t)fmax(ceil(false_y), floor(true_y) + 1);
        return 0;
    }
    *low = f->y;
    /* math.ts's map(y, trueAtAndBelow, falseAtAndAbove, 1, 0). */
    const double probability = 1 + ((f->y - true_y) / (false_y - true_y)) * (0 - 1);
    const uint64_t first = ((uint64_t)(uint32_t)v[3] << 32) | (uint32_t)v[4];
    if ((int32_t)v[0] == JWG_SURFACE_VERTICAL_GRADIENT_LEGACY) {
        LegacyRandom legacy = legacy_random(position_seed(f->x, f->y, f->z) ^ first);
        return legacy_next_float(&legacy) < probability;
    }
    const uint64_t second = ((uint64_t)(uint32_t)v[5] << 32) | (uint32_t)v[6];
    Xoroshiro r = xoroshiro_at(first, second, f->x, f->y, f->z);
    return xoroshiro_next_float(&r) < probability;
}

/*
 * Whether a condition holds for the block being run. low is the lowest y with the same answer: no
 * lower than the run where the answer reads the run's counters or its water.
 */
static int condition_holds(Surface *s, Frame *f, const Condition *c, int32_t *low) {
    const double *v = c->values;
    const double *column = f->column;
    const double surface_depth = column[JWG_SURFACE_COLUMN_DEPTH];
    *low = f->run_low;
    switch ((int32_t)v[0]) {
        case JWG_SURFACE_BIOME: {
            if (f->y < f->biome_low) find_biome(s, f);
            if (f->fallback) return 0;
            *low = f->biome_low;
            const int32_t id = f->biome;
            if (id < 0 || id >= s->biome_words * 32) return 0;
            const uint32_t *set = s->biome_sets + (size_t)v[1];
            return (set[id >> 5] >> (id & 31)) & 1u;
        }
        case JWG_SURFACE_NOISE: {
            const double value = jwg_stack_get3(v[1], f->x, v[4] != 0 ? f->y : 0, f->z);
            *low = v[4] != 0 ? f->y : WHOLE_COLUMN;
            return value >= v[2] && value <= v[3];
        }
        case JWG_SURFACE_VERTICAL_GRADIENT:
        case JWG_SURFACE_VERTICAL_GRADIENT_LEGACY: return gradient_holds(f, v, low);
        case JWG_SURFACE_Y_ABOVE: {
            const double limit = v[1] + surface_depth * v[2];
            return v[3] != 0 ? f->depth_top >= limit : at_or_above(f->y, limit, low);
        }
        case JWG_SURFACE_WATER: {
            if (f->water_height == NO_WATER) return 1;
            const double limit = (double)f->water_height + v[1] + surface_depth * v[2];
            if (v[3] != 0) return f->depth_top >= limit;
            const int holds = f->y >= limit;
            if (holds) *low = in_run(f, ceil(limit));
            return holds;
        }
        case JWG_SURFACE_STEEP:
            *low = WHOLE_COLUMN;
            return column[JWG_SURFACE_COLUMN_GRADIENT_X] <= -4 || column[JWG_SURFACE_COLUMN_GRADIENT_Z] >= 4;
        case JWG_SURFACE_HOLE:
            *low = WHOLE_COLUMN;
            return surface_depth <= 0;
        case JWG_SURFACE_ABOVE_PRELIMINARY_SURFACE:
            return at_or_above(f->y, column[JWG_SURFACE_COLUMN_MIN_SURFACE_LEVEL], low);
        case JWG_SURFACE_STONE_DEPTH: {
            const double depth = v[2] != 0 ? surface_depth : 0;
            /* math.ts's map(secondary, -1, 1, 0, range), truncated. */
            const double secondary =
                v[3] == 0 ? 0 : trunc(0 + ((column[JWG_SURFACE_COLUMN_SECONDARY] - -1) / (1 - -1)) * (v[3] - 0));
            const double limit = 1 + v[1] + depth + secondary;
            if (v[4] != 0) {
                /* The depth below shrinks on the way down, so only a false answer can end. */
                const int holds = f->y - f->ceiling + 1 <= limit;
                if (!holds) *low = in_run(f, f->ceiling + limit);
                return holds;
            }
            /* The depth above grows on the way down, so only a true answer can end. */
            const int holds = f->depth_top - f->y <= limit;
            if (holds) *low = in_run(f, f->depth_top - limit);
            return holds;
        }
        default:
            /* Temperature, or a condition the TypeScript could not hand over. */
            f->fallback = 1;
            return 0;
    }
}

/* A condition's answer for the block being run, computed once for all the blocks it holds for. */
static int test(Surface *s, Frame *f, int32_t index) {
    if (f->y >= s->answer_lows[index]) return s->answers[index];
    int32_t low;
    const int holds = condition_holds(s, f, &s->conditions[index], &low);
    if (f->fallback) return 0;
    s->answer_lows[index] = low;
    s->answers[index] = (uint8_t)holds;
    return holds;
}

/* chunk/oreVein.ts's placer: the state it places or JWG_SURFACE_UNCHANGED, and the lowest y with
   the same answer. */
static int32_t ore_vein(const Surface *s, const Frame *f, int32_t index, int32_t *low) {
    const Vein *v = &s->veins[index];
    if (v->has_verdicts) {
        const int32_t cx = floor_div(f->x, f->cell_xz) - f->cell_x0;
        const int32_t cy = floor_div(f->y, f->cell_y) - f->cell_y0;
        const int32_t cz = floor_div(f->z, f->cell_xz) - f->cell_z0;
        if (cx >= 0 && cx < f->cell_sx && cy >= 0 && cy < f->cell_sy && cz >= 0 && cz < f->cell_sz) {
            const size_t cells = (size_t)f->cell_sx * f->cell_sy * f->cell_sz;
            const uint8_t *verdicts = f->verdicts + cells * index + ((size_t)cx * f->cell_sz + cz) * f->cell_sy;
            if (verdicts[cy] == JWG_SURFACE_BARREN) {
                int32_t lowest = cy;
                while (lowest > 0 && verdicts[lowest - 1] == JWG_SURFACE_BARREN) lowest--;
                *low = (f->cell_y0 + lowest) * f->cell_y;
                return JWG_SURFACE_UNCHANGED;
            }
        }
    }
    *low = f->y;
    const double density = jwg_program_eval(v->density, f->x, f->y, f->z);
    if (density <= 0) return JWG_SURFACE_UNCHANGED;
    Xoroshiro r = xoroshiro_at(v->seed_lo, v->seed_hi, f->x, f->y, f->z);
    if (xoroshiro_next_float(&r) > density) return JWG_SURFACE_UNCHANGED;
    if (xoroshiro_next_float(&r) < jwg_program_eval(v->richness, f->x, f->y, f->z) &&
        jwg_program_eval(v->gap, f->x, f->y, f->z) < 0) {
        return xoroshiro_next_float(&r) < v->raw_ore_chance ? v->raw_ore : v->ore;
    }
    return v->filler;
}

/*
 * MaterialRuleInterpreter.run: the state the rule places, unchanged, or a fallback. low is the lowest
 * y of the run that every test on the way answered the same for, so the rule places the same there.
 */
static int32_t run_rule(Surface *s, Frame *f, int32_t *low) {
    int32_t lowest = f->run_low;
    f->fallback = 0;
    int32_t op = 0;
    for (;;) {
        const int32_t *r = s->ops + (size_t)op * OP_WORDS;
        switch (r[0]) {
            case OP_TEST:
            case OP_TEST_NOT: {
                const int holds = test(s, f, r[1]);
                if (f->fallback) {
                    *low = f->y;
                    return JWG_SURFACE_FALLBACK;
                }
                if (s->answer_lows[r[1]] > lowest) lowest = s->answer_lows[r[1]];
                op = (holds != 0) == (r[0] == OP_TEST) ? op + 1 : r[2];
                break;
            }
            case OP_BLOCK: *low = lowest; return r[1];
            case OP_ORE_VEIN: {
                int32_t vein_low;
                const int32_t state = ore_vein(s, f, r[1], &vein_low);
                if (vein_low > lowest) lowest = vein_low;
                if (state != JWG_SURFACE_UNCHANGED) {
                    *low = lowest;
                    return state;
                }
                op = r[2];
                break;
            }
            case OP_BANDLANDS: *low = f->y; return JWG_SURFACE_FALLBACK;
            default: *low = lowest; return JWG_SURFACE_UNCHANGED;
        }
    }
}

static void surface_free(Surface *s) {
    if (s == NULL) return;
    free(s->ops);
    free(s->conditions);
    free(s->biome_sets);
    free(s->veins);
    free(s->answers);
    free(s->answer_lows);
    free(s);
}

double jwg_surface_create(
    const int32_t *ops,
    int32_t op_count,
    const double *conditions,
    int32_t condition_count,
    const uint32_t *biome_sets,
    int32_t biome_set_words,
    int32_t biome_words,
    const double *veins,
    int32_t vein_count,
    int32_t state_count,
    double zoom_hi,
    double zoom_lo,
    int32_t empty_state,
    int32_t floor_is_opening
) {
    if (op_count <= 0 || condition_count < 0 || biome_set_words < 0 || biome_words < 0 || vein_count < 0 ||
        state_count < 0 || empty_state >= state_count)
        return 0;
    Surface *s = calloc(1, sizeof(Surface));
    if (s == NULL) return 0;
    s->op_count = op_count;
    s->condition_count = condition_count;
    s->biome_words = biome_words;
    s->vein_count = vein_count;
    s->zoom_hi = (uint32_t)zoom_hi;
    s->zoom_lo = (uint32_t)zoom_lo;
    s->empty_state = empty_state;
    s->floor_is_opening = floor_is_opening ? 1 : 0;
    s->ops = malloc((size_t)op_count * OP_WORDS * sizeof(int32_t));
    s->conditions = malloc((condition_count > 0 ? (size_t)condition_count : 1) * sizeof(Condition));
    s->biome_sets = malloc((biome_set_words > 0 ? (size_t)biome_set_words : 1) * sizeof(uint32_t));
    s->veins = malloc((vein_count > 0 ? (size_t)vein_count : 1) * sizeof(Vein));
    s->answers = malloc(condition_count > 0 ? (size_t)condition_count : 1);
    s->answer_lows = malloc((condition_count > 0 ? (size_t)condition_count : 1) * sizeof(int32_t));
    if (s->ops == NULL || s->conditions == NULL || s->biome_sets == NULL || s->veins == NULL ||
        s->answers == NULL || s->answer_lows == NULL) {
        surface_free(s);
        return 0;
    }
    memcpy(s->ops, ops, (size_t)op_count * OP_WORDS * sizeof(int32_t));
    if (condition_count > 0)
        memcpy(s->conditions, conditions, (size_t)condition_count * JWG_SURFACE_CONDITION_DOUBLES * sizeof(double));
    if (biome_set_words > 0) memcpy(s->biome_sets, biome_sets, (size_t)biome_set_words * sizeof(uint32_t));
    for (int32_t i = 0; i < vein_count; i++) {
        const double *v = veins + (size_t)i * JWG_SURFACE_VEIN_DOUBLES;
        Vein *vein = &s->veins[i];
        vein->density = v[0];
        vein->richness = v[1];
        vein->gap = v[2];
        vein->raw_ore_chance = v[3];
        vein->ore = (int32_t)v[4];
        vein->raw_ore = (int32_t)v[5];
        vein->filler = (int32_t)v[6];
        vein->seed_lo = ((uint64_t)(uint32_t)v[7] << 32) | (uint32_t)v[8];
        vein->seed_hi = ((uint64_t)(uint32_t)v[9] << 32) | (uint32_t)v[10];
        vein->has_verdicts = v[11] != 0;
        if (vein->density == 0 || vein->richness == 0 || vein->gap == 0) {
            surface_free(s);
            return 0;
        }
    }
    /* Every op names a condition, state or vein that exists, and jumps inside the program. */
    for (int32_t op = 0; op < op_count; op++) {
        const int32_t *r = s->ops + (size_t)op * OP_WORDS;
        int ok = 1;
        switch (r[0]) {
            case OP_TEST:
            case OP_TEST_NOT: ok = r[1] >= 0 && r[1] < condition_count && r[2] >= 0 && r[2] < op_count; break;
            case OP_BLOCK: ok = r[1] >= 0 && r[1] < state_count; break;
            case OP_ORE_VEIN: ok = r[1] >= 0 && r[1] < vein_count && r[2] >= 0 && r[2] < op_count; break;
            case OP_BANDLANDS:
            case OP_END: break;
            default: ok = 0;
        }
        if (!ok) {
            surface_free(s);
            return 0;
        }
    }
    for (int32_t i = 0; i < condition_count; i++) {
        const double *v = s->conditions[i].values;
        if ((int32_t)v[0] == JWG_SURFACE_BIOME && (v[1] < 0 || v[1] + biome_words > biome_set_words)) {
            surface_free(s);
            return 0;
        }
    }
    if ((double)(uintptr_t)s >= 9007199254740992.0) {
        surface_free(s);
        return 0;
    }
    return (double)(uintptr_t)s;
}

void jwg_surface_destroy(double handle) {
    if (handle != 0) surface_free((Surface *)(uintptr_t)handle);
}

int32_t jwg_surface_chunk(
    double handle,
    const int32_t *frame,
    const double *columns,
    uint16_t *slots,
    const uint8_t *categories,
    int32_t *states,
    const int32_t *biomes,
    const uint8_t *verdicts,
    int32_t *spans,
    int32_t *handed
) {
    Surface *s = (Surface *)(uintptr_t)handle;
    Frame f;
    memset(&f, 0, sizeof(f));
    f.chunk_x = frame[0];
    f.chunk_z = frame[1];
    f.min_y = frame[2];
    f.height = frame[3];
    f.biome_x0 = frame[4];
    f.biome_y0 = frame[5];
    f.biome_z0 = frame[6];
    f.biome_sx = frame[7];
    f.biome_sy = frame[8];
    f.biome_sz = frame[9];
    f.cell_x0 = frame[10];
    f.cell_y0 = frame[11];
    f.cell_z0 = frame[12];
    f.cell_sx = frame[13];
    f.cell_sy = frame[14];
    f.cell_sz = frame[15];
    f.cell_xz = frame[16] > 0 ? frame[16] : 1;
    f.cell_y = frame[17] > 0 ? frame[17] : 1;
    f.biomes = (const BiomeCell *)biomes;
    f.verdicts = verdicts;
    const int32_t height = f.height, min_y = f.min_y;
    int32_t next_slot = frame[18];
    const int32_t top = frame[19] - min_y;
    int32_t handed_count = 0;

    for (int32_t column = 0; column < 256; column++) {
        const int32_t first = column * height;
        uint16_t *blocks = slots + first;
        f.column = columns + (size_t)column * JWG_SURFACE_COLUMN_FIELDS;
        f.x = f.chunk_x * 16 + (column >> 4);
        f.z = f.chunk_z * 16 + (column & 15);
        f.biome_low = INT32_MAX;
        for (int32_t i = 0; i < s->condition_count; i++) s->answer_lows[i] = INT32_MAX;

        /* SurfaceSystem.buildColumn, a run of solid blocks at a time. at counts blocks from min y. */
        int32_t span_count = 0;
        int32_t stone_above = 0;
        f.water_height = NO_WATER;
        const int32_t starting = (int32_t)f.column[JWG_SURFACE_COLUMN_STARTING_HEIGHT] - min_y;
        if (starting < top) {
            /* No rule runs above the starting height, so none replaces a placeholder there. */
            spans[0] = starting + 1;
            spans[1] = top;
            spans[2] = JWG_SURFACE_UNCHANGED;
            span_count = 1;
        }
        int32_t at = starting < height ? starting : height - 1;
        while (at >= 0) {
            const uint8_t category = categories[blocks[at]];
            if (category == BLOCK_AIR) {
                stone_above = 0;
                f.water_height = NO_WATER;
                at--;
                continue;
            }
            if (category == BLOCK_FLUID) {
                if (f.water_height == NO_WATER) f.water_height = min_y + at + 1;
                at--;
                continue;
            }
            int32_t bottom = at;
            while (bottom > 0 && categories[blocks[bottom - 1]] >= BLOCK_SOLID) bottom--;
            f.run_low = min_y + bottom;
            f.depth_top = stone_above + min_y + at + 1;
            f.ceiling = bottom > 0 || s->floor_is_opening ? f.run_low : WAY_BELOW_MIN_Y;
            stone_above += at - bottom + 1;
            while (at >= bottom) {
                f.y = min_y + at;
                int32_t low;
                const int32_t state = run_rule(s, &f, &low);
                if (state == JWG_SURFACE_FALLBACK) {
                    int32_t *entry = handed + (size_t)handed_count++ * JWG_SURFACE_HANDED_FIELDS;
                    entry[0] = first + at;
                    entry[1] = JWG_SURFACE_FALLBACK;
                    entry[2] = f.depth_top - f.y;
                    entry[3] = f.y - f.ceiling + 1;
                    entry[4] = f.water_height;
                } else {
                    int32_t *span = spans + (size_t)span_count++ * SPAN_FIELDS;
                    span[0] = low - min_y;
                    span[1] = at;
                    span[2] = state;
                }
                at = low - min_y - 1;
            }
        }

        /* From the lowest span up, since a state gets its slot at its first block in that order. */
        while (span_count > 0) {
            const int32_t *span = spans + (size_t)--span_count * SPAN_FIELDS;
            const int unchanged = span[2] == JWG_SURFACE_UNCHANGED;
            const int32_t state = unchanged ? s->empty_state : span[2];
            if (state < 0) continue;
            int32_t *record = states + (size_t)state * JWG_SURFACE_STATE_FIELDS;
            for (int32_t i = span[0]; i <= span[1]; i++) {
                /* A block no rule matched stays, unless it only stood for whatever a rule would place. */
                if (unchanged && categories[blocks[i]] != BLOCK_PLACEHOLDER) continue;
                if (record[0] < 0) record[0] = next_slot++;
                if (record[1] != 0) {
                    blocks[i] = (uint16_t)record[0];
                    continue;
                }
                int32_t *entry = handed + (size_t)handed_count++ * JWG_SURFACE_HANDED_FIELDS;
                entry[0] = first + i;
                entry[1] = state;
            }
        }
    }
    return handed_count;
}
