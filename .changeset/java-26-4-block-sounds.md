---
'@jsprismarine/bedrock-data': patch
'@jsprismarine/prismarine': patch
---

A Java 26.4 client hears blocks placed, broken, stepped on and fallen on again. 26.4 moved block sounds into the `block_sound_set` registry, so `java_sounds.soundTypes` was empty for it; the Java dump now fills it from the generated `block_sound_set` files, keyed by set id. `JavaBlockSoundType`'s events are optional, since a 26.4 set leaves out an event that plays nothing.
