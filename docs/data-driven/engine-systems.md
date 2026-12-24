---
title: Engine systems
group: Documents
category: Guides
---

# The engine systems

Almost everything this server knows about Minecraft it reads out of data. Blocks, items, mobs,
loot, recipes, advancements and terrain all come from a pack or a generated table, and
[architecture.md](architecture.md) explains how that was decided and how the two editions are
joined. A handful of shared systems have no data form at all. [The plan](../plans/data-driven-vanilla.md)
names them in phase 5: redstone signal propagation, fluid flow, explosions, fire spread, light,
the spawning algorithm and random tick selection.

This page is about what the server simulates in each of those, how close the simulation is to Java
Edition, what one tick of it costs, and where it stops. It is written for someone running the
server or changing it, so the numbers are the ones you can observe or budget against.

## Why these are code

Mojang keeps these rules in the game's code in both editions. The server resolves block state
behavior from data-driven families, while shared mechanisms such as scheduling, signal
propagation, random tick selection, and explosion calculations live in code.
`@jsprismarine/engine-systems` transcribes its Java-derived rules from the pinned Java 26.3 server
jar in `node_modules/.cache/jsprismarine/java-server/`, and source comments name the class each
rule came from.

Natural spawning is the one item on that list with a data form. Bedrock publishes spawn rules, so
the server reads the 60 vanilla `spawn_rules/*.json` files through `@jsprismarine/spawning` and
only the loop around them is code. [entities.md](entities.md) covers it; this page does not.

| What                                                                   | Where                                           |
| ---------------------------------------------------------------------- | ----------------------------------------------- |
| Scheduler, redstone signal calculation, random tick driver, explosions | `packages/engine-systems/`                      |
| Fluid, fire, redstone, and piston behavior                             | `packages/block-behaviors/src/families/`        |
| Block light and sky light                                              | `packages/lighting/`                            |
| Driving all of it from one world tick                                  | `packages/prismarine/src/world/WorldSystems.ts` |
| The world those systems read and write                                 | `packages/prismarine/src/world/EngineWorld.ts`  |
| What happens to a block the world destroys                             | `packages/prismarine/src/world/blockDestroy.ts` |
| A blast over the server's own entities                                 | `packages/prismarine/src/entity/Explosion.ts`   |

Engine-owned systems read and write the world through `WorldAccess`; data-driven families use
`WorldActions`. Neither seam touches a chunk or a palette, which is why the same explosion code
runs for a class-based entity and for a data-driven one over two different seams.

## The tick

A tick runs in one synchronous call and reads no clock
([ADR 0015](../adr/0015-a-tick-is-a-fixed-sequence-of-synchronous-phases.md)). Nothing it calls
waits: a send queues its packets and the transport frames them after the tick, and a save is written
off the tick. Staged work that needs a chunk or a world that is not ready, such as a portal trip, a
move to another world or a respawn search, asks for it and tries again at a later input step. A
block write or a block break needs its chunk loaded already: on a chunk that is not loaded, it
changes nothing and returns `false`. A plugin's `tick` listener is called inside the tick and runs to its
first wait; what it does after that lands outside the tick.

A tick starts with its input step, before any world updates. A packet whose handler declares the
`input` lane does not run when it arrives: it waits, and the input step applies the inputs held
since the last tick, at most <!-- fact:tick.inputBudget -->4096<!-- /fact --> of them. The step
takes one input from each client in turn, so a client with a backlog gets the same share as one
that sent a single move and cannot hold that move back. Each client's inputs keep the order they
arrived in, and the rest wait for the next tick. A client may hold as many inputs as one step
applies; the server drops the input-lane packets it sends past that with a warning, as Bedrock
Dedicated Server's packet rate limiter rejects packets over its limits. A player's removal is an
input too, whether the client sent `Disconnect` or its connection closed, and it waits behind that
client's own inputs. A packet in the `connection` or `read` lane runs when it arrives, unless an
input the same client sent earlier is still waiting; then it waits behind that input, so a client
never sees a reply that overtook its own action. As many may wait as inputs may be held, and the
server drops the ones past that with a warning. The levels tick one after another, so this one step is the
input step of every world, and no handler runs in the middle of a world's update. A replay
offers each recorded packet before the tick its capture recorded, and the same step applies it.

