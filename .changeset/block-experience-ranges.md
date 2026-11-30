---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Give the experience Java gives for breaking a block: ores draw from their own range (coal 0 to 2, diamond and emerald 3 to 7, redstone 1 to 5), a sculk sensor and a shrieker give 5, and silk touch or a creative break gives none. Block break events carry a new `dropsExperience` flag the server sets for a survival break with the right tool.
