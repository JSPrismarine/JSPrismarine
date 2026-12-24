---
'@jsprismarine/raknet': patch
---

Let the RakNet socket worker sleep while it has nothing to do. It polled its command ring 1,000 times a second and ran the session loop 100 times a second even with nobody connected. The main thread now wakes it with one message per burst of commands, and the session loop, in the worker or on a `ServerSocket` of its own, runs only while there are sessions. `ServerSocket` emits `tick` after each pass over its sessions.