Chunks enter and leave the world through the same step. A chunk read from disk or generated, and
one whose unload has been saved, waits until the next input step, which admits it after the
packets: at most <!-- fact:tick.chunkAdmissionBudget -->64<!-- /fact --> chunks, <!-- fact:tick.chunkAdmissionTurns.immediate -->3<!-- /fact --> turns of
chunks a player is waiting for to <!-- fact:tick.chunkAdmissionTurns.soon -->1<!-- /fact --> of background ones and <!-- fact:tick.chunkAdmissionTurns.idle -->1<!-- /fact --> of idle ones. Admitting a chunk puts it
in the world, lights it, gives the fluid that borders air its ticks and creates its entities, so
no tick sees a chunk appear or vanish in its middle. Each admission is recorded with its tick and
a digest of the chunk's content, and a replay admits the recorded chunks at the recorded ticks,
whatever its own budget or clock would choose. Code inside the tick that needs a chunk, such as
the dragon fight's arena, takes a chunk ticket, which loads it outside the tick and keeps it
loaded, and waits until an input step has admitted it.

The tick functions, `#minecraft:tick` and whatever `/schedule` put on the tick, run last in the
input step, before the worlds update, as Java runs its functions before its levels. They run as one
input of the default world, and a command in one that acts in another world writes there in the
same step, when no world is in the middle of its update.

Each world's tick is one tick of its change log ([ADR 0012](../adr/0012-the-change-log-is-the-history.md)).
The ticker opens it for every world before the input step and the world seals it when its update
ends, so the inputs, the chunks admitted, the entity updates and the spawn cycle of one tick land in
one sealed tick. Each input-lane handler runs as a unit of the world its sender is in: when it
throws, what it wrote to that world's entities is undone before the error is logged. A chunk that
enters or leaves is named in the log and its content is not carried, because the content arrived as
an input. Every entity is logged in full, players,
their inventories, dropped stacks and the eye of ender among them, and so is every block and block
entity write.

The pending work of the systems below is logged too. A position queued for a block update is a
`block-update` entry with the tick it comes due, and a scheduled block or fluid tick is a
`scheduled-tick` entry with its trigger tick, priority and order, each written when the work is
queued and again when it is taken off. Undoing a unit therefore also takes back the updates and
the ticks its writes queued. What moves every tick whether or not anything was written, the level
clock, the weather, the game rules, the random tick generator, the depth of the light queue and the
chunk loads in flight, is not an entry: each sealed tick carries it as its header. A snapshot of a
world plus the sealed ticks after it reaches the replay digest of any of those ticks without running
them, and `SessionReplay.test.ts` checks that for every tick of its scripted session.

Replication reads each sealed tick after the world's update ends
([ADR 0016](../adr/0016-replication-reads-the-change-log.md)), and a packet it sends counts toward
that tick in the replay's outbound digest, whenever the transport frames it.

`World.update` runs each system in Java's order, and `WorldSystems.tick` is the part that owns
them. Scheduled block ticks run first, then scheduled fluid ticks, then the chunk tick that draws
random positions, then the light the writes above queued. Light goes last because every block
change made earlier in the tick has already added work to its queue. The world keeps light for the
simulation area and one guard chunk around it, and brings a newly needed chunk in over several
ticks. A chunk is simulated once its first light and its neighbors' is done, as [Light](#light)
describes.

Two kinds of update look similar and behave differently. A **scheduled tick** runs on a future game
tick. It carries a position, a block type, a trigger tick and one of Java's seven `TickPriority`
values from -3 to 3, and the list drains in `ScheduledTick.DRAIN_ORDER`, which is
trigger tick, then priority, then the order the tick was scheduled in. Scheduling a second tick
for a position and type that already has one is ignored, which is the rule a repeater's behavior
rests on. A **neighbor update** runs inside the call that changed the block, through a
transcription of `CollectingNeighborUpdater`, and the chain it can set off is capped at 1,000,000
updates.

