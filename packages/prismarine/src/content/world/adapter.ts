/**
 * The one world interface the server implements for the content packages.
 *
 * Nine packages each declare their own injected world: `WorldActions` in
 * `@jsprismarine/block-behaviors` and again, differently, in
 * `@jsprismarine/item-behaviors`, `BlockLightView` in `@jsprismarine/lighting`,
 * `WorldAccess` in `@jsprismarine/engine-systems`, `SpawnWorld` in
 * `@jsprismarine/spawning`, `FeatureWorld` in `@jsprismarine/features`,
 * `GoalWorld` and `EntityActuator` for `@jsprismarine/entity-goals`,
 * `BrainWorld` in `@jsprismarine/entity-brains`, and `CommandHost` in
 * `@jsprismarine/commands`. They overlap heavily: all nine want the block at
 * a position, six want the world clock, five want a random draw.
 *
 * So the server implements this one interface and
 * {@link import('./views').contentWorldViews} projects the nine out of it.
 * A subsystem that has not supplied its group yet leaves the group out, and
 * every projected member that needed it throws {@link
 * import('./notWired').NotWiredError} naming the subsystem that owes it.
 */
import type { BlockFace, BlockPlacementContext, BlockStateValue } from '@jsprismarine/blocks';
import type {
    BlockDestroyOptions,
    BlockEntityData,
    BlockProperties,
    CommandRun,
    ItemDrop,
    MinecartContents
} from '@jsprismarine/block-behaviors';
import type { CommandHost } from '@jsprismarine/commands';
import type { SelectorDialect } from '@jsprismarine/commands/selector';
import type { Difficulty, TickKind, Weather } from '@jsprismarine/engine-systems';
import type { EntityActuator, EntityInstance } from '@jsprismarine/entities';
import type { FeatureWorld } from '@jsprismarine/features';
import type { BrainWorld } from '@jsprismarine/entity-brains';
import type { GoalWorld } from '@jsprismarine/entity-goals';
import type { RandomSource } from '@jsprismarine/predicates';
import type { SpawnSiteFlag } from '@jsprismarine/spawning';

import type {
    BlockPlacement,
    BlockPosition,
    BlockSound as ItemBlockSound,
    EffectApplication,
    EnvironmentState,
    EquipmentSlot,
    FluidClip,
    HolderSet,
    ItemSource,
    ItemWorldAction,
    ItemWorldActionKind,
    SourceState,
    ViewHit
} from '@jsprismarine/item-behaviors';
import type { ItemStack } from '@jsprismarine/items';

import type { ReadonlyBlockStorage } from '../../world/chunk/BlockStorage';
import type { FluidReplacement } from './fluidReplacement';
import type { BlockSound as FamilyBlockSound, RedstoneActivation, SoundOptions } from '@jsprismarine/block-behaviors';

export type { BlockDestroyOptions, BlockEntityData, BlockProperties, Difficulty, RandomSource, TickKind, Weather };

/** An integer block position in world coordinates, within one dimension. */
export interface ContentPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** A block as the content packages read one: what it is, and the state values its rules read. */
export interface ContentBlock {
    /** The namespaced Bedrock block identifier, such as `minecraft:oak_stairs`. */
    readonly identifier: string;
    /** Every state value the block carries, keyed by state name. */
    readonly states: Readonly<Record<string, BlockStateValue>>;
}

/** One entity as the content packages see one. */
export interface ContentEntity {
    /** The runtime id, unique for the length of the session. */
    readonly id: number;
    /** The namespaced entity identifier, such as `minecraft:zombie`. */
    readonly identifier: string;
    /** Position at the bottom of the entity's body, including for players whose network position is their eyes. */
    readonly position: ContentPosition;
    /** Dynamic string tags used by entity filters such as `has_tag`. */
    readonly tags?: readonly string[];
    /** Whether this player is in creative mode; absent for non-players. */
    readonly creative?: boolean;
    /** Whether this player is in spectator mode; absent for non-players. */
    readonly spectator?: boolean;
    /** Whether this player is connected as a Bedrock Editor session; absent for non-players. */
    readonly editor?: boolean;
    /**
     * Ticks since this player last slept or died, Java's `Stats.TIME_SINCE_REST`, which the
     * phantom spawner reads; absent for non-players and read as 0.
     *
     * @javaSee Stats.TIME_SINCE_REST
     */
    readonly timeSinceRest?: number;
    /** Where this player's head faces, in degrees; absent when the host does not say. */
    readonly yaw?: number;
    /** This player's head pitch, in degrees; absent when the host does not say. */
    readonly pitch?: number;
}

