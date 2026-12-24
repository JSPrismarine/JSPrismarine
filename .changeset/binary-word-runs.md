---
'@jsprismarine/binaryutils': patch
---

`BinaryStream` reads and writes a run of 32 bit little-endian words in one copy with the new `readWordsLE` and `writeWordsLE`, for packed data such as a chunk section's palette indices.