Each list gets <!-- fact:tick.scheduledTickBudget -->65536<!-- /fact --> ticks per game tick,
Java's number. The light engine gets <!-- fact:tick.lightBudget -->16384<!-- /fact --> queue
nodes and takes <!-- fact:tick.lightChunkBudget -->8<!-- /fact --> newly needed chunks into its
model. Before any of them runs, block physics gets <!-- fact:tick.blockUpdateBudget -->4096<!-- /fact -->
due block updates. These limits exist so a single tick cannot stall on a backlog or a light flood;
whatever is left over keeps its place and runs first next tick. When a tick is due, the world
dispatches it to the active block family's `onTick` hook.

Every limit is a count, and nothing in this phase reads the clock. A host too slow to finish a
tick's work within one tick's period ticks slower, as Java does, and does the same work a fast
host does, so a replay of the same inputs ends in the same state on both. Tests stub
`performance.now` to throw and run block updates and scheduled ticks through their budgets to
hold that.

## Random ticking

Random ticking is what grows crops, melts ice, spreads grass and burns out a fire's fuel in
Bedrock. The driver is `ServerLevel.tickChunk`, including `Level.getBlockRandomPos`, whose linear
congruential step `state * 3 + 1013904223` is transcribed exactly because the distribution of crop
growth depends on it. `random_tick_speed` means three draws per chunk section, which is Java's
absolute number; Bedrock's `randomtickspeed` defaults to 1 and the wiki describes it as a relative
speed with no published mapping, so this server implements Java's.

What changed recently is where those draws land. Java's `ServerLevel.tickChunks` decides it twice
over, and this server now does too.

The first test is the player. A chunk is simulated only if a player is within the simulation
distance of it, which is 10 chunks each way, so 441 chunks around each player. A chunk outside
every player's radius stays in memory and stays still. **An idle server with nobody online ticks
zero chunks.** The second test is the section. Inside a simulated chunk, only the sub chunks whose
palette names a block that takes random ticks are drawn for, so the air above an Overworld column
and the plain stone under it cost nothing.

Before either test, the server drew in all 24 sections of all 441 loaded chunks whether or not
anyone was online. Measured over the real loop on a flat world, that was 29.5 ms per tick out of a
50 ms budget. The section test alone takes it to 3.5 ms, and with no players online it is nothing
at all.

That is a parity fix as much as a performance one. In vanilla, logging off stops your furnaces,
your farms and your mob spawners, and a chunk you walked away from is frozen until you come back.
A server that ticks every loaded chunk gives players a world where crops grow and ice melts in
places nobody is standing, which is a different game.

The draw state is one counter for the whole world, so three draws spent on a section Java skips
shift every position drawn after them. One case still does that. Java counts the blocks and fluids
of a section that take random ticks and stops drawing in it with the last of them. This server goes
by the palette, which keeps an entry after its last block is replaced, so a sub chunk keeps drawing
after its last crop is gone.

Most draws in those sections still land on a block that takes no tick. Each section keeps a mask
with one bit per block, and every block write updates its bit, so such a draw costs one bit test and
reads nothing from the world. What a random tick writes is in the mask before the next draw, and a
section that gets its first ticking block during a pass is drawn for from the next tick.

## Redstone

The engine package calculates the shared signal graph: power from 0 to 15, directional weak and
strong power, conductor re-emission, and wire connections. `WorldSystems` reports changed power
to the active block state's `onRedstoneUpdate` hook. Resolved block families own redstone state
changes and scheduling, including torches, dust, repeaters, comparators, observers, and pistons.

Piston behavior also lives in `@jsprismarine/block-behaviors`. Its resolver reads push reactions
from `@jsprismarine/mapping`, applies the 12-block limit and slime/honey rules, and carries out
movement through the block world adapter. The engine package no longer dispatches named redstone
or piston handlers.

## Fluids

