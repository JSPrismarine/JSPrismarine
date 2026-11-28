---
'@jsprismarine/prismarine': minor
---

A Java player's signed chat reaches other Java players signed, as a Java server's secure chat does, behind the new `java-secure-chat` setting, on by default. The server keeps each client's chat session, its acknowledgements and the signatures its client remembers, and shares each session with the Java clients that list the player. A line from a player a client does not list, or from a Bedrock player, reaches it as disguised chat; a signed command runs as any other. With `online-mode` on, Java clients are told the server enforces secure chat. `ChatSignature` carries a line's signature on the `chat` intent, `Chat` and `ShownMessage.sender`, and `JavaConnections` takes a `secureChat` option.
