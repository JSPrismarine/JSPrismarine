---
'@jsprismarine/prismarine': patch
'@jsprismarine/worldgen': patch
---

`/debug generation` prints the generation tasks the default world ran since the server started, by status, and how many of them ran without the native worldgen library, as one line of JSON. The server benchmark reads it to check that terrain generation ran in C. `@jsprismarine/worldgen/noise/nativeNoise` is now exported, so a pipeline can ask whether the library loaded.
