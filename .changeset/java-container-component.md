---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

A Java Edition slot carries `minecraft:container`, so a Java client sees what a container item holds, such as a chest picked with its data or a full shulker box. The server writes the slots up to the last one that holds something, as vanilla does, and reads the component back from a creative client's stack. `ShownStack` gains `contents`. A container item of more than 256 slots throws `JavaContainerTooManySlots`, whether read or written.
