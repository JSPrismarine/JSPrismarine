---
'@jsprismarine/prismarine': patch
---

A generation worker puts the blocks of a terrain tile in shared memory, so the feature and merge tasks that read the tile in other workers no longer get a copy of them.
