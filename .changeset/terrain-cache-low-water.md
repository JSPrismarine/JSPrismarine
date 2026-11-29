---
'@jsprismarine/prismarine': patch
---

A server whose terrain cache on disk has filled no longer lists and checks every cached tile each time it generates a new one. Eviction freed only the room one write needed, so a full cache stayed full and the next tile was over the budget again: with the default 1024 MB, a server scanned its five thousand records for every tile while players explored, which was an eighth of its main thread. Eviction now frees the cache down to three quarters of `terrain-cache-size-mb`, so scans fall back to one every 256 writes. `TerrainProtoCache` reports each directory scan as a `scan` event.
