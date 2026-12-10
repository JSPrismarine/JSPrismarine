---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

`execute if blocks` and `unless blocks` refuse a region of more than 32768 blocks before reading one, as Java does, and hold only when every compared block matches: the comparison stops at the first block that differs, where it used to pass when any block matched. `CommandHost.world.compareRegions` returns the number of blocks compared, or `undefined` at the first one that differs. `/testforblocks` follows it and answers with BDS's "Source and destination are not identical" and "%d blocks compared". A masked comparison of an all-air source compares nothing and passes.
