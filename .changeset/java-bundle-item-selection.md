---
'@jsprismarine/prismarine': patch
---

Read a Java client's pick in a bundle's tooltip. `Bundle Item Selected` decodes into a new `selectBundleItem` intent, which puts the picked place in the bundle's contents on the bundle's stack as `Item.selectedBundleItem`, as vanilla does: neither saved nor sent. `item/bundleContents.ts` reads a bundle's contents off its `minecraft:bundle_contents` component and names the stack a right click takes out.
