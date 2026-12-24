---
'@jsprismarine/protocol': patch
---

Add `BatchCodec.decodeAdaptive`, which returns a batch's packets at once, and a promise only when a
large compressed body inflates on zlib's thread pool.
