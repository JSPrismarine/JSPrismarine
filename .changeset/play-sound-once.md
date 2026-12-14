---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

A named sound plays once again. `PlaySoundPacket` defaulted its `loopCount` to -1, which a Bedrock client from 1.26.50 on reads as "loop forever", so a chest's opening sound, `/playsound` and every other named sound the server played kept repeating. The default is now 0, which plays the sound once, as the Script API's `loopCount` documents.
