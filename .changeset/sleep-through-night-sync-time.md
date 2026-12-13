---
'@jsprismarine/prismarine': patch
---

`World.syncTime` no longer sends the same day time twice on one tick. A night's skip and the once-a-second clock cadence can both land on the same tick, which previously sent a duplicate `SyncWorldClocksPacket` and made the `sleep-through-night` exchange replay differ from its capture under load.
