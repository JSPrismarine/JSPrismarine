---
'@jsprismarine/prismarine': minor
'@jsprismarine/structures': patch
'@jsprismarine/features': patch
---

Place structures the way Java's generator does. Village streets and farms now match Java's for the same seed:
- A village street drops onto the terrain as it was after carving, not onto the floor of a house or well another piece just built, and it may lay a path over a farm as Java's does.
- A block a structure placed reads back as its Java state, so a later street sees a path rather than an unknown block.
- Jigsaw feature elements run their placed feature, and a list element is one piece.
- A chest or barrel draws its loot seed from the piece's random, which keeps the trees and piles after it in step.
- A shipwreck draws its wood from its position.
- Desert pyramids sink to the lowest ground under them, and jungle temples and swamp huts settle on the ground of the chunk they start in.
- Nether fossils and ocean ruins turn about their own corner, and each igloo piece settles on its own column.
- Desert pyramids and jungle temples are Java's pieces block for block, with the pyramid's cellar and its suspicious sand.
- Ocean ruins draw their size, integrity and satellite ruins as Java's do, and hide suspicious sand and gravel.
- A ruined portal places itself whole from the chunk holding its center, with Java's netherrack spread, drips, vines and leaves.
- Stairs, fences, panes, walls and doors from a structure template settle against their neighbors, and a fence joins the back of a stair. A door half with no door beside it becomes air.
- A template block placed in or beside still water takes the water in, as Java's `APPLY_WATERLOGGING` does, so a shipwreck's stairs and slabs are waterlogged. The trial chambers keep theirs dry.
- A jigsaw list places every member from the same template position, stops at the first member that fails, gives its members its own projection, and takes its connectors from its first member.
- A template placed without a known shape turns the blocks around it toward it first, so a fence beside a new wall joins it. An empty template places nothing and stops a list.
- A pool element's own `override_liquid_settings` wins over its structure's, and a feature element may define its placed feature inline.
- Disks, lakes and fallen trees mark the blocks resting on what they replace for the chunk's final settle, as Java's `markAboveForPostProcessing` does.

`StructureBuildContext` takes a required `startRandom`, the stream the start chunk's decoration hands the structure, so code that builds a context has to supply one. `StructureTemplateStore.prepared` and `javaBlockOf` take an optional palette variant, and `StructureWriter` optional `seed`, `placeFeature`, `regionRandom`, `chunkBox`, `widened` and `isFaceSturdy` members. `StructureWriter.setBedrockBlock` takes an optional `waterlogged` flag, `StructureWriter.placeFeature` takes a feature written inline as well as an identifier, and `TemplatePiece.place` answers whether the template had anything to place. `StructureTemplateStore.template` takes an optional palette variant. `TemplatePieceOptions` takes optional `wholeFromCenterChunk` and `waterlogging`. `GenerationRegion` gains `holdsColumn`.

`@jsprismarine/structures` exports `shuffled` and `worldPositionalRandom`, and a `./jigsaw` entry point exports `poolElementCorner`, `elementWaterlogs` and the `PlacedFeatureReference` and `LiquidSettings` types; `PoolElement.feature` may be an inline definition and `PoolElement.liquidSettings` is new. Its `block_age` processor turns the stairs it draws a facing for with the template, and `parseTemplatePool` gives a list's members the list's projection.

`@jsprismarine/features`' `FeatureLoader.placedFeature` reads a placed feature named by identifier or written inline, and `markAboveForPostProcessing` is new.
