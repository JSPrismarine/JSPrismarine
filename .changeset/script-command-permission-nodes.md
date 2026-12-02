---
'@jsprismarine/prismarine': minor
---

A command an addon's script registers now has a permission node named after it, such as `jsp:tpsbar`. Granting that node in `permissions.json`, for example to the `default` group, lets a player run the command whatever level the script asked for, and a negation such as `-jsp:tpsbar` takes it away, even from an operator. When no entry names the node, the command's level decides, as before. `PermissionManager.decisionOf` returns a player's grant or negation of a node, or undefined when no entry names it. `PlayerCommandSender` now requires `permissionDecision(node)`, so an implementation of it must add that method.
