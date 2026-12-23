---
'@jsprismarine/prismarine': patch
---

Respawn a player in the level they died in, at that level's overworld spawn, instead of always in the entry level when they have no spawn point of their own. A player who dies in another level no longer comes back in the default level at the position they died at.

Also `/mv spawn` (and any move to the level a player is already in) no longer sends a dimension change into the same level; it teleports the player to the spawn instead.
