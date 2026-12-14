---
'@jsprismarine/prismarine': patch
---

A client with the blob cache off, such as a Nintendo Switch, no longer disconnects with "Block" (`ClientDisconnection-90`) once it asks for the sub chunks above the terrain. The server gave each all-air sub chunk in its answer a payload, which that client rejects as a bad packet. An all-air sub chunk is now answered by its result alone, as it already was for a client with the cache on.
