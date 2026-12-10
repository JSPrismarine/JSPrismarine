---
'@jsprismarine/prismarine': patch
---

A Java client that sends a move or a vehicle move whose coordinates or angles are NaN or infinite is disconnected with `multiplayer.disconnect.invalid_player_movement` or `multiplayer.disconnect.invalid_vehicle_movement` before the position is used.
