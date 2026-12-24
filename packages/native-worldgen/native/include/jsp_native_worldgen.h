/*
 * The C interface of @jsprismarine/native-worldgen: terrain generation's hot loops, in the same
 * float rounding as @jsprismarine/worldgen's TypeScript.
 *
 * Every argument the per-sample calls take is a double, the shape node:ffi called fastest when
 * this was measured (docs/research/spikes/native-noise). A noise stack's handle is therefore the
 * stack's address as a double: user-space addresses on every published platform fit in the 53
 * bits a double holds exactly.
 */
#ifndef JSP_NATIVE_WORLDGEN_H
#define JSP_NATIVE_WORLDGEN_H

#include <stdint.h>

#if defined(_WIN32)
#define JWG_EXPORT __declspec(dllexport)
#else
#define JWG_EXPORT __attribute__((visibility("default")))
/* The 32-bit words of one density program record: the operation, then up to five operands. */
#define JWG_PROGRAM_WORDS 6

/*
 * Registers a density program: nodeCount records of JWG_PROGRAM_WORDS words in nodes, with the
 * constants, the link lists and the noise stack handles they name, and cacheSlots memo slots.
 * Node 0 is the root. Returns the program's handle, or 0 when a record names something out of
 * range or memory runs out. The operations are PointOp in src/densityProgram.ts.
 */
JWG_EXPORT double jwg_program_create(
    const int32_t *nodes,
    int32_t nodeCount,
    const double *constants,
    int32_t constantCount,
    const int32_t *links,
    int32_t linkCount,
    const double *stacks,
    int32_t stackCount,
    int32_t cacheSlots
);

/* Frees a program. A handle of 0 is ignored. */
JWG_EXPORT void jwg_program_destroy(double handle);

/*
 * The program's value at one position, as the density closures compute it. A program is not
 * reentrant: its caches belong to the thread that calls it.
 */
JWG_EXPORT double jwg_program_eval(double handle, double x, double y, double z);

/*
 * Registers a climate search tree as packages/worldgen/src/biome/Climate.ts flattens it: per node,
 * seven min/max bound pairs, its child range, its leaf value index (-1 for a subtree) and its
 * first leaf rank; then the child list. exclusiveMaximum is nonzero for Java 26.4's arithmetic,
 * which measures a target above a range from max - 1. Returns the tree's handle, or 0 when a node
 * names a child that does not exist or memory runs out.
 */
JWG_EXPORT double jwg_climate_create(
    const double *bounds,
    const uint32_t *childStarts,
    const uint32_t *childCounts,
    const int32_t *valueIndices,
    const uint32_t *firstLeafRanks,
    int32_t nodeCount,
    const uint32_t *children,
    int32_t childTotal,
    int32_t maxDepth,
    int32_t exclusiveMaximum
);

/* Frees a climate tree. A handle of 0 is ignored. */
JWG_EXPORT void jwg_climate_destroy(double handle);

/*
 * The leaf nearest the quantized target, starting from the candidate leaf the previous search
 * returned (-1 for none), as closestLeaf in Climate.ts finds it. Returns -1 when the tree yields
 * no leaf. A tree is not reentrant: its search stack belongs to the thread that calls it.
 */
JWG_EXPORT double jwg_climate_find(
    double handle,
    double candidate,
    double temperature,
    double humidity,
    double continentalness,
    double erosion,
    double depth,
    double weirdness
);

#endif

/* The interface version; the binding refuses a library that answers another. */
#define JWG_ABI_VERSION 4

/*
 * The number of doubles per layer in jwg_stack_create's params: x, y and z offsets, frequency,
 * amplitude, and the smear scale (0 for plain Perlin noise).
 */
#define JWG_LAYER_PARAMS 6

JWG_EXPORT int32_t jwg_abi_version(void);

/*
 * Registers an octave stack: count layers, each a 256-byte permutation table in perms and
 * JWG_LAYER_PARAMS doubles in params. Returns the stack's handle, or 0 when it cannot be made.
 */
JWG_EXPORT double jwg_stack_create(const uint8_t *perms, const double *params, int32_t count);

