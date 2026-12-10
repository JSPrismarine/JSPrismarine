---
'@jsprismarine/protocol': patch
---

`buildBlockProperties` writes a block's definition as BDS 1.26.70.3 does: a collision box carries the empty `shape` and the `useVoxelShapes` flag that server adds, `minecraft:destructible_by_mining` reads the `base_time_to_destroy` that 1.26.70's vanilla blocks write, and `minecraft:vibration_properties` stays on the server.
