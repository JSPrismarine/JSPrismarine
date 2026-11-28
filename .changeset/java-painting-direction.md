---
'@jsprismarine/prismarine': patch
---

A Java client no longer drops its connection when a painting comes into view. `Spawn Entity` now carries the direction the painting faces, where it carried 0 (down) for every entity and the client refused a painting that does not face a wall. `ShownEntityFacts` gains an optional `facing` for a hanging entity.
