---
'@jsprismarine/prismarine': patch
---

Drop nothing, and give no experience, when a player breaks a block with `block_drops` off, as Java's `Block.popResource` does. A container still spills what it held. Before, only blasts and mob griefing read the rule.
