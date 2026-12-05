---
'@jsprismarine/protocol': patch
---

`readPacketHeader` reads a Bedrock packet's id and both sub-client ids without decoding its body, and `withSubClientIds` gives an encoded packet other sub-client ids, for a server that encodes a packet once and sends it to several split screen players.
