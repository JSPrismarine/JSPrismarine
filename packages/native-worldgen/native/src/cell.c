/*
 * A density function tree evaluated one node at a time over a whole interpolation cell: the
 * interpreter of packages/worldgen/src/density/cellProgram.ts (CellProgram.run) over the same
 * records, with each `interpolated` node filled from its eight corners the way compile.ts's
 * fillCell fills it, in 26.3's lerps or 26.4's `upscale` weights as the record's flag says. Buffers
 * are laid out x-major, then z, then y, as the TypeScript lays them out.
 */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "cell.h"
#include "js_math.h"
#include "jsp_native_worldgen.h"

/* CellOp in cellProgram.ts. */
enum {
    CELL_CONSTANT = 0,
    CELL_COPY = 1,
    CELL_HOOK = 2,
    CELL_INTERPOLATED = 3,
    CELL_ABS = 4,
    CELL_SQUARE = 5,
    CELL_CUBE = 6,
    CELL_HALF_NEGATIVE = 7,
    CELL_QUARTER_NEGATIVE = 8,
    CELL_NEGATE = 9,
    CELL_SQUEEZE = 10,
    CELL_CLAMP = 11,
    CELL_ADD = 12,
    CELL_SUB = 13,
    CELL_MUL_CONSTANT = 14,
    CELL_MUL = 15,
    CELL_MIN = 16,
    CELL_MAX = 17,
    CELL_RANGE_CHOICE = 18,
    CELL_FALLBACK = 19
};

/* The beardifier's kind in a hook's record, HOOK_KINDS in cellProgram.ts. */
#define HOOK_BEARDIFIER 0

/* The largest cell the TypeScript buffers, MAX_INTERPOLATION_BUFFER_VALUES in compile.ts. */
#define MAX_CELL_VALUES 4096

/*
 * How far rounding moves a block's value from its corners' weighted mean in a cell of up to these
 * sides. 26.3's running sum rounds once a block, and a corner that counts at all weighs at least
 * 1 / 64 along y, so the error stays below 2^-11 of the mean where the corners share a sign, and
 * below 2^-11 of the largest corner where they do not. The limits on a corner keep each step
 * between the subnormal floats and the overflow.
 */
#define MAX_RANGED_XZ 16
#define MAX_RANGED_Y 64
#define ROUNDING_SLACK 0x1p-10
#define SMALLEST_CORNER 0x1p-100
#define LARGEST_CORNER 0x1p126

static inline const int32_t *cell_record(const CellProgram *p, int32_t index) {
    return p->nodes + (size_t)index * JWG_CELL_WORDS;
}

/* compile.ts's fillCell: the four z edges, then x, then y as a running sum of one step a block. */
static void fill_interpolated(const CellProgram *p, const double *c, double *out) {
    const double c000 = c[0], c100 = c[1], c010 = c[2], c110 = c[3];
    const double c001 = c[4], c101 = c[5], c011 = c[6], c111 = c[7];
    for (int32_t local_z = 0; local_z < p->xz; local_z++) {
        const double alpha_z = p->alpha_xz[local_z];
        const double e00 = F(c000 + F(alpha_z * F(c001 - c000)));
        const double e01 = F(c100 + F(alpha_z * F(c101 - c100)));
        const double e10 = F(c010 + F(alpha_z * F(c011 - c010)));
        const double e11 = F(c110 + F(alpha_z * F(c111 - c110)));
        for (int32_t local_x = 0; local_x < p->xz; local_x++) {
            const double alpha_x = p->alpha_xz[local_x];
            const double low = F(e00 + F(alpha_x * F(e01 - e00)));
            const double high = F(e10 + F(alpha_x * F(e11 - e10)));
            const double step = F(F(high - low) * p->inverse_y);
            /* The TypeScript adds step * 0, which turns a -0 into +0. */
            double value = F(low + F(step * 0));
            double *column = out + (size_t)(local_x * p->xz + local_z) * p->y;
            for (int32_t local_y = 0; local_y < p->y; local_y++) {
                column[local_y] = value;
                value = F(value + step);
            }
        }
    }
}

