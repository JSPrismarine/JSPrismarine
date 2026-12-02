---
'@jsprismarine/mapping': patch
---

Answer Java's `isCollisionShapeFullBlock` for a Bedrock block state through the new `collisionFull` field of `bedrockBlockSupportOf`. Soul sand, mud, a honey block and a bottom slab do not fill their cell; stone, glass and leaves do.
