---
'@jsprismarine/prismarine': minor
'@jsprismarine/commands': minor
---

Add `usercache.json`, Java's user cache: each login that is let in records the account under the name it joined with, for a month, and the file keeps the 1000 entries used most recently. `/op` and `/deop` take the name of a player who is offline and look it up there, as Java's do, and so do `/perms` targets and `/ban`, which bans the cached account as well as the name when exactly one account joined under the name. `ServerCommandHost` gains a required `setOfflineOperator`, and `LoginServices` a required `users`, so a host or a login double written against the old interfaces has to add them. Plugins read the cache through `userCacheToken`.
