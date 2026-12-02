---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

Show a Java client its own abilities with `Player Abilities`: whether it may fly, is flying, builds instantly and is invulnerable, from its game mode as Bedrock's `UpdateAbilities` reads it. Its double tap of jump decodes into the `setFlying` intent, so a Java player in creative starts and stops flying the way a Bedrock player does, and the server puts a refused flight right.
