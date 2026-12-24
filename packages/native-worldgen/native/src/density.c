/*
 * A density function tree as a flat program, evaluated one position at a time with the closures'
 * arithmetic in packages/worldgen/src/density/compile.ts, which js_math.h reproduces. The
 * operations and their operands are PointOp in packages/worldgen/src/density/densityProgram.ts.
 */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "density.h"
#include "js_math.h"
#include "jsp_native_worldgen.h"
#include "noise.h"
#include "range.h"

enum {
    OP_CONSTANT = 0,
    OP_CACHE_POINT = 1,
    OP_CACHE_COLUMN = 2,
    OP_GRADIENT = 3,
    OP_NOISE = 4,
    OP_SHIFT = 5,
    OP_BLENDED = 6,
    OP_UNARY = 7,
    OP_BINARY = 8,
    OP_BINARY_CONSTANT = 9,
    OP_ROUND = 10,
    OP_CLAMP = 11,
    OP_LERP = 12,
    OP_RANGE_CHOICE = 13,
    OP_INTERVAL_SELECT = 14,
    OP_SLICE = 15,
    OP_SPLINE_CONSTANT = 16,
    OP_SPLINE = 17,
    OP_DISTANCE = 18,
    OP_FIND_TOP_SURFACE = 19,
    OP_NEUTRAL_HOOK = 20,
    OP_BLEND_DENSITY = 21,
    OP_INTERPOLATED = 22,
    OP_COUNT = 23
};

/* The columns a column cache holds, direct-mapped by COLUMN_BITS bits of x and as many of z. */
#define COLUMN_BITS 5
#define COLUMN_SLOTS (1 << (2 * COLUMN_BITS))

/* The kinds of a unary record, UNARY_KINDS in pointProgram.ts. */
enum {
    UNARY_ABS = 0,
    UNARY_SQUARE = 1,
    UNARY_CUBE = 2,
    UNARY_SQRT = 3,
    UNARY_HALF_NEGATIVE = 4,
    UNARY_QUARTER_NEGATIVE = 5,
    UNARY_RECIPROCAL = 6,
    UNARY_NEGATE = 7,
    UNARY_SQUEEZE = 8,
    UNARY_SIGN = 9
};

/* An interpolated node's lattice of corner values, direct-mapped by the low bits of each cell index. */
#define LATTICE_SIDE 16
#define LATTICE_SLOTS (LATTICE_SIDE * LATTICE_SIDE * LATTICE_SIDE)

typedef struct {
    int32_t x[LATTICE_SLOTS], y[LATTICE_SLOTS], z[LATTICE_SLOTS];
    double value[LATTICE_SLOTS];
    uint8_t filled[LATTICE_SLOTS];
    /* The cell whose corners `corners` holds, as compile.ts's interpolationCell remembers it. */
    int cell_valid;
    int32_t cell_x, cell_y, cell_z;
    double corners[8];
} Lattice;

/* A column's value; an empty slot has a NaN x, which equals no position. */
typedef struct {
    double x, z, value;
} Column;

/* What a point cache knows about its position. */
enum { POINT_UNKNOWN = 0, POINT_BOUNDED = 1, POINT_SAMPLED = 2 };

typedef struct {
    /* A point cache's last position, and what is known of its input there. */
    double x, y, z, value;
    Range range;
    int known;
    /* A column cache's slots, or NULL in a cache of another kind. */
    Column *columns;
    /* Allocated on an interpolated node's first sample. */
    Lattice *lattice;
} Cache;

struct Program {
    int32_t node_count, constant_count, link_count, stack_count, cache_count;
    int32_t *nodes;
    double *constants;
    int32_t *links;
    const Stack **stacks;
    Cache *caches;
};

static inline double lerp_f(double alpha, double from, double to) { return F(from + F(alpha * F(to - from))); }

/* JavaScript's ToInt32 of an integral double, as `| 0` and `& mask` apply it. */
static inline int32_t to_int32(double v) {
    if (v >= -2147483648.0 && v < 2147483648.0) return (int32_t)v;
    if (!isfinite(v)) return 0;
    double wrapped = fmod(trunc(v), 4294967296.0);
    if (wrapped < 0) wrapped += 4294967296.0;
    return (int32_t)(uint32_t)wrapped;
}

