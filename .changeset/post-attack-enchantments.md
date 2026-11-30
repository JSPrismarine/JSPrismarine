---
'@jsprismarine/prismarine': patch
---

Run the `post_attack` enchantment effects after a landed melee blow, as Java does: Fire Aspect sets the victim alight for 4 seconds a level, and Thorns on the victim's armor hurts the attacker for 1 to 5 at 15 percent a level. Their chance rolls now draw from the server's random source; before, the rolls drew a fixed 0.5, so Thorns could never fire.
