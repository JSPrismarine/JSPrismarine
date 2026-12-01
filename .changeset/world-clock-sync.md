---
'@jsprismarine/prismarine': patch
---

Bedrock clients are sent the time of day as `SyncWorldClocks` with the `minecraft:overworld` clock, as each pinned Bedrock Dedicated Server sends it, instead of `SetTime`. The clock goes out paused while `doDaylightCycle` is off (#4023).
