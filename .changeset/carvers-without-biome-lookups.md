---
'@jsprismarine/prismarine': patch
---

The generator looks up the biome of a carver's source chunk only where the dimension's biomes list different carvers. The biomes of each vanilla dimension all list the same ones, so a terrain tile there searches the climate for up to 285 fewer cells. The carved blocks are the same.