/**
 * An item stack leaving a block or an entity.
 *
 * `@jsprismarine/block-behaviors`'s own drop, rather than a second declaration of it. The two
 * were separate copies of `{ identifier, count }`, and widening one without the other would
 * have dropped a stack's enchantments at whichever seam still held the narrow copy.
 */
export type ContentItemDrop = ItemDrop;

/** A loaded chunk as a block cache that spans ticks keys it: the object, and its block revision. */
export interface ContentBlockChunk {
    /** A number that changes whenever a block in the chunk does. */
    getBlockRevision(): number;
}

/** The block storages of the sections a world has in memory. */
export interface LoadedSections {
    /**
     * One layer of the section holding a position.
     *
     * @param layer - 0 for the blocks, which is the default, and 1 for the liquid a waterlogged
     *   block holds.
     * @returns Null where the section has no such layer, which reads as air, and undefined where
     *   {@link ContentBlockAccess.get} has no block.
     */
    loadedBlockStorageAt(x: number, y: number, z: number, layer?: number): ReadonlyBlockStorage | null | undefined;
}

/** Reads and writes the blocks of one dimension. */
export interface ContentBlockAccess {
    /** The block at a position, or undefined when its chunk is not loaded. */
    get(at: ContentPosition): ContentBlock | undefined;
    /**
     * The liquid a position holds in its second storage layer, which is where Bedrock keeps a
     * waterlogged block's water, or undefined when there is none or its chunk is not loaded.
     */
    liquid?(at: ContentPosition): ContentBlock | undefined;
    /**
     * Writes the liquid a position holds in its second storage layer, or takes it away for
     * undefined, notifying no neighbor; the caller does that once it has written everything.
     */
    setLiquid?(at: ContentPosition, liquid: ContentBlock | undefined): void;
    /** The dimension's monotonic block-write version, when the host can provide one. */
    blockRevision?(): number;
    /**
     * The loaded chunk holding a block, or undefined when it is not loaded: its identity and its
     * block revision from one lookup, where {@link ContentBlockAccess.blockChunkIdentityAt} and
     * {@link ContentBlockAccess.blockChunkRevisionAt} take one each. A cache spanning ticks
     * prefers it.
     */
    blockChunkAt?(at: ContentPosition): ContentBlockChunk | undefined;
    /** The loaded chunk object holding a block, for caches that span ticks. */
    blockChunkIdentityAt?(at: ContentPosition): object | undefined;
    /** The loaded chunk's block mutation revision, or undefined when it is not loaded. */
    blockChunkRevisionAt?(at: ContentPosition): number | undefined;
    /** The block's runtime id without constructing a block record. */
    runtimeIdAt?(at: ContentPosition): number | undefined;
    /**
     * The sections of the dimension's loaded world, for a caller that reads many blocks in a row
     * and keeps what it works out per runtime id. The object is the same for as long as the world
     * is; undefined when no world is loaded.
     */
    sections?(): LoadedSections | undefined;
    /**
     * Replaces the block at a position.
     *
     * @param block - The whole block, not a patch; absent states take the block's defaults.
     * @param notifyNeighbors - Whether to run the neighbor updates the write causes. This is
     *   Java's flag 1 in `setBlockAndUpdate` against the bare write a diode uses for its own
     *   state, and both callers exist, so it has no default.
     * @param placement - Player and hit details for a placement that raises `onPlace`.
     */
    set(at: ContentPosition, block: ContentBlock, notifyNeighbors: boolean, placement?: BlockPlacementContext): void;
    /** Moves a block and its block entity without running placement hooks. */
    move?(from: ContentPosition, to: ContentPosition): void;
    /**
     * Takes a block out: raises its `onBreak` and puts what Java's table rolls on the ground.
     *
     * The write is still the caller's and has to come afterwards, because a family reads the
     * block entity it is about to lose. `src/world/blockDestroy.ts` is the one place that
     * knows how, and this is how a content package reaches it: a piston popping a torch and
     * a falling anvil clearing a flower both go through here rather than guessing that a
     * block drops one of itself.
     *
     * Left out by an adapter with no live world behind it, which sends the caller back to
     * the drop it would have made on its own.
     *
     * @param at - The block to destroy.
     * @param options - Whether the block's own loot is rolled. Defaults to true.
     * @returns True when the world took the drops, so the caller owes nothing more for them.
     */
    destroy?(at: ContentPosition, options?: BlockDestroyOptions): boolean;
    /**
     * Tells the six neighbors of a position that it changed.
     *
     * @param previous - The block the change replaced, when the caller knows it, which a neighbor
     *   reads to tell a plant cut off beyond it from one that never had more of itself there.
     */
    notifyNeighbors(at: ContentPosition, previous?: ContentBlock): void;
    /**
     * Tells the block at `at` that its neighbor at `from` changed, and no other block, Java's
     * `Level.neighborChanged`. Left out by an adapter that dispatches no block hooks.
     */
    notifyNeighbor?(at: ContentPosition, from: ContentPosition): void;
    /**
     * Tells the comparators that read a position that what they read may have changed, Java's
     * `Level.updateNeighbourForOutputSignal`. Left out by an adapter that dispatches no block hooks.
     *
     * @javaSee Level.updateNeighbourForOutputSignal
     */
    updateNeighborForOutputSignal?(at: ContentPosition): void;
    /**
     * Settles the block at a position against its six neighbors, which is Java's
     * `Block.updateFromNeighbourShapes` as `LevelChunk.postProcessGeneration` runs it on a newly
     * generated chunk. What the block's families write tells no neighbor and drops nothing.
     *
     * Left out by an adapter that dispatches no block hooks.
     */
    updateShape?(at: ContentPosition): void;
    /** A block entity's stored data, or undefined when the position has none. */
    data(at: ContentPosition): BlockEntityData | undefined;
    /** Replaces a block entity's data whole. */
    setData(at: ContentPosition, data: BlockEntityData): void;
    /** Executes a named event on the block at a position, with the entity that raised it. */
    executeEntityEvent?(at: ContentPosition, entity: ContentEntity, name: string): void;
    /** The light level at a position, 0 to 15, as the growth, melt and spawn rules read it. */
    light(at: ContentPosition): number;
    /** Sky light at a position, 0 to 15; absent when the host cannot separate it from block light. */
    skyLight?(at: ContentPosition): number;
    /** Block light at a position, 0 to 15; absent when the host cannot separate it from sky light. */
    blockLight?(at: ContentPosition): number;
    /**
     * Whether a chunk's light is final, which is what a natural spawn waits for. Absent on a host
     * whose light is never still arriving.
     */
    lightReady?(chunkX: number, chunkZ: number): boolean;
    /** The redstone power reaching a position, 0 to 15. */
    power(at: ContentPosition): number;
    /** The power reaching a redstone wire at a position from everything but other wires, 0 to 15. */
    powerToWire?(at: ContentPosition): number;
    /** How a redstone wire at a position meets each horizontal side: `none`, `side` or `up`. */
    wireShape?(at: ContentPosition): Readonly<Record<'north' | 'south' | 'west' | 'east', 'none' | 'side' | 'up'>>;
    /** The signal from a block, where direction points from the receiver to this source. */
    signal?(at: ContentPosition, directionToSource: BlockFace): number;
    /** The strong signal from a block, where direction points from the receiver to this source. */
    directSignal?(at: ContentPosition, directionToSource: BlockFace): number;
    /** Whether a block carries redstone power through its direct signal. */
    isRedstoneConductor?(at: ContentPosition): boolean;
    /** Whether the chunk holding a position is loaded. */
    isLoaded(at: ContentPosition): boolean;
    /**
     * The lowest y an entity may stand on in one column, which is the position the surface
     * spawn pass tries. Undefined when the column is not loaded.
     */
    surfaceY(x: number, z: number): number | undefined;
    /**
     * Java's `MOTION_BLOCKING` heightmap for one column: one above the highest block that blocks
     * motion or holds a fluid, leaves included, and the dimension's floor in an empty column.
     * Undefined when the column is not loaded, and left out by a host with no chunks.
     */
    motionBlockingY?(x: number, z: number): number | undefined;
    /**
     * The closest lightning rod within `radius` blocks of a position that is the highest block of
     * its column, Java's `ServerLevel.findLightningRod`, in the loaded chunks. Left out by a host
     * with no chunks.
     *
     * @javaSee ServerLevel.findLightningRod
     */
    lightningRodNear?(at: ContentPosition, radius: number): ContentPosition | undefined;
    /**
     * The namespaced Bedrock biome identifier at a position, such as `minecraft:mesa`.
     *
     * Undefined when the chunk is not loaded, and when the chunk holds a biome number the
     * pinned Bedrock data has no name for, which is a biome nothing in this server wrote.
     */
    biome(at: ContentPosition): string | undefined;
    /**
     * The biome tags at a position, which is what a spawn rule's `has_biome_tag` compares.
     *
     * Bedrock's own bare names - `overworld`, `animal`, `bee_habitat` - out of the biome's
     * definition, not Java's namespaced `#minecraft:is_forest` tags. Empty where
     * {@link ContentBlockAccess.biome} has no answer.
     */
    biomeTags(at: ContentPosition): readonly string[];
}

