---
'@jsprismarine/bedrock-data': patch
'@jsprismarine/mapping': patch
'@jsprismarine/minecraft': patch
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': minor
---

Java Edition players hear the world. A mob's hurt, death and ambient calls, a block placed or broken, and every sound the server plays by name reach a Java client as `Sound Effect`, in the category Java plays them in. The server names each sound by Java's own data: an entity's event by its type where Java's sound registry has it, else the sound its class returns, so a mooshroom moos as a cow; a block's by its Java sound type, at the volume and pitch Java plays it; and a Bedrock sound definition, such as `random.chestopen`, by the Java event that plays it.

Bedrock players hear a mob's ambient call again. The sound an entity file's `play_sound`, `spawn_sound`, `angry_sound` or interaction `play_sounds` names, such as `ambient`, `mad` or `milk`, is a level sound event, and now plays as the entity's own, which a Bedrock client voices by the entity's type, instead of as a sound definition of that name, which no client has. A Bedrock client is no longer sent a hurt level sound event beside each blow, which no pinned Bedrock Dedicated Server sends: the client plays an actor's hurt sound with the hurt animation.

`@jsprismarine/bedrock-data` exports `java_sounds`, the block sound types and living entities' sounds dumped from the pinned Java server jar. `@jsprismarine/mapping/soundMapping` exports `bedrockSoundToJava`. `@jsprismarine/minecraft` exports `levelSoundEventOf`, which looks a level sound event up by its name. `@jsprismarine/protocol` defines Java's `Sound` and `SoundEntity` packets and `JAVA_SOUND_SOURCES`. The server's `SessionPresenter` gains `playSound`.
