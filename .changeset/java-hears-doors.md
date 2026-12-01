---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Java Edition players hear doors, trapdoors and fence gates open and close, and buttons and pressure plates click. The server sent a Java client none of these sounds, so a Java player heard only the ones their own client plays. A Java client is now sent each one as its block's own Java sound, such as `block.wooden_door.open` for an oak door. It is not sent the sound of a door, trapdoor or fence gate its own player opened or closed, or of a button its player pressed, because its client plays those itself, as on a vanilla server.

`WorldActions.playBlockSound` and the content adapter's `playBlockSound` take an optional `source`, the runtime id of the player whose click made the sound. The door, trapdoor, fence gate and button families pass it.
