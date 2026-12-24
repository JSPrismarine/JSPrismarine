---
'@jsprismarine/engine-systems': patch
'@jsprismarine/prismarine': patch
---

A game tick reads only the scheduled block and fluid ticks that are due on it. The tick lists used to sort every queued tick of the world each game tick, and to build a string for each tick they looked up. A chunk at the edge of the loaded world, whose fluid waits for the chunks around it, is asked about again only after a chunk loaded or unloaded, through a new `canTickRevision` argument of `TickList.tick` and `TickScheduler.tick`. `TickList.ticksInChunk` now lists a chunk's ticks in drain order. Which ticks run, and in what order, is unchanged.
