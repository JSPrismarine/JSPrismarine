---
'@jsprismarine/commands': patch
---

`/tickingarea add` refuses a box of more than 100 chunks with Bedrock's "Ticking area contains more than 100 chunks, ticking area is too large and cannot be created.", before the host walks a chunk of it. A box as wide as the world used to build trillions of chunk entries in one call and save the area, so a restart did it again.
