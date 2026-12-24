---
'@jsprismarine/native-worldgen': patch
'@jsprismarine/worldgen': patch
---

The native density programs sample fewer noise octaves for the same terrain. They bound what a `range_choice` or a `clamp` reads before sampling `old_blended_noise` for it, sample only one of that noise's two limits where its selector picks one alone, and keep a chunk's corner columns from evicting each other. Over 36 overworld terrain tiles that is 57,289 octaves a tile, where it was 96,469. Each octave takes fewer instructions too, since its eight corners go through vector arithmetic four at a time. Building the library from source now needs Clang or GCC 12 or later. The TypeScript `old_blended_noise` skips the limit it does not need as well.
