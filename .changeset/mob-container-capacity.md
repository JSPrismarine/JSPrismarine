---
'@jsprismarine/prismarine': patch
---

A mob's `inventory` container grows as soon as an event adds the group it comes with, not on the mob's next tick. A saddle put on a horse summoned with `minecraft:spawn_tame_adult`, or tamed in the same tick, used to saddle the horse while the saddle itself was lost; it now stays in the horse's saddle slot.
