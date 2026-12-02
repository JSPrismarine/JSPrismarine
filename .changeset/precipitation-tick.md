---
'@jsprismarine/prismarine': patch
'@jsprismarine/block-behaviors': patch
---

The weather works on the world, as Java's `ServerLevel.tickPrecipitation` does: each ticking chunk rolls a few times a tick, and at a column that comes up still water a cold biome allows freezes to ice, snow settles and grows to the `max_snow_accumulation_height` game rule while it snows, and a cauldron fills with water in the rain or powder snow in the snow. `@jsprismarine/block-behaviors` adds `rules/precipitation`, with the cauldron's rule and `snowLayerSurvives`.
