---
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

`WorldManager.deleteLevel` deletes a level created while the server ran, by name or UUID, and its files. An attached level first detaches as `detachLevel` detaches it: its players move to the entry level, and it saves and closes. Then its folder under `worlds/` is deleted, and then its entry in `levels.json`. The entry level and a level `config.json` declares are refused (`EntryLevelCannotDelete`, `ConfigLevelCannotDelete`), and so is a folder outside `worlds/` or one another level keeps its files in (`LevelFolderOutsideWorlds`, `LevelFolderShared`). When the folder fails to delete, the level stays detached in `levels.json` and `LevelFilesNotDeleted` carries the cause, so deleting it again finishes the job.
