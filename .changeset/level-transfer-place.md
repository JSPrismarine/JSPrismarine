---
"@jsprismarine/errors": patch
"@jsprismarine/prismarine": patch
"@jsprismarine/script-host": patch
"@jsprismarine/script-types": patch
---

Send a player to an exact place in another level from a script

`levels.transfer` of `@jsprismarine/server` takes a `location`, a `dimension` and a `rotation`, where it could only go to the player's last position or the spawn. `levels.sharedParts` names the parts of a player's record two levels share through `player-data-groups`.
