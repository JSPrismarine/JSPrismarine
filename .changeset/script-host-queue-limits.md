---
'@jsprismarine/script-host': patch
'@jsprismarine/errors': patch
---

A pack may hold at most `MAX_TASKS_PER_PACK` `system.run` tasks, `MAX_JOBS_PER_PACK` jobs and `MAX_SUBSCRIPTIONS_PER_PACK` event subscriptions at once; one more throws `PackQueueFull`, a `RangeError` the script can catch. `system.clearRun` no longer walks the task queue, and a script that queues and clears far-off tasks in a loop no longer grows it.
