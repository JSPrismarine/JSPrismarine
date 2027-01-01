---
"@jsprismarine/prismarine": patch
---

Multiverse keys `addons/multiverse.config.json` by each level's name instead of its UUID. A config an older release wrote, keyed by UUID, is upgraded in place on load and keeps its original beside the file. Bedrock same-dimension world changes now clear the client's cached chunks so biomes and lighting update when traveling between levels.
