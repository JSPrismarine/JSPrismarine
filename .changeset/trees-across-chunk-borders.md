---
'@jsprismarine/prismarine': patch
---

Trees that grow across a chunk border keep their trunks. Each chunk decorates against its neighbors' bare terrain, and the merge used to lay a neighbor's writes over whatever the chunk's own trees placed, so a neighbor's leaves cut through trunks and two canopies swapped halves across the border. The merge now applies every chunk's writes in one order, north to south and west to east, and a later write yields to a block an earlier one placed unless a tree could grow through it, as Java's `TreeFeature.validTreePos` decides.
