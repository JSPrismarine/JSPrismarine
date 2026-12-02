---
'@jsprismarine/worldgen': patch
'@jsprismarine/prismarine': patch
---

Terrain near a structure generates for less CPU and comes out the same. A chunk that a structure's terrain adaptation reaches used to sample every cell through the TypeScript beardifier path, with no native fill and no skipping of cells proven to be air. Now only the cells within some piece's reach do: the rest get exactly 0 from the beardifier, so they are walked as if the chunk had none. `SampleContext.beardifierReaches` tells the walk which columns a beardifier can reach. The beardifier's inverse square root also no longer allocates a BigInt on every sample.
