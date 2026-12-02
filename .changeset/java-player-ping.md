---
'@jsprismarine/prismarine': patch
---

Java players have a ping. Their keep-alive answers measure a round trip time, smoothed as vanilla Java smooths a player's latency, and `getPing(player)` in `@jsprismarine/server` answers for them as it does for Bedrock players, so the TPS bar shows their ping instead of `?`.
