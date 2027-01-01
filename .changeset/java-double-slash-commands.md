---
"@jsprismarine/prismarine": patch
---

Run commands whose names start with a slash, such as `//set`, for Java Edition players

A Java client drops the first slash of the line it sends, and the server dropped the second, so a behavior pack's `//set` ran as `/set`.
