---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Take the other half of a bed or a tall plant away without a drop when a creative player breaks the bed's foot or the plant's top, as Java does, instead of letting the other half break and drop an item. Block break events carry a new `preventsDrops` flag for a creative breaker. Only sugar cane, cactus and bamboo still take the stalk above them along when broken.
