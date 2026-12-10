# @jsprismarine/parity

The parity test suite of the [data-driven vanilla plan](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/plans/data-driven-vanilla.md)
(section 8): Vitest comparisons between what the server ships and the reference data the
repository carries, with a dashboard and searchable data-level tracker. Roadmap status and the current milestone are in the plan's
[section 9](../../docs/plans/data-driven-vanilla.md#status-and-current-milestone). Private, never
published.

Most comparisons read committed goldens, so they need no network and no server. A few read the
fetch cache that `pnpm --filter @jsprismarine/bedrock-data run fetch:sources` populates, and on
a checkout without it those rows report "not measured" rather than passing on nothing.

## Families

Each test file covers one behavior family, named by its top-level `describe`
(see [`src/families.ts`](src/families.ts)).

| Group           | Rows                                                                                                                                                                  | What it measures                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registry.*`    | <!-- fact:parity.families.registry -->blocks, items, items-2225, items-2259, entities, biomes<!-- /fact -->                                                           | The catalogs the server ships against the Bedrock captures                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `mapping.*`     | <!-- fact:parity.families.mapping -->blocks, items, entities, registries, untranslated, blockentities<!-- /fact -->                                                   | Chunker's totality property per mapping domain, with the reviewed losses; the banner pattern, instrument and painting registries no pairing covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `blocks.*`      | <!-- fact:parity.families.blocks -->properties, portals, behavior<!-- /fact -->                                                                                       | Every Bedrock block state's property row against the Java <!-- fact:java.version -->26.4<!-- /fact --> jar dump; the portal, frame and lighting blocks the portal rules name, with the states they read, against the palette capture                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `items.*`       | <!-- fact:parity.families.items -->components, behavior<!-- /fact -->                                                                                                 | Java item components carried on mapped Bedrock identities against the item capture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `recipes.*`     | <!-- fact:parity.families.recipes -->registry<!-- /fact -->                                                                                                           | Java recipe files parsed and compiled through the mapping                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `loot.*`        | <!-- fact:parity.families.loot -->tables, distribution<!-- /fact -->                                                                                                  | Java loot tables parsed with references resolved; rolled counts against each table's declared weights                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `entities.*`    | <!-- fact:parity.families.entities -->stats, addactor, behavior<!-- /fact -->                                                                                         | Shared mob stats against Java's attribute dump; a packet row per advertised actor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `integration.*` | <!-- fact:parity.families.integration -->tags, block-behaviors, entity-runtime, spawning, entity-coverage, client-packets<!-- /fact -->                               | Every loaded tag through resolved registries and biome world views; vanilla block behaviors writing states accepted by the Bedrock catalog; a data-driven mob tick; every composed entity declaration through runtime spawn and tick; natural spawning through composed vanilla rules; content-derived join payloads                                                                                                                                                                                                                                                                                                                                                              |
| `packs.*`       | <!-- fact:parity.families.packs -->composition<!-- /fact -->                                                                                                          | Active vanilla definitions after layered-pack composition, compared with composing each layer's definitions in order                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `worldgen.*`    | <!-- fact:parity.families.worldgen -->biomes, spawn, terrain, features, corpus, structures, structure-blocks, determinism, dimensions, blending<!-- /fact -->                           | Java's biome lookups and climate-selected spawn chunks, source-chunk carver selection, and dumped columns; the generation corpus, this server's own output recorded at a named commit; Java's dimension types and presets through the parsers, with one chunk per vanilla dimension; new chunks generated beside an old chunk meeting its surface; and a pre-1.18 chunk upgraded below y = 0 marking the fluids on its seams as Java does                                                                                                                                                                                                                                         |
| `commands.*`    | <!-- fact:parity.families.commands -->tree, answers, java<!-- /fact -->                                                                                                     | The published command tree against Mojang's Bedrock command metadata                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `gameplay.*`    | <!-- fact:parity.families.gameplay -->end-fight, brain-effects, combat-advancements, raids, datapack, mechanics, block-targets<!-- /fact -->                          | Sniffer digging loot, warden sonic-boom damage, and villager raid host effects against Java <!-- fact:java.version -->26.4<!-- /fact -->; the End crystal and dragon data used by the respawn fight; every entry of Java's vanilla datapack registries, by whether the server loads it; every Java game rule's effect, mob effect, enchantment effect, damage type, recipe and player or world system (hunger, experience, sleeping, brewing and the rest), each against what Java does; a block position a packet names, refused out of reach or in an unloaded chunk in the order Java <!-- fact:java.version -->26.4<!-- /fact -->'s packet listener checks, without loading the chunk |
| `protocol.*`    | <!-- fact:parity.families.protocol -->negotiation, wire-roundtrip, dimension-change, java-client, management, bedrock-exchanges<!-- /fact -->                                                                     | Each registered protocol version negotiates its own codec from a real first packet; an unsupported version gets the right `PlayStatus` sidedness; declarative layouts re-encode a real server's bytes; the packet sequence a world change sends round-trips through every codec; what a Java client can do and is shown, one row per behavior, with every packet of the pinned Java release claimed whole by one behavior or split into cases, such as `Game Event`'s game mode and weather, that behaviors share; and every method and notification of the pinned Java release's Server Management Protocol, answered with what its schema declares |
| `scripting.*`   | <!-- fact:parity.families.scripting -->lifecycle, events, engine, ui, world, entities, blocks, items, gametest, commands, components, net, admin, debug<!-- /fact --> | What behavior pack scripts record on the pinned Bedrock Dedicated Server against what the same packs record on JSPrismarine                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `java.*` | <!-- fact:parity.families.java -->transcriptions<!-- /fact --> | Each Java method or field a `@javaSource` tag names, against the fingerprint of its bytecode recorded for the pinned jar |
| `conformance.*` | <!-- fact:parity.families.conformance -->claim, classification, exclusions<!-- /fact -->                                                                              | The claim, the table it counts, and the <!-- fact:parity.conformanceExclusions -->8<!-- /fact --> exclusions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Behavior scenarios

`blocks.behavior`, `items.behavior`, `entities.behavior`, `gameplay.datapack` and `gameplay.mechanics` measure what the
server does against what Java does, one row per Java block, item, entity or datapack entry. A
scenario in [`src/behaviorScenarios.ts`](src/behaviorScenarios.ts) states one Java rule, picks the
Java subjects it covers from Java's own data (a tag, a component, a registry), runs each through the
server's real handlers, and returns what differed.

- Each block, item or entity has one row per behavior **aspect**, and the aspects come from data:
    - an entity's are the components its server definition declares, in its base components and
      component groups, apart from presentation, network and hitbox components, event triggers and
      `minecraft:is_*` state markers;
    - an item's are the Java components it carries, apart from the ones every item carries and the
      ones that only change how it looks, plus placing its block when it names one and each hook of
      `Item` its Java class overrides (`use`, `useOn`, `releaseUsing` and the rest), which
      [`src/javaItemClasses.ts`](src/javaItemClasses.ts) reads from the pinned jar;
    - a block's come from Java alone, never from what the server implements: its drops when Java
      gives it a loot table, its random tick when Java random-ticks it, its mining time, blast
      resistance and piston reaction, its light, fire odds and movement factors when Java's
      property dump gives it any, and one row for each kind of behavior its Java class adds to the
      plain block. [`src/javaBlockClasses.ts`](src/javaBlockClasses.ts) reads that class from the
      pinned jar's `Blocks` registrations, and a kind is there when the class overrides one of its
      `BlockBehaviour` hooks (`useWithoutItem` for `interaction`, `canSurvive` for `support`,
      `getSignal` for `redstone`, and so on) or implements its interface (`EntityBlock` for
      `block-entity`).
- A scenario names the aspects it compares (`aspects`). An aspect row passes when every scenario
  that compared it agreed with Java, and fails when one did not. A scenario that compares an
  aspect the data did not list adds that row.
- An aspect no scenario compared is **not measured**. It is not a pass: nothing compared that
  behavior with Java, so it stays in the tracker's denominator until a scenario covers it. A cow
  whose breeding food matches Java is not a finished cow while its panic, leash, loot and
  movement rows are unmeasured.
- `gameplay.mechanics` lists the gameplay no single block, item or mob owns, from
  [`src/javaGameplay.ts`](src/javaGameplay.ts): each game rule's registration and effect, each mob
  effect in the pinned jar's `MobEffects`, each enchantment, damage type, recipe and advancement in the datapack, and
  the player and world systems Java runs in code, such as hunger, sleeping and brewing.
- A difference is recorded in [`goldens/behavior-gaps.json`](goldens/behavior-gaps.json) as a
  `defect`, a `deferred` gap or an `intentional` edition difference, each with its reason. The allow
  list reads that file and `checkAllowList` fails both ways, so a new difference fails the suite and
  a fixed one makes its row stale.
- The scenario classifies each difference it finds, and `checkGapKinds` fails a row whose
  classification is not the kind the file records. An `intentional` or `deferred` row that starts
  differing in a way its scenario calls a `defect` fails the suite instead of passing under its old
  kind. The reason and reference are not compared, so a hand-written reason can stand in for the
  generated one.

Rewrite the baseline after a deliberate change with:

```sh
PARITY_UPDATE_BEHAVIOR_GAPS=1 pnpm --filter @jsprismarine/parity exec vitest run \
    src/blocks.behavior.test.ts src/items.behavior.test.ts \
    src/entities.behavior.test.ts src/gameplay.datapack.test.ts src/gameplay.mechanics.test.ts
```

The rewrite keeps a row's recorded reason and reference while its kind is unchanged, and writes the
generated gap for a new row or one whose kind changed. Review those rows and edit their reason and
reference by hand where the generated text is not the one to keep.

Fix the difference when it is a defect. Record it only when the server cannot match Java yet, and
say why in the row.

## Playing the Java preview

`JSP_JAVA_RELEASE` names the pinned Java release a run plays; unset, a run plays the default
release `sources.json` names. [`src/javaRelease.ts`](src/javaRelease.ts) reads it, and every
content stack, test world and world generation loader the suite builds takes its release from
there, as a server takes it from `content-java-version`. The families in `PREVIEW_FAMILIES`
([`src/families.ts`](src/families.ts)), the five behavior families and the world generation
families, run on both releases. A preview run reports every other family as not measured.

The merge group and the nightly run play those families on the preview, in the Bedrock Dedicated
Server suites job of `.github/workflows/ci.yml`, over the files
[`scripts/preview-files.ts`](scripts/preview-files.ts) lists. No pull request runs them. To run
one locally, point the real-data variables at the preview's data and name the release:

```sh
JSP_JAVA_RELEASE=<preview> node scripts/real-data-env.mts   # prints the preview's paths
JSP_JAVA_RELEASE=<preview> pnpm exec vitest run packages/parity/src/items.behavior.test.ts
```

A row that differs on the preview and not on the default is recorded under `<family>@preview` in
`goldens/behavior-gaps.json`, as `deferred`, with `Java <preview>` as its reference, so a preview
run passes while the gap is known. Record them by running the families with both variables:

```sh
JSP_JAVA_RELEASE=<preview> PARITY_UPDATE_BEHAVIOR_GAPS=1 pnpm exec vitest run \
    $(node packages/parity/scripts/preview-files.ts)
```

A preview run checks the default's rows and its own, and holds only its own to closing; a default
row the preview no longer shows is closed by a run on the default. A reference recorded from one
release, such as the worldgen vectors, the generation corpus and the structure goldens, reports its
rows not measured on the other, and the block vector scenarios compare nothing there. `java:track`
renames the preview's rows when it re-pins the preview, and moves them into the default's rows
when it promotes the preview. The dashboard gives each family's status on the preview in a column
of its own when it is handed the preview run's inputs with `--preview <dir>`.

## Scripting scenarios

The `scripting.*` families compare behavior pack scripts with the pinned Bedrock Dedicated Server
(BDS), as [the script host plan](../../docs/plans/script-api-host.md#the-parity-family) describes.
A scenario is one or more behavior packs whose scripts log what they observe. BDS runs them and
the log becomes a golden. The family's test runs the same packs on JSPrismarine and compares the
two records.

- [`src/scripting/scenarios.ts`](src/scripting/scenarios.ts) declares each scenario: its id, its
  family, its packs in world order, what JSPrismarine needs to run it, and any `server.properties`
  values its server runs with, such as the watchdog's.
- `scenarios/<scenario>/<pack>/` holds each pack, with its own `manifest.json`, so the directory
  loads on BDS as it is. A scenario's `refused` packs are ones BDS refuses to load, which record
  nothing and write no end line.
- A scenario with `reloadAfter` has the runner send `/reload` once its packs record that event: on
  BDS's console, and to JSPrismarine's scripts between two ticks. Each pack then ends once per
  run, `runs` times, and each run counts its observations from 1.
- A scenario's `experiments` are world experiments by their `level.dat` names, such as
  `gametest` for Beta APIs. The capture starts the world from a `level.dat` that has them on,
  since `server.properties` has no key for one, and JSPrismarine's runner gives the script host
  the same experiments.
- A scenario with `gametestAfter` has the capture run a GameTest with `/gametest run` once its
  packs record the event, because a GameTest can spawn a simulated player and the capture has no
  client. `chat-send` raises its chat that way. JSPrismarine has no GameTest runner yet, so such a
  scenario's row is a deferred gap.
- A scenario with a `client` has a client join its world and answer the forms its scripts show,
  one answer per form in the order the forms arrive: JSON text, a cancel reason, both, neither,
  no answer, or leaving. The BDS capture joins a headless `@jsprismarine/client` once the server
  is ready, and JSPrismarine's runner gives the level a player that answers at the world seam a
  tick later. Both record the form packets the client received. The `scripting.ui` scenarios use
  it, and stamp every observation with tick 0, since when an answer arrives depends on the
  network.
- `scenarios/<scenario>/config/` holds a scenario's module folders in BDS's `config/` layout. The
  capture copies them beside the server's shipped `config/default` for the run, and JSPrismarine's
  runner reads the same folder.
- `goldens/scripting/<scenario>.json` is the BDS record.
- `runScenarioOnJsp` in [`src/scripting/jspHost.ts`](src/scripting/jspHost.ts) returns
  JSPrismarine's record.

A scenario that `needs` only the `engine` imports no module and reports only through `console`.
`runScenarioOnJsp` runs each of its packs in a bare `@jsprismarine/script-host` engine, with the
entry loaded as a module and `console` and `print` writing the log lines. A scenario that `needs`
a `world` runs its packs together through `@jsprismarine/prismarine`'s `LevelScripts`, the code a
server runs them with, over a test level with the three vanilla dimensions and its real weather,
flushing once per tick until every pack has written its end line. A scenario that `needs` a
`server` reads entities, blocks, items or commands, so it runs in a headless JSPrismarine server
with a flat world, in a `JSP_DIR` of its own whose `content-world-packs` are the scenario's packs,
ticked one tick at a time. Its BDS pack adds a ticking area and waits for the chunk at the origin,
since BDS loads no chunk without a player, and counts ticks from then. Every family's test skips where
the script host library is not built, unless `JSP_SCRIPT_HOST_REQUIRE=1` is set, as CI sets it on
Linux x64.

A scenario can list observations JSPrismarine makes differently on purpose in
`jsprismarineDiffers`, each with its reason and the decision record behind it. The row compares
JSPrismarine's record with the golden after those observations are replaced. When that matches,
the row still reports the replaced observations as an `intentional` gap with that reason and
reference, so the allow list and the dashboard show the difference; any other difference is a
defect. `module-resolution` uses it for the undeclared `import('@jsprismarine/server')`, which
rejects on BDS and resolves on JSPrismarine
([ADR 0020](../../docs/adr/0020-scripts-run-in-quickjs-on-the-world-thread.md)).

A family with no captured scenario reports "not measured". A declared scenario with no golden
fails its row.

### The record format

A scenario script writes one line per observation to the content log with `console.warn`:

```text
DUMP record {"pack":"v2","seq":2,"tick":0,"event":"top-level world.getDimension","error":"ReferenceError: ..."}
DUMP end {"pack":"v2","records":15}
```

| Field   | Meaning                                                                        |
| ------- | ------------------------------------------------------------------------------ |
| `pack`  | The pack's directory name under `scenarios/<scenario>/`                        |
| `seq`   | The pack's own count of its observations, from 1                               |
| `tick`  | `system.currentTick` at the observation; 0 in an `engine` scenario             |
| `event` | What happened, such as `system.beforeEvents.startup` or `top-level system.run` |
| `value` | What an observed call returned, when it returned                               |
| `error` | `String(error)` of what an observed call threw, when it threw                  |

A record line may carry no other field, and it never carries a wall-clock time. Each pack writes
one `end` line with its observation count. The capture fails if a pack never ends or its `seq`
values skip, so a lost line cannot shorten a golden.

The golden holds the observations in log order across every pack of the scenario, under
`observations`, beside `format` (1), `family`, `scenario` and the `server` that produced it
(`protocolVersion` and `serverVersion`). A refused pack runs no line, so the golden also keeps,
under `refusals`, the first line of each plugin error the content log holds, from `Plugin [` on,
such as `Plugin [my pack - 1.0.0] - failed to create context.`. A golden with no refused pack has
no `refusals`. A scenario with a client keeps, under `client`, each form packet the client
received: a `ModalFormRequest` with its `formId` and its `json` exactly as it arrived, or a
`ClientboundCloseForm`. Two records match when they hold the same observations, the same refusals
and the same client packets, each in the same order. Form ids match when the same forms share an
id, since no script sees them. [`src/scripting/record.ts`](src/scripting/record.ts) reads both sides.

### Capturing a golden

Capturing runs BDS, so only a person runs it, never CI. It needs the pinned server in the fetch
cache and uses the `dump:bedrock` staging and launcher, natively on Linux x86-64 and in a
container elsewhere.

```sh
pnpm --filter @jsprismarine/bedrock-data run fetch:sources
pnpm --filter @jsprismarine/parity run capture:scripting
pnpm --filter @jsprismarine/parity run capture:scripting -- --scenario startup-order
```

Each scenario gets a fresh flat world. The capture waits for every pack's end line, stops the
server and writes `goldens/scripting/<scenario>.json`. Run it after adding or changing a
scenario, or after the BDS pin moves, and commit the golden. Then record the new JSPrismarine row:

```sh
PARITY_UPDATE_BEHAVIOR_GAPS=1 pnpm --filter @jsprismarine/parity exec vitest run src/scripting.lifecycle.test.ts
```

## The generation corpus

`worldgen.corpus`, `worldgen.features` and `worldgen.structures` stand on
[`goldens/worldgen-corpus.json`](goldens/worldgen-corpus.json), the one reference here this
server wrote itself. It is a recording of what the chunk generator produced at the commit the
file names, against the Java data version it names, under the capture protocol it names. A
rewritten generator that reproduces it changed no block.

It is not a parity comparison. A green row says the generator still does what it did, not that
what it does is Java's. `worldgen.terrain` is the row that compares against Java, over the nine
columns Java's oracle dumped, and a comparison against Mojang's own feature distribution still
waits on `REFERENCES.referenceWorld`.

### What it covers, and what it cost

Twenty-two chunks at three seeds, in two tiers. A `terrain` chunk skips decoration, so the
generator samples one chunk of noise instead of nine and the chunk costs about a quarter of a
decorated one; it still covers the density functions, the aquifers, the surface rules, the
carvers, the biome source and the structure beards. A `full` chunk runs everything. Fifteen
chunks go to the cheap tier for breadth, seven to the expensive tier for the passes only a
decorated chunk reaches. [`src/generation/plan.ts`](src/generation/plan.ts) carries one line per
chunk saying what it is there for: ocean, a shoreline, hills, a surface at y 126, a chunk 1024
chunks from the origin, the chunk an ocean monument starts in and the one it is written across,
an ocean ruin, an underground jigsaw structure, and inland decoration with no structure at all.

Four chunks are kept block by block rather than as a digest, so a failure can be read instead of
reproduced. Every chunk carries seven digests, one of them per sixteen block section, and a
census of how many blocks of each state it holds.

The structure placement scan is separate and dense. `startsFor` only answers for the chunk it is
asked about, so a sparse scan skips structures, while a contiguous 48 by 48 square reuses the
same laid-out starts across its queries. Three seeds give twenty starts across nine structure
types for about the price of two decorated chunks each.

A full run regenerates all of it in one to two minutes of CPU on a quiet machine, most of it in
the seven decorated chunks and the structure scan.

### Capturing it

```sh
pnpm --filter @jsprismarine/parity run capture:corpus
```

Run it when a generation change is deliberate, and commit the golden in the same change so the
diff shows which chunks moved. The script records the commit, the date, the pinned Java version
and any uncommitted file under the packages that decide what a chunk holds, because a golden
whose vintage is unknown cannot answer the first question anyone asks of it.
`loadGenerationCorpus` refuses a golden captured against a different Java version rather than
comparing against a stale recording.

### What the determinism row found

[`worldgen.determinism`](src/worldgen.determinism.test.ts) checks three properties for chunks at
seed 1234, (0, 0), and seed 987654321, (-96, 48):

- Repeatability: generating the same chunk from scratch twice produces the same block digest.
- Order independence: generating the four cardinal neighbors first does not change the chunk's
  digest.
- Stability after handoff: generating those neighbors after the chunk is returned does not change
  the returned chunk.

All three properties pass for both chunks. The test reports `order-dependent:<seed>/<x>,<z>` or
`mutates-after-handoff:<seed>/<x>,<z>` only when the corresponding digest differs, then checks
both unexpected and stale gaps against [`src/allowlist.ts`](src/allowlist.ts). That family has no
allow-list entries now. It previously had those two defects: the chunk status ladder fixed the
cross-border patch order and stopped patches from changing chunks after handoff, so the entries
were removed. The corpus still captures each chunk from a fresh generator to keep its capture
protocol explicit; the determinism row separately checks behavior across generation order.

### The dimensions row

`worldgen.dimensions` has two halves. The first parses the pinned datapack's four
`dimension_type` and seven `worldgen/world_preset` documents through the public parsers of
`@jsprismarine/worldgen` and compares them, field by field, with the tables in
[the dimension research note](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/research/data-driven-dimensions.md) (sections 1.1, 1.2
and 2.5), the three Bedrock overlay rows of `@jsprismarine/mapping` included. The second
generates chunk 0,0 of each `minecraft:normal` stem at seed 1234 through the one shared noise
generator and reads the payload back the way a client would: blocks stay inside the Bedrock
bounds, every biome is one the stem's own biome source can produce, the Overworld, the Nether
and the End carry 24, 8 and 16 biome sections, and no structure type lacks a builder. The biome
set comes from the stem's `biome_source`, not from a list in the test. The Nether and the End
have no generation corpus; this row and the chunk digests in
`packages/prismarine/src/world/generators/datadriven/javaStructures.test.ts` pin their output.

## Reference data

[`src/references.ts`](src/references.ts) names every body of reference data a comparison stands
on and says how this checkout gets it: committed to the repository, fetched into
`node_modules/.cache/jsprismarine/`, or not built by anything yet. `describeFamily` in
[`src/measure.ts`](src/measure.ts) takes the sources a family needs and skips the family when
one is missing, with a test title naming what is absent.

That is what keeps a green row honest. A comparison with nothing on the other side of it is not
a pass, so the dashboard reports it as `not measured` instead.

Loaders live in [`src/goldens.ts`](src/goldens.ts); tests never read files themselves.

## The allow list

Expected gaps are typed entries in [`src/allowlist.ts`](src/allowlist.ts), each with an
identifier, a kind, a reason and a reference. A family's test fails both when a gap has no entry
and when an entry's gap has closed, so the list cannot hide a regression or go stale.

The kind separates three different cases. `intentional` records an edition or product constraint,
such as a Java value Bedrock cannot represent or a deliberate choice to keep Bedrock behavior.
`deferred` records work with an identified implementation path that has been postponed. A
`defect` is a gap this suite found that nobody has fixed; the dashboard counts each kind in its
own column, and a family carrying a defect reads `defects` rather than `green`.

The reviewed losses of `@jsprismarine/mapping` become allow-list rows automatically, derived
from that package's own loss list, which is what plan section 5 asks for. The three registries
`UNTRANSLATED_REGISTRIES` declares become the `mapping.untranslated` rows the same way, and
that row holds each registry's pinned entry count, so a Java version that adds a banner pattern
fails rather than widening the gap.

The entity stat rows work the same way. Which edition decides a stat is settled in
[ADR 0001](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/adr/0001-entity-stat-authority.md) and held in
`@jsprismarine/entities`; `statRuling` turns a measured disagreement into a verdict and a
reason, and `allowlist.ts` builds the row from that. A `bedrock` or `exception` ruling is an
intentional difference, a `java` ruling is a defect, and the allow-list test fails if a row's kind or
reason drifts from what the decision says.

## What a row does not claim

Two rows measure less than their name suggests, and the difference matters when reading the
dashboard.

`loot.distribution` rolls each table thousands of times from a fixed world seed and runs
Pearson's chi-squared test on the item counts, against the probabilities the table's own
weights and roll counts imply. It checks the roller against Mojang's numbers, which catches a
weight formula that drops a term or a pool that rolls the wrong number of times. It is not a
comparison against Java Edition's observed drops: that needs rolls sampled from a running Java
server, and nothing here captures them. The corpus is the 175 tables whose every draw is a
plain weighted choice between named items, 54 of which draw between two or more; a table with a
`random_chance` condition has a distribution its weights alone do not determine, so
`declaredDistribution` refuses it rather than guessing.

`worldgen.terrain` compares every height in each whole overworld column Java's oracle dumped at
seed 1234, plus each column's heightmap and terrain class. Phase 4's exit criterion
names a reference region, which is wider than nine columns, so the terrain row is green over the
columns and silent about the rest of a chunk. The generation corpus covers the rest of the
chunk, against this server's own earlier output rather than against Java.

`worldgen.features` counts the blocks the decoration pass placed across the corpus's seven
decorated chunks and compares them with the counts the golden recorded. It catches a feature
that stopped running, one that started running in the wrong biome, and an ore whose vein size
moved. It is not the comparison phase 4's exit criterion asks for: that one needs `blockCounts`
from a world a Bedrock Dedicated Server generated, which `REFERENCES.referenceWorld` still waits
on, and this row would pass unchanged if every feature in the corpus had been wrong in the same
way on the day it was captured.

## The dashboard

```sh
pnpm --filter @jsprismarine/parity run dashboard
```

Runs the suite with the JSON reporter and renders a Markdown table to stdout and
`dist/dashboard.md`, one row per declared family with its status and its passed, failed,
not-measured, intentional-difference, deferred, and defect counts. In CI the real-data job appends the table to
`$GITHUB_STEP_SUMMARY`. In CI the script runs no test: `--update <dir>...` reads the JSON report and
parity side files the test shards kept, and `--base <dir>` lays them over the complete inputs an
earlier run kept (`src/dashboard/inputs.ts`), so a shard that ran only the files a change reaches
still yields a complete dashboard. The base is the commit `--changed` compared with: the pull
request's base commit, or the newest earlier master commit whose run kept its inputs while the
base's own run is still going. A run that finds none runs every file and passes no `--base`. On
same-repository pull requests, the job downloads that commit's tracker, names the commit in the
comment when it is not the base, and creates or updates one comment comparing the current dashboard with that
baseline. The updater searches every comment page for its marker and edits the existing bot comment
in place. The renderer is a pure function with its own tests,
[`src/dashboard/render.ts`](src/dashboard/render.ts).

The same command writes the docs site's tracker to `dist/tracker.json`. It counts named data
comparisons that a family explicitly reports, such as a Java entity's stats, an item identifier,
a recipe, or a worldgen column. This keeps maintenance assertions out of the progress totals and
lets you find a subject such as `minecraft:blaze` even when one Vitest test compares many entities
in a loop. A `not measured:` marker remains visible when reference data is missing, while
intentional differences, deferred work, and known defects appear as separate entries. File paths
and issue references in those entries link to their source.

The tracker's headline, the behavior score, counts only the families that compare the server
with Java. `integration.entity-coverage` (every entity declaration spawns and ticks),
`integration.block-behaviors` and the worldgen corpus rows compare the server with itself, so
their rows appear on the tracker but stay out of that score. `isBehaviorFamily` in
[`src/dashboard/trackerProgress.ts`](src/dashboard/trackerProgress.ts) holds the list.

The entity coverage summary reports aggregate component counts and runtime results. Per-entity
component counts and identifiers for unimplemented components, registered components without
direct hooks, and runtime reports appear in the collapsed **Entity-level details** section. The PR
trend condenses changes to those measurements into added, increased, fell, and removed counts.
No-hook identifiers are grouped by namespace, such as `minecraft[physics,collision_box]`. These
measurements are non-gating; the comparison still gates on source/runtime mismatches, undeclared
active components, unimplemented components, spawn/tick failures, and entity definition errors.

## Adding a comparison

1. Add the family id to `FAMILIES` in [`src/families.ts`](src/families.ts).
2. Name the reference data in [`src/references.ts`](src/references.ts), and add a loader for it
   in [`src/goldens.ts`](src/goldens.ts) if no loader reads it yet.
3. Write `src/<family>.test.ts` with a compare function that returns gap ids, wrapped in
   `describeFamily(FAMILIES.<family>, [<references>], ...)`, and assert both halves of
   `checkAllowList` are empty.
4. Give each intentional difference or deferred item an allow-list entry with a reason and a
   reference, and each gap the suite found and nobody fixed an entry of kind `defect`.
5. Report each compared data item with
   `reportParityCases(FAMILIES.<family>, import.meta.filename, cases)` so the tracker can search
   the identifier and link to the comparison source. Keep allow-list maintenance and coverage
   volume assertions out of the case list.
6. Run the suite and the dashboard; the new family appears as its own row. CI fails when a
   declared family has no test, so any new parity surface needs a comparison that reaches the
   dashboard.
