---
'@jsprismarine/protocol': patch
---

Java 26.4 clients finish joining. The play `Login` and `Respawn` packets no longer write the seed and debug flag that 26.4 dropped from spawn info, which made `Login` nine bytes too long for the client.
