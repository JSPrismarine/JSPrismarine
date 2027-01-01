---
"@jsprismarine/prismarine": patch
---

Apply the `pvp` game rule to every blow a player is answerable for

With `/gamerule pvp false` only melee hits between players were stopped, while arrows, tridents and harming potions still hurt. The rule now turns aside each of them, as Java's `ServerPlayer.hurtServer` does.
