---
"@jsprismarine/prismarine": patch
"@jsprismarine/script-host": patch
---

Turn an entity the way `teleport`'s `rotation` option says

`Entity.teleport` of `@minecraft/server` read only `dimension` from its options, so the entity kept the way it faced.
