---
'@jsprismarine/prismarine': patch
---

Log a command that fails inside a tick or load function at debug level instead of warning about it every tick. This covers a `/clear` with nothing to clear and a line that refuses as it runs, such as `data get entity @p` with nobody online. A line that does not parse still warns.
