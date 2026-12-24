---
'@jsprismarine/block-behaviors': patch
---

Sea lantern no longer requires a support block. Its name matches 'lantern', so the lantern family treated it like a hanging or standing lantern and refused to place it in thin air or popped it when the block below went. In vanilla Java sea lantern is a plain block that needs no support. The lantern family's placement and neighbor-change hooks now check the block's own states — only a block with a `hanging` state needs support above or below it — so any other block whose name happens to match 'lantern' but is not a lantern is fixed too.
