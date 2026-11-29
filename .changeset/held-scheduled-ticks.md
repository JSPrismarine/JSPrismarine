---
'@jsprismarine/engine-systems': patch
---

A player exploring no longer makes every server tick re-sort and re-check thousands of waiting fluid ticks. A due tick in a chunk that may not tick yet, such as water at the edge of the loaded world, stayed in one queue with the others, and each game tick sorted it again and asked, once for each such tick, whether its chunk may tick. `TickList` now holds those ticks by chunk and asks once a game tick for each chunk. The ticks that run, and their order, are unchanged.
