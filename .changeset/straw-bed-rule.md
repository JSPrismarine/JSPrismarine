---
'@jsprismarine/prismarine': patch
---

Follow each bed's own dimension rule. A straw bed reads `straw_bed_rule`, so it no longer sets a spawn in the Overworld. A bed blows up where its rule sets `destroy_on_use`, which the new `respawnBlockExplodesIn` answers, as Java's bed does.
