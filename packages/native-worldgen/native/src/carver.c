/*
 * One tunnel of a cave as packages/worldgen/src/carver/tunnel.ts walks it, step by step: Java's
 * CaveWorldCarver.createTunnel without the target chunk.
 */
#include <math.h>
#include <stdint.h>

#include "js_math.h"
#include "jsp_native_worldgen.h"
#include "legacy_random.h"

#define PI 3.14159265358979323846
/* The entries of Java's sine table to a radian, and to a quarter turn. */
#define STEPS_PER_RADIAN 10430.378350470453
#define QUARTER_TURN 16384

typedef struct {
    const float *sines;
    int rounds;
    double horizontal_multiplier, vertical_multiplier;
    int32_t distance;
    double *ellipsoids, *tunnels;
    int32_t ellipsoid_count, tunnel_count;
} Walk;

/* packages/math/src/javaMth.ts's lookups. The angles here stay far inside what an int64_t holds. */
static double table_at(const Walk *w, double steps) { return w->sines[(int64_t)steps & (JWG_SINE_STEPS - 1)]; }

static double sine(const Walk *w, double radians) {
    if (!w->rounds) return table_at(w, radians * STEPS_PER_RADIAN);
    const double value = table_at(w, fabs(radians) * STEPS_PER_RADIAN + 0.5);
    return radians >= 0 ? value : -value;
}

static double cosine(const Walk *w, double radians) {
    if (!w->rounds) return table_at(w, radians * STEPS_PER_RADIAN + QUARTER_TURN);
    return table_at(w, fabs(radians) * STEPS_PER_RADIAN + QUARTER_TURN + 0.5);
}

/* How much a step bends the tunnel: a number between -scale and scale, more often a small one. */
static double bend(LegacyRandom *random, double scale) {
    const double first = legacy_next_float(random);
    const double second = legacy_next_float(random);
    const double third = legacy_next_float(random);
    return F(F(F(first - second) * third) * scale);
}

static void walk_tunnel(
    Walk *w,
    uint64_t seed,
    double x,
    double y,
    double z,
    double thickness,
    double horizontal_rotation,
    double vertical_rotation,
    int32_t first_step,
    double y_scale
) {
    double *tunnel = w->tunnels + w->tunnel_count++ * JWG_TUNNEL_FIELDS;
    const int32_t distance = w->distance;
    LegacyRandom random = legacy_random(seed);
    const int32_t split_step = legacy_next_int(&random, distance / 2) + distance / 4;
    const double leveling = legacy_next_int(&random, 6) == 0 ? F(0.92) : F(0.7);
    double pitch_change = 0, yaw_change = 0;

    tunnel[0] = thickness;
    for (int32_t step = first_step; step < distance; step++) {
        const double horizontal_radius = 1.5 + F(sine(w, F(F(F(PI) * step) / distance)) * thickness);
        const double vertical_radius = horizontal_radius * y_scale;
        const double level = cosine(w, vertical_rotation);
        x += F(cosine(w, horizontal_rotation) * level);
        y += sine(w, vertical_rotation);
        z += F(sine(w, horizontal_rotation) * level);
        vertical_rotation = F(vertical_rotation * leveling);
        vertical_rotation = F(vertical_rotation + F(pitch_change * F(0.1)));
        horizontal_rotation = F(horizontal_rotation + F(yaw_change * F(0.1)));
        pitch_change = F(pitch_change * F(0.9));
        yaw_change = F(yaw_change * F(0.75));
        pitch_change = F(pitch_change + bend(&random, 2));
        yaw_change = F(yaw_change + bend(&random, 4));

        /* A branch is at most 1 thick, so it never splits again. */
        if (step == split_step && thickness > 1) {
            tunnel[1] = w->ellipsoid_count;
            for (int side = -1; side <= 1; side += 2) {
                const uint64_t branch_seed = legacy_next_long(&random);
                const double branch_thickness = F(F(legacy_next_float(&random) * F(0.5)) + F(0.5));
                const double branch_rotation = F(horizontal_rotation + side * F(PI / 2));
                walk_tunnel(
                    w, branch_seed, x, y, z, branch_thickness, branch_rotation, F(vertical_rotation / 3), step, 1
                );
            }
            return;
        }

        if (legacy_next_int(&random, 4) == 0) continue;
        double *ellipsoid = w->ellipsoids + w->ellipsoid_count++ * JWG_ELLIPSOID_FIELDS;
        ellipsoid[0] = x;
        ellipsoid[1] = y;
        ellipsoid[2] = z;
        ellipsoid[3] = horizontal_radius * w->horizontal_multiplier;
        ellipsoid[4] = vertical_radius * w->vertical_multiplier;
        ellipsoid[5] = distance - step;
    }
    tunnel[1] = w->ellipsoid_count;
}

int32_t jwg_tunnel_walk(
    double seed,
    double x,
    double y,
    double z,
    double horizontal_multiplier,
    double vertical_multiplier,
    double thickness,
    double horizontal_rotation,
    double vertical_rotation,
    int32_t distance,
    double y_scale,
    const float *sines,
    int32_t rounds,
    double *ellipsoids,
    double *tunnels
) {
    if (distance < 2) return 0;
    Walk w = {
        .sines = sines,
        .rounds = rounds,
        .horizontal_multiplier = horizontal_multiplier,
        .vertical_multiplier = vertical_multiplier,
        .distance = distance,
        .ellipsoids = ellipsoids,
        .tunnels = tunnels
    };
    walk_tunnel(&w, (uint64_t)seed, x, y, z, thickness, horizontal_rotation, vertical_rotation, 0, y_scale);
    return w.tunnel_count;
}
