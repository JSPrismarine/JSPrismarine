---
'@jsprismarine/prismarine': patch
---

Sub chunk answers now deflate on libuv's thread pool, as chunk batches do, instead of on the main thread.
