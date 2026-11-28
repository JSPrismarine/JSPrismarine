---
'@jsprismarine/commands': patch
---

Read a target selector whose quoted argument holds a space, such as `kill @e[type=item,name="§cClick to turn on"]`. The selector argument cut its text at the first space and failed with "Unterminated quoted string".
