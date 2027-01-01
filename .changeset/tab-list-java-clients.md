---
"@jsprismarine/protocol": patch
"@jsprismarine/prismarine": patch
---

Make the tab list work for Java Edition clients. Java's `Player Info Update` gains an `UpdateDisplayName` action, and the server sends tab-list additions, removals and display-name changes to each client in its own edition's packets instead of broadcasting Bedrock's `PlayerList` packet to every client.
