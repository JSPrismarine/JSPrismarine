# @jsprismarine/engine-systems

Shared world-system primitives that do not come from Bedrock data: tick scheduling, neighbor
update ordering, redstone signal calculations, random tick selection, explosions, and the weather
cycle. Resolved block families own block behavior, including fluid flow, fire, redstone state
changes, and piston movement.

The Java-derived rules in this package are based on the pinned 26.3 server jar in
`node_modules/.cache/jsprismarine/java-server/`. Source comments name the Java classes behind the
transcribed behavior.

## World access

The engine reads and writes blocks through a small `WorldAccess` interface. Block tick scheduling
lives in `TickScheduler`, and explosions use a separate `ExplosionWorld` interface.

```typescript
import { block, createEngine, createTestWorld } from '@jsprismarine/engine-systems';

const world = createTestWorld();
const engine = createEngine(world);
engine.setBlockAndUpdate({ x: 0, y: 0, z: 0 }, block('minecraft:stone'));
```

`setBlockAndUpdate` writes the block, runs the six neighbor updates in Java's
`CollectingNeighborUpdater` order, and reports resulting signal power to the content bridge. It
does not implement individual block behavior. The active block family's hooks handle placement,
neighbor changes, scheduled ticks, and state transitions.

Hosts can pass `shouldComputeRedstoneUpdate` to `createEngine` to skip power scans for states with no
`onRedstoneUpdate` hook. `updateAround` runs the same notifications after a host has already written
the block.

## Tick scheduling

`TickScheduler` owns the block and fluid tick lists. A scheduled tick carries a trigger tick, a
priority, and insertion order. Ticks drain by trigger tick, then priority, then insertion order;
the per tick budget defaults to Java's 65536 for each list. The host drains the scheduler and
dispatches each tick to the active block family's `onTick` hook. A host may pass `tick` a check of
which chunks may tick, as Java's `LevelTicks` takes one: a due tick in a chunk that may not stays
queued, still due, and runs once its chunk may. Such a chunk is asked about again every game tick,
or, when the host also passes a revision that changes with the answers, only once the revision
changes. `TickList.snapshot()` and `TickScheduler.snapshot()` return copies of pending work in stable
order for diagnostics and replay comparisons. A host that records its world's history sets
`TickScheduler.observe`, which hears each tick queued and each tick taken off with its timing before
and after, and writes a recorded change back with `TickList.restore`, which reports nothing.

`TickList` queues the ticks of the whole world by the game tick they come due on, so a game tick reads
the ticks due on it and none of those that wait for a later one. Java shards each list by chunk and
merges those shards while draining, so a backlog can produce a different order. This list runs the
oldest due ticks first.

## Redstone signals

This package calculates weak and strong signal, conductor re-emission, and wire connections for
the Bedrock block identifiers the content families use. `WorldSystems` reports the resulting
power to `onRedstoneUpdate`; `@jsprismarine/block-behaviors` owns the redstone components' state
changes and scheduled behavior. The engine no longer owns their scheduled ticks or state
transitions; it keeps the signal output rules needed to calculate the shared network.

Resolved `minecraft:redstone_conductivity` values override the Java full-cube conductor default.
The vanilla overlay supplies the 28 exceptions extracted from Java's block registrations, and
data-driven packs can declare the same component for their blocks. Collision shapes are not
published, so the full-cube fallback remains an approximation for partial blocks.

## Solid blocks and sturdy faces

`isSolid(block)` answers Java's legacy solid flag and `isFaceSturdy(block, face, type?)` whether a
face holds a full, center or rigid support, both from the support facts
`@jsprismarine/mapping` carries, which Java's own `isSolid` and `isFaceSturdy` computed for every
block state. A block with no Java source falls back to the full cube test.

## Random ticking

The driver draws `random_tick_speed` positions from each selected section using Java's
`Level.getBlockRandomPos` step, `state * 3 + 1013904223`. Positions are drawn with replacement;
a position whose block does not take random ticks still consumes its draw. Block behavior comes
from the active family's random tick hook. `BlockRandomPositions.snapshot()` reads the signed
32-bit generator state without drawing another position, and `restore()` reinstates a captured
state without drawing. Replay harnesses can restore the counter at a recorded segment boundary
when setup work before that segment was not captured.

A host that stores its blocks in sections can keep a `RandomTickMask` for each of them. The driver
then reads the world only for a draw that lands on a block the mask marks. Mark every block as you
write it, because a random tick can write one that a later draw of the same pass lands on. Without a
mask the driver asks `isRandomlyTicking`, or reads the block, for every draw.

```typescript
const mask = new RandomTickMask();
mask.mark((x << 8) | (z << 4) | y, true);

const sections = new RandomTickSections();
sections.add(0, 64, 0, mask);
engine.runRandomTicks(positions, sections);
```

`RandomTickSections` lists the sections side by side, and it can hold those of every chunk from one
tick to the next. `runRandomTicks` takes the first position and the position after the last one, so
each chunk draws from its own part of the list. A host that keeps the list can implement
`getRandomlyTickedBlock`, which is given the list and the section's place in it, and read the block
where it stores that section.

## Explosions

`explode` traces Java's 1352 rays from the surface of a 16 by 16 by 16 grid. It returns affected
positions and entity hits; the host applies damage, knockback, drops, and entity callbacks.
Blast resistance is read from the mapping table. Exposure treats full cubes as the only
occluders because neither edition publishes collision shapes.

## Weather

`advanceWeatherCycle`, `resetWeatherCycle`, and `weatherCommandState` model Java's saved rain and
thunder counters. They are pure functions: the host stores the returned state, applies game-rule
and dimension checks, and sends any client updates.
