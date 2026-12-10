---
'@jsprismarine/prismarine': patch
---

A Bedrock player whose bed is gone when it respawns is sent `Respawn(SearchingForSpawn)` at the spot beside the bed first, then at the world spawn it falls back to, as every pinned Bedrock Dedicated Server does. The spot is recorded when the player has slept in a bed and a bed in the same place sets its spawn again, and is saved with the spawn point.
