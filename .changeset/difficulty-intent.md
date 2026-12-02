---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

Let a player who may run `/difficulty` change the difficulty from their settings or options screen. Bedrock's `SetDifficulty` and Java's `Change Difficulty` decode into one `setDifficulty` intent, whose handler sets the difficulty and shows it to every player, as Java's `handleChangeDifficulty` does. Before, Bedrock's request was always refused, though `/difficulty` and the management protocol had changed the difficulty at run time for a while. `/difficulty`, the management protocol and the intent now share one `changeDifficulty`.
