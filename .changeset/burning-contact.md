---
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
---

Lava and fire set what touches them alight, and clients see it burn. A mob or a player in lava catches fire for fifteen seconds and one in a fire block for eight, the longer of that and the fire it already had, unless its type is fire immune. A creative or spectator player burns for a tick at most. A fire block also deals its `inFire` damage, 1 for fire and 2 for soul fire. A dropped stack catches fire the same way unless it resists fire, keeps burning out of the fire until water puts it out, and takes `onFire` damage once a second while it burns. Bedrock clients are shown the burning flag on dropped stacks as well as on mobs and players. A stack that burns away in lava now plays the `fizz` level sound event, as Bedrock Dedicated Server does, and one that burns away in fire stays silent.

The exchange scenarios find the player's feet even when the client's eye height is a rounding error under a whole block, and capture a stack burning away in lava and in fire.
