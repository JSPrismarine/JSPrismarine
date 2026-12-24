---
'@jsprismarine/binaryutils': patch
---

`BinaryStream.reserveMore(bytes)` makes room for `bytes` more than the stream already holds, in at most one allocation, for a writer that knows how much it is about to append.
