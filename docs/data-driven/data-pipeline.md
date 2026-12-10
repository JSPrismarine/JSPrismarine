---
title: The data pipeline
group: Documents
category: Guides
---

# The data pipeline

The data-driven system runs on tables generated from upstream publications: Mojang's Bedrock
Dedicated Server zip, Mojang/bedrock-samples, the Java Edition server jar, SpyglassMC/vanilla-mcdoc
and GeyserMC's mapping tables. The pipeline that turns those publications into committed goldens and generated data has
five stages, owned by `@jsprismarine/bedrock-data` (in `packages/bedrock-data/`) with the mapping
generators in `packages/mapping/`. This page documents the stages as they exist in code today;
[the plan](../plans/data-driven-vanilla.md) (section 6) describes where later phases extend them.

## Pin

`packages/bedrock-data/sources.json` is the manifest. Every entry is a version, a URL and a hash,
so a build is reproducible and an edition bump is an edit to this one file. The pins:

- `bds`: the Linux Bedrock Dedicated Server <!-- fact:bds.version -->1.26.70.3<!-- /fact --> zip, the only publication with features,
  feature rules, structures and worldgen data, with its measured sha256.
- `bedrockSamples`: Mojang/bedrock-samples at tag <!-- fact:samples.tag -->v1.26.70.3<!-- /fact -->, the plain-JSON publication of the
  vanilla packs, read for data the BDS zip stores as undocumented binary.
- `javaServer`: the Java Edition server jars, one per release id under `versions`, each with
  Mojang's own sha1 from piston-meta plus a measured sha256. `defaultVersion` is the release the
  server runs, <!-- fact:java.version -->26.4<!-- /fact -->. One entry may carry `"preview": true` for a snapshot or pre-release
  tracked ahead of the default; loading the manifest fails when two entries do, or when the
  preview is not newer than the default. The jar's data generator emits the vanilla datapack and
  the reports.
- `vanillaMcdoc`: the SpyglassMC/vanilla-mcdoc commit the Java half of the pack loader validates
  datapack JSON against, through `@spyglassmc/mcdoc`.
- `geyserMappings`: the GeyserMC/mappings commit the mapping tables are generated from.

No third-party dump of the Bedrock tables is pinned. The item table, item components, creative
menu and actor list are generated from the join packets a capture of the pinned server records,
as [ADR 0019](../adr/0019-bedrock-data-comes-from-bds.md) explains.

Every Java script in `packages/bedrock-data`, the dumper in `utils/java-dump/run.mjs` included,
works on `defaultVersion` unless `--java <release>` names another pinned release, and reads the JDK
it needs from the jar's own `version.json`. `fetch:sources` downloads only the selected jar.

## Fetch

```sh
pnpm --filter @jsprismarine/bedrock-data run fetch:sources
```

This downloads each source into `node_modules/.cache/jsprismarine/<source>/<version>/`, verifies
the hash before unpacking, and skips sources whose verified content is already cached. It then
writes `packages/bedrock-data/pack-hashes.json`, a sha256 per top-level folder of each source, so a
version bump shows in review which folders actually changed.

For offline work, five environment variables point the pipeline at local copies and bypass the
download: `JSP_BDS_PATH`, `JSP_JAVA_JAR_PATH`, `JSP_BEDROCK_SAMPLES_PATH`,
`JSP_VANILLA_MCDOC_PATH` and `JSP_GEYSER_MAPPINGS_PATH`.

## Compose

```sh
pnpm --filter @jsprismarine/bedrock-data run datagen:java
```

This runs Mojang's data generator (`net.minecraft.data.Main --server --reports --all`) against the
fetched Java server jar, whose sha1 it re-checks against `sources.json` before executing it. One
run writes both halves of the Java data, into the same cache the fetch stage uses:

- `node_modules/.cache/jsprismarine/vanilla-datapack/<version>/`, the vanilla datapack, <!-- fact:java.datapack.files -->8771<!-- /fact --> files.
  `@jsprismarine/packs` loads it as the Java member of the pack stack, the overworld generator
  reads its `worldgen/*` registries and block tags, and the loot, advancement, predicate,
  enchantment and feature corpus suites read it.