/*
 * The slot of a column. Folding a coordinate's next bits into its low ones spreads the quart
 * columns, whose low two bits are all 0, over every slot.
 */
static inline Column *column_of(const Cache *c, double x, double z) {
    const int32_t mask = (1 << COLUMN_BITS) - 1, ix = to_int32(x), iz = to_int32(z);
    const int32_t along_x = (ix ^ (ix >> COLUMN_BITS)) & mask, along_z = (iz ^ (iz >> COLUMN_BITS)) & mask;
    return &c->columns[along_x | (along_z << COLUMN_BITS)];
}

/* What a point cache knows about a position. */
static inline int known_at(const Cache *c, double x, double y, double z) {
    return c->x == x && c->y == y && c->z == z ? c->known : POINT_UNKNOWN;
}

static double eval(Program *p, int32_t index, double x, double y, double z);

static inline const int32_t *record(const Program *p, int32_t index) { return p->nodes + (size_t)index * JWG_PROGRAM_WORDS; }

static double gradient(const Program *p, const int32_t *r, double x, double y, double z) {
    const double *k = p->constants + r[3];
    double from_value = k[0], factor = k[1], from_coordinate = k[2];
    double coordinate = r[1] == 0 ? x : r[1] == 1 ? y : z;
    switch (r[2]) {
        case 0: /* clamp_to_edge */
            return F(from_value + F((clampd(coordinate, k[3], k[4]) - from_coordinate) * factor));
        case 1: { /* repeat: floorMod */
            double range = k[5], a = coordinate - from_coordinate;
            return F(from_value + F((a - floor(a / range) * range) * factor));
        }
        default: { /* mirrored_repeat */
            double range = k[5], relative = coordinate - from_coordinate;
            double tile = floor(relative / range);
            double local = relative - tile * range;
            return (to_int32(tile) & 1) == 0 ? F(from_value + F(local * factor)) : F(from_value + F((range - local) * factor));
        }
    }
}

static double unary(int32_t kind, double v) {
    switch (kind) {
        case UNARY_ABS: return fabs(v);
        case UNARY_SQUARE: return square_f(v);
        case UNARY_CUBE: return cube_f(v);
        case UNARY_SQRT: return F(sqrt(v));
        case UNARY_HALF_NEGATIVE: return half_negative_f(v);
        case UNARY_QUARTER_NEGATIVE: return quarter_negative_f(v);
        case UNARY_RECIPROCAL: return F(1 / v);
        case UNARY_NEGATE: return -v;
        case UNARY_SQUEEZE: return squeeze_f(v);
        default: /* sign, as Math.sign */
            if (v != v) return v;
            return v > 0 ? 1 : v < 0 ? -1 : v;
    }
}

static double round_integer(int32_t kind, double v) {
    switch (kind) {
        case 0: return F(floor(v));
        case 1: return F(ceil(v));
        /* Java's Math.round(float): floor(x + 0.5) in double. */
        case 2: return F(floor(v + 0.5));
        default: return F(v > 0 ? floor(v) : ceil(v));
    }
}

static double distance(int32_t metric, double dx, double dy, double dz) {
    switch (metric) {
        case 0: return F(sqrt(F(F(square_f(dx) + square_f(dy)) + square_f(dz))));
        case 1: return F(F(square_f(dx) + square_f(dy)) + square_f(dz));
        case 2: return F(F(fabs(dx) + fabs(dy)) + fabs(dz));
        default: return js_max(js_max(fabs(dx), fabs(dy)), fabs(dz));
    }
}

static double spline(Program *p, const int32_t *r, double x, double y, double z) {
    int32_t count = r[2];
    const double *locations = p->constants + r[3];
    const double *derivatives = locations + count;
    const int32_t *values = p->links + r[4];
    double input = eval(p, r[1], x, y, z);
    /* binarySearch for the first location above the input, minus one. */
    int32_t start = 0, length = count;
    while (length > 0) {
        int32_t half = length / 2, middle = start + half;
        if (input < locations[middle]) {
            length = half;
        } else {
            start = middle + 1;
            length -= half + 1;
        }
    }
    start -= 1;
    if (start < 0 || start == count - 1) {
        int32_t end = start < 0 ? 0 : count - 1;
        double value = eval(p, values[end], x, y, z);
        double derivative = derivatives[end];
        if (derivative == 0) return value;
        return F(value + F(derivative * F(input - locations[end])));
    }
    double x1 = locations[start], x2 = locations[start + 1];
    double span = F(x2 - x1);
    double t = F(F(input - x1) / span);
    double y1 = eval(p, values[start], x, y, z);
    double y2 = eval(p, values[start + 1], x, y, z);
    double delta = F(y2 - y1);
    double a = F(F(derivatives[start] * span) - delta);
    double b = F(F(-derivatives[start + 1] * span) + delta);
    return F(lerp_f(t, y1, y2) + F(F(t * F(1 - t)) * lerp_f(t, a, b)));
}

