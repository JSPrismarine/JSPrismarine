---
'@jsprismarine/blocks': patch
'@jsprismarine/entities': patch
'@jsprismarine/items': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
'@jsprismarine/script-host': patch
---

Fix scriptc ahead-of-time compilation errors in `@jsprismarine/blocks`, `@jsprismarine/entities`, `@jsprismarine/items`, `@jsprismarine/prismarine`, `@jsprismarine/protocol`, and `@jsprismarine/script-host`. Replace `Object.entries` over typed records with `Object.keys` iteration, narrow `ComponentStates.holds` to a boolean return, return non-generic `JavaPacketHandler` from handler factories, type `JavaConnection.transport` as the `TransportConnection` interface, and extend `ScriptApiError` from `JSPrismarineError` instead of `Error`. The experimental `package:scriptc` CI build now uses `--optimization dev` and a persistent build cache so it completes on a hosted runner.
