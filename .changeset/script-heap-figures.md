---
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
'@jsprismarine/prismarine': patch
---

`performance` in `@jsprismarine/server` reads the server's JavaScript heap: `heapUsedBytes`, `heapAllocatedBytes` and `heapLimitBytes`, which a pack can show as a RAM bar. JSPrismarine reads them from `v8.getHeapStatistics()` only when a script reads one.
