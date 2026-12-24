---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

A fluid tick reads the cells around it with a lookup per cell. The fluid rules ask a cell's block the same six questions, which its state alone answers, so the server works them out once per block state through the new optional `WorldActions.fluidCells`. The slope search keeps what it learned in arrays instead of building maps for each fluid tick, and stops following a path that can no longer beat the best side. Which sides a fluid flows to, and what it writes, is unchanged.
