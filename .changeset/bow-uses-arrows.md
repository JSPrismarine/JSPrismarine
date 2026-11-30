---
'@jsprismarine/item-behaviors': patch
'@jsprismarine/prismarine': patch
---

Make a bow use arrows as Java's `BowItem` does: it shoots only with an arrow, spectral arrow or tipped arrow in the off hand, the main hand or the inventory, and takes one per shot, except in creative or for Infinity on a plain arrow. Before, a bow shot without ammo and never took any. Item worlds can answer the new optional `takeAmmo`.