- `node_modules/.cache/jsprismarine/java-reports/<version>/generated/reports/`, the data reports,
  <!-- fact:java.reports.files -->1695<!-- /fact --> files. The mapping and item table generators read them, and the overworld generator reads
  `biome_parameters` from them, the <!-- fact:java.reports.climateBoxes -->7595<!-- /fact --> climate boxes that exist nowhere else.

The generator writes no `pack.mcmeta`, so the step writes one from the `pack_version` the jar
declares in its `version.json` (<!-- fact:java.dataPackFormat -->129.0<!-- /fact --> for <!-- fact:java.version -->26.4<!-- /fact -->). That file is what marks the directory as a
loadable datapack for every reader above. Beside it, the step writes its own `version.json` with
the release id, the JDK, the data pack format and the data version the jar declares, which
`readGeneratedJavaVersion` in `@jsprismarine/bedrock-data/sources` reads. `ensure:worldgen` writes
that file into a cache generated before it existed, without running the generator again. The
jar's `version.json` also names the JDK it needs
(Java <!-- fact:java.jdk -->25<!-- /fact --> for <!-- fact:java.version -->26.4<!-- /fact -->), found through `JSP_JAVA_HOME`, `JAVA_HOME` or, on macOS,
`/usr/libexec/java_home`.

A second run is a no-op once both directories hold the files the step checks for; `-- --force`
regenerates. The output is Mojang's content and stays in the gitignored cache.
`JSP_VANILLA_DATAPACK` and `JSP_JAVA_REPORTS` point consumers at a copy produced elsewhere.

On the first server boot, `@jsprismarine/packs` composes the vanilla behavior pack's brarchive
layers, the block and entity overlays, and the Java datapack. It writes the resulting definitions
and diagnostics to one V8 file at
<!-- fact:packs.vanillaPrefixCacheFile -->`node_modules/.cache/jsprismarine/composed-vanilla-prefix.v13`<!-- /fact -->. Warm boots read that prefix from the
file, then load world and plugin packs on top. The cache key includes the resolved vanilla source
paths, the `@jsprismarine/packs` version, the structural validator key, and a content hash of the
overlay files. A source path or package version change, or an overlay edit, rebuilds the cache.
Corrupt cache files produce a warning and a fresh composition. The fetch stage still hashes each
source's folders into `pack-hashes.json` for review when an upstream pin changes.

## Dump

```sh
pnpm --filter @jsprismarine/bedrock-data run dump:java
```

This is a capture-time task, run on a Java version bump rather than on every build. It downloads
the pinned server jar through the piston-meta manifest chain, verifies its sha1, unpacks the
bundler, compiles `utils/java-dump/DumpJavaData.java` against the server classes, runs it, and
rewrites the goldens under `packages/bedrock-data/src/jsp/java/<release>/`, the default release
unless `--java <release>` names another:

- `block_properties.json`: the per-state block properties no Mojang report carries (hardness, blast
  resistance, friction, light, map color, sound type, push reaction and the rest) for all 1286
  blocks, with state-invariant values once per block and per-state differences under
  `stateOverrides`.
- `block_support.json`: each block state's legacy solid flag (`BlockState.isSolid`) and whether
  each of its six faces is sturdy for the full, center and rigid support types
  (`BlockState.isFaceSturdy`), packed into one integer per state in Java's state order and run-length
  encoded per block. The file names its faces and support types, which give the bit layout: the
  solid flag in bit 0, then one bit per face for each support type in turn. The survival rules
  of signs, ladders, bells, lanterns and the other attached blocks read these facts, as do the
  fluid source and portal floor rules.
- `entity_attributes.json`: the default attribute values, dimensions and category for the <!-- fact:java.entityAttributes -->94<!-- /fact --> entity
  types with an attribute supplier.
- `entity_navigation.json`: the path navigation class and flags each mob type starts with.
- `entity_tracking.json`: how far and how often each entity type is synced to the players tracking it (`clientTrackingRange`, `updateInterval`, `trackDeltas`).
- `sounds.json`: the events each block sound type plays, each block's sound type, and each living entity's sound source, volume and ambient, hurt and death sounds.

