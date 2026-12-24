---
'@jsprismarine/worldgen': patch
---

A carver's walk is recorded as one list of ellipsoids and replayed without recursion, and a chunk that none of a walk's ellipsoids reach skips the walk. The memory `createCarverStarts` returns holds the plans of the same 4,096 source chunks as their starts, where it held 1,024, so two source chunks 32 apart no longer take each other's place. `CarvePlan` is a class now, public through `@jsprismarine/worldgen/carver/CarvePlan`, and the unused `SkipChecker` type is gone. The carved blocks are the same.