/** Spawns, removes and counts the entities of one dimension. */
export interface ContentEntityAccess {
    /** Every entity whose position is inside the block at a position. */
    at(position: ContentPosition): readonly ContentEntity[];
    /** Every entity within a radius of a position, nearest first. */
    near(center: ContentPosition, radius: number): readonly ContentEntity[];
    /** Every player in the dimension. */
    players(): readonly ContentEntity[];
    /**
     * Spawns an entity.
     *
     * @param at - Where the entity stands, exactly: a block's position spawns it on that block's
     *   corner, so a caller spawning on a block passes the point Java uses, such as the middle of
     *   its floor.
     * @param data - The entity's own stored data, such as the block a falling block carries.
     * @param options - How the entity starts: the event it runs as it spawns, the way it faces and
     *   the name it carries.
     * @returns The runtime id {@link ContentEntityAccess.remove} takes.
     */
    spawn(
        identifier: string,
        at: ContentPosition,
        data?: BlockEntityData,
        options?: { readonly event?: string; readonly yaw?: number; readonly name?: string }
    ): number;
    /** Removes an entity by its runtime id. */
    remove(id: number): void;
    /** Moves an entity by an offset, as a piston carries one. Absent where entities cannot be moved. */
    move?(id: number, by: ContentPosition): void;
    /** Drops an item stack as an entity at a position. */
    drop(at: ContentPosition, item: ContentItemDrop): void;
    /** How many entities of one type stand within a radius of a position. */
    countOfType(identifier: string, at: ContentPosition, radius: number): number;
    /** Tells the entities around a bell that it rang, which sends villagers to hide. */
    ringBell?(at: ContentPosition): void;
    /**
     * What a minecart carries for a comparator behind a detector rail, by runtime id: a container
     * minecart's slots or a command block minecart's success count. Left out where the entities
     * keep no contents, and undefined for any entity that is not such a minecart.
     */
    minecartContents?(id: number): MinecartContents | undefined;
    /**
     * Hurts an entity by its runtime id with a blow of a Java damage type that no entity dealt,
     * such as `minecraft:hot_floor`. Left out where the entities take no damage.
     *
     * @returns Whether the blow took health off it.
     */
    hurt?(id: number, amount: number, damageType: string): boolean;
}

