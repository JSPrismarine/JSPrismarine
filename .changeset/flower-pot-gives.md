---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Hand the player the plant a flower pot gives back, as Java's `FlowerPotBlock.useWithoutItem` does, instead of dropping it on the ground. A block's `onPlayerInteract` result can now carry `givesItem`, which the server puts in the inventory, or on the ground when that is full.
