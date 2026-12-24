/* A density program as the other kernels run it, by pointer instead of by the exported handle. */
#ifndef JWG_DENSITY_H
#define JWG_DENSITY_H

#include <stdint.h>

#include "range.h"

typedef struct Program Program;

/* The program a handle names, or NULL for a handle of 0. */
static inline Program *program_of(double handle) { return (Program *)(uintptr_t)handle; }

/* The program's value at one position: jwg_program_eval for callers inside the library. */
double program_value(Program *p, double x, double y, double z);

/* A range that holds that value, for the price of the program's column caches and no other noise. */
Range program_range(Program *p, double x, double y, double z);

#endif
