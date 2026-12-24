---
'@jsprismarine/prismarine': patch
---

A finished chunk's Bedrock sections are packed straight from the merged blocks through one table per section, for the save and for the network alike. The order the network lists a section's blocks in follows from the persistent palette, so it no longer takes a walk of its own with a map lookup per block. The sections stay the same byte for byte.
