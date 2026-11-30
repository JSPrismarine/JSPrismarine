---
'@jsprismarine/entities': patch
'@jsprismarine/prismarine': patch
---

Calm the angry mobs near a player who died, while `forgive_dead_players` holds, as Java does: each forgets the player and calms through its own `calm_event`. The new `./components/combat` entry point exports `calmAnger`.
