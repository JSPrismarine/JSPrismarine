---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
---

`serverList.pinMotd(motd)` in `@jsprismarine/server` shows one MOTD over the changes of every pack in every level, until `serverList.unpinMotd()` or a server stop. `serverList.pinnedMotd` reads it. A pack that every level loads runs once per level, and the copy that changed the list last used to win, so no pack could keep a maintenance notice up by itself.
