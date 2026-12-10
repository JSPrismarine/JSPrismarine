---
'@jsprismarine/protocol': patch
'@jsprismarine/errors': patch
---

`snappyDecompress` refuses a block whose declared length is more than its input could expand to with `SnappyLengthPastInput`, before allocating the output. Six bytes could make it allocate 16 MiB.
