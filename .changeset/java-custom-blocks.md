---
'@jsprismarine/prismarine': patch
---

A Java Edition player sees an addon's full-cube custom blocks. Each custom block state is sent as a spare `minecraft:note_block` state it borrows for good, recorded in `java-content.json`, and the converted resource pack draws that state as a cube over the block's `minecraft:material_instances` textures. Every real note block is sent as the one note block state the pack leaves vanilla. A custom block's item with no icon draws as its block. A block of another shape keeps its substitute, stone or air, and the console says how many states found no note block state to borrow.
