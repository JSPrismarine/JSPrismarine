---
'@jsprismarine/packs': patch
'@jsprismarine/math': patch
'@jsprismarine/worldgen': minor
'@jsprismarine/features': minor
'@jsprismarine/chunkgen': minor
'@jsprismarine/entity-goals': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Copied Java code now runs as the Java release the server targets, not always as 26.3. Behavior gates compare the target's data version, which moves with every snapshot and pre-release, where grammar gates keep comparing the data pack format major.

- `@jsprismarine/packs/javaDataTarget` exports `readsSince`, the one gate helper for both kinds.
- `@jsprismarine/math/javaMth` holds Java's `Mth.sin` and `Mth.cos`: `TRUNCATING_MTH_TRIG` (26.3), `ROUNDING_MTH_TRIG` (26.4) and `mthTrig(dataVersion)`. World generation, the ender dragon's flight, block placement and explorer map previews read it, so a server running the 26.4 preview carves, flies, faces placed blocks and draws maps with 26.4's rounding lookup.
- `GoalWorld` in `@jsprismarine/entity-goals` and `WorldActions` in `@jsprismarine/block-behaviors` gain an optional `javaDataVersion()`, which the server fills from the world's release.
- The server's worldgen registries carry the release's `dataVersion`, and `Level.getJavaTarget()` returns the level's target.

Breaking: `@jsprismarine/worldgen` no longer exports `MthTrig`, `TRUNCATING_MTH_TRIG`, `ROUNDING_MTH_TRIG`, `mthTrig`, `mthSin`, `mthCos` or `SINCE_ROUNDED_MTH_TRIG`; import them from `@jsprismarine/math/javaMth`. `parseCarver`'s third argument is the target's data version, not its format. `FeatureLoader` in `@jsprismarine/features` takes `dataVersion` in place of `format`. `generationPyramidFor` in `@jsprismarine/chunkgen` takes the target's data version, and `SINCE_NOISE_BIOMES_STATUS` is the data version 5130.
