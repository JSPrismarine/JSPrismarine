/* An octave stack as the other kernels read it, by pointer instead of by the exported handle. */
#ifndef JWG_NOISE_H
#define JWG_NOISE_H

#include <stdint.h>

typedef struct Stack Stack;

/* The stack a handle names, or NULL for a handle of 0. */
static inline const Stack *stack_of(double handle) { return (const Stack *)(uintptr_t)handle; }

/* The stack's value at one position: jwg_stack_get3 for callers inside the library. */
double stack_value(const Stack *s, double x, double y, double z);

/* A limit no value of the stack is further from zero than, or infinity when it has none. */
double stack_bound(const Stack *s);

#endif
