---
'@jsprismarine/lighting': patch
---

A light flood compares a lit block with all six neighbors at once, through the new `LightSection.darkerAround`, and looks up the chunk and the section only for a step that leaves the section. Light levels and the order the work is done in are unchanged.
