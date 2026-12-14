---
'@jsprismarine/nethernet': patch
'@jsprismarine/prismarine': patch
---

A 1.26.70 client can join over LAN again. It sends its signals as reliable messages (LAN protocol version 1), which the server used to drop as an unknown packet type, so the join failed with "Door". The server now acknowledges them, answers reliably until the client acknowledges, and counts the length the way version 1 does. HTTP signaling sends each answer with a `Content-Length`, and the debug log shows each signaling request and LAN datagram, with the first bytes of reliable messages and acknowledgments.
