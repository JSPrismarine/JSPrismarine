---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
---

Respawning the ender dragon no longer digs a hole down to the void around each pillar it rebuilds. The reset clears only the space around the pillar's top, as Java does. The rebuild still clears the pillar's square above the main island's usual surface height, as Java's does, so the island's ground stays but a block built there beside a pillar goes. The dragon now growls while the respawn prepares and summons, heard from the exit portal, and the pillar blasts make a sound. End crystal beams now show on Java clients. On Bedrock, a crystal whose beam is cleared stops drawing it. `JavaEntityDataIndex` gains `EndCrystalBeamTarget`, and a named sound can carry an audience radius.
