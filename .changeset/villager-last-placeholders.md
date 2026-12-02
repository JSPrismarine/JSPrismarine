---
'@jsprismarine/entity-brains': patch
'@jsprismarine/prismarine': patch
---

Villagers run the last three of Java's goal behaviors they were missing: they follow and look at the player they trade with, a worker walks to the blocks its job site needs, and a homeless villager outside every village walks toward the nearest one. `BrainMob` gains optional `tradingPlayer` and `wasHurtRecently` members, which the server answers.

The server's point-of-interest index keeps the blocks it reads by chunk section instead of by exact height, and drops its oldest entry when full instead of all of them, so searches from different heights share what they read.
