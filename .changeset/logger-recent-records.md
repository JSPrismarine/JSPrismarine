---
'@jsprismarine/logger': patch
---

`Logger.addTransport` adds a transport to a logger that already exists and returns a function that removes it. `RecentLogTransport` keeps the newest records, up to a capacity, each with its level, namespace, message and time, and `recent(count)` gives the newest of them, oldest first.
