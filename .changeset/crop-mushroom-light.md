---
'@jsprismarine/block-behaviors': patch
---

Break a crop that stands in light under 8, and a small mushroom that lost its light or ground, whichever neighbor changed, as Java's `VegetationBlock.updateShape` does. Before, only a change below checked them, and a crop never checked its light.