Flowing water and lava run Java's `FlowingFluid` over Bedrock's two blocks per fluid. A fluid
state is a kind, an amount of 1 to 8, a falling flag and a source flag, all encoded into Bedrock's
own `liquid_depth` by Java's `getLegacyLevel` rule. Three numbers decide how far and how fast a
fluid travels, and they are the only place in the package where the dimension changes an answer.
For other Bedrock blocks, the fluid rule maps their states back to Java, so mapped water-bearing
plants and waterlogged states count as water during spread. Kelp survives only when the block below
has a sturdy top face.

| Fluid                       | Drop-off | Hole search | Tick delay | Reach from a source |
| --------------------------- | -------- | ----------- | ---------- | ------------------- |
| Water, every dimension      | 1        | 4           | 5          | 7 blocks            |
| Lava, overworld and the end | 2        | 2           | 30         | 3 blocks            |
| Lava, nether                | 1        | 4           | 10         | 7 blocks            |

The hole search is `getSlopeDistance`, which scores each candidate side by how far away the
nearest hole is and sends fluid only to the sides tied for the lowest score. Two sources touching
make a third where `water_source_conversion` allows it, and `lava_source_conversion` is off by
default, which is why water is infinite and lava is not. Lava touching water becomes obsidian when
it is a source and cobblestone when it is flowing, lava falling into water becomes stone, and lava
over soul soil next to blue ice becomes basalt.

What a flowing fluid may enter, and destroy with its drop, is the one place the two editions part
ways, so the `fluid-replacement` setting picks one, <!-- fact:fluidReplacement.default -->`java`<!-- /fact --> by default. `java` follows Java 26.3's
`FlowingFluid.canHoldFluid`: a fluid washes away the blocks <!-- fact:fluidReplacement.tag -->`#minecraft:washed_away_by_fluids`<!-- /fact -->
lists, and keeps out of every waterloggable block, since its `canPlaceLiquid` takes only a still
water source. `bedrock` follows each block's Bedrock `liquidReactionOnTouch`, under which water
pops sugar cane that Java leaves standing. A stack that declares no
<!-- fact:fluidReplacement.tag -->`#minecraft:washed_away_by_fluids`<!-- /fact --> falls back to the Bedrock reactions either way.

A freshly generated chunk settles before anything it destroys drops. Generation leaves fluid to
tick where Java's post-processing does, and while that water moves, what the world's own block
updates, scheduled ticks and random ticks destroy in the chunk leaves nothing on the ground. When
that water, or an update it sets off, writes a block in another loaded chunk, that chunk settles
too. A chunk stops settling once it and its <!-- fact:settling.neighbors -->8<!-- /fact --> neighbors are loaded with no fluid tick and no
block update queued, or when a player or a command writes a block in it.

Generation also marks the blocks Java's post-processing settles against their neighbors: the
fluids the terrain fill, the carvers and the surface rules place, each face of a multiface growth,
a mushroom, the block above soul sand or magma, and the fences, torches, ladders and iron bars a
structure piece places. When the chunk enters the world, each marked block that is not itself a
fluid hears from its six neighbors in Java's order through its families' `onNeighborChanged`, so a
torch whose wall a later piece removed lets go. What the block writes tells no neighbor and drops
nothing, as Java's post-processing write does. A block on the chunk's edge waits until the chunk
beside it is loaded.

## Fire

Fire is `FireBlock.tick` and `FireBlock.checkBurnOut`, implemented by `portalFamily` in
`@jsprismarine/block-behaviors`. The active state's `minecraft:flammable` component supplies the
ignite and burn odds. The dimension's `minecraft:infiniburn_*` block tag determines which fuel
keeps fire alive forever. A fire ages, burns the six blocks it touches against
denominators of 300 sideways and 250 up and down, and tries to light every position in the 3 by 3
by 6 box around it with odds of `(igniteOdds + 40 + difficultyId * 7) / (age + 30)` against a
denominator that rises by 100 for each block above the first one overhead. Humid biomes set
Java's `INCREASED_FIRE_BURNOUT`, which takes 50 off every burn-out denominator and halves the
spread odds. The vanilla `infiniburn` tags supply the infinite fire sources, with bedrock added in
the end.

