---
'@jsprismarine/features': patch
'@jsprismarine/prismarine': patch
---

The ore feature works a vein's cells out in number arrays it keeps from one vein to the next, and reads and writes them by block number in a world that offers `FeatureWorld.bulk`, a new optional member that the server's decoration world provides. It tests each distinct block against its targets once instead of at every position, through the new optional `BlockReplacement.targetState`, and asks again only where the height decides, as it does for tuff. The draws it makes and the blocks it places stay the same.
