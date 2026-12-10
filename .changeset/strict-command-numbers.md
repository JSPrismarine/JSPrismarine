---
'@jsprismarine/brigadier': patch
'@jsprismarine/commands': patch
---

`StringReader.readInt` takes digits and a sign only, within 32 bits, as Java's `Integer.parseInt` does, and refuses `1e3`, `1e400` and `2147483648`; `readFloat` refuses a number that reads as infinity, such as `1e999`. So `/time set 1e400` no longer puts `Infinity` in the level clock. An integer range refuses a bound that is not a whole number, such as the `abc` of `1..abc`, which used to compare as `NaN`.
