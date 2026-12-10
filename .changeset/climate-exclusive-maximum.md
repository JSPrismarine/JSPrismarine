---
'@jsprismarine/worldgen': patch
'@jsprismarine/native-worldgen': patch
'@jsprismarine/prismarine': patch
---

Pick Java 26.4's biomes where a climate target sits on the upper edge of a parameter range. 26.4 measures a target above a range from `max - 1`, so the maximum is exclusive, and the multi-noise lookup kept 26.3's arithmetic. `ClimateParameterList`, `SharedClimateParameterList` and `MultiNoiseBiomeSource.fromJson` take a `dataVersion` option, `parseBiomeSource` and `climateFitness` take the data version as their last argument, and the data-driven generator passes its target's. Without one they keep 26.3's arithmetic. `NativeWorldgen.createClimate` takes `exclusiveMaximum`.
