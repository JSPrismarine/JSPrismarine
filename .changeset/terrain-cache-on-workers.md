---
'@jsprismarine/prismarine': patch
---

With a stage worker pool, as the server runs one, the worker that builds a terrain tile now reads and writes its record in the persistent terrain cache, so the server's main thread no longer reads cached tiles off disk, decodes them and encodes them again for the generation host. In a session with eight players exploring, the main thread encoded half the bytes it had for the host. `TerrainTaskInput.persistentCache` names the record, a result read from the cache carries `cached`, and `TerrainProtoCacheOptions.writesPerScan` sets how often a cache instance rescans its directory.