/*
 * compile.ts's fillCell for 26.4's `upscale`, PolymorphicUpscaler.fillCell: x first, then z, each
 * weighed as (1 - a) * s0 + a * s1, then y as low + step * y from the cell's bottom.
 */
static void fill_upscale(const CellProgram *p, const double *c, double *out) {
    const double c000 = c[0], c100 = c[1], c010 = c[2], c110 = c[3];
    const double c001 = c[4], c101 = c[5], c011 = c[6], c111 = c[7];
    for (int32_t local_x = 0; local_x < p->xz; local_x++) {
        const double ax = p->upscale_alpha_xz[local_x], bx = p->upscale_rest_xz[local_x];
        const double y0z0 = weigh_f(bx, ax, c000, c100);
        const double y1z0 = weigh_f(bx, ax, c010, c110);
        const double y0z1 = weigh_f(bx, ax, c001, c101);
        const double y1z1 = weigh_f(bx, ax, c011, c111);
        for (int32_t local_z = 0; local_z < p->xz; local_z++) {
            const double az = p->upscale_alpha_xz[local_z], bz = p->upscale_rest_xz[local_z];
            const double low = weigh_f(bz, az, y0z0, y0z1);
            const double high = weigh_f(bz, az, y1z0, y1z1);
            const double step = F(F(high - low) * p->inverse_y);
            double *column = out + (size_t)(local_x * p->xz + local_z) * p->y;
            for (int32_t local_y = 0; local_y < p->y; local_y++) column[local_y] = F(low + F(step * local_y));
        }
    }
}

static void fill_constant(const CellProgram *p, double value, double *out) {
    for (int32_t i = 0; i < p->size; i++) out[i] = value;
}

static void run(CellProgram *p, int32_t index);

static void range_choice(CellProgram *p, const int32_t *r, double *out) {
    const int32_t size = p->size;
    const double min = p->constants[r[2]], max = p->constants[r[3]];
    run(p, r[1]);
    const double *in = p->buffers + (size_t)r[1] * size;
    int32_t in_range = 0;
    for (int32_t i = 0; i < size; i++) {
        if (in[i] >= min && in[i] < max) in_range++;
    }
    /* A branch no position takes is not filled, as in the TypeScript. */
    if (in_range == size || in_range == 0) {
        const int32_t taken = in_range == size ? r[4] : r[5];
        run(p, taken);
        memmove(out, p->buffers + (size_t)taken * size, (size_t)size * sizeof(double));
        return;
    }
    run(p, r[4]);
    run(p, r[5]);
    const double *inside = p->buffers + (size_t)r[4] * size;
    const double *outside = p->buffers + (size_t)r[5] * size;
    for (int32_t i = 0; i < size; i++) out[i] = in[i] >= min && in[i] < max ? inside[i] : outside[i];
}

