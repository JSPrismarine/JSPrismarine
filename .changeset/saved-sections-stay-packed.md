---
'@jsprismarine/prismarine': patch
---

A chunk read from disk keeps its sections packed as they were saved, and each block state in their palettes is parsed once. Saving a new chunk no longer looks through the world's entities, and a chunk's scheduled ticks are written straight to their record. `BlockStorage.fromOwnedIndices`, which took unpacked indices, is gone.