/** A sound of a block's own material, which an item or a block family asks for by its event. */
export type ContentBlockSound = ItemBlockSound | FamilyBlockSound;

/** How a content sound plays: a block family's options, and the entity it follows. */
export interface ContentSoundOptions extends SoundOptions {
    /**
     * The runtime id of the entity the sound comes from and follows, as a decimal string, which a
     * Java client tracking the entity is told it by.
     */
    readonly follows?: string;
}

/** Plays the things a content package emits but never reads back. */
export interface ContentEffectSink {
    /**
     * Plays a sound event at the center of a block, such as `minecraft:block.lever.click`, at the
     * volume and pitch given, and names the player whose click made it, whose Java client plays it
     * itself.
     */
    playSound(at: ContentPosition, sound: string, options?: ContentSoundOptions): void;
    /**
     * Plays the sound of the block standing at a position, which its material decides.
     * @param source - The runtime id of the player whose click made it, as a decimal string, whose
     *   Java client plays it itself.
     */
    playBlockSound?(at: ContentPosition, sound: ContentBlockSound, source?: string): void;
    /**
     * Starts a music disc's song at a jukebox, or stops the one there, by the record's sound
     * event, such as `record.cat`; undefined stops it.
     */
    playRecord?(at: ContentPosition, record: string | undefined): void;
    /** Emits a particle effect, such as `minecraft:crop_growth_emitter`. */
    spawnParticle(at: ContentPosition, particle: string): void;
    /** Emits a game event, which is what a warden's vibration listener hears. */
    emitGameEvent(event: string, at: ContentPosition, sourceId?: number): void;
    /** Tells the server a redstone component acted, which a script's world events hear. */
    redstoneActivated?(activation: RedstoneActivation): void;
}

