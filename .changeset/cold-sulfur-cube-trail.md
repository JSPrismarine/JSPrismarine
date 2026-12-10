---
'@jsprismarine/prismarine': patch
---

A cold sulfur cube freezes still water around it, as Java's cold archetype does, instead of
putting frosted ice in the air at its feet. A `minecraft:trail` that lists `placement_conditions`
now replaces the disk of blocks its offset, extent, filter and conditions describe, as Java's
`ReplaceDisk` does, and places only after the entity moves into another block when it sets
`place_only_on_block_position_change`. The snow golem's trail, which lists none, is unchanged.
