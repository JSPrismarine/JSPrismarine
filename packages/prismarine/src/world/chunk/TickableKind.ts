/** The kinds of block entity a world ticks one by one, each as the bit `Chunk.tickableKinds` sets for it. */
export const TickableKind = { Furnace: 1, BrewingStand: 2, MobSpawner: 4, Hopper: 8 } as const;

/** One of {@link TickableKind}. */
export type TickableKind = (typeof TickableKind)[keyof typeof TickableKind];