/** The two scheduled tick lists, block and fluid. */
export interface ContentTickScheduler {
    /**
     * Schedules a tick, ignored when one is already queued for the same position and type.
     *
     * @param delay - Game ticks from now, at least 1.
     * @param priority - Java's `TickPriority`, -3 through 3, defaulting to 0.
     */
    schedule(kind: TickKind, at: ContentPosition, type: string, delay: number, priority?: number): void;
    /** Whether a tick is already queued for this position and type. */
    isScheduled(kind: TickKind, at: ContentPosition, type: string): boolean;
    /** Whether a queued tick is in the batch the current game tick will run. */
    runsThisTick(kind: TickKind, at: ContentPosition, type: string): boolean;
}

/** What one dimension is, and what its clock and weather say. */
export interface ContentLevelFacts {
    /** The namespaced dimension identifier, such as `minecraft:overworld`. */
    readonly dimension: string;
    /** The lowest block y, inclusive. The overworld is -64. */
    readonly minY: number;
    /** One past the highest block y. The overworld is 320, the nether 128. */
    readonly maxY: number;
    /** Whether the dimension has sky light, which the nether does not. */
    readonly hasSkyLight: boolean;
    /**
     * The data version of the Java release the server runs, from its `JavaDataTarget`, which picks
     * the release's copies of Java code that changed. Undefined runs the oldest release's.
     */
    readonly javaDataVersion?: number;
    /** Whether the dimension clock is fixed, which prevents Java from being bright outside. */
    readonly hasFixedTime?: boolean;
    /**
     * The dimension type's environment attributes, such as `minecraft:gameplay/bed_rule`, keyed by
     * their identifiers, as `DimensionTypeDefinition` carries them.
     */
    readonly attributes?: ReadonlyMap<string, unknown>;
    /** The dimension's minimum ambient brightness, from its Java `ambient_light` value. */
    readonly ambientLight?: number;
    /** The visual contribution of sky light, when the dimension type defines one. */
    readonly skyLightFactor?: number;
    /**
     * Whether water poured here evaporates, the dimension type's `minecraft:gameplay/water_evaporates`
     * attribute, which only the Nether sets. Left out reads as false.
     */
    readonly waterEvaporates?: boolean;
    /** The sea level, which worldgen's `relative_to_sea_level` anchors resolve against. */
    readonly seaLevel: number;
    /** The world seed. */
    readonly seed: bigint;
    /** Ticks since the world was created. */
    gameTime(): number;
    /** Ticks into the current day, 0 to 23999. */
    dayTime(): number;
    difficulty(): Difficulty;
    /**
     * Ticks players have spent in the chunk that holds a block position, Java's
     * `LevelChunk.getInhabitedTime`, which ramps the regional difficulty there. Left out by a level
     * that keeps none, which reads as a new chunk.
     */
    inhabitedTime?(at: ContentPosition): number;
    weather(): Weather;
    /** Whether rain is falling on a position, which needs the host's heightmap. */
    isRainingAt(at: ContentPosition): boolean;
    /** The world spawn point, which a compass points at. */
    spawnPosition(): ContentPosition;
    /**
     * One game rule's value.
     *
     * Named by any spelling `@jsprismarine/commands`' gamerule registry knows: the 1.21.11 id
     * `minecraft:mob_griefing`, the pre-1.21.11 `mobGriefing`, or Bedrock's `mobgriefing`.
     * `import('./gameRules')` names the rules the content path reads, and resolves each
     * through that registry rather than spelling it a second time.
     *
     * @returns The value, or undefined when this world carries no rule of that name. A world
     *   that never registered a rule and a world that turned it off are different answers, so
     *   each caller says what it does without one.
     */
    gameRule(name: string): boolean | number | undefined;
    /**
     * Which edition decides what a flowing fluid destroys, the server's `fluid-replacement`
     * setting. Absent where no server config stands behind the level, which takes the default.
     */
    fluidReplacement?(): FluidReplacement;
    /**
     * Runs a command as a command block at a position, from the middle of the block.
     *
     * @param name - The name the command runs as.
     * @param dialect - The edition whose syntax the command is written in.
     * @param entityId - The runtime id of the entity the command runs as, a command block
     *   minecart, which also places it; left out for a command block.
     * @returns What it reported, or undefined where command blocks do not run: no command layer
     *   stands behind the level, or its `commandblocksenabled` game rule is off.
     */
    runCommand?(
        at: ContentPosition,
        command: string,
        name: string,
        dialect: SelectorDialect,
        entityId?: number
    ): CommandRun | undefined;
}

