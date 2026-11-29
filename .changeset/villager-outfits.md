---
'@jsprismarine/prismarine': minor
---

Show a villager's profession and level on both editions. A Java client is sent the villager's data, so it dresses the villager for its biome and its job and draws the badge of its level, and a Bedrock client is sent the villager's trading tier, which it draws the badge from. Both change as the villager takes a job, loses it or levels up.

`ShownEntityState` gains an optional `villager`, the type, profession and level a presenter of another edition shows.
