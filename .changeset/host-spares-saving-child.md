---
'@jsprismarine/server': patch
---

The host no longer kills a server child with SIGKILL ten seconds after asking it to stop when the child has reported that it is stopping and is saving its worlds. It gives that child five minutes, set with the `savingGraceMs` option of `spawnServerChild`, before SIGKILL. A second interrupt still kills it at once.
