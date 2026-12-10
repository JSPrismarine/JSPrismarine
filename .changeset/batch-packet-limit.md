---
'@jsprismarine/protocol': patch
'@jsprismarine/errors': patch
'@jsprismarine/client': patch
---

`BatchCodec` refuses a batch holding more than `MAX_PACKETS_PER_BATCH` (812) packets with `BatchTooManyPackets`. The inflate ceiling capped a batch's bytes only, so about 16 KB of zlib split into 8 million packets before login. The new `maxPacketsPerBatch` option of `BatchCodec.compressed` and `BatchCodec.uncompressed` changes the limit, and `@jsprismarine/client` lifts it for the batches a server sends.
