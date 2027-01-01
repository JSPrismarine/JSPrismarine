---
"@jsprismarine/prismarine": patch
---

Make no sound for a melee blow a script or plugin cancels

A swing canceled through the `entityHurt` before-event or the `entityDamage` plugin event still played the weak attack sound to everyone near.
