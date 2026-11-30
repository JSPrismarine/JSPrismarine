---
'@jsprismarine/block-behaviors': patch
---

Keep a bed's two halves in step as Java's `BedBlock.updateShape` does. A half breaks when the block beside it is not its own other half, and it takes whether the bed is occupied from that half.
