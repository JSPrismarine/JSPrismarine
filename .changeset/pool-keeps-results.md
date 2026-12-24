---
'@jsprismarine/chunkgen': patch
---

A `GenerationPool` keeps the result of a task that asks for it with `keepResult` and answers with the fields the task lists. A later task names the result in `keptInput`, and the pool puts it into that task's input, building it again when it no longer holds it. `forget` lets go of results, so a `GenerationTransport` of your own needs that method. `KeepResult` names the fields to answer with in `answer`, where `without` named the fields the generation host left out of what it kept, and `keptResultValue` is gone. `ChunkHolderMap` takes a second callback for the chunks whose last holder went.
