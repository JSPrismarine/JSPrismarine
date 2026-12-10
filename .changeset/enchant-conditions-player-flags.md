---
'@jsprismarine/prismarine': patch
---

An enchantment requirement in the `enchanted_damage` context now sees a player's `minecraft:flags` and player fields, such as `is_sneaking` and `is_sprinting`, whether the player is the one hit or the attacker. `damage_protection`, `damage`, `knockback`, `post_attack` and `damage_immunity` requirements that read them used to never match a player.
