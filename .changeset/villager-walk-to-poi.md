---
'@jsprismarine/entity-brains': patch
---

Walk a villager to the bed, job site or meeting point it remembers as Java's `SetWalkTargetFromBlockMemory` does. It used to set no walk target while the block was within 150 blocks, so a villager slept only in a bed it already stood beside. A block that it cannot reach for too long, that is in another dimension or that is too far for any position drawn toward it, is now given up and its ticket released.