/* Fills node `index`'s buffer for the current cell, once however often the tree reaches it. */
static void run(CellProgram *p, int32_t index) {
    if (p->filled_in[index] == p->fill_number) return;
    p->filled_in[index] = p->fill_number;
    const int32_t *r = cell_record(p, index);
    const int32_t size = p->size;
    double *out = p->buffers + (size_t)index * size;

    switch (r[0]) {
        case CELL_HOOK:
            if (r[1] == HOOK_BEARDIFIER && p->inputs->beard != NULL) {
                memcpy(out, p->inputs->beard, (size_t)size * sizeof(double));
                return;
            }
            /* Any other hook runs here only when the context has none, which is its neutral constant. */
            fill_constant(p, p->constants[r[2]], out);
            return;
        case CELL_CONSTANT:
            fill_constant(p, p->constants[r[1]], out);
            return;
        case CELL_COPY:
            run(p, r[1]);
            memmove(out, p->buffers + (size_t)r[1] * size, (size_t)size * sizeof(double));
            return;
        case CELL_INTERPOLATED:
            if (r[2]) fill_upscale(p, p->inputs->corners(p->inputs, r[1]), out);
            else fill_interpolated(p, p->inputs->corners(p->inputs, r[1]), out);
            return;
        case CELL_RANGE_CHOICE:
            range_choice(p, r, out);
            return;
    }

    run(p, r[1]);
    const double *in = p->buffers + (size_t)r[1] * size;
    switch (r[0]) {
        case CELL_ABS:
            for (int32_t i = 0; i < size; i++) out[i] = fabs(in[i]);
            return;
        case CELL_SQUARE:
            for (int32_t i = 0; i < size; i++) out[i] = square_f(in[i]);
            return;
        case CELL_CUBE:
            for (int32_t i = 0; i < size; i++) out[i] = cube_f(in[i]);
            return;
        case CELL_HALF_NEGATIVE:
            for (int32_t i = 0; i < size; i++) out[i] = half_negative_f(in[i]);
            return;
        case CELL_QUARTER_NEGATIVE:
            for (int32_t i = 0; i < size; i++) out[i] = quarter_negative_f(in[i]);
            return;
        case CELL_NEGATE:
            for (int32_t i = 0; i < size; i++) out[i] = -in[i];
            return;
        case CELL_SQUEEZE:
            for (int32_t i = 0; i < size; i++) out[i] = squeeze_f(in[i]);
            return;
        case CELL_CLAMP: {
            const double min = p->constants[r[2]], max = p->constants[r[3]];
            for (int32_t i = 0; i < size; i++) out[i] = clampd(in[i], min, max);
            return;
        }
        case CELL_MUL: {
            /* The closure skips the right side where the left is zero, and answers +0. */
            int any_non_zero = 0;
            for (int32_t i = 0; i < size && !any_non_zero; i++) any_non_zero = in[i] != 0;
            if (!any_non_zero) {
                for (int32_t i = 0; i < size; i++) out[i] = 0;
                return;
            }
            run(p, r[2]);
            const double *right = p->buffers + (size_t)r[2] * size;
            for (int32_t i = 0; i < size; i++) out[i] = in[i] == 0 ? 0 : F(in[i] * right[i]);
            return;
        }
    }

    run(p, r[2]);
    const double *right = p->buffers + (size_t)r[2] * size;
    switch (r[0]) {
        case CELL_ADD:
            for (int32_t i = 0; i < size; i++) out[i] = F(in[i] + right[i]);
            return;
        case CELL_SUB:
            for (int32_t i = 0; i < size; i++) out[i] = F(in[i] - right[i]);
            return;
        case CELL_MUL_CONSTANT:
            for (int32_t i = 0; i < size; i++) out[i] = F(in[i] * right[i]);
            return;
        case CELL_MIN:
            for (int32_t i = 0; i < size; i++) out[i] = js_min(in[i], right[i]);
            return;
        case CELL_MAX:
            for (int32_t i = 0; i < size; i++) out[i] = js_max(in[i], right[i]);
            return;
    }
}

/* The range with each end moved outward by a part of its own size, which leaves it on its side of 0. */
static Range slackened(Range r) {
    return range_of(r.lo - fabs(r.lo) * ROUNDING_SLACK, r.hi + fabs(r.hi) * ROUNDING_SLACK);
}

/* What the blocks between corners in this range can be. */
static Range interpolated_range(const CellProgram *p, Range corners) {
    if (p->xz > MAX_RANGED_XZ || p->y > MAX_RANGED_Y || corners.hi > LARGEST_CORNER) return UNBOUNDED;
    if (corners.lo < -LARGEST_CORNER) corners.lo = -INFINITY;
    if (corners.lo >= SMALLEST_CORNER || corners.hi <= -SMALLEST_CORNER) return slackened(corners);
    const double slack = fmax(fabs(corners.lo), fabs(corners.hi)) * ROUNDING_SLACK + SMALLEST_CORNER;
    return range_of(corners.lo - slack, corners.hi + slack);
}

