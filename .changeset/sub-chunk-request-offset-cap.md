---
'@jsprismarine/protocol': patch
'@jsprismarine/errors': patch
---

`SubChunkRequestPacket` refuses more than `MAX_SUB_CHUNK_OFFSETS` offsets with `TooManySubChunkOffsets`: the sub chunks a client at the largest render distance can see. The server answered every offset a client listed, however many.
