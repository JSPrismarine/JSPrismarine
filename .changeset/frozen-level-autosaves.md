---
'@jsprismarine/prismarine': patch
---

A level keeps autosaving while the server is frozen with `/tick freeze`. The save is now paced by the server tick, which keeps counting while frozen, rather than the level clock, so the chunks players change and the writes the unload pass holds during a freeze are committed on schedule. Each level cuts its autosave on a tick of its own within the two-minute interval, derived from its id, so the levels do not all save on the same tick.