static Range node_range(const CellProgram *p, int32_t index, CellInputs *inputs) {
    const int32_t *r = cell_record(p, index);
    const double *k = p->constants;
    switch (r[0]) {
        case CELL_CONSTANT: return range_of(k[r[1]], k[r[1]]);
        case CELL_HOOK:
            return r[1] == HOOK_BEARDIFIER && inputs->beard != NULL ? inputs->beard_range : range_of(k[r[2]], k[r[2]]);
        case CELL_INTERPOLATED: return interpolated_range(p, inputs->corner_range(inputs, r[1]));
    }

    const Range input = node_range(p, r[1], inputs);
    switch (r[0]) {
        case CELL_COPY: return input;
        case CELL_ABS: return abs_range(input);
        case CELL_SQUARE: return product_range(abs_range(input), abs_range(input));
        /* None of these three falls as its input rises. */
        case CELL_CUBE: return range_of(cube_f(input.lo), cube_f(input.hi));
        case CELL_HALF_NEGATIVE: return range_of(half_negative_f(input.lo), half_negative_f(input.hi));
        case CELL_QUARTER_NEGATIVE: return range_of(quarter_negative_f(input.lo), quarter_negative_f(input.hi));
        case CELL_NEGATE: return difference_range(range_of(0, 0), input);
        case CELL_SQUEEZE: {
            /* Nor does squeeze but for its last bits. */
            const Range in_reach = clamp_range(input, -1, 1);
            return slackened(range_of(isfinite(in_reach.lo) ? squeeze_f(in_reach.lo) : -INFINITY, squeeze_f(in_reach.hi)));
        }
        case CELL_CLAMP: return clamp_range(input, k[r[2]], k[r[3]]);
        case CELL_MIN:
            /*
             * The terrain asks whether the density is above 0, which without a beard it is only where
             * both sides are, so the right side is not asked where the left one may not be.
             */
            return input.lo > 0 || inputs->beard != NULL ? min_range(input, node_range(p, r[2], inputs))
                                                         : range_of(-INFINITY, input.hi);
        case CELL_RANGE_CHOICE: {
            const double min = k[r[2]], max = k[r[3]];
            if (is_inside(input, min, max)) return node_range(p, r[4], inputs);
            if (is_outside(input, min, max)) return node_range(p, r[5], inputs);
            return either_range(node_range(p, r[4], inputs), node_range(p, r[5], inputs));
        }
    }

    const Range right = node_range(p, r[2], inputs);
    switch (r[0]) {
        case CELL_ADD: return sum_range(input, right);
        case CELL_SUB: return difference_range(input, right);
        case CELL_MUL_CONSTANT:
        case CELL_MUL: return product_range(input, right);
        case CELL_MAX: return max_range(input, right);
        default: return UNBOUNDED;
    }
}

Range cell_range(const CellProgram *p, CellInputs *inputs) { return node_range(p, 0, inputs); }

const double *cell_values(CellProgram *p, CellInputs *inputs) {
    /* Each fill gets a new number; on the wrap every node is marked unfilled again. */
    p->fill_number = p->fill_number == INT32_MAX ? 0 : p->fill_number + 1;
    if (p->fill_number == 0) {
        for (int32_t i = 0; i < p->node_count; i++) p->filled_in[i] = -1;
    }
    p->inputs = inputs;
    run(p, 0);
    return p->buffers;
}

static int node_ok(const CellProgram *p, int32_t v) { return v >= 0 && v < p->node_count; }
static int constant_ok(const CellProgram *p, int32_t v) { return v >= 0 && v < p->constant_count; }

/* Every operand names something that exists. A fallback op runs a TypeScript closure, so a
   program holding one is refused and stays in TypeScript. */
static int validate(const CellProgram *p) {
    for (int32_t index = 0; index < p->node_count; index++) {
        const int32_t *r = cell_record(p, index);
        int ok;
        switch (r[0]) {
            case CELL_CONSTANT: ok = constant_ok(p, r[1]); break;
            case CELL_HOOK: ok = constant_ok(p, r[2]); break;
            case CELL_INTERPOLATED: ok = r[1] >= 0 && r[1] < p->cell_count && (r[2] == 0 || r[2] == 1); break;
            case CELL_COPY:
            case CELL_ABS:
            case CELL_SQUARE:
            case CELL_CUBE:
            case CELL_HALF_NEGATIVE:
            case CELL_QUARTER_NEGATIVE:
            case CELL_NEGATE:
            case CELL_SQUEEZE: ok = node_ok(p, r[1]); break;
            case CELL_CLAMP: ok = node_ok(p, r[1]) && constant_ok(p, r[2]) && constant_ok(p, r[3]); break;
            case CELL_ADD:
            case CELL_SUB:
            case CELL_MUL_CONSTANT:
            case CELL_MUL:
            case CELL_MIN:
            case CELL_MAX: ok = node_ok(p, r[1]) && node_ok(p, r[2]); break;
            case CELL_RANGE_CHOICE:
                ok = node_ok(p, r[1]) && constant_ok(p, r[2]) && constant_ok(p, r[3]) && node_ok(p, r[4]) &&
                     node_ok(p, r[5]);
                break;
            default: ok = 0;
        }
        if (!ok) return 0;
    }
    return 1;
}

