---
'@jsprismarine/script-host': patch
'@jsprismarine/prismarine': patch
---

`levels.delete(level)` in the `@jsprismarine/server` script module deletes a level `levels.json` records, and its folder under `worlds/`, by name or UUID. An attached level first detaches as `levels.detach` detaches it. The promise rejects with the server's message for the entry level, a level `config.json` names, a folder outside `worlds/` or one another level keeps its files in, and a folder that fails to delete, which leaves the level detached so a second call finishes. `ScriptLevelMembers` gains `delete`.
