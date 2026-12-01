---
'@jsprismarine/entity-brains': minor
'@jsprismarine/prismarine': minor
---

Villagers sleep in beds as Java's do. A villager claims the head of a free bed as its home, and once its schedule turns to rest it lies down in the bed when it stands within two blocks of it, closing the doors it left open on the way. It gets up when the schedule leaves rest, when it is hurt, when its bed is broken or when a player clicks the bed, and stays up for 100 ticks after it woke. A villager gives up a bed somebody else lies in. Both clients see the villager lie down and get up.

Breaking changes:

- `BrainMob` gains `isSleeping`, `startSleeping` and `stopSleeping`, and `BrainWorld` gains `isBedOccupied` and `isVillagerSleepingIn`.
- `EntityScene` gains `startSleeping` and `stopSleeping`.
- The home point of interest is a bed's head alone, as Java's `PoiTypes.HOME` is.