Fire runs on scheduled ticks 30 to 39 game ticks apart, as Java does, and ignores
`random_tick_speed` entirely. Bedrock drives fire from random ticks instead, and that is a
deliberate divergence.

Whether a fire tick does anything beyond booking its next one is `ServerLevel.canSpreadFireAround`,
and in 1.21.11 that reads one game rule you should know about.
`minecraft:fire_spread_radius_around_player` is an integer with a default of 128 and a minimum of
-1, and it replaced two booleans. Mojang's own `GameRuleRegistryFix` maps the old settings onto
three of its values, so `doFireTick` off is 0, `doFireTick` on is 128, and `doFireTick` on together
with `allowFireTicksAwayFromPlayer` is -1, which lifts the limit. Any other value means fire only
ticks within that many blocks of a non-spectating player, measured as a straight-line distance from
the block. `WorldActions.canFireSpreadAround` reads the radius and player list for the fire family;
`@jsprismarine/engine-systems` has no fire handler.

A world that still spells the rule `doFireTick` keeps working, because the server resolves every
spelling through the 26.3 game rule registry and converts a stored boolean the way Mojang's fix
does. Setting the radius to 0 stops every fire in the world, and it is reversible: a fire whose
tick is gated still books its next tick, so it keeps its place in the tick list and carries on from
where it stopped when you turn the rule back up.

## Portals

The block half of portals is `rules/portal.ts` in `@jsprismarine/block-behaviors`, pure functions
over `WorldActions` with Java's constants. Fire placed inside an obsidian frame of 2 to 21 by 3 to
21 interior blocks lights `minecraft:portal` with the frame's `portal_axis`, except in the End. A
portal block whose frame-side or vertical neighbor is no longer portal or obsidian clears every
portal block connected through its plane. An eye of ender that completes the flat ring of twelve
`end_portal_frame` blocks, each facing the center, fills the 3 by 3 with `end_portal`. A portal's
random tick in the Overworld rolls `random() * 2000 < difficultyId` for a zombified piglin beside
the bottom of the portal. The same module carries `portalCreationSite`, `writeNetherPortal` and
`writeEndPlatform` for the server's travel code, which owns the dimension list, the 8:1 scaling and
the client sequence.

## Block lifecycle

Placement, neighbor changes, scheduled ticks, and redstone updates reach the active resolved
block state through its family hooks. The engine package supplies neighbor update ordering,
signal calculation, and the shared scheduler; it does not own named block handlers. Piston
movement and block destruction go through the block world adapter, so those actions use the same
content, block entity, and neighbor update paths as other block behavior.

## Explosions

A blast is a ray cast, not a sphere, and `packages/engine-systems/src/explosions.ts` is Java's
`ServerExplosion` transcribed from the pinned jar's bytecode. One ray leaves the center for every
cell on the surface of a 16 by 16 by 16 grid, which is 1352 of them, since the 14-cube inside
contributes no new directions. Each ray draws a starting intensity of `radius * (0.7 + nextFloat()

- 0.6)`and steps 0.30000001192092896 blocks at a time. Every step costs a flat 0.22500001, plus`(blastResistance + 0.3) * 0.3` for the block the ray is standing in. Every position a ray still
  has intensity at joins the set that comes out.

Trace a radius-4 blast with solid stone around it and the consequences fall out of those four
numbers:

1. At the median draw, the starting intensity is `4 * (0.7 + 0.5 * 0.6)`, which is exactly 4. The
   range across all 1352 rays is 2.8 to 5.2.
2. Stone's blast resistance is 6, so a step inside stone costs `(6 + 0.3) * 0.3` for the block plus
   0.22500001 for the step, which is 2.115.
3. An intensity of 4 survives two steps. The second lands 0.3 blocks from the center, still inside
   the block the blast started in.
4. Exactly one block comes out.

