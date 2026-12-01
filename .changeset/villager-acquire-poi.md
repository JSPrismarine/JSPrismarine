---
'@jsprismarine/entity-brains': patch
---

Claim a villager's bed, job site and meeting point on Java's `AcquirePoi` schedule. A villager first looks 0 to 19 ticks after its brain starts and then every 20 to 39 ticks, instead of every tick. Each look takes the nearest of the five closest free points it can walk to. One it cannot reach is skipped for 40 to 400 ticks. A baby claims no job site or meeting point, and claiming a bed or a bell shows the happy villager particles.
