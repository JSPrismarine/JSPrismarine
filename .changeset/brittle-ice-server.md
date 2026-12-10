---
'@jsprismarine/prismarine': patch
---

The server runs a block's `onStepOn` with `standing` set every tick on the block 0.2 under each entity on the ground, as Java's `Entity.applyEffectsFromBlocks` calls `Block.stepOn`, so 26.4's brittle ice cracks under a player or a mob standing on it. A spectator touches no block, and a script component hears only an entity stepping into its block, as before. Block behaviors can now ask whether an entity type is in a Java entity type tag and whether a block tick is queued.
