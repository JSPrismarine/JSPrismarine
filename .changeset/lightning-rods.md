---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
---

Give every lightning rod, at every stage of oxidation, the `jsprismarine:lightning_rod` family: redstone no longer powers a rod, a struck rod powers for 8 ticks, and an unwaxed one weathers and takes wax and an axe. Adds the `rules/lightning` entry point, whose `strikeLightning` does a bolt's work on the blocks: the fires it lights on normal and hard, soul fire over soul sand, and the rod it powers.
