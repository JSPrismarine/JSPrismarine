---
'@jsprismarine/entity-goals': patch
---

The ender dragon's first path node on each ring stands at z 0 rather than -0 under 26.4's rounding `Mth.sin`, as Java's int `Mth.floor` gives.
