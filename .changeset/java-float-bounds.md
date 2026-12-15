---
"@jsprismarine/brigadier": patch
"@jsprismarine/commands": patch
---

Java float command arguments now refuse values past `Float.MAX_VALUE`, as Java does. The Java schema builder bounded an argument with no min or max to infinity, so a value such as the `1e39` in the issue parsed and rounded to infinity. It now bounds to `Float.MAX_VALUE`. `FloatArgumentType` compares the value rounded to a float, as Java reads it, and reports a refusal with the float messages ("Float must not be more than ...") instead of the integer ones.
