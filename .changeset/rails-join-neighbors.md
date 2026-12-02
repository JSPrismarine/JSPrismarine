---
'@jsprismarine/block-behaviors': patch
---

Join rails to their neighbors as Java's `RailState` does. A rail placed beside other rails turns to run into them and turns them to run into it: two rails at a right angle make a plain rail curve, and a rail one block higher makes it slope up. Powered, detector and activator rails join the same way but stay straight. A plain rail where three rails meet turns toward the south and the west while a redstone signal reaches it, and back toward the south and the east once none does, when a redstone component beside it changes. A slope breaks when the block holding its high side goes.

A detector rail now checks that it can survive before it powers, tells the rails it joins when its power changes, and looks for a minecart already on it when placed. `WorldActions` has a new optional `isSignalSource`, which a host answers for the redstone components.
