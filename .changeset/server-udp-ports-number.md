---
'@jsprismarine/prismarine': patch
---

`server-udp-ports` takes a single port written as a number, such as `19132`, the way `server-port` is written. The server used to ignore it with a warning that it was not a string, and fell back to the default.
