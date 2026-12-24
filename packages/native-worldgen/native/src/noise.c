/*
 * Java's ImprovedNoise sample and the octave stack NormalNoise builds, in the rounding of
 * packages/worldgen/src/noise/{PerlinNoise,NoiseStack,GradientNoise}.ts: every f32(...) there is
 * one float operation here, and everything else is a double. The build compiles this with
 * -ffp-contract=off, so no multiply and add fuse into one rounding. A sample's eight corners go
 * through the same float operations four at a time, in the vector types GCC and Clang share.
 */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "jsp_native_worldgen.h"
#include "noise.h"

typedef float Float4 __attribute__((vector_size(16)));

/* The gradient of each permutation value's low four bits, as x, y, z and an unused lane. */
static const Float4 GRADIENTS[16] = {
    {1, 1, 0, 0},  {-1, 1, 0, 0},  {1, -1, 0, 0}, {-1, -1, 0, 0}, {1, 0, 1, 0}, {-1, 0, 1, 0},
    {1, 0, -1, 0}, {-1, 0, -1, 0}, {0, 1, 1, 0},  {0, -1, 1, 0},  {0, 1, -1, 0}, {0, -1, -1, 0},
    {1, 1, 0, 0},  {0, -1, 1, 0},  {-1, 1, 0, 0}, {0, -1, -1, 0}};

typedef struct {
    uint8_t perm[256];
    double ox, oy, oz;
    double freq;
    float amp;
    /* SmearedPerlinNoise's fudgeYScale, or 0 for plain Perlin noise. */
    double smear;
} Layer;

struct Stack {
    int32_t count;
    double bound;
    Layer layers[];
};

/* The largest address a double holds exactly. */
#define HANDLE_LIMIT 9007199254740992.0

/* SmearedPerlinNoise's SHIFT_UP_EPSILON, a float widened to a double as the TypeScript holds it. */
static const double SHIFT_UP_EPSILON = (double)1e-7f;

/*
 * A smear scale past which the y fraction never snaps: the fraction is below 1, so with a scale of
 * 1 / (1 - SHIFT_UP_EPSILON) or more the snapped distance rounds down to 0 scales. Vanilla's
 * overworld gives three quarters of its smeared octaves such a scale. An infinite one still
 * matters, because 0 times infinity is NaN.
 */
#define SMEAR_LIMIT 1.0001

/* The least smear scale that surely goes into a y fraction fewer times than an int holds. */
#define SMALLEST_SMEAR 0x1p-30

/*
 * What an octave's value stays within. It is a weighted mean of eight dot products, each at most
 * the sum of the two largest distances to its corner along an axis. Over the unit cell that mean
 * is at most 1.0364, and at most 1.5353 when the y fraction the corners see snaps down to
 * anything between 0 and the one the weights see. What is left covers the float roundings.
 */
#define PLAIN_BOUND 1.06
#define SMEARED_BOUND 1.54

/* Past this, a sum of octaves or the difference of two such sums can overflow a float. */
#define LARGEST_BOUND 0x1p126

static inline double wrap(double v) {
    const double half = 16777216.0 - 0x1p-29;
    if (v >= -half && v < half) return v;
    return v - floor(v / 33554432.0 + 0.5) * 33554432.0;
}

/*
 * worldgen's floor(), `Math.floor(value) | 0`: the integer below, wrapped modulo 2^32, and 0 for NaN
 * and the infinities. A plain C cast is undefined outside the int range, so the far side of that
 * range goes through fmod.
 */
static inline int32_t floor_int(double v) {
    if (v > -2147483648.0 && v < 2147483648.0) {
        const int32_t truncated = (int32_t)v;
        return truncated - (v < truncated);
    }
    if (!isfinite(v)) return 0;
    double wrapped = fmod(floor(v), 4294967296.0);
    if (wrapped < 0) wrapped += 4294967296.0;
    return (int32_t)(uint32_t)wrapped;
}

static inline Float4 splat(float v) { return (Float4){v, v, v, v}; }

static inline Float4 lerp4(Float4 a, Float4 from, Float4 to) { return from + a * (to - from); }

/* The dot products of the four gradients that a, b, c and d pick with the vectors to their corners. */
static inline Float4 dots(const uint8_t *p, uint32_t a, uint32_t b, uint32_t c, uint32_t d, Float4 x, Float4 y, Float4 z) {
    const Float4 ga = GRADIENTS[p[a & 0xff] & 15], gb = GRADIENTS[p[b & 0xff] & 15];
    const Float4 gc = GRADIENTS[p[c & 0xff] & 15], gd = GRADIENTS[p[d & 0xff] & 15];
    const Float4 ab_xy = __builtin_shufflevector(ga, gb, 0, 4, 1, 5), cd_xy = __builtin_shufflevector(gc, gd, 0, 4, 1, 5);
    const Float4 ab_z = __builtin_shufflevector(ga, gb, 2, 6, 3, 7), cd_z = __builtin_shufflevector(gc, gd, 2, 6, 3, 7);
    const Float4 gx = __builtin_shufflevector(ab_xy, cd_xy, 0, 1, 4, 5);
    const Float4 gy = __builtin_shufflevector(ab_xy, cd_xy, 2, 3, 6, 7);
    const Float4 gz = __builtin_shufflevector(ab_z, cd_z, 0, 1, 4, 5);
    return gx * x + gy * y + gz * z;
}

