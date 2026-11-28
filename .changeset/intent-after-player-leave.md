---
'@jsprismarine/prismarine': patch
---

Drop a player's input that the input step reaches after the player left. A Java client that disconnected right after it started sprinting logged `PRISMARINE_PLAYER_HAS_LEFT` from `SetSprintingHandler`, since its sprint intent waited for the input step and the leave did not. `PlayerSession.hasPlayer()` tells whether the session's player is still on the server.
