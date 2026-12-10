# @jsprismarine/mapping

The Java Edition to Bedrock Edition seam. This package owns the knowledge that two editions exist:
it maps Java <!-- fact:java.version -->26.4<!-- /fact --> identifiers onto the identifiers of the pinned Bedrock release through generated, vendored tables
and a reviewed loss list. Nothing outside this package should name both editions.

## Interface

Four total functions, one per domain. Each returns a typed result: `mapped`, a reviewed `loss`
with a reason and a reference, `passthrough` for non-`minecraft:` identifiers, or `unknown` for
identifiers the pinned Java version does not have. A lookup never returns `undefined`.

```ts
import {
    javaBlockStateToBedrock,
    javaEntityTypeToBedrock,
    javaIdentifierToBedrock,
    javaItemToBedrock
} from '@jsprismarine/mapping';

javaBlockStateToBedrock('minecraft:oak_log', { axis: 'x' });
// { kind: 'mapped', bedrock: { name: 'minecraft:oak_log', states: { pillar_axis: 'x' } } }

javaItemToBedrock('minecraft:debug_stick');
// { kind: 'loss', loss: { reason: ..., reference: ... }, bedrock: { identifier: 'minecraft:stick' } }

javaEntityTypeToBedrock('minecraft:zombified_piglin');
// { kind: 'mapped', bedrock: 'minecraft:zombie_pigman' }

javaIdentifierToBedrock('enchantment', 'minecraft:infinity');
// { kind: 'mapped', bedrock: 'minecraft:bow_infinity' }
```

A biome inverse, for the domain where several Java entries share a Bedrock one. A chunk stores a numeric Bedrock biome id, so
`bedrockBiomeToJava()` resolves that number, or the Bedrock biome identifier, back to the Bedrock
biome and the Java biome behind it. It is total over the 89 biomes the pinned Bedrock data lists:
62 carry a Java source, and the 27 legacy biomes Java 26.3 deleted in its 1.18 terrain rewrite are
`BEDROCK_BIOME_LOSSES`, each with a reason.

```ts
import { bedrockBiomeToJava } from '@jsprismarine/mapping';

bedrockBiomeToJava(37);
// { kind: 'mapped', bedrock: { id: 37, identifier: 'minecraft:mesa' }, java: 'minecraft:badlands' }

bedrockBiomeToJava('minecraft:taiga_hills');
// { kind: 'loss', bedrock: { id: 19, identifier: 'minecraft:taiga_hills' }, loss: { reason: ... } }
```

The enchantment, mob effect and potion tables map one to one, so `bedrockIdentifierToJava()` reads
them backwards. A behavior pack's brewing recipe names Bedrock potions, which is where the server
needs it. `mappedJavaIdentifiers()` lists the Java entries of a registry that have a Bedrock
identifier.

```ts
import { bedrockIdentifierToJava } from '@jsprismarine/mapping';

bedrockIdentifierToJava('potion', 'minecraft:long_nightvision');
// 'minecraft:long_night_vision'

bedrockIdentifierToJava('potion', 'minecraft:long_mundane');
// undefined: Java has no such potion
```

