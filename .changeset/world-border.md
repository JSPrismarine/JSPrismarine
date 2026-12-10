---
'@jsprismarine/prismarine': patch
---

Each dimension has a world border, ported from Java's: a center and a size that can grow or shrink over game ticks, a warning distance and time, and damage per block past a buffer. The level's save keeps each dimension's border, and a Java client is shown its dimension's border at join, on a change of world and on a respawn, and each change after. A Bedrock client has no border to draw.
