---
'@jsprismarine/prismarine': patch
---

Sub chunks, saved sections, biomes and scheduled ticks are encoded into buffers of the size they need. The serialized sub chunks a chunk keeps for the next client no longer hold about twice their content.
