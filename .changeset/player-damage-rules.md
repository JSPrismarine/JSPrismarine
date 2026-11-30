---
'@jsprismarine/prismarine': patch
---

Apply the `drowning_damage`, `fall_damage`, `fire_damage` and `freeze_damage` rules as Java does: with one off, a player takes no blow of the damage types in its tag, whatever caused it, and a mob takes them as before. Before, only `fire_damage` was read, and it spared mobs as well.
