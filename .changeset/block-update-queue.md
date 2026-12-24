---
'@jsprismarine/prismarine': patch
---

Block updates wait in one linked list, found by chunk and block, instead of under a big integer key each. Whether a block falls or needs support is looked up once per block state rather than on every update.
