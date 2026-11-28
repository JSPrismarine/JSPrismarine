---
'@jsprismarine/item-behaviors': minor
'@jsprismarine/prismarine': patch
---

Tilling, stripping and pathing play a sound again on Bedrock. The block transformer behavior performs a new `play-block-sound` world action instead of `play-sound` with Java's sound name, which Bedrock has no sound for. The server sends it as the `item.use.on` level sound event with the changed block's runtime id, so the client plays that block's material, as Bedrock Dedicated Server does. `ItemWorldAction` gains the `PlayBlockSoundAction` variant, so an exhaustive switch over it needs a case for `play-block-sound`.
