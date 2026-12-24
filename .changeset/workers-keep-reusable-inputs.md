---
'@jsprismarine/chunkgen': patch
'@jsprismarine/errors': patch
---

A generation worker keeps the parts of a task's input that were wrapped with `reusableInput`, as the generation host already did. The pool sends each worker a terrain tile once and names it by key in later tasks, and it gives a task to the free worker that already keeps the most of its parts. A body gets the same object for every task that names a part, so it must not write to one. A `SharedArrayBuffer` at the top level of a payload stays shared between the threads of the pool and is copied on its way to or from the host process.

A pool whose `worker` is a file runs over piscina and sends every value with every task, as before.
