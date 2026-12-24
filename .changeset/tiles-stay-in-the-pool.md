---
'@jsprismarine/prismarine': patch
---

Terrain tiles and feature patches stay with the generation workers, which are the only ones that read them. The server thread receives the list of blocks each is made of instead of about 200 KB a chunk, and a generated chunk's biomes arrive packed.
