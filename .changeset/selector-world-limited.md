---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

A selector with `distance`, `x`, `y`, `z`, `dx`, `dy` or `dz`, or Bedrock's `r` and `rm`, matches only entities in the source's dimension, as Java's `setWorldLimited` does. `@a[distance=..5]` from a Nether command block used to match an Overworld player at the same coordinates. A script's `runCommand` and its selector queries in a level other than the entry level run in that level's dimension, so such a selector reaches that level's entities.
