---
'@jsprismarine/prismarine': patch
---

Send a mob's movement on its type's Java update interval, every third tick for most mobs, rather than every tick. A mob that is pushed, jumps, is knocked back or teleports, or whose metadata changes, and a dropped stack that lands, is still sent on that tick, as Java does. A turn smaller than the byte an angle goes on the wire as no longer sends a move.
