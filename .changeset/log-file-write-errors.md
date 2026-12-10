---
'@jsprismarine/logger': patch
---

`FileTransport` reports a log file it cannot open or write, such as one on a full disk, once on stderr and stops writing to it. The stream error used to be an uncaught exception that stopped the server.