static inline float sample(const Layer *l, double x, double y, double z) {
    const double wx = wrap(x) + l->ox, wy = wrap(y) + l->oy, wz = wrap(z) + l->oz;
    const int32_t fx = floor_int(wx), fy = floor_int(wy), fz = floor_int(wz);
    const double relative_y = wy - fy;
    const float rx = (float)(wx - fx), rz = (float)(wz - fz);
    /* The interpolation weight always reads the true y fraction. */
    const float weight_y = (float)relative_y;
    /*
     * Smeared noise snaps the y fraction the lattice reads down to a multiple of the smear scale,
     * measured from the sample's own y when that is the smaller of the two.
     */
    float ry = weight_y;
    if (l->smear > 0) {
        const double limit = y >= 0 && y < relative_y ? y : relative_y;
        const double fudge = floor_int(limit / l->smear + SHIFT_UP_EPSILON) * l->smear;
        ry = (float)(relative_y - fudge);
    }
    const uint8_t *p = l->perm;
    /* Unsigned, so a sum past the int range wraps as JavaScript's & does instead of overflowing. */
    const uint32_t ux = (uint32_t)fx, uy = (uint32_t)fy, uz = (uint32_t)fz;
    const uint32_t x0 = p[ux & 0xff] + uy, x1 = p[(ux + 1) & 0xff] + uy;
    const uint32_t xy00 = p[x0 & 0xff] + uz, xy01 = p[(x0 + 1) & 0xff] + uz;
    const uint32_t xy10 = p[x1 & 0xff] + uz, xy11 = p[(x1 + 1) & 0xff] + uz;
    /* The corners at y0 z0, y1 z0, y0 z1 and y1 z1, first those at x0 and then those at x1. */
    const Float4 ys = {ry, ry - 1, ry, ry - 1}, zs = {rz, rz, rz - 1, rz - 1};
    const Float4 near = dots(p, xy00, xy01, xy00 + 1, xy01 + 1, splat(rx), ys, zs);
    const Float4 far = dots(p, xy10, xy11, xy10 + 1, xy11 + 1, splat(rx - 1), ys, zs);
    /* The smoothstep of each axis. */
    const Float4 t = {rx, weight_y, rz, 0};
    const Float4 a = (t * t * t) * (t * (t * splat(6) - splat(15)) + splat(10));
    const Float4 along_x = lerp4(splat(a[0]), near, far);
    const Float4 y0 = __builtin_shufflevector(along_x, along_x, 0, 2, 0, 2);
    const Float4 y1 = __builtin_shufflevector(along_x, along_x, 1, 3, 1, 3);
    const Float4 along_y = lerp4(splat(a[1]), y0, y1);
    return along_y[0] + a[2] * (along_y[1] - along_y[0]);
}

int32_t jwg_abi_version(void) { return JWG_ABI_VERSION; }

double jwg_stack_create(const uint8_t *perms, const double *params, int32_t count) {
    if (count < 0) return 0;
    Stack *s = malloc(sizeof(Stack) + sizeof(Layer) * (size_t)count);
    if (s == NULL) return 0;
    if ((double)(uintptr_t)s >= HANDLE_LIMIT) {
        free(s);
        return 0;
    }
    s->count = count;
    s->bound = 0;
    for (int32_t i = 0; i < count; i++) {
        const double *layer = params + (size_t)i * JWG_LAYER_PARAMS;
        Layer *l = &s->layers[i];
        memcpy(l->perm, perms + (size_t)i * 256, 256);
        l->ox = layer[0];
        l->oy = layer[1];
        l->oz = layer[2];
        l->freq = layer[3];
        l->amp = (float)layer[4];
        l->smear = layer[5] > 0 && (layer[5] <= SMEAR_LIMIT || isinf(layer[5])) ? layer[5] : 0;
        s->bound += fabs((double)l->amp) * (l->smear > 0 ? SMEARED_BOUND : PLAIN_BOUND);
        /*
         * Nothing bounds a layer that is not finite, which can give NaN at any coordinate, or one
         * whose snapped distance can wrap around and leave the y fraction's own cell.
         */
        if (!isfinite(l->ox + l->oy + l->oz + l->freq + l->amp + l->smear)) s->bound = INFINITY;
        if (l->smear > 0 && l->smear < SMALLEST_SMEAR) s->bound = INFINITY;
    }
    if (s->bound > LARGEST_BOUND) s->bound = INFINITY;
    return (double)(uintptr_t)s;
}

void jwg_stack_destroy(double handle) {
    if (handle != 0) free((void *)(uintptr_t)handle);
}

double stack_value(const Stack *s, double x, double y, double z) {
    float value = 0;
    for (int32_t i = 0; i < s->count; i++) {
        const Layer *l = &s->layers[i];
        value += l->amp * sample(l, x * l->freq, y * l->freq, z * l->freq);
    }
    return value;
}

double stack_bound(const Stack *s) { return s->bound; }

double jwg_stack_get3(double handle, double x, double y, double z) { return stack_value(stack_of(handle), x, y, z); }

void jwg_stack_fill(double handle, const double *xyz, double *out, int32_t count) {
    const Stack *s = stack_of(handle);
    for (int32_t i = 0; i < count; i++) out[i] = stack_value(s, xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]);
}
