---
'@jsprismarine/script-host': patch
---

The script watchdog's per-tick step budget now starts with the first script entry of each tick, so a before-event, a custom command or a block hook that runs between flushes counts from 0 instead of on what the last flush left. Before, a `system.run` task and a `chatSend` handler that each fit the budget could together trip the watchdog and shut the server down.