static inline int32_t floor_mod_i(int32_t a, int32_t b) {
    const int32_t m = a % b;
    return m < 0 ? m + b : m;
}

/* One lattice corner: the input at a cell's minimum block, kept in the node's lattice. */
static double lattice_corner(Program *p, Lattice *l, int32_t input, int32_t cx, int32_t cy, int32_t cz, double x,
                             double y, double z) {
    const int32_t slot = (cx & (LATTICE_SIDE - 1)) | ((cy & (LATTICE_SIDE - 1)) << 4) | ((cz & (LATTICE_SIDE - 1)) << 8);
    if (l->filled[slot] && l->x[slot] == cx && l->y[slot] == cy && l->z[slot] == cz) return l->value[slot];
    const double value = eval(p, input, x, y, z);
    l->filled[slot] = 1;
    l->x[slot] = cx;
    l->y[slot] = cy;
    l->z[slot] = cz;
    l->value[slot] = value;
    return value;
}

/*
 * An interpolated node sampled per block: compile.ts's sampleAt, which interpolates the cell's
 * corners along x, then y, then z with weights step / size, or in 26.4's `upscale` weights when
 * the record's fifth word is set. The cell walk's buffers use
 * fillCell's order instead, which can differ in the last bits, so the TypeScript keeps a
 * sampler whose context has buffers on on its closure.
 */
static double interpolated(Program *p, const int32_t *r, double x, double y, double z) {
    Cache *c = &p->caches[r[3]];
    if (c->lattice == NULL) {
        c->lattice = calloc(1, sizeof(Lattice));
        if (c->lattice == NULL) return NAN;
    }
    Lattice *l = c->lattice;
    const int32_t size_xz = (int32_t)p->constants[r[2]], size_y = (int32_t)p->constants[r[2] + 1];
    const int32_t ix = to_int32(x), iy = to_int32(y), iz = to_int32(z);
    const int32_t x_in = floor_mod_i(ix, size_xz), y_in = floor_mod_i(iy, size_y), z_in = floor_mod_i(iz, size_xz);
    const int32_t x0 = ix - x_in, y0 = iy - y_in, z0 = iz - z_in;
    const int32_t cx = x0 / size_xz, cy = y0 / size_y, cz = z0 / size_xz;
    if (x_in == 0 && y_in == 0 && z_in == 0) return lattice_corner(p, l, r[1], cx, cy, cz, x0, y0, z0);
    if (!l->cell_valid || l->cell_x != cx || l->cell_y != cy || l->cell_z != cz) {
        const int32_t x1 = x0 + size_xz, y1 = y0 + size_y, z1 = z0 + size_xz;
        l->corners[0] = lattice_corner(p, l, r[1], cx, cy, cz, x0, y0, z0);
        l->corners[1] = lattice_corner(p, l, r[1], cx + 1, cy, cz, x1, y0, z0);
        l->corners[2] = lattice_corner(p, l, r[1], cx, cy + 1, cz, x0, y1, z0);
        l->corners[3] = lattice_corner(p, l, r[1], cx + 1, cy + 1, cz, x1, y1, z0);
        l->corners[4] = lattice_corner(p, l, r[1], cx, cy, cz + 1, x0, y0, z1);
        l->corners[5] = lattice_corner(p, l, r[1], cx + 1, cy, cz + 1, x1, y0, z1);
        l->corners[6] = lattice_corner(p, l, r[1], cx, cy + 1, cz + 1, x0, y1, z1);
        l->corners[7] = lattice_corner(p, l, r[1], cx + 1, cy + 1, cz + 1, x1, y1, z1);
        l->cell_valid = 1;
        l->cell_x = cx;
        l->cell_y = cy;
        l->cell_z = cz;
    }
    const double *k = l->corners;
    if (r[4]) {
        /* 26.4's `upscale`, PolymorphicUpscaler.upscaleValue: x, then z, then y, each weighed. */
        const double ax = F((double)x_in / size_xz), bx = F(1 - ax);
        const double az = F((double)z_in / size_xz), bz = F(1 - az);
        const double ay = F((double)y_in / size_y), by = F(1 - ay);
        const double y0z0 = weigh_f(bx, ax, k[0], k[1]);
        const double y1z0 = weigh_f(bx, ax, k[2], k[3]);
        const double y0z1 = weigh_f(bx, ax, k[4], k[5]);
        const double y1z1 = weigh_f(bx, ax, k[6], k[7]);
        return weigh_f(by, ay, weigh_f(bz, az, y0z0, y0z1), weigh_f(bz, az, y1z0, y1z1));
    }
    const double alpha_x = F((double)x_in / size_xz);
    const double p0 = F(k[0] + F(alpha_x * F(k[1] - k[0])));
    const double p1 = F(k[2] + F(alpha_x * F(k[3] - k[2])));
    const double p2 = F(k[4] + F(alpha_x * F(k[5] - k[4])));
    const double p3 = F(k[6] + F(alpha_x * F(k[7] - k[6])));
    const double alpha_y = F((double)y_in / size_y);
    const double q0 = F(p0 + F(alpha_y * F(p1 - p0)));
    const double q1 = F(p2 + F(alpha_y * F(p3 - p2)));
    const double alpha_z = F((double)z_in / size_xz);
    return F(q0 + F(alpha_z * F(q1 - q0)));
}

