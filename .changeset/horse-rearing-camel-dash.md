---
'@jsprismarine/prismarine': patch
'@jsprismarine/entity-goals': patch
---

Horses rear and camels dash, as on a Java server. A horse, donkey, mule, skeleton horse or zombie horse stands on its hind legs for 20 ticks when its rider jumps it, one blow in three, when it throws off a rider that failed to tame it, and now and then while idle. A saddled camel dashes on its rider's jump and refuses another until the 55-tick cooldown of its `minecraft:dash_action` runs out, then plays its dash-ready sound. Java clients see the horse's stand flag and the camel's dash data; Bedrock clients are sent neither yet.

`@jsprismarine/entity-goals`: `minecraft:behavior.run_around_like_crazy` calls the goal world's new optional `makeMad` after it throws a rider off.
