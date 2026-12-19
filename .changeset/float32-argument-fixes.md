---
"@jsprismarine/brigadier": patch
"@jsprismarine/commands": patch
---

`FloatArgumentType` uses finite binary32 bounds by default, rejects values that overflow to infinity, and formats bounds with Java's shortest float representation.
