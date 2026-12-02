---
'@jsprismarine/prismarine': patch
---

Put stacks in a bundle and take them out of it with clicks, as vanilla's `BundleItem` does. A left click with a bundle on a stack, or with a stack on a bundle, puts as much of the stack in the bundle as its weight allows, and a right click takes the picked or newest stack out into an empty slot or onto an empty cursor. A bundle holds 64 items' worth of weight: one over each stack's size, and for a bundle inside, what it holds and a sixteenth more. Shulker boxes stay out. Each move plays the bundle's insert, remove or fail sound. `item/bundleContents.ts` gains `BundleEdit`, which does the moves, and `bundleItemsOf`, which reads a bundle's stacks.
