---
'@jsprismarine/prismarine': minor
---

Pick a block into the hand for Bedrock and Java players. A stack of the block's item in the hotbar is selected, and one elsewhere in the inventory trades places with a hotbar slot. A creative player who carries none is given one. A script that sets a player's selected slot now reaches a Java player too.

Breaking: `SessionPresenter` gains a required `showHeldSlot(slot)`, so a presenter written outside this package has to implement it to type-check.
