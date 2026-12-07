---
'@jsprismarine/prismarine': patch
---

Blob cache answers and a split screen player's chunks now deflate on libuv's thread pool, as a primary player's chunk batches and sub chunk answers already did, instead of on the main thread when the batch was below 64 KiB.