static void cell_free(CellProgram *p) {
    if (p == NULL) return;
    free(p->nodes);
    free(p->constants);
    free(p->buffers);
    free(p->filled_in);
    free(p->alpha_xz);
    free(p->upscale_alpha_xz);
    free(p->upscale_rest_xz);
    free(p);
}

double jwg_cell_create(
    const int32_t *nodes,
    int32_t node_count,
    const double *constants,
    int32_t constant_count,
    int32_t cell_count,
    int32_t xz,
    int32_t y
) {
    if (node_count <= 0 || constant_count < 0 || cell_count < 0 || xz <= 0 || y <= 0) return 0;
    if ((int64_t)xz * xz * y > MAX_CELL_VALUES) return 0;
    CellProgram *p = calloc(1, sizeof(CellProgram));
    if (p == NULL) return 0;
    p->node_count = node_count;
    p->constant_count = constant_count;
    p->cell_count = cell_count;
    p->xz = xz;
    p->y = y;
    p->size = xz * xz * y;
    p->nodes = malloc((size_t)node_count * JWG_CELL_WORDS * sizeof(int32_t));
    p->constants = malloc((constant_count > 0 ? (size_t)constant_count : 1) * sizeof(double));
    p->buffers = malloc((size_t)node_count * p->size * sizeof(double));
    p->filled_in = malloc((size_t)node_count * sizeof(int32_t));
    p->alpha_xz = malloc((size_t)xz * sizeof(double));
    p->upscale_alpha_xz = malloc((size_t)xz * sizeof(double));
    p->upscale_rest_xz = malloc((size_t)xz * sizeof(double));
    if (p->nodes == NULL || p->constants == NULL || p->buffers == NULL || p->filled_in == NULL ||
        p->alpha_xz == NULL || p->upscale_alpha_xz == NULL || p->upscale_rest_xz == NULL) {
        cell_free(p);
        return 0;
    }
    memcpy(p->nodes, nodes, (size_t)node_count * JWG_CELL_WORDS * sizeof(int32_t));
    if (constant_count > 0) memcpy(p->constants, constants, (size_t)constant_count * sizeof(double));
    for (int32_t i = 0; i < node_count; i++) p->filled_in[i] = -1;
    /* Java's volume path weights by i * (1f / size), which compile.ts keeps. */
    const double inverse_xz = F(1.0 / xz);
    for (int32_t step = 0; step < xz; step++) {
        p->alpha_xz[step] = F(step * inverse_xz);
        p->upscale_alpha_xz[step] = F((double)step / xz);
        p->upscale_rest_xz[step] = F(1 - p->upscale_alpha_xz[step]);
    }
    p->inverse_y = F(1.0 / y);
    if (!validate(p) || (double)(uintptr_t)p >= 9007199254740992.0) {
        cell_free(p);
        return 0;
    }
    return (double)(uintptr_t)p;
}

void jwg_cell_destroy(double handle) {
    if (handle != 0) cell_free(cell_program_of(handle));
}

/* The inputs of a caller that has every corner at hand, eight per interpolated cell. */
typedef struct {
    CellInputs inputs;
    const double *corners;
} GivenInputs;

static const double *given_corners(CellInputs *inputs, int32_t cell) {
    return ((const GivenInputs *)inputs)->corners + (size_t)cell * 8;
}

void jwg_cell_fill(double handle, const double *corners, double *out) {
    CellProgram *p = cell_program_of(handle);
    GivenInputs given = {.inputs = {.corners = given_corners}, .corners = corners};
    memcpy(out, cell_values(p, &given.inputs), (size_t)p->size * sizeof(double));
}
