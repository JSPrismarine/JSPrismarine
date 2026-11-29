---
'@jsprismarine/block-behaviors': minor
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
---

Doors, trapdoors, fence gates, buttons and pressure plates play their sounds on Bedrock. The families played named sounds such as `open.door`, which Bedrock does not define, and a pressure plate played none. They now call the new `WorldActions.playBlockSound` with a `BlockSound` such as `door-open` or `pressure-plate-click-on`. The server sends each as the level sound event the pinned Bedrock Dedicated Servers send, with the block's runtime id, so the client plays the block's material, and the player who moved the block hears it too. A mob that opens a door plays the door's sound as well. `WorldActions` gains `playBlockSound`, so a world that implements it needs the method.

The client decodes `LevelSoundEvent`, `PlaySound` and `LevelEvent`, and `ClientWorld.blockAt` reads `UpdateSubChunkBlocks` as well as `UpdateBlock`.
