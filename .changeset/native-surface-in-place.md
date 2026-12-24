---
'@jsprismarine/native-worldgen': patch
'@jsprismarine/worldgen': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

The native surface pass writes a chunk's blocks in the chunk's own storage and runs the material rule once for each span of blocks it answers alike, which is one run for every five blocks over a recorded play session. A chunk lends its storage through `SurfaceChunk.blocks`; one without it gets its surface from the TypeScript. `NativeSurface.chunk` and `NativeSurfaceLayout` changed with it, so the library's interface version is 4. `NativeWorldgenErrors.BufferTooSmall` refuses a chunk that lends fewer slots than it has blocks, and a `walkTunnel` call with only part of the sine table. Every block, block palette and fluid tick is unchanged.
