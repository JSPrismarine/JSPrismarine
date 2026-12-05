---
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

A Bedrock console's split screen players can join. A second, third or fourth local player on a connection that is already in play logs in with `SubClientLoginPacket` and joins as a player of its own, with its own session, entity, inventory and chat. Its login goes through the same checks a player's login does, and it is answered as protocols 2193, 2225 and 2259's pinned Bedrock Dedicated Servers answer it: no encryption handshake, no resource pack exchange, `StartGame` straight after `PlayStatus(LoginSuccess)`. The server routes each packet by the sub-client id in its header and stamps the player's own packets with it. A split screen player that leaves is taken out alone, and all of them leave with the connection they share. In online mode a split screen player is refused unless its transport proves the key its login names: the pinned servers send it no encryption handshake that would.
