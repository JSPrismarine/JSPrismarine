---
'@jsprismarine/brigadier': patch
---

`CommandDispatcher.execute` stops a command whose next `/execute` step would fork into 65,536 contexts, failing with Java's "Maximum number of contexts (65536) reached" before it makes them. `execute as @e as @e as @e as @e run say x` among 200 entities used to build 1.6 billion contexts in one call. The `forkLimit` dispatcher option changes the limit, and `DEFAULT_FORK_LIMIT` holds Java's default.
