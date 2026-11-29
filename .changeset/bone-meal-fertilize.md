---
'@jsprismarine/item-behaviors': minor
'@jsprismarine/prismarine': patch
---

Bone meal asks the block whether it takes the bone meal. `WorldActions.fertilize(block)` replaces the `fertilize` world action and returns whether the block was a target. Bone meal stays in the hand on a block that is no target. The server runs the block's `onBoneMeal` hook and falls back to one random tick for a family that has no hook yet.
