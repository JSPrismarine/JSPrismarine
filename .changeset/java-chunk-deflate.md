---
"@jsprismarine/prismarine": patch
"@jsprismarine/protocol": patch
---

Deflate Java Edition chunks, and any Java packet above 64 KiB, on libuv's thread pool instead of the server's main thread. `@jsprismarine/protocol/java/wire/compression` gains `compressFrameAsync`.
