---
'@jsprismarine/worldgen': patch
'@jsprismarine/features': patch
'@jsprismarine/errors': patch
---

`XoroshiroRandomSource` holds its state and output as signed 32-bit integers, and `WorldgenRandom` draws from it directly, so a decoration draw runs in integer registers and a reseed allocates no source. Every draw keeps Java's value. `XoroshiroRandomSource` gains `setSeed`, which restarts a source from a seed, and `nextHigh`, which returns the high 32 bits of the next output. The features errors `UnsupportedRandomSource` and `RandomStateAlgorithmMismatch`, which nothing could reach, are removed.
