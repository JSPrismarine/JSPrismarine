---
'@jsprismarine/chunkgen': patch
---

A generation pool's stats now count, for each status, the tasks whose worker ran without its pipeline's native kernel. A pipeline says whether its kernel loaded through the new optional `WorkerPipeline.nativeKernel`, and each worker reports it with the task's wall and CPU time.
