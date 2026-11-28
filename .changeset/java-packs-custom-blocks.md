---
'@jsprismarine/java-packs': patch
---

`convertResourcePacks` draws custom blocks on borrowed vanilla states: each block in `content.blocks` gets a `blockstates/` override that keeps its vanilla state's model and draws each borrowed state as a cube over the face textures it names in `textures/terrain_texture.json`. A texture outside `textures/blocks/` joins the block atlas by name. A custom item with no icon can draw as a block model through `block`, and its `icon` is now optional. The report counts the block models each pack drew. `JAVA_PACK_CONVERTER_VERSION` is 3.
