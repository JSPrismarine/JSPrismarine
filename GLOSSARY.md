# JSPrismarine

A dedicated Minecraft Bedrock Edition server. Its gameplay comes from data, Bedrock behavior packs and Java Edition data, so it can follow Mojang's releases without reimplementing the rules.

## Language

### Entities

**Entity**:
Anything that exists in a world and is not a block: a mob, a player, a dropped item or a projectile.
_Avoid_: actor (outside protocol code), mob (when you mean every kind)

**Entity store**:
The one per-world collection that holds every entity in that world.
_Avoid_: entity map

**Network session**:
One player's connection to the server, kept separate from that player's entity.
_Avoid_: client

**Client-only actor**:
An actor one Bedrock client is shown that no world holds, such as the actor a script's boss bar is bound to. Its presenter adds it, keeps it beside the player and removes it; the server never spawns it.
_Avoid_: fake entity, dummy entity, stand-in, phantom actor

### History and actions

**Change log**:
The ordered record of every change to a world's authoritative state, one entry per change with its before and after values, addressed by tick and sequence number.
_Avoid_: event log, journal

**Span**:
The change log entries one unit of work appended, such as one entity's update or one applied input. A unit that fails is undone by inverting its span.
_Avoid_: transaction, batch

**Replica**:
Replication's own copy of the fields clients are sent for each entity, built only from the change log.
_Avoid_: shadow state, mirror, cache

**Save cut**:
The tick boundary whose authoritative state one save pass writes.
_Avoid_: checkpoint, snapshot point

**Decoder**:
A pure function, one per edition and packet, that turns a serverbound packet into the intents it means, reading only a session's view and writing nothing.
_Avoid_: packet handler (for a packet with game meaning), translator

**Presenter**:
The part of a network session that turns what the server asks a session to show into one edition's packets.
_Avoid_: renderer, view, adapter

**Intent**:
Plain data that describes an attempted action before anything has validated it.
_Avoid_: request, command

**Stack request**:
A client's list of moves of stacks between named slots, applied all or nothing and answered as a whole.
_Avoid_: transaction, click

### Determinism

**Tick**:
One step of a world's simulation, and the unit its history is recorded in.
_Avoid_: frame, update

**Input step**:
The point at the start of a world's tick where every input the world admitted for that tick is applied.
_Avoid_: poll, intake

**Lane**:
When a serverbound packet handler runs, declared by the handler. The connection lane and the read lane run when the packet arrives, and the input lane runs in the input step.
_Avoid_: queue, priority, channel

**Authoritative state**:
The state the simulation reads and writes to run a tick: chunks, entity records, pending simulation work and player inventories. Indexes, tracking sets and dirty flags are derived from it and are not part of it.
_Avoid_: world state, game state

**Replay**:
A run of the server from an initial-state manifest, a random state and an ordered inbound packet trace, used to check that behavior did not change.
_Avoid_: playback, recording

**Replay digest**:
A hash of one world's authoritative state at the end of a tick. Two runs of the same replay produce the same series of digests.
_Avoid_: checksum, state hash
