---
'@jsprismarine/prismarine': patch
---

The generation workers that write the persistent terrain cache count its bytes together. One of them lists the cache's directory when the first tile is written, and again after every quarter of the budget, which is also when it finds what another server on the same directory wrote. Each worker used to list it once for every 32 tiles it wrote. `TerrainProtoCacheOptions` has `held` in place of `writesPerScan`.
