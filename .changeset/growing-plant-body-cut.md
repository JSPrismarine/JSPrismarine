---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': minor
---

Kelp, cave vines and twisting and weeping vines whose plant beyond them is cut away become the head of the plant at an age drawn afresh below 25, as Java's `GrowingPlantBodyBlock` does, so a cut plant can grow again. A cave vine keeps its berries (#3993).

`BlockNeighborChangedEvent` gains an optional `previous`, the neighbor before the change, and the block-behaviors harness's `neighborChanged` takes it. The server reports it for every write that notifies its neighbors: `ContentBlockAccess.notifyNeighbors` takes the block the change replaced, and `ServerBlockWorld` gains `notifyNeighbors`, which passes it on.

Breaking: code outside this package that implements `ServerBlockWorld` has to add `notifyNeighbors`.
