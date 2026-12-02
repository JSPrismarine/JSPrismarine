---
'@jsprismarine/prismarine': patch
---

A crafter's slots can be turned off and on from both editions. Bedrock's `PlayerToggleCrafterSlotRequest` and Java's `Change Container Slot State` decode into the `toggleCrafterSlot` intent, whose handler keeps the state on the crafter's block entity under Bedrock's `disabled_slots` tag, so every Bedrock client holding the chunk is sent the change, and shows each player with the crafter open the slot's state. A slot that is off takes no stack, from a Java click or from Bedrock's `ItemStackRequest`, and a slot that holds a stack stays on, as vanilla's does. A Java client opens a crafter under `minecraft:crafter_3x3`, and a click in it applies. `toggleCrafterSlot` runs in the input lane now.
