---
'@jsprismarine/math': patch
'@jsprismarine/entity-goals': patch
---

Java's `Mth.sin` and `Mth.cos` find their table entry with an integer mask instead of two remainders, and an angle too large for a safe integer no longer goes through a `BigInt`. `MthTrig` is a class now: call `trig.sin(angle)` and `trig.cos(angle)` on the lookup `mthTrig` returns rather than taking the functions out of it. The ender dragon asks for that lookup once a step instead of for every angle. The values are the same.
