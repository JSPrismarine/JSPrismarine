---
'@jsprismarine/chunkgen': patch
---

`GenerationScheduler` passes over a status that has no body, and a run holds only the chunks its bodies cover. A `full` run with bodies for `terrain`, `features` and `full` holds 25 chunks instead of 529 and starts no promise for the statuses in between. A chunk ends at the status it was asked for, as before, and `ChunkHolder.applyStep` takes the rung that has to come first as an optional third argument.
