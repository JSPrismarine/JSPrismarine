---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Keep a chest shut under a block that conducts redstone, as Java's `ChestBlock` and `EnderChestBlock` do. A double chest stays shut when either half is covered. The new `chestOpeningBlocked` rule decides this, and the click is still taken.
