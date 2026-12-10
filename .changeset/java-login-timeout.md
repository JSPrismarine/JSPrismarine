---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
---

A Java connection that has not reached its configuration 30 seconds after connecting is closed, and one still logging in is told `multiplayer.disconnect.slow_login`, as vanilla tells it. `JavaFrameReader` keeps a partial frame's chunks and joins them once, when the frame's last byte arrives, instead of copying the whole partial frame on every read.
