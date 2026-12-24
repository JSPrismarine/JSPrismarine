---
'@jsprismarine/worldgen': patch
---

A biome source resolves a whole column of cells at once. `ClimateParameterIndex` gains `findColumn`, which searches a climate table once for each depth range its boxes name instead of once for each cell, `ClimateSampler` gains `columns`, and `BiomeSource` gains an optional `columnResolver`. `BiomeColumns`, from `@jsprismarine/worldgen/biome/BiomeColumns`, keeps the resolved columns as biome ids. Every cell keeps its biome.