/* Frees a stack. A handle of 0 is ignored. */
JWG_EXPORT void jwg_stack_destroy(double handle);

/* The stack's value at one position, as NoiseStack.get3 computes it. */
JWG_EXPORT double jwg_stack_get3(double handle, double x, double y, double z);

/* Fills out[i] with the stack's value at xyz[3i], xyz[3i + 1], xyz[3i + 2], for count positions. */
JWG_EXPORT void jwg_stack_fill(double handle, const double *xyz, double *out, int32_t count);

/* The 32-bit words of one density program record: the operation, then up to five operands. */
#define JWG_PROGRAM_WORDS 6

/*
 * Registers a density program: nodeCount records of JWG_PROGRAM_WORDS words in nodes, with the
 * constants, the link lists and the noise stack handles they name, and cacheSlots memo slots.
 * Node 0 is the root. Returns the program's handle, or 0 when a record names something out of
 * range or memory runs out. The operations are PointOp in src/densityProgram.ts.
 */
JWG_EXPORT double jwg_program_create(
    const int32_t *nodes,
    int32_t nodeCount,
    const double *constants,
    int32_t constantCount,
    const int32_t *links,
    int32_t linkCount,
    const double *stacks,
    int32_t stackCount,
    int32_t cacheSlots
);

/* Frees a program. A handle of 0 is ignored. */
JWG_EXPORT void jwg_program_destroy(double handle);

/*
 * The program's value at one position, as the density closures compute it. A program is not
 * reentrant: its caches belong to the thread that calls it.
 */
JWG_EXPORT double jwg_program_eval(double handle, double x, double y, double z);

/*
 * Registers a climate search tree as packages/worldgen/src/biome/Climate.ts flattens it: per node,
 * seven min/max bound pairs, its child range, its leaf value index (-1 for a subtree) and its
 * first leaf rank; then the child list. exclusiveMaximum is nonzero for Java 26.4's arithmetic,
 * which measures a target above a range from max - 1. Returns the tree's handle, or 0 when a node
 * names a child that does not exist or memory runs out.
 */
JWG_EXPORT double jwg_climate_create(
    const double *bounds,
    const uint32_t *childStarts,
    const uint32_t *childCounts,
    const int32_t *valueIndices,
    const uint32_t *firstLeafRanks,
    int32_t nodeCount,
    const uint32_t *children,
    int32_t childTotal,
    int32_t maxDepth,
    int32_t exclusiveMaximum
);

/* Frees a climate tree. A handle of 0 is ignored. */
JWG_EXPORT void jwg_climate_destroy(double handle);

/*
 * The leaf nearest the quantized target, starting from the candidate leaf the previous search
 * returned (-1 for none), as closestLeaf in Climate.ts finds it. Returns -1 when the tree yields
 * no leaf. A tree is not reentrant: its search stack belongs to the thread that calls it.
 */
JWG_EXPORT double jwg_climate_find(
    double handle,
    double candidate,
    double temperature,
    double humidity,
    double continentalness,
    double erosion,
    double depth,
    double weirdness
);

/*
 * The three jitter offsets of one biome lattice point, as Java's BiomeManager derives them from the
 * zoom seed (given as its unsigned high and low 32 bits) and the point's coordinates. Each offset
 * is bits 24 to 33 of one step of Java's linear congruential generator; the result packs the x, y
 * and z offsets' bits as x | y << 10 | z << 20.
 */
JWG_EXPORT double jwg_biome_jitter(double seed_hi, double seed_lo, double x, double y, double z);

/* The 32-bit words of one cell program record: the operation, then up to five operands. */
#define JWG_CELL_WORDS 6

/*
 * Registers a cell program: node_count records of JWG_CELL_WORDS words as
 * @jsprismarine/worldgen's CellProgram lays them out, root first, the constants they name, and
 * how many interpolated cells they read. Returns its handle, or 0 when a record names something
 * out of range, a record runs a TypeScript fallback, the cell holds more than 4096 values, or
 * memory runs out.
 */