The same arithmetic answers the other questions players ask:

- **Obsidian is untouchable.** Its resistance of 1200 costs a ray 360.09 per step, and the
  strongest ray a charged creeper can draw is `6 * 1.3`, which is 7.8. A charged creeper cannot
  clear the first block of it.
- **A one-block water moat works.** Water's 100 costs 30.09 per step, which a radius-4 blast cannot
  pay even once.
- **Air is free except for the step.** A ray in the open loses only 0.22500001 a step, so the median
  radius-4 ray survives 18 of them and marks positions out to about 5.1 blocks. That is the familiar
  crater size.
- **Nothing is truly free.** A block with no blast resistance still costs 0.09 a step, which is why
  a ray dies sooner through tall grass than through nothing.
- **Cover works.** Rays that hit a wall stop there, so the blocks behind it survive. The rays all
  run before any block is removed, so the hole a blast is carving never changes what the next ray
  passes through, and a wall shields what is behind it even though the wall is about to go.

Entity damage runs off the same geometry. `getSeenPercent` fires a grid of rays from the entity's
own box back at the center, spaced `1 / (side * 2 + 1)` per axis, so a player's box is sampled 3 by
5 by 3 and cover grades rather than switching on and off. Damage is
`((impact² + impact) / 2) * 7 * reach + 1`, where impact is how close the entity is as a fraction
of `radius * 2`, multiplied by the exposure. Point blank against a creeper that comes to 43
half-hearts. The flat 1 at the end is why standing fully behind a wall still costs half a heart.
Knockback is the same impact, times the entity's knockback multiplier, times
`1 - EXPLOSION_KNOCKBACK_RESISTANCE`, along the line from the center to the entity's eyes.
Dropped item stacks are caught like any other entity, and a stack the blast hurts is destroyed,
unless its item resists explosions, as a nether star does.

Each ray's starting intensity is a draw, so this is rule parity rather than bit parity. Two blasts
of the same radius at the same spot carve different holes of the same shape and size, and so would
two in vanilla. Everything that does not depend on a draw matches. The `@jsprismarine/engine-systems`
README lists what is deliberately missing, the largest items being `ServerExplosion.createFire`,
Java's waterlogged-resistance rule, and the `Entity.onExplosionHit` and `Block.wasExploded`
callbacks, which the host raises instead.

## What happens to a block the world destroys

A player breaking a block goes through `blockBreak.ts`. The block's behavior family gets `onBreak`
before the block goes, which is what spills a container and unpairs a double chest, and Java's loot
table decides what falls with the player's tool in the roll. The path still declines for a block
the stack declares no type for, and for one whose chunk is not in memory; then `World.breakBlock`
makes the drop it always has.

Everything else that destroys a block used to have a rule of its own, and there were four of them.
None raised a hook. A chest the blast caught kept its contents, a double chest left its other half
paired to air, and what fell was a hardcoded copy of the block rather than a table roll.

They now share one path through the block world adapter and `blockDestroy.ts`. The active block
family gets `onBreak` before the write, and the loot table receives the context the caller knows.
An explosion passes its radius, which every vanilla block table reads through
`minecraft:explosion_decay`; that keeps each item of a rolled stack with a chance of `1 / radius`,
so a radius-4 blast keeps one item in four. Fire passes "this yields nothing", which is Java's
`removeBlock(pos, false)`, and a burning chest still spills what it held even though the chest
itself leaves nothing.

A piston is the one case that does not destroy anything it moves. The block world adapter carries
the block and its block entity one position together, so a pushed chest arrives with its contents
instead of being written twice and arriving empty. The structure is moved farthest-from-piston
first, which is Java's order in `moveBlocks` and the order that lets each block land in a position
the one ahead of it has already left.

`/setblock replace`, `/setblock keep`, `/fill` outside its `destroy` mode and `/clone` write
straight through and drop nothing. That is also Java's behavior, and it is the reason those
commands are safe to use on a region full of chests. A block those commands place gets the empty
block entity it carries, as Java's `Level.setBlock` gives one: a chest is a container `/data`
reads, and a spawner, a beacon or a command block has one to tick. `/clone` copies the source
block's block entity instead, even onto the same block. A double chest stays paired when both
halves are cloned, and one half cloned alone becomes a single chest.

