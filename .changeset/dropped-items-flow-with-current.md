---
'@jsprismarine/prismarine': patch
---

Dropped item stacks now get carried along flowing water or lava, as Java's `ItemEntity` does at the end of `ItemEntity.tick`. A stack floating in fluid keeps most of its sideways speed and gains a small push downhill away from a source, so flowing water pushes a dropped item along the current instead of leaving it where it lay.
