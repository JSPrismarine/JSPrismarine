---
'@jsprismarine/lighting': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

A chunk the noise generator builds in its worker pool now arrives with its first light, computed in the worker from the same table of block light properties the world reads. The world adopts it as the chunk loads and floods only the light that crosses the chunk's border, instead of scanning every block and flooding every source on the main thread. The light levels are the same either way.

The lighting package adds `LightEngine.exportChunk` and `LightEngine.adoptChunk`, and `@jsprismarine/lighting/firstLight` with `firstLightOf`, which lights one chunk with no neighbors. Generators can implement `useLightProperties` to receive a world's light properties.
