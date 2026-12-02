---
'@jsprismarine/prismarine': patch
---

A LevelDB world keeps a player's statistics. The player record had them, but the LevelDB player codec never wrote or read them, so every statistic started from zero at the next join.
