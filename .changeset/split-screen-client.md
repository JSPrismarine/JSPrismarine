---
'@jsprismarine/client': patch
'@jsprismarine/errors': patch
---

`Client.subClient()` adds a split screen player to a client's connection: `SubClient.connect()` logs it in with `SubClientLoginPacket` and resolves once the server has spawned it, and its `send()` stamps each packet with its sub-client id. The server's packets for a split screen player reach its own `packet` event, and the client's session sends them to `subClientPacket` instead of its own handlers and `packet` listeners. An exchange scenario's subjects can name a header field, such as `header.senderSubClientId`.
