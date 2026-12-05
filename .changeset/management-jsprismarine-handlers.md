---
'@jsprismarine/prismarine': patch
---

The management server answers JSPrismarine's own `jsprismarine:` methods: `packs/reload`, which does what `/reload` does; `addons`, `addons/install` and `addons/remove`, which call the addon manager as the console's `addon` command does; `levels`, `levels/create`, `levels/attach`, `levels/detach` and `levels/delete`; and `logs`, which reads the newest log records since the management server started. It tells clients when a level attaches or detaches and when a level's scripts log an error, which the new `scriptError` server event also announces. An operation the server refuses answers with JSON-RPC error -32000 and the code of the error it threw.