## Light

`@jsprismarine/lighting` keeps a block light and a sky light layer, 0 to 15 per block, packed two
levels per byte per chunk section. `WorldSystems` drives it from the world tick, reporting every
block change and every chunk load and calling `flush(4096)` at the end of the tick.

None of this reaches a player. The Bedrock protocol has no light packet, and neither
`LevelChunkPacket` nor `SubChunkPacket` carries a light array, so the client computes what it
renders from the block palette it already has. The server keeps its own light because three rules
read it: mob spawning tests a candidate block's level, crop growth needs a minimum level to
advance, and daylight detectors turn the sky level into a redstone signal. When the engine and the
client disagree, the player sees the client's answer and the server acts on its own, and there is
no packet that settles it.

Block light uses the two-queue flood, so removing one torch in a lit room darkens its share before
the remaining torches refill it. Sky light runs off a per-column heightmap, with a constant 15
above the highest blocking block, which is never stored and is most of the volume of an Overworld
chunk. A block change is patched rather than rebuilt. The daylight cycle is not applied here;
`getSkyLight` returns the geometric level, and the three consumers scale it for time and weather
themselves.

The world keeps light for the player simulation area and one chunk around it. As players move, it
drops columns outside that ring and rebuilds them if they return.

A player who joins, teleports or changes dimension needs that whole ring at once, and in broken
terrain its light is more than a million queue nodes. That is far more than one tick can run
without everything else in the tick waiting for it, so the world spreads it over the ticks that
follow. Each tick takes up to
<!-- fact:tick.lightChunkBudget -->8<!-- /fact --> chunks into the light model and floods up to
<!-- fact:tick.lightBudget -->16384<!-- /fact --> queue nodes, working outward from the nearest
player, so the chunks next to a player are ready within a few ticks and the far edge of the ring
last.

A chunk the noise generator builds arrives with its first light. A worker lights its chunk on its
own, with no neighbors, from the same table of what each block does to light that the world reads.
When no whole-chunk worker runs, the generator computes that light on the server thread before it
returns the chunk. The world takes the light in as the chunk loads and floods only what crosses
the chunk's border, where taking in a chunk without it means reading every block and flooding every
source on the server thread. Light only rises while a chunk floods for the first time, so both ways
end at the same levels. A chunk read from the save, one built by another generator, and one whose
blocks changed before the world took it in are lit the old way.

A chunk is simulated once its own first light and that of its neighbors is done. This is Java's
rule that a chunk ticks only when it and its neighbors are loaded and lit. Until then the chunk's
mobs and dropped items stand still, and it takes no random ticks and no natural spawns. Players
always tick. Once a chunk's first light is done it stays simulated: the light a torch or an
explosion queues later floods under the same budget and holds nothing up.

Anything else that reads light gets a settled answer, whether it is a command, a player's own
rule or a mob looking across a chunk border. The read first finishes the light of the nine chunks
around the position. Light reaches fifteen blocks, so nothing further away can change the answer,
and the rest of the queue stays where it is.

The `blocks.light` value those rules read is Java's gameplay brightness, the brighter of block light
and sky light. The End has sky light, so its open ground reads 15; the Nether has none. The
dimension's `ambient_light` and `sky_light_factor` only shape what a client draws, so no rule reads
them. They do not change what the client renders, because the packets this server sends carry no
light arrays.

The package follows Bedrock on one visible point. Java's lighting has directional opacity and reads
the shape of slabs, stairs, farmland and a dozen other blocks, so light passes through them only in
some directions. Bedrock has one `minecraft:light_dampening` scalar per block state and applies it
in every direction. Modeling Java's rule would make the server compute light the client contradicts
for every slab in the world.

## What it costs

A tick is 50 ms. Here is what the engine systems take out of it, with the budgets that bound them.

