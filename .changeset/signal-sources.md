---
'@jsprismarine/engine-systems': patch
---

Read every redstone source's signal from its Java state through the mapping, as Java's own `getSignal` and `getDirectSignal` do. Observers and repeaters powered the north side whatever way they faced, because the engine read state names the palette does not use. Lightning rods, tripwire hooks, lecterns, sculk sensors, target blocks, jukeboxes and trapped chests were not signal sources at all. A lever still reads its power from `open_bit`, as a Bedrock lever stores it.