/**
 * The item-behavior half of the world, which no other package asks for.
 *
 * Kept apart from the core groups because every member is about an item in a
 * hand rather than about a place in the world, and because
 * `@jsprismarine/item-behaviors` is the one package whose effects arrive as
 * one tagged union instead of as methods.
 */
export interface ContentItemAccess {
    /** Everything a behavior reads about the entity using the item. */
    stateOf(source: ItemSource): SourceState;
    /** Everything a behavior reads about the world around it. */
    environment(): EnvironmentState;
    /** The entity an interaction landed on, or undefined when it landed on a block or nothing. */
    targetOf(source: ItemSource): ItemSource | undefined;
    /** Whether an identifier is in a holder set, resolving `#tag`, single and list forms alike. */
    includes(set: HolderSet, member: string): boolean;
    /**
     * What a `minecraft:block_transformer` turns a block into: the axe's stripping, the
     * shovel's path and the hoe's tilling.
     *
     * @returns The replacement, or undefined when the transformer has no rule for the block.
     */
    transform(
        transformer: string,
        block: ContentBlock & { readonly position: ContentPosition },
        face: BlockFace
    ): BlockPlacement | undefined;
    /**
     * Bone meals a block through its family's `onBoneMeal`, Java's `BoneMealItem.useOn`.
     *
     * @returns True when the block took the bone meal; false when it is no target.
     *
     * @javaSee BoneMealItem.useOn
     */
    fertilize(block: ContentBlock & { readonly position: ContentPosition }): boolean;
    /**
     * The effects one potion identifier applies. Java keeps this table in code, in `Potions`,
     * so the server answers rather than the item package.
     */
    effectsOf(potion: string): readonly EffectApplication[];
    /** Boosts the mount the user steers with the item and says whether it did, when the world has mounts. */
    boostMount?(source: ItemSource, item: string): boolean;
    /** Whether a target entity accepts a name tag, when the actor port can answer. */
    canNameEntity?(target: ItemSource): boolean;
    /** Whether a target entity accepts this dye, when the actor port can answer. */
    canDyeEntity?(target: ItemSource, color: string): boolean;
    /** Places an end crystal when its support and spawn box are valid. */
    placeEndCrystal?(base: BlockPosition): boolean;
    /** Ties every mob a player leads near a fence to a knot on it, and says whether any was. */
    tieLeashes?(source: ItemSource, fence: BlockPosition): boolean;
    /** Hangs a painting against a block's face when a picture fits there. */
    hangPainting?(position: BlockPosition, face: BlockFace): boolean;
    /** The nearest structure in a structure tag, when the world has a structure search. */
    locate?(destination: string, origin: BlockPosition): BlockPosition | undefined;
    /** The sound event an instrument plays, from its registry entry. */
    instrumentSound?(instrument: string): string | undefined;
    /** Where the source's view first meets a block, stopping at the fluids named; see `WorldActions.viewHit`. */
    viewHit?(source: ItemSource, fluid: FluidClip): ViewHit | undefined;
    /** Whether the source's eyes are inside an entity it could pick; see `WorldActions.eyesInEntity`. */
    eyesInEntity?(source: ItemSource): boolean;
    /** Whether a new entity of a type would stand clear at a position; see `WorldActions.entityFits`. */
    entityFits?(identifier: string, position: BlockPosition): boolean;
    /** Puts an item on the entity a use landed on, and says whether it took it; see `WorldActions.equipOnTarget`. */
    equipOnTarget?(target: ItemSource, slot: EquipmentSlot, item: ItemStack): boolean;
    /** Whether an action of this kind is performed, so a behavior can keep its item when not. */
    supports?(action: ItemWorldActionKind): boolean;
    /** Does one thing to the world. */
    perform(action: ItemWorldAction): void;
}

