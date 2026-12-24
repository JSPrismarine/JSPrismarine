---
'@jsprismarine/features': patch
---

Some features no longer read blocks that decide nothing. A monster room reads the foot of its walls, its floor and its ceiling before it opens, a multiface growth looks at each side once however far it is told to search, and `freeze_top_layer` reads nothing in a world without `isColdEnoughToSnow`. Running a placement chain allocates less. The blocks placed and the random draws stay the same.
