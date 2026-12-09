---
'@jsprismarine/prismarine': patch
---

A fall ends in a block of `#minecraft:fall_damage_resetting`, such as a sweet berry bush or a cobweb, as Java ends it. On Java 26.3 a mob or player moving a block a tick or more through one, or through water, has its fall reset, as `Entity.move`'s ray does; on 26.4 a move whose ray from the feet passes through one resets it, as `Entity.onInsideBlock` does, walking a diagonal move down first and then across as Java does. In both releases a cobweb, a sweet berry bush or powder snow that holds a mob or a player that is not flying ends its fall, as `Entity.makeStuckInBlock` does.
