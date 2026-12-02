---
'@jsprismarine/structures': minor
---

Draw structure processor randomness where Java draws it. A `rule` processor seeds its stream from each block's position, `block_rot` and `block_age` from the block's position unless the placement sets a random, and `capped` from the world seed at the template's position. Each block runs the whole chain before any finalizing pass, and `capped` caps over the blocks that survived. `ProcessorContext.random` is optional and means the placement's own random, and the context takes the world `seed` and Java's `templatePosition`. `positionSeed` and `positionalRandom` are exported.
