---
'@jsprismarine/prismarine': minor
---

A killed mob plays its death animation before it goes, and a player who respawns stands up again for the players who watched it die, on both editions. A death is a `death` occurrence in the change log, `dying`, `gone` or `revived`, which `World.showEntityDeath` records and replication shows through each viewer's edition. A Bedrock client is sent `ActorEvent(DEATH_ANIMATION)`. A Java client is sent the entity's health as 0 and `Entity Event` 3, then `Entity Event` 60 and `Remove Entities` when the 20 ticks of the animation end, as vanilla's `LivingEntity.tickDeath` does, a dead player's body included. A revived player is hidden from the players tracking it and shown to them again.

`SessionPresenter` requires `showEntityDying` and `showEntityGone`, and the entity host gains `showDeath`. `PlayerSession.die` no longer sends the death animation itself: `EntityRuntime.kill` records it with the killing blow.
