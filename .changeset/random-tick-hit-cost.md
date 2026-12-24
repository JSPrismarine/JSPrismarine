---
'@jsprismarine/prismarine': patch
---

A random tick builds fewer objects. The server answers a block behavior's `blockStateAt` with one object for each block state, finds the `onRandomTick` hooks of a block state once instead of on every tick of it, and reads a neighboring block out of the section the last read was in when both stand in it. What ticks and what a tick does are unchanged.
