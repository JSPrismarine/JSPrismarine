---
'@jsprismarine/leveldb': patch
---

A point lookup compares keys byte by byte in place, where every comparison used to make two buffer views and read two 64-bit integers, and the CRC-32C over blocks and log records covers four bytes a step. Comparing internal keys reports `InternalKeyTooShort` for a key with no room for its trailer.
