---
'@jsprismarine/block-behaviors': patch
---

Give a comparator behind a detector rail an analog reading of 0, as Java's `DetectorRailBlock.getAnalogOutputSignal` gives for a minecart that holds nothing, instead of the rail's full power. Reading a container or command block minecart's contents waits on issue #4113.
