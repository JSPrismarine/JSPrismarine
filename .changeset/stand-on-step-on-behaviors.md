---
'@jsprismarine/block-behaviors': patch
---

Redstone ore, magma and the sculk shrieker and sensor run what Java runs from `Block.stepOn` in `onStandOn`, so an entity standing on them sets them off, and walking into the block's space no longer does. Redstone ore lights and magma deals one point of `minecraft:hot_floor` to a living entity, each unless it is a sneaking player. `WorldActions` takes an optional `hurtEntity` for the blow, and the utility family exports `HOT_FLOOR` and `MAGMA_DAMAGE`.
