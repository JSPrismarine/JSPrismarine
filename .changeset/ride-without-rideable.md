---
'@jsprismarine/prismarine': patch
---

`/ride` now seats an entity on a mob with no `minecraft:rideable`, such as a player on an iron golem, and the rider stays on. A Bedrock client is shown the rider on top of the mob's box, Java's default passenger point, less the 0.6 a player sits below it. `/ride` still refuses a player as the vehicle.
