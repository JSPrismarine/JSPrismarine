---
title: Structures
group: Documents
category: Guides
---

# Structures in the data-driven overworld

Java Edition <!-- fact:java.version -->26.4<!-- /fact --> ships <!-- fact:java.datapack.structures -->52<!-- /fact --> structures over <!-- fact:java.datapack.structures.types -->16<!-- /fact --> types, placed by <!-- fact:java.datapack.structureSets -->21<!-- /fact --> structure sets and grown out
of <!-- fact:java.datapack.templatePools -->245<!-- /fact --> template pools. This page says which of them the server generates, how the generation is
split, and where it differs from Java.

The code is under `packages/prismarine/src/world/generators/datadriven/`, in the files whose names
start with `javaStructure`. The algorithms a structure is built from live in
[`@jsprismarine/structures`](../../packages/structures/README.md): the template readers, the
rotation and mirror transforms, the eleven structure processors, the jigsaw assembler and the
three placement types.

## The two halves

Generation is split the way Java splits it, and the split is what makes a structure that spans a
dozen chunks come out whole.

**Laying out** happens against the bare noise terrain. No chunk is loaded, no surface rule has
run and nothing has decorated, so the answer depends only on the world seed and the chunk the
structure starts in. A village laid out from one of its chunks is the same village laid out from
any other. `StructureStartSource` does this and caches the result.

**Placing** happens once per chunk, clipped to that chunk. Each piece writes its blocks freely
and the writer drops whatever falls outside, which is what Java's write region does at its edge.

Everything the layout reads about the world goes through `StructureLevel`: the noise terrain
height of a column, the block the noise puts at a position, and the biome the biome source names.
Everything a piece writes goes through `StructureWriter`.

## Placement

For each chunk, the generator asks every structure set whether a structure of that set may start
there. The scan covers the chunk and the eight chunks around it in each direction, which is how
far a structure may spill from where it started.

A set is only consulted when at least one of its structures can generate in a biome this
dimension has. That is what keeps the nether's and the end's sets out of the overworld without
anything naming a dimension.

A random spread placement chooses one chunk per region, so the scan asks each region once rather
than asking each of the 289 chunks in the window. A set with an `exclusion_zone` skips a chunk
when the set it names could start a structure within `chunk_count` chunks of it, which is how a
pillager outpost keeps clear of villages. Once a chunk is chosen, the set draws which of its
structures goes there, the structure lays itself out, and the biome at the layout's generation
point decides whether it is kept. A structure that is not kept hands the chunk to the next one the
set draws, so a chunk outside the badlands that draws the badlands mineshaft gets the normal one.

## What generates

All 52 generate.

| Type | Structures | State |
| --- | --- | --- |
| `jigsaw` | 28 | Generates |
| `ruined_portal` | 7 | Generates |
| `mineshaft` | 2 | Generates; a chest minecart becomes a chest on the floor |
| `ocean_ruin` | 2 | Generates |
| `shipwreck` | 2 | Generates |
| `buried_treasure` | 1 | Generates |
| `desert_pyramid` | 1 | Generates |
| `igloo` | 1 | Generates |
| `jungle_temple` | 1 | Generates |
| `nether_fossil` | 1 | Generates |
| `ocean_monument` | 1 | Generates |
| `stronghold` | 1 | Generates |
| `swamp_hut` | 1 | Generates |
| `woodland_mansion` | 1 | Generates, without the cobblestone pillars Java drops under it |
| `fortress` | 1 | Generates |
| `end_city` | 1 | Generates |

The jigsaw type is the five villages, the pillager outpost, the bastion, the ancient city, the
trail ruins, the trial chambers and the eighteen abandoned camps.

`nether_fossil`, `bastion_remnant`, `fortress` and `ruined_portal_nether` are the nether's and
`end_city` is the end's; the data-driven generator serves those dimensions through their level
stems. None is left unimplemented.

The fortress is grown in code from Java's `NetherFortressPieces`, the way the stronghold is, and
its layout for a seed is the layout Java produces.

The end city is Java's `EndCityPieces` read from the 26.3 jar: the house, the tower column, the
bridges that end in further houses, the fat tower, and the ship the bridge generator hangs once
per city. A dropped batch leaves its near `bridge_end` on the tower, as Java does. Bedrock has no
item frame entity, so the elytra hangs in a `frame` block whose block entity holds it.

## Terrain adaptation

<!-- fact:java.datapack.structures.terrainAdaptation -->29<!-- /fact --> structures carry a `terrain_adaptation` field, and Java reads it while the terrain is sampled
rather than after. Each piece near the chunk adds a density contribution, so a village flattens
the hillside under it and an ancient city hollows the rock around it. `javaStructureBeard.ts` is
that function, and the generator fills it from the structure starts before the chunk's noise is
sampled. The starts are laid out against the bare noise, which carries no contribution of its
own, so reading them first is not circular.

Java adds a contribution at each jigsaw junction, the connection between two pool pieces, at
0.4 times the piece kernel. The assembler records both endpoint junctions with their source
ground heights. The beardifier sums every piece contribution first, then these junction
contributions in piece and connection order.

## Where this differs from Java

Each of these is a decision rather than an omission, and each is written down beside the code it
affects.

