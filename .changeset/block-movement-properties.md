---
'@jsprismarine/mapping': patch
'@jsprismarine/blocks': patch
---

Carry Java's movement properties for each block state. The mapping's property table and the block table now hold the speed factor, jump factor, bounce restitution and fall distance reduction. The overlay writes them into `jsprismarine:block_properties` as `speed_factor`, `jump_factor`, `bounce_restitution` and `fall_distance_reduction`, only where a block differs from the default.