| Work                                             | Cost or budget            |
| ------------------------------------------------ | ------------------------- |
| Scheduled block ticks, and fluid ticks, per tick | 65536 each, Java's number |
| Light queue nodes per tick                       | <!-- fact:tick.lightBudget -->16384<!-- /fact --> |
| Chunks taken into the light model per tick       | <!-- fact:tick.lightChunkBudget -->8<!-- /fact --> |
| Random ticks, 441 chunks, nobody online          | nothing                   |
| Random ticks, 441 chunks, one player, flat world | 3.5 ms, down from 29.5    |
| Radius-4 blast                                   | about 0.5 ms              |
| Radius-6 blast, a charged creeper                | about 1.1 ms              |
| 24 blasts detonating in one tick                 | about 16 ms               |
| Lighting 441 chunks during a preload             | 1.2 s, down from 5.4      |

The explosion figures are the package README's own measurements. A blast is 1352 rays of up to 18
steps, so the inner loop runs roughly 24,000 times; two flat arrays over the cube a ray can reach
cache the resistance already read and whether a position is already marked, which takes the actual
block reads down to about 800. One shared occluder cache serves every entity's exposure rays.

The light numbers came from two changes. The engine gained `topOfColumn`, so a fresh chunk's column
scan starts below the open sky instead of at the dimension ceiling, which took 441 chunks of
generated terrain from 44.2 million block reads to 16.6 million and from 506 ms to 204 ms inside
the package. The server then gave the engine a runtime-id read and a per-id table of what each
block does to light, instead of resolving a full block state and walking the mapping table's
property rows tens of millions of times. End to end, lighting 441 chunks went from 5.4 s to 1.2 s,
with all 86.7 million resulting light levels unchanged.

If you want to measure a change yourself, `packages/prismarine/benchmarks/flood.bench.ts` runs an
ocean draining into a cavern over the real engine, the real scheduler and the real chunk storage,
with only the server and the socket stubbed.

## Known limits

Some of these are approximations the published data cannot resolve, and some are work not done yet.
Both affect what you will see.

- **No collision shapes, so partial blocks cast no shadow.** Java clips exposure rays with
  `ClipContext.Block.COLLIDER`. Neither edition publishes collision shapes, so `isFullCube` is the
  only occluder here, and a fence or a slab casts none. The same approximation decides redstone
  conductivity, the sturdy-face test and whether a fluid passes through a wall. `isFullCube` is
  derived from the mapping table's light dampening plus a short list of named transparent cubes, and
  conductivity then applies the explicit overrides read out of `Blocks` in the jar, which are the 18
  full cubes that carry no redstone and the two, mud and soul sand, that always do.
- **A blast lights no fires.** `ServerExplosion.createFire` is not implemented. Only a ghast
  fireball and a bed in the nether set it in Java, and neither exists here.
- **Knockback loses Java's vertical component.** Java adds the whole impulse to an entity's motion.
  This server's `applyKnockback` takes a horizontal direction and a strength and works out its own
  lift, so the horizontal part carries over exactly and the vertical part is this server's.
- **A pushed block does not fly.** Java puts a moved block into a `minecraft:moving_block` with a
  block entity for two game ticks and lands it at the end; this writes it into its new position in
  one step. Pushing a block entity at all is a Bedrock allowance Java does not have.
- **Simulation distance is a square.** The 10-chunk radius is applied per axis, so the simulated
  region is 21 by 21 chunks rather than a disc.
- **Weather uses the server's configured random function** at Java's existing draw points. Its
  default is still `Math.random`, so a replay must restore the same source and state before ticking.
- **Bubble columns are not implemented.**

The [`@jsprismarine/engine-systems`](../../packages/engine-systems/README.md) README describes the
scheduler, signal model, random tick driver, explosions, and weather cycle. The
[`@jsprismarine/lighting`](../../packages/lighting/README.md) README explains its deliberate
Bedrock choices. [parity.md](parity.md) describes how the project's parity claim is tested,
including the allow list for rows that depend on a draw.