/*
 * A range that holds a node's value at one position, for the price of its column caches: a choice
 * or a clamp that it decides leaves out the 40 octaves of old blended noise. It follows what a
 * terrain's density is made of above and beside that noise, and leaves any other node unbounded.
 */
static Range range(Program *p, int32_t index, double x, double y, double z) {
    const int32_t *r = record(p, index);
    const double *k = p->constants;
    switch (r[0]) {
        case OP_CONSTANT:
        case OP_NEUTRAL_HOOK:
        case OP_GRADIENT:
        case OP_CACHE_COLUMN: {
            const double value = eval(p, index, x, y, z);
            return range_of(value, value);
        }
        case OP_CACHE_POINT: {
            Cache *c = &p->caches[r[2]];
            if (known_at(c, x, y, z) != POINT_UNKNOWN) return c->range;
            const Range input = range(p, r[1], x, y, z);
            c->x = x;
            c->y = y;
            c->z = z;
            c->range = input;
            c->known = POINT_BOUNDED;
            return input;
        }
        case OP_BLENDED: {
            const double *m = k + r[4];
            /* A coordinate that is not finite, or a selector without a bound, can make the blend NaN. */
            const double reach =
                (fabs(x) + fabs(z)) * (fabs(m[0]) + fabs(m[2])) + fabs(y) * (fabs(m[1]) + fabs(m[3]));
            if (!isfinite(reach + stack_bound(p->stacks[r[3]]))) return UNBOUNDED;
            /* The bounds leave room for the rounding of a blend between the two. */
            const double bound = fmax(stack_bound(p->stacks[r[1]]), stack_bound(p->stacks[r[2]]));
            return range_of(-bound, bound);
        }
        case OP_BLEND_DENSITY:
            return range(p, r[1], x, y, z);
        case OP_UNARY: {
            /* Neither falls as its input rises. */
            if (r[2] != UNARY_HALF_NEGATIVE && r[2] != UNARY_QUARTER_NEGATIVE) return UNBOUNDED;
            const Range input = range(p, r[1], x, y, z);
            return range_of(unary(r[2], input.lo), unary(r[2], input.hi));
        }
        case OP_BINARY: {
            const Range left = range(p, r[1], x, y, z);
            switch (r[3]) {
                case 0: return left.hi == INFINITY ? UNBOUNDED : sum_range(left, range(p, r[2], x, y, z));
                case 2: return left.hi == INFINITY ? UNBOUNDED : product_range(left, range(p, r[2], x, y, z));
                case 4: return min_range(left, range(p, r[2], x, y, z));
                default: return UNBOUNDED;
            }
        }
        case OP_BINARY_CONSTANT: {
            const Range input = range(p, r[1], x, y, z), constant = range_of(k[r[2]], k[r[2]]);
            switch (r[3]) {
                case 0: return sum_range(input, constant);
                case 2: return product_range(input, constant);
                case 4: return min_range(input, constant);
                default: return UNBOUNDED;
            }
        }
        case OP_LERP: {
            const Range weight = range(p, r[1], x, y, z);
            if (weight.lo != weight.hi) return UNBOUNDED;
            if (weight.lo == 0) return range(p, r[2], x, y, z);
            if (weight.lo == 1) return range(p, r[3], x, y, z);
            const Range first = range(p, r[2], x, y, z);
            if (first.lo != first.hi || weight.lo < 0) return UNBOUNDED;
            /* From a fixed first end, the result never falls as the second end rises. */
            const Range second = range(p, r[3], x, y, z);
            return range_of(lerp_f(weight.lo, first.lo, second.lo), lerp_f(weight.lo, first.lo, second.hi));
        }
        case OP_RANGE_CHOICE: {
            const double min = k[r[2]], max = k[r[3]];
            const Range input = range(p, r[1], x, y, z);
            if (is_inside(input, min, max)) return range(p, r[4], x, y, z);
            if (is_outside(input, min, max)) return range(p, r[5], x, y, z);
            return UNBOUNDED;
        }
        default:
            return UNBOUNDED;
    }
}

