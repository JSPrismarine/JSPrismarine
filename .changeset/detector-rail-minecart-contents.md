---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

A comparator behind a powered detector rail reads the minecart on it, as Java's `DetectorRailBlock` does: a command block minecart's success count, or how full a chest or hopper minecart is. A plain minecart still reads 0. The rail tells its comparators to read again each time it checks for a minecart, so a minecart filling while it stands on the rail shows on the comparator within a second. `WorldActions` gains two optional members for this, `minecartContents` and `updateNeighborForOutputSignal`, and a world without them behaves as before.
