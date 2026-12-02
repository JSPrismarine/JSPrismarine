---
'@jsprismarine/mapping': patch
'@jsprismarine/client': patch
---

The block mapping writes Java's water and powder snow cauldron levels 1, 2 and 3 as Bedrock `fill_level` 2, 4 and 6, the levels each pinned Bedrock Dedicated Server writes for one, two and three bottles. It wrote 3, 4 and 6, and read 2 back as an empty cauldron, so a bottle poured into a cauldron and a stalactite's drip landed on different levels. The exchange scenarios add `fill-cauldron-from-bottles`.
