---
"@jsprismarine/commands": patch
"@jsprismarine/prismarine": patch
---

Fix custom addon-provided gamerules not being settable with `/gamerule`

A namespaced custom gamerule registered by an addon, such as `inventorylock:locked`, had no literal branch in the `/gamerule` command tree, so typing `gamerule inventorylock:locked true` failed with a syntax error. The command tree now falls through to any rule name not already spelled by a literal, reading and writing it through the host. The host's `getGameRule` and `setGameRule` fall through to `CustomGameRules` for addon-registered rules that `GameRuleManager` does not hold.
