---
'@jsprismarine/blocks': patch
---

`behaviorFor('minecraft:icicle')` answers `jsprismarine:dripstone` rather than `jsprismarine:ice`, since Java 26.4's `IcicleBlock` is a `SpeleothemBlock` like pointed dripstone. A placed icicle now points, joins a column, falls and breaks as Java's does, and no longer melts as an ice block.
