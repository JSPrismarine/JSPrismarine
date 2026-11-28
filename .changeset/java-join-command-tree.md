---
'@jsprismarine/prismarine': patch
---

Send a joining Java player every command they may run. The command tree a Java client is sent as it joins left out every command, operator or not, because the permission check looked the player up through a world that did not yet show them, so the client offered no commands until something sent the tree again.
