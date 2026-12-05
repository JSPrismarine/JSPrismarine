---
'@jsprismarine/blocks': patch
'@jsprismarine/protocol': patch
---

`collisionShapeOf` now reads a `minecraft:collision_box` with its x axis mirrored, as Bedrock draws it, so a pack block's step lies on the half of the cell the client shows. A box with `origin: [0, 8, -8]` and `size: [8, 8, 8]` spans x 0 to 0.5, not 0.5 to 1. `cornersOfBox` and `boxOfCorners`, new exports, hold that conversion, and the protocol's block properties and the vanilla overlay generator use them too. The vanilla overlay's asymmetric collision boxes, such as stairs, are regenerated with the same mirrored x origin, so the shapes `collisionShapeOf` returns for vanilla blocks do not change.
