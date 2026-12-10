---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

A command that does nothing fails instead of returning 0. `report` throws the message through `fail` when its count is 0 or less, and `answer` is the new helper for a command whose 0 is a success, such as `/function` returning 0, `/loot` that drops nothing and `/time add` landing on tick 0. `execute if` and `unless` run on their own fail with Java's "Test failed" (or "Test failed. Count: N") and say "Test passed" when the condition holds. So a command block running `execute if entity @e[type=zombie]` with no zombies counts no success and the conditional block behind it stays off, and `execute store success` stores 0. `/setblock` that places nothing fails with Java's "Could not set the block" or BDS's "The block couldn't be placed" instead of sending "Placed the block" as an error, and a script's `runCommand` of it counts no success, as on BDS. `/summon` that summons nothing, `/time set` of a negative count or an unknown time marker, and `/clone filtered` of a block tag fail the same way.
