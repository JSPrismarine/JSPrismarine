---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Leave TNT unlit when `tnt_explodes` is off, as Java's `TntBlock.prime` does, instead of lighting it and removing the primed TNT before it explodes. The block world carries a new optional `tntExplodes` the server answers from the rule.
