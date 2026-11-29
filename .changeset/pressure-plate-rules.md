---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/entities': patch
'@jsprismarine/prismarine': patch
---

Pressure plates follow Java's rules. A stone or polished blackstone plate senses only living entities, so a dropped item or an arrow no longer presses it; wooden and weighted plates still sense every entity. A plate needs a block below whose top face is rigid or holds a post at its center, so placing one on another plate is refused instead of dropping it, and a plate on a fence or a wall stays. `WorldActions` gains an optional `isLivingEntity`, and `@jsprismarine/entities/javaStats` exports `isJavaLivingEntity`, which the server uses to answer it.
