---
'@jsprismarine/prismarine': patch
---

Hoppers move items. Every eight game ticks an enabled hopper pushes one item into the container it faces, then pulls one from the container above it or takes a dropped stack lying on it, as Java's `HopperBlockEntity` does. A stack lying on soul sand, mud, a slab, a carpet or a honey block above the hopper is taken too, but not one inside a full block. Hoppers reach chests and double chests, trapped and copper chests, barrels, shulker boxes, dispensers, droppers, other hoppers and furnaces. A furnace takes its input from above and its fuel from the side, and gives up its result and an empty bucket below. Comparators read the containers as they fill and empty.