`bedrockDimensionOverlay()` is the edition boundary for dimensions. Keyed by Java `dimension_type`
id, the three-row table `src/tables/dimensions.json` carries the Bedrock integer id, the client's
name (`minecraft:nether` for Java's `minecraft:the_nether`), the `Generator` value `StartGame`
sends, and a `minY` and `height` only where the client disagrees with the Java type. The Nether row
is the one that does: Java's type is 256 tall with `logical_height` 128, and the client discards or
crashes on sub chunks above 128, so the clamp is written as data. A type with no row is a custom
dimension and returns `undefined`. `javaDimensionTypeOf()` reads a Bedrock name back to the Java
id. This table is hand-maintained, not generated: no pinned source publishes the pairing.

```ts
bedrockDimensionOverlay('minecraft:the_nether');
// { dimensionId: 1, bedrockName: 'minecraft:nether', minY: 0, height: 128, generatorType: 3 }
javaDimensionTypeOf('minecraft:nether'); // 'minecraft:the_nether'
```

`javaBlockFluidKindOf()` reads the fluid carried by a Java block state. It returns `water` for
water-bearing blocks such as kelp and seagrass, `water` for a state with `waterlogged=true`,
`lava` for lava, and `empty` otherwise.

```ts
javaBlockFluidKindOf({ name: 'minecraft:kelp', properties: {} }); // 'water'
```

`javaDyeColorIndexOf()` gives the Java palette ordinal used by entity `minecraft:color` components.
`bedrockDyeIndexOf()` resolves the reversed Bedrock data value used by banners from the same color
name list.

`javaSoundToBedrock()`, from `@jsprismarine/mapping/soundMapping`, names the Bedrock sound
definition a Java sound event plays as, the name a `PlaySound` packet carries. It reads
`src/tables/<release>/sounds.json`, which keeps GeyserMC's sound mappings only where the pinned
bedrock-samples resource pack defines the sound. A Java sound event with no entry has no Bedrock
sound by name.

`bedrockSoundToJava()` reads the same table backward, for a Java client sent a sound the server
names by its Bedrock definition. Where several Java events play one definition, the event named
the same wins, then the one sharing the most words with the definition's name, then the shortest.

```ts
import { bedrockSoundToJava, javaSoundToBedrock } from '@jsprismarine/mapping/soundMapping';

javaSoundToBedrock('minecraft:item.bottle.fill'); // 'bottle.fill'
javaSoundToBedrock('random.fizz'); // undefined: not a Java sound event
bedrockSoundToJava('random.chestopen'); // 'minecraft:block.chest.open'
```

`createPackIdentifierResolver()` wraps these lookups in the `IdentifierResolver` shape that
`reportIdentifiers` in `@jsprismarine/packs` injects, so a datapack's referenced identifiers can be
checked against the tables without that package knowing two editions exist. This is what lets the
server refuse to start on an identifier nothing accounts for, and it covers every registry a Java
datapack can reference:

- Items, blocks, entity types, biomes (`worldgen/biome`), enchantments, mob effects and potions go
  through their lookup. `mapped` and `passthrough` report as `known`, reviewed losses as `loss`.
- The registries with no Bedrock side go to the generated Java 26.3 census in
  `src/tables/<release>/javaIdentifiers.json`, which says only that the identifier is a real entry of that
  registry. That reports as `known` for the nine registries the server evaluates in Java's own
  shape, which `src/packRegistries.ts` lists with a reason each, and as `loss` for the three in
  `UNTRANSLATED_REGISTRIES`: banner patterns, goat horn instruments and painting variants reach a
  Bedrock client as a short code, a data value and a texture name, and no pinned source publishes
  the pairing. There is no passthrough here, so a custom structure or game event is `unknown`.
- A tag reference is `unknown`. Resolving one means knowing which tags the stack loaded, which only
  `reportIdentifiers` can see, so it answers those itself.

Run against the real 26.3 datapack this resolves all 4088 referenced identifiers: 3977 known, 111
on the allow list, none left over. `src/vanillaIdentifiers.test.ts` is that measurement.

The reviewed loss list is exported alongside the functions (`BLOCK_LOSSES`, `ITEM_LOSSES`,
`ENTITY_LOSSES`, `REGISTRY_LOSSES`, `BEDROCK_BIOME_LOSSES`, `BLOCK_STATE_LOSSES`,
`UNTRANSLATED_REGISTRIES`, the merge lists and the dropped-property lists). Every known loss
carries a reason and a reference, and the property tests fail both when an unlisted loss appears
and when a listed one stops occurring. `UNTRANSLATED_REGISTRIES` is the one registry-wide row
shape; its entry count is a review baseline surfaced by the parity dashboard, while the loader
still verifies each referenced identifier against the generated census.

## The tables

Each generated table lives under `src/tables/<release>/`, keyed by Java release id, beside a
`pair.json` naming the Bedrock protocol `sources.json` pairs with that release: the default
release with the default protocol, and a Java preview with the Bedrock preview, or with the
default protocol when no Bedrock preview is pinned. A release whose entry names a
`bedrockProtocol` pairs with that protocol, as a default promoted before the Bedrock default
reaches its game drop does, or as an older release kept pinned beside the default does. The
package exports the tables of the release paired with the Bedrock default, since they map onto the
Bedrock palette the server runs. That is the Java default whenever the two defaults are the same
game drop. While the Java default pairs with a newer Bedrock protocol than the Bedrock default, the
exports trail the Java default, and they move to it when the Bedrock default reaches its pair.
`src/tables/dimensions.json` is hand-maintained and stays unversioned.

The generated tables are committed. They come from the pinned sources in
`packages/bedrock-data/sources.json`: GeyserMC/mappings `blocks.nbt` (positional over Java block
state ids) joined against Mojang's `reports/blocks.json`, GeyserMC `items.json` and `biomes.json`,
and this repository's own captures of the default pinned BDS as the Bedrock source of truth. Geyser's
`blocks.nbt` targets an older Bedrock release than the pin, so `generate-tables.ts` reads the few
states a newer release added off the Java state, in `STATES_FROM_JAVA`. It also targets one Java
release, `geyserMappings.javaVersion` in `sources.json`. For a newer Java release the generator
matches each block state to Geyser's by name and properties, maps each block Geyser has never
seen through a template block Geyser does map, in `BLOCKS_AFTER_GEYSER`, and maps a new item or
biome onto the Bedrock one of the same name. The GeyserMC data is MIT; see [NOTICE](https://github.com/JSPrismarine/JSPrismarine/blob/master/packages/mapping/NOTICE).

To regenerate after a version bump:

```sh
pnpm --filter @jsprismarine/bedrock-data run fetch:sources
pnpm --filter @jsprismarine/bedrock-data run datagen:java
pnpm --filter @jsprismarine/mapping run generate:tables
```

`--java <release>` generates another pinned release's directory, against the Bedrock capture
and block palette of the protocol it is paired with. Pass the same `--java <release>` to
`datagen:java`. The generator reads the data reports and the vanilla datapack where `datagen:java`
writes them, and stops with a pointer to it when they are missing. For a release newer than
Geyser's, it also needs `datagen:java --java <geyser release>`. It refuses to emit when any Java identifier has neither a mapping nor a loss
entry, or when any produced Bedrock state is missing from the pinned palette.

## The block state vocabularies

`bedrockBlockStates(name, states)` and `javaBlockStates(name, states)` translate a whole state
record between Java's words and the Bedrock palette's own spelling. Java writes a direction as
`facing=north`; Bedrock writes a number, under a state name of its own, and the number is per
block - a dropper's `facing_direction` calls north 2 and a piston's calls it 3. A redstone torch
spells north `south`, and a door spells it `east`. None of it follows from the state's name.

```ts
bedrockBlockStates('minecraft:piston', { facing_direction: 'north', extended_bit: true });
// { facing_direction: 3 } - Bedrock has no extended state; an extended piston has an arm in front
javaBlockStates('minecraft:dropper', { facing_direction: 2 }); // { facing_direction: 'north' }
```

The table is read out of the block mapping, per block, by finding the one Java property whose
values pick each Bedrock state's values; regenerate it with:

```sh
pnpm --filter @jsprismarine/mapping run generate:block-states
```

It needs only committed inputs. The 27 `(block, state)` pairs that have no word vocabulary at all,
because Bedrock folds two Java properties into one state or packs several booleans into one
number, are listed in `BLOCK_STATE_LOSSES` and travel as the Bedrock value untouched.

## The block property table

`bedrockBlockPropertiesOf(name, states?)` answers the Java-sourced per-state block properties -
hardness, blast resistance, friction, speed and jump factors, bounce restitution, fall distance
reduction, light emission and dampening, correct-tool requirement,
random tick, push reaction, fire odds, and the block's Java `MapColor`, which a map draws it with
unless the map's fluid rule draws the water it holds instead - keyed by Bedrock block state, the server's identity.
Each pinned Java release has its own table under `src/tables/<release>/`, flattened from that
release's jar dump golden in `@jsprismarine/bedrock-data` through the block mapping. The
unqualified exports read the release paired with the Bedrock default.
`blockPropertiesOfRelease(release)` reads another release's table, as a server whose world runs
that release does for its map colors: 26.4 draws a spruce wall hanging sign as `podzol` where 26.3
draws it as `wood`. Regenerate a release's table, and `src/tables/blockPropertyTables.ts`, which
lists every release's, with:

```sh
pnpm --filter @jsprismarine/mapping run generate:block-properties --java <release>
```

It needs only committed inputs, no fetched sources. Bedrock-only blocks with no Java source
(the chemistry set, `allow`, `deny`, the deprecated palette entries) are listed in
`BEDROCK_ONLY_BLOCKS` and return `undefined`, so callers keep their own values rather than a
silent default. Where collapsed Java states disagreed on a value, the kept rows are listed in
`BLOCK_PROPERTY_CONFLICTS` for review. Most map color conflicts are beds: a Bedrock bed keeps its
color in its block entity, so Java's sixteen bed colors collapse onto one state. Where Java gives a
waterlogged state another color than the dry one, as it gives a waterlogged barrier or light block
`water`, the row carries it as `waterloggedMapColor`, since Bedrock keeps the water outside the
state.

## The block support table

`bedrockBlockSupportOf(name, states?)` answers Java's legacy solid flag (`BlockState.isSolid`) and
whether each face of a Bedrock block state is sturdy for the full, center and rigid support types
(`isFaceSturdy`). Signs and banners stand on a solid block, ladders and levers need a full face,
lanterns and hanging bells a sturdy center, water forms a new source over solid ground and a portal
needs a solid floor. The facts come from the `block_support.json` jar dump golden in
`@jsprismarine/bedrock-data`; regenerate this package's copy with:

```sh
pnpm --filter @jsprismarine/mapping run generate:block-support
```

The table stays keyed by Java state, one packed integer per state, and a Bedrock state answers as
the Java state `bedrockBlockStateToJava` maps it back to. A Bedrock-only block returns `undefined`.

## The property tests

`src/mappingProperties.test.ts` adopts Chunker's five property tests, run one way: every Java
palette entry maps; every output carries exactly the declared Bedrock state set; the mapping
composed with the reverse index is identity except for the reviewed loss list; every output
identifier exists in the real Bedrock palette for the pinned version; and every output state value
is in that state's real domain.
