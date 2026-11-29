---
'@jsprismarine/features': patch
---

`betweenClosed` walks a box in Java's `BlockPos.betweenClosed` order, x fastest, then y, then z ([#3976](https://github.com/JSPrismarine/JSPrismarine/issues/3976)). It ran x outermost and z fastest, so a feature that draws from its random once per position, such as `block_pile`, picked different cells than Java for the same seed.
