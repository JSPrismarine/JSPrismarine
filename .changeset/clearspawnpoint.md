---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

Adds Bedrock's `/clearspawnpoint [player]`, which removes a player's own spawn point, the runner's when no player is named, so the next death goes to the world spawn. As on Bedrock Dedicated Server, the client is not sent a new spawn position. A command host answers it with the optional `WorldCommandHost.clearSpawnPoint`; without one, the command fails.
