/*
 * Interval arithmetic over density nodes. An end goes through the float operation the value goes
 * through, and rounding keeps order, so the range holds every value that operation can give for
 * inputs inside the ranges it was made from.
 */
#ifndef JWG_RANGE_H
#define JWG_RANGE_H

#include <float.h>
#include <math.h>

#include "js_math.h"

/*
 * What a value can be: never a number above `hi`, and where `lo` is finite, a number and never
 * below `lo`. A value that can be NaN has a `lo` of -infinity.
 */
typedef struct {
    double lo, hi;
} Range;

static const Range UNBOUNDED = {-INFINITY, INFINITY};

/* The range between two ends as they came out, which may be infinite or NaN. */
static inline Range range_of(double lo, double hi) {
    if (!(hi <= DBL_MAX)) return UNBOUNDED;
    return (Range){lo >= -DBL_MAX ? lo : -INFINITY, hi};
}

static inline Range sum_range(Range a, Range b) { return range_of(F(a.lo + b.lo), F(a.hi + b.hi)); }

/* The range of a - b. */
static inline Range difference_range(Range a, Range b) {
    return isfinite(a.lo) && isfinite(b.lo) ? range_of(F(a.lo - b.hi), F(a.hi - b.lo)) : UNBOUNDED;
}

static inline Range product_range(Range a, Range b) {
    if (isfinite(a.lo) && isfinite(b.lo)) {
        const double c = F(a.lo * b.lo), d = F(a.lo * b.hi), e = F(a.hi * b.lo), f = F(a.hi * b.hi);
        return range_of(fmin(fmin(c, d), fmin(e, f)), fmax(fmax(c, d), fmax(e, f)));
    }
    /* A factor that is never negative keeps an upper end. */
    if (b.lo >= 0) return range_of(-INFINITY, fmax(F(a.hi * b.lo), F(a.hi * b.hi)));
    return UNBOUNDED;
}

static inline Range min_range(Range a, Range b) { return (Range){fmin(a.lo, b.lo), fmin(a.hi, b.hi)}; }

static inline Range max_range(Range a, Range b) {
    return range_of(isfinite(a.lo) && isfinite(b.lo) ? fmax(a.lo, b.lo) : -INFINITY, fmax(a.hi, b.hi));
}

/* The range of a value that is one of two. */
static inline Range either_range(Range a, Range b) { return (Range){fmin(a.lo, b.lo), fmax(a.hi, b.hi)}; }

static inline Range clamp_range(Range r, double min, double max) {
    if (!(min <= max)) return UNBOUNDED;
    return range_of(isfinite(r.lo) ? clampd(r.lo, min, max) : -INFINITY, clampd(r.hi, min, max));
}

static inline Range abs_range(Range r) {
    if (!isfinite(r.lo)) return UNBOUNDED;
    const double a = fabs(r.lo), b = fabs(r.hi);
    return (Range){r.lo <= 0 && r.hi >= 0 ? 0 : fmin(a, b), fmax(a, b)};
}

/* Whether each value the range allows lies in [min, max), or none does; NaN counts as outside. */
static inline int is_inside(Range r, double min, double max) { return isfinite(r.lo) && r.lo >= min && r.hi < max; }
static inline int is_outside(Range r, double min, double max) { return r.hi < min || r.lo >= max; }

#endif
