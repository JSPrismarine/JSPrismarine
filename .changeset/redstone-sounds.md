---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Play redstone sounds as Java's block classes do. `WorldActions.playSound` takes a volume, a pitch and the player whose click made the sound, and a named sound carries that player as `madeBy` through to `ShownSound`, where the Java presenter leaves it out for that player, as it already did for block sounds. Levers, comparators, pistons, tripwire hooks and a torch burning out play Java's own sound events at Java's volume and pitch, where pistons and burnt-out torches made no sound on either edition and levers and comparators played a click a Java client heard as a menu button. A repeater makes no sound when used, a dispenser no longer clicks as it is powered but clicks four ticks later when it is empty, a note block plays its note the tick after, at its own pitch and only with air above it, and a fence gate opened from the side it faces turns to face away from the player.
