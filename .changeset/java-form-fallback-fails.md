---
'@jsprismarine/commands': patch
---

A Java command form with no host implementation, such as `scoreboard players display name`, fails through `fail` as Bedrock's fallback does, so a command block and `execute store success` count no success for it.