JWG_EXPORT double jwg_cell_create(
    const int32_t *nodes,
    int32_t node_count,
    const double *constants,
    int32_t constant_count,
    int32_t cell_count,
    int32_t xz,
    int32_t y
);

/* Frees a cell program. A handle of 0 is ignored. */
JWG_EXPORT void jwg_cell_destroy(double handle);

/*
 * Fills out with the tree's value at every block of one cell, x-major, then z, then y. corners
 * holds eight corner values per interpolated cell, in CellProgram's corner order. Hook records
 * take their neutral constant, so call this only for a context with no hook set.
 */
JWG_EXPORT void jwg_cell_fill(double handle, const double *corners, double *out);

/* The codes a terrain's blocks go by, and the bit the aquifer sets on one that wants a fluid tick. */
#define JWG_FLUID_AIR 0
#define JWG_FLUID_WATER 1
#define JWG_FLUID_LAVA 2
/* The dimension's default fluid when it is neither water, lava nor air. */
#define JWG_FLUID_OTHER 3
/* No fluid: the position keeps the dimension's default block. */
#define JWG_FLUID_NONE 4
#define JWG_FLUID_SCHEDULE 0x80

/* The density programs an aquifer reads: barrier, floodedness, spread, lava, exclusion, surface level. */
#define JWG_AQUIFER_PROGRAMS 6

/*
 * Registers the terrain of one dimension. cells is the cell program of its final density, whose
 * cells have to divide a chunk and the dimension's height evenly, and inputs the point program of
 * each interpolated cell's input. aquifer holds JWG_AQUIFER_PROGRAMS point programs, or 0 first in
 * a dimension without an aquifer, and seed the aquifer's Xoroshiro positional factory, its low
 * half then its high half, each as unsigned high and low 32 bits. settings holds the lowest y, the
 * height, the sea level, and the default fluid and the default block as JWG_FLUID_ codes: the
 * fluid not NONE, and the block NONE unless it is one of the others. The programs have to outlive
 * the terrain. Returns its handle, or 0.
 */
JWG_EXPORT double jwg_terrain_create(
    double cells,
    const double *inputs,
    const double *aquifer,
    const double *seed,
    const int32_t *settings
);

/* Frees a terrain. A handle of 0 is ignored. */
JWG_EXPORT void jwg_terrain_destroy(double handle);

/*
 * The words of jwg_terrain_fill's report: how many cells had their density filled in, how many
 * their corners showed to be all solid and all open, and the codes of the blocks it wrote, in the
 * order they came up. An open cell counts among the filled ones too where the aquifer asked for
 * its density.
 */
#define JWG_TERRAIN_REPORT_WORDS 9
#define JWG_TERRAIN_REPORT_CODE_COUNT 3
#define JWG_TERRAIN_REPORT_CODES 4

/*
 * Fills one chunk's terrain. frame holds the chunk's lowest block x and z, the lowest y and the
 * height of the columns to write, and the lowest y and the row count of beard, which holds what
 * the beardifier gives each block of the chunk's columns between those rows, x-major, then z, then
 * y; it gives 0 elsewhere. Writes 256 columns of blocks in the same layout, each block the place of
 * its code among the report's plus one, or 0 for air; the highest y of each column that is not
 * air, or one below the lowest; and the indexes of the blocks that want a fluid tick, in the order
 * the cell walk comes to them. Returns how many of those there are. Hooks other than the
 * beardifier answer their neutral constants, so call this only for a context that sets none.
 */
JWG_EXPORT int32_t jwg_terrain_fill(
    double handle,
    const int32_t *frame,
    const float *beard,
    uint16_t *blocks,
    int32_t *tops,
    int32_t *ticks,
    int32_t *report
);

/* What jwg_surface_chunk writes for a block: a state index, or one of these. */
#define JWG_SURFACE_UNCHANGED -1
/* The block reached a condition the C does not answer; the TypeScript runs it. */
#define JWG_SURFACE_FALLBACK -2

/* An ore vein cell verdict: the vein's density cannot be positive anywhere in the cell. */
#define JWG_SURFACE_BARREN 1

