---
'@jsprismarine/prismarine': patch
---

Wear a gliding player's elytra as Java's `LivingEntity.updateFallFlying` does: a point of durability on every 20th tick of the glide, which Unbreaking can save and a creative player never spends. The glide ends on the tick after the elytra is down to its last point. Whether a player may glide now reads the player's own inventory, so an elytra worn in its chest slot holds it up.
