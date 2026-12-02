---
'@jsprismarine/entity-brains': minor
'@jsprismarine/prismarine': patch
---

A brain mob now learns it was hit. `HurtBySensor` reads the mob's last damage source for 40 ticks, as Java's does, through the new required `BrainMob.lastDamageSource()`. Until now nothing wrote `hurt_by`, so a villager hit in its bed got up and stood there instead of panicking, and no brain mob panicked at a blow.
