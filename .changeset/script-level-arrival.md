---
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
'@jsprismarine/prismarine': patch
---

`levels.arrivalOf(player)` in `@jsprismarine/server` says how a player came to be in their level: `{ cause: 'join' }` when they logged in there, and `{ cause: 'transfer' }` once `levels.transfer`, `/world tp`, a detach or a respawn in another level moved them there. A level's scripts see a login and an arrival as the same `playerSpawn`, so a pack that should act only on a login, such as one that sends every login to a lobby, reads this.
