---
'@jsprismarine/prismarine': patch
---

A screen that closes and puts its stacks back into the player's inventory names each slot they went into: `SessionPresenter` gains `showPutBack`, which a Java client is sent as `Set Player Inventory Slot` before its inventory window, as vanilla does, and a Bedrock client as its inventory. `PlayerSession.sendInventory` takes the slots.