The dumper needs a JDK matching the jar's class file version (Java <!-- fact:java.jdk -->25<!-- /fact --> for <!-- fact:java.version -->26.4<!-- /fact -->). It shares the
search in `utils/java/jdk.ts` with the compose stage, which looks at `JSP_JAVA_HOME`, `JAVA_HOME`
and, on macOS, `/usr/libexec/java_home`. `src/javaGoldens.test.ts` checks the shape and counts of
the files.

```sh
pnpm --filter @jsprismarine/bedrock-data run dump:java-goals
```

`entity_goals.json` comes from a second capture that needs no JDK. `utils/java-goals/run.ts` reads
the pinned jar's class files and runs each mob's `registerGoals` symbolically. It writes an entry
for each of the <!-- fact:java.entityMobs -->91<!-- /fact --> Java mob types, with the goals of the
<!-- fact:java.entityGoals -->69<!-- /fact --> that register any and the arguments each goal ends up
holding, and an empty list for the rest. A class literal is written with every entity type it
covers, and an item predicate with the item tags and items its code reads. The server makes each
vanilla file's goal list match it and writes those arguments into the goal bodies
([ADR 0024](../adr/0024-java-decides-server-decided-goal-parameters.md) and
[ADR 0034](../adr/0034-java-decides-which-goals-a-mob-runs.md)). The parity suite reads the
jar with the same code, and `utils/java-goals/capture.test.ts` fails when the committed file no
longer matches the jar.

```sh
pnpm --filter @jsprismarine/bedrock-data run dump:bedrock
```

This is the Bedrock half, run on a Bedrock version bump and weekly. It copies the fetched server
into `node_modules/.cache/jsprismarine/bds-run/<version>/` rather than starting it inside the
extracted archive, makes the binary executable (the zip reader writes every entry as a plain
file), sets `content-log-console-output-enabled=true`, which is the only channel a behavior pack
has, and runs three passes with a fresh world each:

- `dump` loads the dump behavior pack and writes one file per Script API registry into
  `src/jsp/bedrock/`: the block types with their tags and water rules, the per-block state
  domains, the item table with its components, the entity components and bounding boxes, and the
  biome, effect, enchantment, dimension and potion lists.
- `refworld` generates the reference region through ticking areas, stops the server cleanly so
  the world reaches disk, and reduces the save to `src/jsp/reference_world.json`.
- `packets` logs a client in with `packages/client/tools/capture-server-data.mjs` and rewrites
  the item table, the data-driven block definitions, the jigsaw rules and the biome definitions,
  plus the raw payloads of the engine tables this repository has no decoder for yet under
  `src/jsp/packets/`.

The job runs on Linux x86-64, which is the zip `sources.json` pins, and refuses anywhere else.
`.github/workflows/capture.yml` runs it weekly and on a change to `sources.json`, and opens a
pull request when a golden moved.

`packages/bedrock-data/utils/bedrock-dump/region.ts` defines the reference region: a fixed seed,
the Overworld, and 400 chunks at the world origin, split into ticking areas of a hundred chunks
because that is the engine's limit. The golden carries a sha256 per chunk of the heightmap, the
3D biome arrays, the topmost non-air block name per column and the layer 0 block states, plus
whole arrays for sixteen chunks and one block histogram for the region. Those are the rows
Phase 4's exit criteria name.

## Generate

Three generators turn the fetched sources and committed goldens into the tables the server reads.

```sh
pnpm --filter @jsprismarine/bedrock-data run generate
```

runs `utils/build.js`, which reads the committed captures under `packages/bedrock-data/src/jsp/` and
writes the JSON files under `packages/bedrock-data/src/generated/` (gitignored, regenerated by every
build). It downloads nothing, and it refuses to emit when two captures disagree on a name.

```sh
pnpm --filter @jsprismarine/mapping run generate:tables
```

