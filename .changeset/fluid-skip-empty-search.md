---
'@jsprismarine/block-behaviors': patch
---

A fluid tick skips its slope search when no side may take the fluid. Java's `getSpread` only fills a side the fluid may replace, and that reads the world alone, so a fluid whose every open side already holds its own kind of fluid spreads nowhere whatever the search finds. Most fluid ticks with players exploring are new chunks' settled water, which now reads its neighbors and stops.
