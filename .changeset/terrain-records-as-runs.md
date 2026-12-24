---
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

A terrain tile in the persistent cache and in the store generation workers share is written as runs of the same block, which take about a tenth of the space of one number per block. Each record is hashed, written and read in that form. The record format's version is part of each record's key, so records from an earlier server are not read, and they leave the cache as the least recently used ones do. The cache makes its directory when it scans it instead of before every write, and makes it again if the directory was removed. `@jsprismarine/errors` no longer has `InvalidSharedTile`, which nothing throws.
