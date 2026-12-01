---
'@jsprismarine/entities': patch
'@jsprismarine/item-behaviors': minor
'@jsprismarine/prismarine': patch
---

Fly firework rockets as Java 26.3's `FireworkRocketEntity` does. A rocket climbs for ten ticks a stage of flight plus Java's random extra, speeds up sideways unless it scrapes a wall, and explodes when its time is up, when it flies into a mob, or when it carries explosions and meets a block. A rocket with explosions hurts the living things within five blocks it can see, less the farther they are, and the player it boosts by the whole of it. Bedrock players see the rocket and its burst as the pinned Bedrock Dedicated Server shows them, and Java players see Java's.

A firework rocket used on a block sets off from just off the face, and one used in the air by a gliding player rides along with them and boosts the glide; any other use does nothing, as in Java. The entity overlay ships `minecraft:fireworks_rocket` with the `jsprismarine:fireworks_rocket` component that carries Java's numbers.

Breaking for `@jsprismarine/item-behaviors`: the firework rocket behavior performs a new `launch-firework` action, which names who set the rocket off and whether it rides with them, and `spawn-entity` no longer has `attachedTo`. A host's exhaustive switch over `ItemWorldAction` has to handle the new kind.
