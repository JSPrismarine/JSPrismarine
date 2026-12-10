---
'@jsprismarine/prismarine': patch
---

An entity standing on redstone ore lights it, magma burns a living entity standing on it, and a player standing on a sculk shrieker or sensor sets it off, as Java's `Block.stepOn` does. A sneaking player stands on redstone ore and magma without effect. The entity runtime passes whether a player sneaks with the standing event, and block behaviors deal damage by a Java damage type through it.
