---
'@jsprismarine/prismarine': patch
---

Land no critical hit while sprinting or blinded, as Java's `Player.canCriticalAttack` refuses one. The new `./entity/criticalHit` entry point decides it.
