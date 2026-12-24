/*
 * java.util.Random's 48-bit generator as packages/worldgen/src/random/LegacyRandomSource.ts runs it.
 */
#ifndef JSP_LEGACY_RANDOM_H
#define JSP_LEGACY_RANDOM_H

#include <stdint.h>

#define LEGACY_MULTIPLIER 0x5DEECE66Dull
#define LEGACY_MASK ((1ull << 48) - 1)

typedef struct {
    uint64_t state;
} LegacyRandom;

/* The generator of a seed, of which Java keeps the low 48 bits. */
static inline LegacyRandom legacy_random(uint64_t seed) {
    return (LegacyRandom){(seed ^ LEGACY_MULTIPLIER) & LEGACY_MASK};
}

/* Java's next(bits): the top bits of the next state. */
static inline uint32_t legacy_next(LegacyRandom *r, int bits) {
    r->state = (r->state * LEGACY_MULTIPLIER + 0xBull) & LEGACY_MASK;
    return (uint32_t)(r->state >> (48 - bits));
}

/* Java's nextInt(bound): the draws above the last whole multiple of the bound are drawn again. */
static inline int32_t legacy_next_int(LegacyRandom *r, int32_t bound) {
    uint32_t sample = legacy_next(r, 31);
    if ((bound & (bound - 1)) == 0) return (int32_t)(((uint64_t)bound * sample) >> 31);
    uint32_t value = sample % (uint32_t)bound;
    while (sample - value + (uint32_t)(bound - 1) > INT32_MAX) {
        sample = legacy_next(r, 31);
        value = sample % (uint32_t)bound;
    }
    return (int32_t)value;
}

/* Java's nextLong: two signed 32-bit draws, the second added to the first shifted up. */
static inline uint64_t legacy_next_long(LegacyRandom *r) {
    const uint64_t upper = legacy_next(r, 32);
    return (upper << 32) + (uint64_t)(int64_t)(int32_t)legacy_next(r, 32);
}

/* Java's nextFloat: 24 bits times 2^-24, which a float holds exactly. */
static inline double legacy_next_float(LegacyRandom *r) { return legacy_next(r, 24) * 5.9604644775390625e-8; }

#endif
