---
'@jsprismarine/prismarine': patch
'@jsprismarine/server': patch
---

A second call to `Server.shutdown()` while a shutdown runs returns the running shutdown instead of exiting the process with code 1. A management `minecraft:server/stop` sent twice, the script watchdog, the script admin server and an uncaught exception during the world save each called it again and cut the save short. Pass `force: true` to exit at once. A repeat call with `crash: true`, which an uncaught exception during the save makes, lets the save finish and then exits with code 1; if the shutdown has not finished five minutes later, the process exits at once with code 1.