static double eval(Program *p, int32_t index, double x, double y, double z) {
    const int32_t *r = record(p, index);
    const double *k = p->constants;
    switch (r[0]) {
        case OP_CONSTANT:
            return k[r[1]];
        case OP_CACHE_POINT: {
            Cache *c = &p->caches[r[2]];
            if (known_at(c, x, y, z) == POINT_SAMPLED) return c->value;
            const double value = eval(p, r[1], x, y, z);
            c->x = x;
            c->y = y;
            c->z = z;
            c->value = value;
            c->range = range_of(value, value);
            c->known = POINT_SAMPLED;
            return value;
        }
        case OP_CACHE_COLUMN: {
            /* A tree that ignores y is sampled at Java's y = 0 slice. */
            Column *c = column_of(&p->caches[r[2]], x, z);
            if (c->x == x && c->z == z) return c->value;
            const double value = eval(p, r[1], x, 0, z);
            *c = (Column){x, z, value};
            return value;
        }
        case OP_GRADIENT:
            return gradient(p, r, x, y, z);
        case OP_NOISE: {
            const Stack *stack = p->stacks[r[1]];
            double xz_scale = k[r[5]], y_scale = k[r[5] + 1];
            if (r[2] < 0) return stack_value(stack, x * xz_scale, y * y_scale, z * xz_scale);
            double shift_x = eval(p, r[2], x, y, z);
            if (r[3] < 0) {
                double shift_z = eval(p, r[4], x, y, z);
                return stack_value(stack, x * xz_scale + shift_x, y * y_scale, z * xz_scale + shift_z);
            }
            double shift_y = eval(p, r[3], x, y, z);
            double shift_z = eval(p, r[4], x, y, z);
            return stack_value(stack, x * xz_scale + shift_x, y * y_scale + shift_y, z * xz_scale + shift_z);
        }
        case OP_SHIFT: {
            const Stack *stack = p->stacks[r[1]];
            switch (r[2]) {
                case 0: return F(stack_value(stack, x * 0.25, y * 0.25, z * 0.25) * 4);
                case 1: return F(stack_value(stack, x * 0.25, 0, z * 0.25) * 4);
                default: return F(stack_value(stack, z * 0.25, x * 0.25, 0) * 4);
            }
        }
        case OP_BLENDED: {
            const double *m = k + r[4];
            const double selector = clampd(F(stack_value(p->stacks[r[3]], x * m[2], y * m[3], z * m[2]) + 0.5), 0, 1);
            /* A selector at either end picks one noise alone, so the other is not sampled. */
            if (selector == 0) return stack_value(p->stacks[r[1]], x * m[0], y * m[1], z * m[0]);
            const double high = stack_value(p->stacks[r[2]], x * m[0], y * m[1], z * m[0]);
            if (selector == 1) return high;
            return lerp_f(selector, stack_value(p->stacks[r[1]], x * m[0], y * m[1], z * m[0]), high);
        }
        case OP_UNARY:
            return unary(r[2], eval(p, r[1], x, y, z));
        case OP_BINARY: {
            double left = eval(p, r[1], x, y, z);
            switch (r[3]) {
                case 0: return F(left + eval(p, r[2], x, y, z));
                case 1: return F(left - eval(p, r[2], x, y, z));
                /* A zero left side answers +0 without reading the right, as the closure does. */
                case 2: return left == 0 ? 0 : F(left * eval(p, r[2], x, y, z));
                case 3: return left == 0 ? 0 : F(left / eval(p, r[2], x, y, z));
                case 4: return js_min(left, eval(p, r[2], x, y, z));
                default: return js_max(left, eval(p, r[2], x, y, z));
            }
        }
        case OP_BINARY_CONSTANT: {
            double value = eval(p, r[1], x, y, z), c = k[r[2]];
            switch (r[3]) {
                case 0: return F(value + c);
                case 1: return F(c - value);
                case 2: return F(value * c);
                case 3: return F(c / value);
                case 4: return js_min(value, c);
                default: return js_max(value, c);
            }
        }
        case OP_ROUND: {
            double value = eval(p, r[1], x, y, z);
            if (r[3] < 0) return round_integer(r[2], value);
            double step = eval(p, r[3], x, y, z);
            return step == 0 ? value : F(round_integer(r[2], F(value / step)) * step);
        }
        case OP_CLAMP: {
            const double min = k[r[2]], max = k[r[3]];
            const Range input = range(p, r[1], x, y, z);
            if (isfinite(input.lo)) {
                if (input.hi < min) return min;
                if (input.lo >= min && input.lo > max) return max;
            }
            return clampd(eval(p, r[1], x, y, z), min, max);
        }
        case OP_LERP: {
            double weight = eval(p, r[1], x, y, z);
            if (weight == 0) return eval(p, r[2], x, y, z);
            if (weight == 1) return eval(p, r[3], x, y, z);
            double first = eval(p, r[2], x, y, z);
            double second = eval(p, r[3], x, y, z);
            return lerp_f(weight, first, second);
        }
        case OP_RANGE_CHOICE: {
            const double min = k[r[2]], max = k[r[3]];
            const Range input = range(p, r[1], x, y, z);
            if (is_inside(input, min, max)) return eval(p, r[4], x, y, z);
            if (is_outside(input, min, max)) return eval(p, r[5], x, y, z);
            const double value = eval(p, r[1], x, y, z);
            return eval(p, value >= min && value < max ? r[4] : r[5], x, y, z);
        }
        case OP_INTERVAL_SELECT: {
            double value = eval(p, r[1], x, y, z);
            const int32_t *functions = p->links + r[3];
            int32_t function_count = r[4], threshold_count = r[5];
            for (int32_t i = 0; i < threshold_count; i++) {
                if (value < k[r[2] + i]) return eval(p, functions[i < function_count ? i : function_count - 1], x, y, z);
            }
            return eval(p, functions[function_count - 1], x, y, z);
        }
        case OP_SLICE: {
            double fixed = k[r[3]];
            switch (r[2]) {
                case 0: return eval(p, r[1], fixed, y, z);
                case 1: return eval(p, r[1], x, fixed, z);
                default: return eval(p, r[1], x, y, fixed);
            }
        }
        case OP_SPLINE_CONSTANT:
            return k[r[1]];
        case OP_SPLINE:
            return spline(p, r, x, y, z);
        case OP_DISTANCE: {
            const double *point = k + r[2];
            return distance(r[1], point[0] - x, point[1] - y, point[2] - z);
        }
        case OP_FIND_TOP_SURFACE: {
            double lower = k[r[3]], cell_height = k[r[3] + 1];
            double top = (double)to_int32(floor(eval(p, r[2], x, 0, z) / cell_height)) * cell_height;
            if (top <= lower) return lower;
            for (double probe = top; probe >= lower; probe -= cell_height) {
                if (eval(p, r[1], x, probe, z) > 0) return probe;
            }
            return lower;
        }
        case OP_NEUTRAL_HOOK:
            return k[r[1]];
        case OP_BLEND_DENSITY:
            return eval(p, r[1], x, y, z);
        case OP_INTERPOLATED:
            return interpolated(p, r, x, y, z);
        default:
            return 0;
    }
}