/** The facts a spawn rule asks for that nothing else does. */
export interface ContentSpawnAccess {
    /** A boolean fact about one position, named by the spawn rule component that reads it. */
    site(flag: SpawnSiteFlag, at: ContentPosition): boolean;
    /** How many entities of one population pool stand in the spawn region now. */
    poolCount(pool: string): number;
    /** Whether a named mob event, such as `minecraft:pillager_patrols_event`, is running. */
    mobEventActive(event: string): boolean;
    /**
     * How far a position is from the nearest village border, negative inside it and undefined
     * when no village is near.
     */
    villageBorderDistance?(at: ContentPosition): number | undefined;
    /** Whether Java reserves this entity type for a structure spawn override at one position. */
    structureSpawnOverrideAt?(identifier: string, at: ContentPosition): boolean | undefined;
}

/** The per-entity AI seams, which need an entity index the content packages never see. */
export interface ContentAiAccess {
    /** The goal world for one entity, or undefined when the entity runs no goals. */
    goalWorld(entity: EntityInstance): GoalWorld | undefined;
    /** The navigation and look control for one entity. */
    actuator(entity: EntityInstance): EntityActuator;
    /** The level the twenty Java brain mobs read. */
    brainWorld(): BrainWorld;
}

/** What a feature decorating one chunk reads and writes. */
export interface ContentGenerationAccess {
    /**
     * The world a feature decorates, for one chunk.
     *
     * Generation time, not live world: the chunk is still being built, the states are Java
     * states rather than Bedrock ones, and the region is gone once decoration finishes. That
     * is why it is a factory here rather than a member of the live adapter.
     */
    featureWorld(chunkX: number, chunkZ: number): FeatureWorld;
}

/**
 * Everything the content packages do to one dimension.
 *
 * The six required groups are the facts and effects more than one package
 * asks for. The five optional groups each serve exactly one package and are
 * left out until their owning subsystem supplies them; see
 * `CONTENT_AREAS` for who owns which.
 */
export interface ServerWorldAdapter {
    readonly level: ContentLevelFacts;
    readonly blocks: ContentBlockAccess;
    readonly entities: ContentEntityAccess;
    readonly effects: ContentEffectSink;
    readonly ticks: ContentTickScheduler;
    /** Where every chance a content package rolls comes from, so a test can seed it. */
    readonly random: RandomSource;
    /** Owned by the blocks and items subsystem. */
    readonly items?: ContentItemAccess;
    /** Owned by the entities subsystem. */
    readonly spawning?: ContentSpawnAccess;
    /** Owned by the entities subsystem. */
    readonly ai?: ContentAiAccess;
    /** Owned by the world subsystem. */
    readonly generation?: ContentGenerationAccess;
    /**
     * Owned by the command subsystem; see
     * `serverCommandHost`.
     *
     * The real interface rather than a structural stand-in: this package takes
     * the dependency now that the command layer is wired. Nothing projects the
     * group yet, so no content behavior can run a command - which is the one
     * direction the command layer deliberately does not open until a behavior
     * asks for it.
     */
    readonly commands?: CommandHost;
}

/**
 * The dimensions the content packages can reach.
 *
 * A behavior resolves the dimension of the thing it acts on once per event,
 * so the one portal family that looks at the other side can, without every
 * other family paying for a dimension argument.
 */
export interface ServerWorldSource {
    /**
     * The adapter for one dimension, such as `minecraft:overworld`.
     * @param level - The level's name, for a world of a level other than the default. A source
     *   with one level ignores it.
     */
    at(dimension: string, level?: string): ServerWorldAdapter;
    /**
     * Resolves a goal world from the runtime that owns this entity, when the source can see
     * every dimension. This avoids binding entities in secondary dimensions to `at()`'s
     * default adapter.
     */
    goalWorld?(entity: EntityInstance): GoalWorld | undefined;
}

/** Presents one adapter as a {@link ServerWorldSource} with a single dimension. */
export const singleDimension = (adapter: ServerWorldAdapter): ServerWorldSource => ({ at: () => adapter });
