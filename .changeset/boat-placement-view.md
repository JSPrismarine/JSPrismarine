---
'@jsprismarine/item-behaviors': patch
---

Place a boat or raft where its user looks, as Java's `BoatItem.use` does: on the water surface the view meets, facing the user's way, and not when the view meets nothing, the user's eyes are inside an entity or the boat would collide. A click on a block runs the same placement, and a placed boat or minecart carries the stack's custom name. `WorldActions` gains the optional `viewHit`, `eyesInEntity` and `entityFits` queries, `SourceState` an optional `yaw`, and the `spawn-entity` action an optional `yaw` and `name`.
