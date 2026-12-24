/* A dimension's fluids as the terrain kernel reads them: the global ones, and the aquifer's a block at a time. */
#ifndef JWG_AQUIFER_H
#define JWG_AQUIFER_H

#include <stdint.h>

#include "jsp_native_worldgen.h"

/* FluidPicker.ts's FluidStatus: a fluid below a level, and air from there up. */
typedef struct {
    int32_t level;
    uint8_t type;
} FluidStatus;

static inline uint8_t status_at(FluidStatus status, int32_t y) { return y < status.level ? status.type : JWG_FLUID_AIR; }

/* FluidPicker.ts's LAVA_LEVEL. */
#define LAVA_LEVEL -54

/* FluidPicker.ts's createGlobalFluidPicker: the sea, or lava below a threshold. */
typedef struct {
    FluidStatus sea, lava;
    int32_t threshold;
} GlobalFluid;

static inline FluidStatus global_status(GlobalFluid global, int32_t y) { return y < global.threshold ? global.lava : global.sea; }

typedef struct Aquifer Aquifer;

/*
 * The aquifer of a whole dimension, from the JWG_AQUIFER_PROGRAMS program handles and the seed
 * lanes jwg_terrain_create takes, or NULL when memory runs out.
 */
Aquifer *aquifer_create(const double *programs, const double *seed, GlobalFluid global);

void aquifer_free(Aquifer *a);

/*
 * Readies the aquifer for the chunk whose lowest block is min_x, min_z, and returns the highest y
 * it samples there: an open block above that holds the global fluid, and asks for no tick.
 */
int32_t aquifer_enter(Aquifer *a, int32_t min_x, int32_t min_z);

/* aquifer_place's answer where the block's density has a say. */
#define AQUIFER_ASKS_DENSITY 0xff

/*
 * What an open block of that chunk holds: a JWG_FLUID_ code, with JWG_FLUID_SCHEDULE set where it
 * wants a fluid tick, or AQUIFER_ASKS_DENSITY where the pressure between two cells may close it.
 */
uint8_t aquifer_place(Aquifer *a, int32_t x, int32_t y, int32_t z);

/*
 * What fills the block aquifer_place last asked the density of: a code as above, or
 * JWG_FLUID_NONE where the pressure closes the block.
 */
uint8_t aquifer_press(Aquifer *a, double density);

#endif
