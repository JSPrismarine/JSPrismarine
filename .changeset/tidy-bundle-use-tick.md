---
'@jsprismarine/prismarine': patch
'@jsprismarine/item-behaviors': patch
---

Bundles now empty one item a tick while held in the air (`BundleItem.onUseTick`). The bundle's
`minecraft:bundle_contents` are depleted newest-first, respecting creative mode (which keeps the
bundle full). The bundle still opens its screen on the first use click.
