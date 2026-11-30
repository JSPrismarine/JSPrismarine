---
'@jsprismarine/prismarine': minor
---

Players sleep in beds by Java's rules. A bed takes a player only at night or in a thunderstorm, within reach, with room above it and no monster near, and tells the player why otherwise. Once the share of players that `players_sleeping_percentage` names has slept for 100 ticks, the clock moves on to the morning, everyone wakes beside their bed, and the rain stops. A blow, a broken bed or daybreak gets a sleeper up too. Bedrock clients are sent what Bedrock Dedicated Server sends, except that the new time still goes out as `SetTime` rather than `SyncWorldClocks` (#4023). Java clients are sent the sleeping pose, the bed and the count over the hotbar.

Breaking changes:

- `SessionPresenter` gains `showBedNotice`, `showSpawnSet`, `showSleepStatus`, `showWakeUp` and `showStoodUp`.
- The `setSleeping` intent is now `leaveBed`. A client can only ask to get up; the server lays a player down when it uses a bed.
- The `movement.sleeping` player component is now `movement.sleepTimer`, the sleep counter, and `StorePlayer.isSleeping` reads the bed the player's entity lies in.
