---
'@jsprismarine/errors': patch
'@jsprismarine/prismarine': patch
---

A chunk's own feature writes and its neighbors' patches are laid over its terrain straight from the packed writes, with one byte of marks per block for what an earlier patch wrote and what a write leaves alone. The merge starts from a copy of the terrain tile's buffers, and a worker that merges no longer files the tile's biomes, which a merge never reads. Merged chunks are unchanged.

`GenerationRegion.copyCenterFrom` is now `GenerationRegion.copy`, which returns the copy, and `mergeFeatureWrites` takes the terrain tile and returns the merged region. `RegionHeightMismatch` left the generation errors with the code that threw it.
