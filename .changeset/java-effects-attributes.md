---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

Show a Java client its own status effects, with their icons and the time they have left, and its attributes: its speed with Speed, Slowness and the sprint applied as Java's modifiers, its maximum health, knockback resistance and luck. A player's effects go through the presenter's new `showStatusEffect` for both editions, and `showAttributes` takes the effects and sprint beside the attributes, so `PlayerSession` no longer builds a Bedrock effect packet itself.