/* Whether operand v names a node, a constant run or a link run that exists. */
static int node_ok(const Program *p, int32_t v) { return v >= 0 && v < p->node_count; }
static int constants_ok(const Program *p, int32_t start, int32_t count) {
    return start >= 0 && count >= 0 && start <= p->constant_count - count;
}
static int links_ok(const Program *p, int32_t start, int32_t count) {
    if (start < 0 || count < 0 || start > p->link_count - count) return 0;
    for (int32_t i = 0; i < count; i++) {
        if (!node_ok(p, p->links[start + i])) return 0;
    }
    return 1;
}
static int stack_ok(const Program *p, int32_t v) { return v >= 0 && v < p->stack_count && p->stacks[v] != NULL; }
static int cache_ok(const Program *p, int32_t v) { return v >= 0 && v < p->cache_count; }

/* Checks every record's operands, so a malformed program is refused instead of read out of bounds. */
static int validate(const Program *p) {
    for (int32_t i = 0; i < p->node_count; i++) {
        const int32_t *r = record(p, i);
        int ok;
        switch (r[0]) {
            case OP_CONSTANT:
            case OP_SPLINE_CONSTANT:
            case OP_NEUTRAL_HOOK: ok = constants_ok(p, r[1], 1); break;
            case OP_CACHE_POINT:
            case OP_CACHE_COLUMN: ok = node_ok(p, r[1]) && cache_ok(p, r[2]); break;
            case OP_GRADIENT: ok = r[1] >= 0 && r[1] <= 2 && r[2] >= 0 && r[2] <= 2 && constants_ok(p, r[3], 6); break;
            case OP_NOISE:
                ok = stack_ok(p, r[1]) && constants_ok(p, r[5], 2) &&
                     (r[2] < 0 ? r[3] < 0 && r[4] < 0 : node_ok(p, r[2]) && node_ok(p, r[4]) && (r[3] < 0 || node_ok(p, r[3])));
                break;
            case OP_SHIFT: ok = stack_ok(p, r[1]) && r[2] >= 0 && r[2] <= 2; break;
            case OP_BLENDED: ok = stack_ok(p, r[1]) && stack_ok(p, r[2]) && stack_ok(p, r[3]) && constants_ok(p, r[4], 4); break;
            case OP_UNARY: ok = node_ok(p, r[1]) && r[2] >= UNARY_ABS && r[2] <= UNARY_SIGN; break;
            case OP_BINARY: ok = node_ok(p, r[1]) && node_ok(p, r[2]) && r[3] >= 0 && r[3] <= 5; break;
            case OP_BINARY_CONSTANT: ok = node_ok(p, r[1]) && constants_ok(p, r[2], 1) && r[3] >= 0 && r[3] <= 5; break;
            case OP_ROUND: ok = node_ok(p, r[1]) && r[2] >= 0 && r[2] <= 3 && (r[3] < 0 || node_ok(p, r[3])); break;
            case OP_CLAMP: ok = node_ok(p, r[1]) && constants_ok(p, r[2], 1) && constants_ok(p, r[3], 1); break;
            case OP_LERP: ok = node_ok(p, r[1]) && node_ok(p, r[2]) && node_ok(p, r[3]); break;
            case OP_RANGE_CHOICE:
                ok = node_ok(p, r[1]) && constants_ok(p, r[2], 1) && constants_ok(p, r[3], 1) && node_ok(p, r[4]) &&
                     node_ok(p, r[5]);
                break;
            case OP_INTERVAL_SELECT:
                ok = node_ok(p, r[1]) && r[4] > 0 && constants_ok(p, r[2], r[5]) && links_ok(p, r[3], r[4]);
                break;
            case OP_SLICE: ok = node_ok(p, r[1]) && r[2] >= 0 && r[2] <= 2 && constants_ok(p, r[3], 1); break;
            case OP_SPLINE:
                ok = node_ok(p, r[1]) && r[2] > 0 && constants_ok(p, r[3], r[2] * 2) && links_ok(p, r[4], r[2]);
                break;
            case OP_DISTANCE: ok = r[1] >= 0 && r[1] <= 3 && constants_ok(p, r[2], 3); break;
            case OP_FIND_TOP_SURFACE: ok = node_ok(p, r[1]) && node_ok(p, r[2]) && constants_ok(p, r[3], 2); break;
            case OP_BLEND_DENSITY: ok = node_ok(p, r[1]); break;
            case OP_INTERPOLATED:
                ok = node_ok(p, r[1]) && constants_ok(p, r[2], 2) && cache_ok(p, r[3]) && p->constants[r[2]] >= 1 &&
                     p->constants[r[2] + 1] >= 1 && (r[4] == 0 || r[4] == 1);
                break;
            default: ok = 0;
        }
        if (!ok) return 0;
    }
    return 1;
}

