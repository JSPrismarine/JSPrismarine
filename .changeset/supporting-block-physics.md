---
'@jsprismarine/prismarine': patch
---

Read the supporting block under an entity's box nearest its middle, as Java's `Entity.checkSupportingBlock` keeps in `mainSupportingBlockPos`, instead of only the block under the body's middle. A body straddling a block edge with its middle over air now bounces off the block the box rests on, such as a pig dropped onto a slime block's edge, and powder snow's frost slowdown applies while standing on such an edge. Resolves #4272.
