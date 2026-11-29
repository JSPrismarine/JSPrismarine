---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Stack blocks the way Java's `canBeReplaced` does. Clicking the top of a bottom slab with the same slab now makes the double slab instead of a slab in the block above. A candle, sea pickle, turtle egg or flower bed takes one more of itself up to four, and snow takes a layer. The new `stacksOnto` and `stackedStateOf` in `rules/javaPlacement` decide this. The slab and candle families no longer stack in `onPlace`. Weathered copper double slabs no longer take a half. The server's placement decision moved to `@jsprismarine/prismarine/item/placementState`.
