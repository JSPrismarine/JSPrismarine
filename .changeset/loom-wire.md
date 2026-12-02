---
'@jsprismarine/protocol': patch
'@jsprismarine/mapping': patch
---

`ItemStackRequest` reads a Bedrock loom's `CraftLoom` action with its pattern code and number of crafts, as `patternId` and `repetitions`, and a Java item stack carries `minecraft:banner_patterns`, each layer's pattern by its registry entry and its dye by `DyeColor` id. `@jsprismarine/mapping` adds `bedrockBannerPatternToJava`, the inverse of `javaBannerPatternToBedrock`, and `javaDyeColorAt`, the inverse of `javaDyeColorIndexOf`.
