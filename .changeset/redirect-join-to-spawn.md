---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
---

Let a pack redirect a joining player to start at a level's spawn before `StartGame` is sent, so no teleport follows after the client has its coordinates. `levels.redirectJoinToSpawn(player, level)` sets the player's position directly to the level's spawn as they join; `PlayerSession.redirectJoinToSpawn` applies it to a joining session. The hub addon uses it when `alwaysStartInLobby` sends a player to the lobby spawn.