**A structure settles its height once.** Java settles a legacy structure inside `postProcess`,
which runs once per chunk the structure covers and draws from that chunk's own random. A beached
shipwreck therefore draws its sink depth separately in each chunk and can end up sheared along a
chunk border. These settle while they are laid out, so the whole of a structure lands at one
height. A desert pyramid, a jungle temple and a swamp hut settle the way Java settles them in the
first chunk that places them, taking the chunk the structure starts in as that first chunk,
because which chunk Java decorates first depends on the order chunks were requested in.

**A chunk is decorated against its neighbors' bare terrain.** Java decorates a chunk after the
neighbors that write into it, so a tree attempt can land on a neighbor's leaves and fail, and an
ocean ruin settles onto a ruined portal's netherrack. Here each chunk reads its neighbors' terrain
as the noise left it, and the writes are merged afterwards, so a few trees and hay piles around a
structure land where Java's do not ([#4076](https://github.com/JSPrismarine/JSPrismarine/issues/4076)).

**A stronghold's biome search breaks climate ties by tree order.** Java moves each of the 128
ring positions to a chunk whose biome is in `stronghold_biased_to`, picked by a draw over the
matching cells within 112 blocks, and this does the same. A cell whose climate is exactly as far
from two biomes resolves in Java through a thread-local last result, and Java runs the 128
searches in parallel on background threads, so its answer for such a cell depends on thread
scheduling. This resolves the tie by climate tree order, so a ring whose search square holds such
a cell can land a few chunks from Java's.

**Pool alias draws use a different stream.** Java forks a positional random off the world seed at
the structure's position for the trial chambers' pool aliases. This forks one keyed the same way
but from a different generator, so the aliases are stable for a world and a chunk without being
Java's.

**A few decoration draws moved from placement to layout.** Java's ocean monument draws its
simple room pillars and its sponge room patterns inside `postProcess`, so a room on a chunk
border gets two patterns. Those draws happen once here, after every draw Java makes while laying
the monument out, so the floor plan is unchanged and the room is whole.

## Comparing the output

The `worldgen.structure-blocks` parity family compares the blocks each structure places with the
chunks Java's own dedicated server generated for seed 1234: five villages, a pillager outpost, two
abandoned camps, the scattered temples, ruins, wrecks and three Nether fossils.
`pnpm --filter @jsprismarine/parity run capture:java-structure-blocks` writes the capture,
`goldens/<release>/java-structure-blocks.json`, one capture per pinned Java release.

The capture reads the saved block states inside this server's piece boxes, a few blocks above and
below them and, for a desert pyramid, down through its trap chamber. It leaves out natural terrain:
stone, dirt, sand, water, plants, ores and the like. An Overworld ruined portal's netherrack and
magma are kept, since the portal places them. Each kind of non-terrain block is a row, compared
position by position with its properties and, for a waterlogged block, its water; a block this
server places where Java left terrain gets an `extra` row. A natural block a structure places,
such as a desert pyramid's sand, is compared only where the other side holds a non-terrain block
there. The rows that still differ are recorded in
`goldens/behavior-gaps.json` against the issues that track them.

`DataDrivenGenerator.structureStartsAt(chunkX, chunkZ, seed)` answers the starts that reach into
a chunk without generating it. A start carries the structure identifier, the set that offered the
chunk, the chunk it started in, the decoration step, its bounding box, its pieces, its generation
point and its locate position. The generation point is the position Java makes the biome check
at, so it is the field to compare a layout against Java directly. The locate position is Java's
`StructurePlacement.getLocatePos`, the start chunk's corner moved by the set's `locate_offset`,
which is what `/locate` prints and what an eye of ender flies toward.

`DataDrivenGenerator.locate(request)` is the search behind `/locate structure`, Java's
`findNearestMapStructure`. Its radius counts rings of placement regions, so the command's 100
reaches 3400 chunks for a set spaced 34 apart, and a concentric ring placement is searched whole
however far its rings lie. A random spread set is walked one ring of regions at a time, each
ring answers the first start in Java's scan order, and the first ring with an answer ends the
search, so the answer is Java's even where a nearer start sits one ring further out. Only the
candidates the walk reaches are laid out, so a search costs a few layouts rather than a few
thousand. A `#tag` such as `#minecraft:village` resolves through `tags/worldgen/structure` by
`membersOfTag`, and `locatableNames` lists every id and tag for the command's suggestions.

`DataDrivenGenerator.locateBiome(request)` is the walk behind `/locate biome`, Java's
`BiomeSource.findClosestBiome3d` over the same climate sampler the chunks read, in Java's spiral
order and with Java's vertical alternation, so the cell it answers is the cell Java answers.

`DataDrivenGenerator.unbuiltStructureTypes(seed)` names the structure types a world asked for and
got nothing from.

## Running the tests

The structure suites are gated, because they read the Java vanilla datapack, the data generator
reports and the structure templates:

```sh
pnpm --filter @jsprismarine/bedrock-data run fetch:sources
pnpm --filter @jsprismarine/bedrock-data run datagen:java
pnpm --filter @jsprismarine/prismarine exec vitest run src/world/generators
```

`datagen:java` also extracts the <!-- fact:java.templates -->1511<!-- /fact --> structure templates out of the pinned server jar;
`pnpm --filter @jsprismarine/bedrock-data run extract:structures` does that step alone, for a
checkout with no JDK. Without it the generator reads the templates from the jar, which means
inflating all 17655 of its entries inside the first chunk that places one.

The layout of each structure family also has unit tests that need none of that data, beside the
file they cover.