static void program_free(Program *p) {
    if (p == NULL) return;
    if (p->caches != NULL) {
        for (int32_t i = 0; i < p->cache_count; i++) {
            free(p->caches[i].columns);
            free(p->caches[i].lattice);
        }
    }
    free(p->caches);
    free(p->nodes);
    free(p->constants);
    free(p->links);
    free(p->stacks);
    free(p);
}

/* Gives every column cache its slots, all empty. Returns 0 when memory runs out. */
static int create_columns(Program *p) {
    for (int32_t i = 0; i < p->node_count; i++) {
        const int32_t *r = record(p, i);
        if (r[0] != OP_CACHE_COLUMN || p->caches[r[2]].columns != NULL) continue;
        Column *columns = malloc(COLUMN_SLOTS * sizeof(Column));
        if (columns == NULL) return 0;
        for (int32_t slot = 0; slot < COLUMN_SLOTS; slot++) columns[slot] = (Column){NAN, NAN, 0};
        p->caches[r[2]].columns = columns;
    }
    return 1;
}

/* A copy of count elements of size bytes, or NULL; at least one byte, so 0 elements still allocate. */
static void *copy_of(const void *from, int32_t count, size_t size) {
    void *to = malloc(count > 0 ? (size_t)count * size : 1);
    if (to != NULL && count > 0) memcpy(to, from, (size_t)count * size);
    return to;
}

