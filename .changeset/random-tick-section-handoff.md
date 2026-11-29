---
'@jsprismarine/prismarine': patch
---

Random ticks no longer look each ticking section's chunk up again. The world already holds the chunk when it lists the sections to draw from, and now hands each section over with its corner, so a tick makes one chunk lookup fewer per ticking section of every simulated chunk.