regenerates the committed mapping tables under `packages/mapping/src/tables/<release>/` for the
Java release `--java` names, the default when absent, and the Bedrock protocol `sources.json`
pairs with it, from the fetched
sources: GeyserMC's `blocks.nbt` joined against Mojang's `reports/blocks.json`, GeyserMC's
`items.json` and `biomes.json`, and this repository's own BDS captures as the Bedrock source of
truth. When the Java reports are missing from the cache, the generator runs Mojang's data generator
against the hash-verified jar, which needs a JDK of at least version 25. It refuses to emit when
any Java identifier has neither a mapping nor a reviewed loss entry, or when any produced Bedrock
state is missing from the pinned palette.

```sh
pnpm --filter @jsprismarine/mapping run generate:block-properties --java <release>
```

flattens the release's Java block property golden through the block mapping into
`packages/mapping/src/tables/<release>/blockProperties.json`, keyed by Bedrock state, for the
default release when `--java` is absent. It then rewrites
`packages/mapping/src/tables/blockPropertyTables.ts`, which imports every pinned release's table,
so `blockPropertiesOfRelease` can read the release a world runs. It needs only committed inputs,
no fetched sources.

```sh
pnpm --filter @jsprismarine/mapping run generate:block-support
```

checks the Java block support golden against the release's block table and writes it to
`packages/mapping/src/tables/<release>/blockSupport.json`. The table stays keyed by Java state:
`bedrockBlockSupportOf` reads a Bedrock state through the Java state `bedrockBlockStateToJava`
picks for it, so a stair whose Java shape Bedrock does not keep answers as the straight stair the
server reads it as.

## Running the server from the pipeline

The data-driven overworld generator reads both halves of the Java data, so a development server
needs the fetch and compose stages before `pnpm dev`:

```sh
pnpm --filter @jsprismarine/bedrock-data run fetch:sources
pnpm --filter @jsprismarine/bedrock-data run datagen:java
pnpm dev
```

Without them the generator throws and names those two commands, and the pack stack reports the
Java vanilla datapack as missing.

## A version bump, step by step

A Java release or snapshot is brought up with the java-bringup skill
(`.agents/skills/java-bringup/SKILL.md`). It pins the jar under `javaServer.versions`, generates the
release's datapack, reports and goldens with `--java <release>`, runs `java:diff <old> <new>` for
the delta, regenerates the tables under each `<release>` directory, and proves the result with
`pnpm run bringup:java --java <release>`. `defaultVersion` moves to the new release only once it is
the one the server runs. [Java versions](../guide/java-versions.md) covers what a server operator
sees of that.

A Bedrock version bump takes these steps:

1. Add the new version under `bds` in `packages/bedrock-data/sources.json` with its URL and hashes,
   and move the `bedrockSamples` tag to match.
2. Run `pnpm --filter @jsprismarine/bedrock-data run fetch:sources` and review the
   `pack-hashes.json` diff to see which upstream folders changed.
3. Run `pnpm --filter @jsprismarine/bedrock-data run dump:bedrock` on a Linux x86-64 machine (or let
   `.github/workflows/capture.yml` run it and open the pull request), then run
   `pnpm --filter @jsprismarine/bedrock-data run generate`.
4. Run `pnpm --filter @jsprismarine/mapping run generate:tables`,
   `pnpm --filter @jsprismarine/mapping run generate:block-properties` and
   `pnpm --filter @jsprismarine/mapping run generate:block-support`, then review the table
   diffs. New losses must be added to the reviewed loss lists before the generator will emit.
5. Run the mapping property tests and the parity suite (`pnpm run test`); they fail on any
   unreviewed gap.

The protocol-bringup skill (`.agents/skills/protocol-bringup/SKILL.md`) covers the protocol side of
the same bump.

## Licensing

The pipeline fetches Mojang's content (the BDS zip, bedrock-samples, the Java server jar) per
install, verified against the pinned hashes, rather than redistributing it; both editions fall
under the same Minecraft EULA. The GeyserMC mapping data is MIT and is vendored: the generated
tables under `packages/mapping/src/tables/` are committed with the license and scope note
reproduced in `packages/mapping/NOTICE`. Neither GeyserMC nor this repository relicenses Minecraft
or any material owned by Mojang or Microsoft.
