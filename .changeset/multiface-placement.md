---
'@jsprismarine/block-behaviors': patch
---

Place glow lichen, sculk veins and resin clumps on the first face nearest the look that has a block to cover, as Java's `MultifaceBlock` does, read their faces in Bedrock's direction order, and take off only the face that lost its support.
