---
'@jsprismarine/protocol': patch
---

`SubChunkPacket` and `LevelChunkPacket` size their stream before they write, so the terrain is copied into the packet once instead of again at every step the stream grows.
