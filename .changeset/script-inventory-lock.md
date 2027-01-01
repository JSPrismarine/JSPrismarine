---
"@jsprismarine/prismarine": patch
"@jsprismarine/script-host": patch
"@jsprismarine/script-types": patch
---

Lock a player's inventory from a script

`players.setInventoryLocked` of `@jsprismarine/server` keeps a player from moving, dropping, swapping or crafting with what they hold. The server refuses the move before it touches a stack and shows the client its slots again, on both editions.