double jwg_program_create(
    const int32_t *nodes,
    int32_t node_count,
    const double *constants,
    int32_t constant_count,
    const int32_t *links,
    int32_t link_count,
    const double *stacks,
    int32_t stack_count,
    int32_t cache_slots
) {
    if (node_count <= 0 || constant_count < 0 || link_count < 0 || stack_count < 0 || cache_slots < 0) return 0;
    Program *p = calloc(1, sizeof(Program));
    if (p == NULL) return 0;
    p->node_count = node_count;
    p->constant_count = constant_count;
    p->link_count = link_count;
    p->stack_count = stack_count;
    p->cache_count = cache_slots;
    p->nodes = copy_of(nodes, node_count * JWG_PROGRAM_WORDS, sizeof(int32_t));
    p->constants = copy_of(constants, constant_count, sizeof(double));
    p->links = copy_of(links, link_count, sizeof(int32_t));
    p->stacks = malloc((stack_count > 0 ? (size_t)stack_count : 1) * sizeof(*p->stacks));
    p->caches = calloc(cache_slots > 0 ? (size_t)cache_slots : 1, sizeof(Cache));
    const int ok = p->nodes != NULL && p->constants != NULL && p->links != NULL && p->stacks != NULL && p->caches != NULL;
    for (int32_t i = 0; ok && i < stack_count; i++) p->stacks[i] = stack_of(stacks[i]);
    if (!ok || !validate(p) || !create_columns(p) || (double)(uintptr_t)p >= 9007199254740992.0) {
        program_free(p);
        return 0;
    }
    return (double)(uintptr_t)p;
}

void jwg_program_destroy(double handle) {
    if (handle != 0) program_free(program_of(handle));
}

double program_value(Program *p, double x, double y, double z) { return eval(p, 0, x, y, z); }

Range program_range(Program *p, double x, double y, double z) { return range(p, 0, x, y, z); }

double jwg_program_eval(double handle, double x, double y, double z) { return program_value(program_of(handle), x, y, z); }
