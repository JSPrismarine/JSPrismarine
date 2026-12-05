---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
'@jsprismarine/errors': patch
---

`@jsprismarine/server` has `playerStore`, JSON entries a pack keeps about an online player that every level reads, so a character or a purchase follows the player between levels and, through a linked account, between editions. Each pack's entries are filed by its header UUID, which the server supplies, and each player's under the key their saved record uses after account links resolve. A value must be JSON, an entry may take 32 KiB and one pack's entries for one player 256 KiB. The server writes the entries to `player-store/<uuid>.json` at each autosave, on a management save and when it stops. `@jsprismarine/errors` adds `PlayerStoreEntryTooLarge` and `PlayerStorePackFull`.
