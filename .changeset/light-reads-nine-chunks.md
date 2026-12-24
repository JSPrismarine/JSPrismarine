---
'@jsprismarine/lighting': patch
'@jsprismarine/prismarine': patch
---

`LightEngine.hasChunksAround` tells in one call whether the engine holds a chunk and the eight around it. A light read asks it first, and looks the nine chunks up one by one only when one of them is missing.
