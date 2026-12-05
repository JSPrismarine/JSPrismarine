---
'@jsprismarine/prismarine': patch
---

The server now logs a warning when a Bedrock player in play loses their connection without either side saying goodbye. A client in play sends input every tick, so the warning says when the client went quiet, as a phone does with the game in the background, and when it dropped the connection itself soon after coming back. The client's own screen shows only a lost connection, the Terracotta code. When the server ended a connection the client was still using, the warning carries a link that opens a GitHub issue with the details filled in.
