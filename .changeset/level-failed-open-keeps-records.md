---
'@jsprismarine/prismarine': patch
---

A level whose save fails to open, such as one with a record that does not decode, now closes without saving and leaves the manager at once. Before, the failed start or the shutdown saved it with the defaults it never replaced, which deleted its scoreboard, dynamic properties, command storage, maps and structure references and reset its clock in `level.dat`. `Level.save()` and `Level.saveWorlds()`, which a management `save` and a world's own save call, now wait for the level to finish opening and skip a level whose open failed, so a save during an attach or create no longer writes the defaults over the stored records.
