---
'@jsprismarine/prismarine': patch
---

A body that stands still keeps what its box is in and whether its feet rest on a block until a block changes in the chunk it stands in, rather than until one changes anywhere in the dimension. The block under it, and each one it moves into, is looked up by runtime id and described to an `onStepOn` hook only when it declares one.
