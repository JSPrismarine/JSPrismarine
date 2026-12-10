---
'@jsprismarine/commands': patch
---

Add Java's `/worldborder` with its `add`, `center`, `damage amount`, `damage buffer`, `get`, `set`, `warning distance` and `warning time` forms, Java's feedback and Java's refusals. It reads and changes the border of the source's dimension through the new `WorldCommandHost.worldBorder`, which returns a `WorldBorderHost`. `columnArgument` reads a `minecraft:vec2` column, which the Java command data now parses with too.
