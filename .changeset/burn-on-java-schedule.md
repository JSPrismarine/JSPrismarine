---
'@jsprismarine/prismarine': patch
---

A burning entity is hurt when its fire ticks reach a multiple of 20, then counts down, as Java's `Entity.baseTick` does, so 8 seconds of fire cost 8 blows. A mob the sun keeps alight takes a blow each time the hurt grace runs out, and a projectile's blow starts that grace, as every Java blow does.
