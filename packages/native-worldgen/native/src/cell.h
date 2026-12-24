/* A cell program as the terrain kernel runs it: what its value can be over a cell, then the values. */
#ifndef JWG_CELL_H
#define JWG_CELL_H

#include <stdint.h>

#include "range.h"

/* Where a program reads what changes from one cell to the next. */
typedef struct CellInputs CellInputs;
struct CellInputs {
    /* The eight corner values of an interpolated cell, in CellProgram's order. */
    const double *(*corners)(CellInputs *inputs, int32_t cell);
    /* A range that holds those eight values. */
    Range (*corner_range)(CellInputs *inputs, int32_t cell);
    /* What the beardifier gives each block, in the buffers' layout, or NULL for 0 everywhere. */
    const double *beard;
    Range beard_range;
};

typedef struct {
    /* The cell's side across x and z, its height, and how many blocks it holds. */
    int32_t xz, y, size;
    /* How many interpolated cells the records read. */
    int32_t cell_count;
    int32_t node_count, constant_count;
    int32_t *nodes;
    double *constants;
    double *buffers;
    int32_t *filled_in;
    int32_t fill_number;
    double *alpha_xz;
    double inverse_y;
    /* 26.4's `upscale` weights, Upscaler.Coefficients.computeTable's (float) i / size and 1 - it. */
    double *upscale_alpha_xz, *upscale_rest_xz;
    /* The inputs of the fill in progress. */
    CellInputs *inputs;
} CellProgram;

/* The program a handle names, or NULL for a handle of 0. */
static inline CellProgram *cell_program_of(double handle) { return (CellProgram *)(uintptr_t)handle; }

/* A range that holds the tree's value at every block of the cell, from its corners' ranges alone. */
Range cell_range(const CellProgram *p, CellInputs *inputs);

/* The tree's value at every block of the cell, x-major, then z, then y; overwritten by the next fill. */
const double *cell_values(CellProgram *p, CellInputs *inputs);

#endif
