---
'@jsprismarine/script-host': patch
---

`@jsprismarine/server` members that change the server, such as `playerStore.set`, `permissions.grant`, `bossBars.show`, `config.write` and `levels.create`, now throw the `ReferenceError` a Script API write throws when a script calls them in restricted execution, as in a before-event or a custom command. Reads still work there. `JSPRISMARINE_HOST_ACCESS` lists which host functions write. The Multiverse addon's `/mv tp`, `/mv spawn`, `/mv create`, `/mv load` and `/mv unload` now start their level operation in the next tick.
