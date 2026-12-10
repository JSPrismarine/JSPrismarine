---
'@jsprismarine/entities': patch
---

A component range now reads the `{ "min": …, "max": … }` object Bedrock's schemas call `FloatRange`, as 1.26.70's vanilla entities write it: a `minecraft:timer` `time`, a `minecraft:movement.jump` `jump_delay` and a `minecraft:attack` `damage`. Those read as 0 before, so 1.26.70's piglin turned into a zombified piglin on its first tick outside the Nether, and the zoglin's blow did no damage. A side the object leaves out reads the way one number does, in `parseTimeRange` and the attack's damage alike: a missing `max` is the `min`, and a missing `min` is 0.