/* Condition records: JWG_SURFACE_CONDITION_DOUBLES doubles, the type first. */
#define JWG_SURFACE_CONDITION_DOUBLES 8
/* The record's last double: nonzero for a condition that reads the column alone. */
#define JWG_SURFACE_CONDITION_PER_COLUMN 7
/* [type, biome set offset] */
#define JWG_SURFACE_BIOME 0
/* [type, stack handle, min, max, is 3d] */
#define JWG_SURFACE_NOISE 1
/* [type, true at and below y, false at and above y, random lanes (4)] */
#define JWG_SURFACE_VERTICAL_GRADIENT 2
/* [type, anchor y, surface depth multiplier, add stone depth] */
#define JWG_SURFACE_Y_ABOVE 3
/* [type, offset, surface depth multiplier, add stone depth] */
#define JWG_SURFACE_WATER 4
#define JWG_SURFACE_STEEP 6
#define JWG_SURFACE_HOLE 7
#define JWG_SURFACE_ABOVE_PRELIMINARY_SURFACE 8
/* [type, offset, add surface depth, secondary depth range, ceiling] */
#define JWG_SURFACE_STONE_DEPTH 9
/* Any other type, such as temperature, hands the block back. */
#define JWG_SURFACE_UNANSWERED 10
/* [type, true at and below y, false at and above y, legacy random seed's high and low 32 bits] */
#define JWG_SURFACE_VERTICAL_GRADIENT_LEGACY 11

/* Vein records: density, richness and gap program handles, raw ore chance, the ore, raw ore and
   filler state indices, the random lanes (4), and whether the chunk call carries cell verdicts. */
#define JWG_SURFACE_VEIN_DOUBLES 12

/* Column records: starting height, surface depth, the x and z gradients, the lowest surface level
   and the secondary surface noise. */
#define JWG_SURFACE_COLUMN_FIELDS 6
#define JWG_SURFACE_COLUMN_STARTING_HEIGHT 0
#define JWG_SURFACE_COLUMN_DEPTH 1
#define JWG_SURFACE_COLUMN_GRADIENT_X 2
#define JWG_SURFACE_COLUMN_GRADIENT_Z 3
#define JWG_SURFACE_COLUMN_MIN_SURFACE_LEVEL 4
#define JWG_SURFACE_COLUMN_SECONDARY 5

/* The fields of jwg_surface_chunk's frame. */
#define JWG_SURFACE_FRAME_FIELDS 18

/*
 * Registers a material rule program for the surface pass: ops in MaterialRuleProgram's three-word
 * layout, condition and vein records as above, biome_set_words words of membership bitsets of
 * biome_words words each, state_count block states, the jitter seed's high and low halves, and
 * floor_is_opening: nonzero when a stone_depth ceiling counts the world's floor as an opening, as
 * 26.3 does, and 0 for 26.4, which stops at the lowest block. Returns its handle, or 0 when an op or record names something that does not exist.
 */
JWG_EXPORT double jwg_surface_create(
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
    int32_t floor_is_opening
);

/* Frees a surface program. A handle of 0 is ignored. */
JWG_EXPORT void jwg_surface_destroy(double handle);

/*
 * Runs the surface pass over one chunk. frame holds the chunk x and z, min y and height, the biome
 * window (lowest quart x, y, z, then its sizes), and the vein cell window (lowest cell x, y, z, its
 * sizes, then the cell's size across x and z and up y). columns holds 256 column records, x-major;
 * blocks one category a block (0 air, 1 water or lava, 2 anything else), column by column from
 * min y up; biomes the window's biome ids, x-major, then z, then y; verdicts each vein's cells in
 * the same order. Writes each block's result to out in the blocks' layout, and for each fallback
 * block its index, stone depth above and below, and water height (INT32_MIN for none) to
 * fallbacks. Returns how many fallbacks it wrote.
 */
JWG_EXPORT int32_t jwg_surface_chunk(
    double handle,
    const int32_t *frame,
    const double *columns,
    const uint8_t *blocks,
    const int32_t *biomes,
    const uint8_t *verdicts,
    int32_t *out,
    int32_t *fallbacks
);

#endif
