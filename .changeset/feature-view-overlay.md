---
'@jsprismarine/errors': patch
'@jsprismarine/prismarine': patch
---

A chunk's structures and features are placed in a `FeatureView`, which reads the nine terrain tiles in place and numbers every distinct block once for all passes. Its writes go into typed arrays that become the pass's patches, where each write used to be an object in a map. `GenerationRegion` holds one chunk now: its feature world, write tracking and `radius` option are gone, `GenerationRegion.adopt` takes the block facts instead of an options object, and a patch's block writes are always `PackedBlockWrites`. `PrismarineGenerationErrors.MissingFeatureTile` and `PackedWriteOutsideChunk` are gone with the code that threw them.
