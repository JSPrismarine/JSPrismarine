---
'@jsprismarine/block-behaviors': patch
---

26.4's brittle ice cracks under the entities that stand on it, as Java's `BrittleIceBlock` does. Each crack raises its `age` by one and plays `block.brittle_ice.crack`, at most once every 24 ticks. After age 3 it breaks into air with no drop and cracks the brittle ice beside it. A player always cracks it. A living entity in `#minecraft:does_not_break_brittle_ice` never does, and any other entity cracks it only while `mobGriefing` is on. It still drops itself only to silk touch.

A family hears an entity standing on its block through a new `onStandOn` handler, which takes the `onStepOn` events whose `standing` is set. `WorldActions` gains `hasEntityTag` and `hasScheduledTick`, and the family harness gains `standOn`.
