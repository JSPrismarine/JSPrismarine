---
'@jsprismarine/entities': patch
'@jsprismarine/entity-goals': patch
'@jsprismarine/prismarine': patch
---

Mobs find a target only within their range scaled by how visible it is, as Java's `getVisibilityPercent` scales it: four fifths for a sneaking target, 0.7 times the armor it wears for an invisible one, and a worn head's `minecraft:mob_visibility` for the mobs it names, never under two blocks. `FilterItemView` gains `component`, a player's filter view answers `has_mob_effect`, and `@jsprismarine/entity-goals/visibility` exports `visibilityPercent`.
