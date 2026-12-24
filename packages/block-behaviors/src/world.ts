/**
 * The world interface every behavior family is written against.
 *
 * A block behavior reads and writes blocks, drops items, moves entities,
 * plays sounds, schedules ticks and asks about redstone power. Those are the
 * only ways a block touches the world, so they are the whole of this
 * interface. The server implements it over its own chunk storage and entity
 * manager; the tests implement it over a map of positions. Neither side is
 * visible from the other, which is how this package stays free of the
 * server's classes.
 */
import type {
    BlockFace,
    BlockPlacementContext,
    BlockPosition,
    BlockStateValue,
    HookActor,
    HookBlock,
    LiquidReaction
} from '@jsprismarine/blocks';
import { blockProperties } from '@jsprismarine/blocks';
import { BlockBehaviorsErrors } from '@jsprismarine/errors/block-behaviors';
import type { SupportType } from '@jsprismarine/mapping';

import type { HorizontalFace } from './geometry';
import type { FluidCells } from './rules/fluid';

/** The state values a behavior writes when it places or rewrites a block. */
export type BlockStates = Readonly<Record<string, BlockStateValue>>;

/** A block without the place it stands in, which is what {@link WorldActions.blockStateAt} answers. */
export type WorldBlockState = Pick<HookBlock, 'identifier' | 'states'>;

/** Java tick priorities used when one block's scheduled change must precede another's. */
export type BlockTickPriority = 'extremely_high' | 'very_high' | 'high' | 'normal';

/**
 * An item stack leaving a block, as a drop, an ejection or a container's contents.
 *
 * Everything past the identifier and the count is per-stack state rather than a fact about the
 * item type, and every field is optional because most stacks carry none of it. They are here
 * because this is also the shape a container's slots are in: an identifier and a count alone
 * meant a player who put an enchanted pickaxe in a chest got a plain one back.
 */
export interface ItemDrop {
    /** The namespaced item identifier, such as `minecraft:wheat_seeds`. */
    readonly identifier: string;
    readonly count: number;
    /** The aux value, which is Bedrock's top-level `Damage` and a potion's variant. */
    readonly meta?: number;
    /**
     * Durability spent, which is Java's `minecraft:damage` and Bedrock's `tag.Damage`.
     *
     * Spent rather than remaining, so a stack of an item whose maximum durability changed
     * between versions comes back damaged by the same amount rather than by a different
     * fraction of a different total.
     */
    readonly damage?: number;
    /** The name an anvil gave the stack, which replaces the item's own. */
    readonly customName?: string;
    readonly lore?: readonly string[];
    /** Namespaced Java enchantment id to level, which is `minecraft:enchantments`. */
    readonly enchantments?: Readonly<Record<string, number>>;
    /**
     * What a container item holds, one entry per slot and `undefined` for an empty one.
     *
     * Java's `minecraft:container`, which is what a shulker box carries its inventory in
     * between being broken and being placed again.
     */
    readonly contents?: readonly (ItemDrop | undefined)[];
    /** The Bedrock block identifiers the stack may be placed on in adventure mode. */
    readonly canPlaceOn?: readonly string[];
    /** The Bedrock block identifiers the stack may break in adventure mode. */
    readonly canDestroy?: readonly string[];
    /** Whether the stack stays with its owner when they die, Bedrock's `minecraft:keep_on_death`. */
    readonly keepOnDeath?: boolean;
    /** Where the stack is locked, Bedrock's `minecraft:item_lock`: in its slot or in the inventory. */
    readonly lockMode?: 'slot' | 'inventory';
    /** The script dynamic properties set on the stack, by pack UUID and then by property id. */
    readonly dynamicProperties?: ItemDynamicProperties;
    /** Which saved map a filled map shows: Java's `minecraft:map_id` and Bedrock's `map_uuid`. */
    readonly mapId?: number;
    /**
     * The stack's other Java data components in Java's JSON form, by namespaced id, such as the
     * `minecraft:trim` a smithing table wrote or the `minecraft:dyed_color` of leather armor. A
     * component one of the fields above holds is not repeated here.
     */
    readonly components?: Readonly<Record<string, unknown>>;
}

/** A script dynamic property's value: a number, a boolean, a string or a vector. */
export type ItemDynamicPropertyValue =
    number | boolean | string | { readonly x: number; readonly y: number; readonly z: number };

/** A stack's script dynamic properties, by pack UUID and then by property id, in the order they were set. */
export type ItemDynamicProperties = Readonly<Record<string, Readonly<Record<string, ItemDynamicPropertyValue>>>>;

/**
 * What a block entity stores.
 *
 * Bedrock block entities have no shared schema, so the fields the behaviors
 * agree on are named here and anything else travels under the index
 * signature. A container's `items` is sparse on purpose: an empty slot is
 * `undefined`, which is what the comparator fill-level formula counts.
 */
export interface BlockEntityData {
    /** One entry per slot, `undefined` for an empty one. */
    readonly items?: readonly (ItemDrop | undefined)[];
    /** How many slots the container has, which the comparator divides by. */
    readonly capacity?: number;
    /** A sign's lines, a lectern's book title, a jukebox's record. */
    readonly text?: readonly string[];
    /** True once wax or a similar seal makes the block entity read-only. */
    readonly sealed?: boolean;
    /** Bedrock's piston-arm state, stored as native `PistonArm` block-entity tags. */
    readonly pistonArm?: {
        /** Current extension progress, 0 when retracted and 1 when extended. */
        readonly progress: number;
        /** Previous extension progress, 0 when retracted and 1 when extended. */
        readonly lastProgress: number;
        /** Bedrock piston state used to draw the arm. */
        readonly state: number;
        /** Bedrock piston state the arm is moving toward. */
        readonly newState: number;
        /** Whether the piston is sticky. */
        readonly sticky: boolean;
    };
    readonly [field: string]: unknown;
}

/**
 * An entity a behavior found in the world.
 *
 * {@link HookActor} is what a hook event carries and has no identity, so this
 * adds the id {@link WorldActions.removeEntity} takes.
 */
export interface WorldEntity extends HookActor {
    readonly id: number;
}

/**
 * What a minecart carries that a comparator behind a detector rail reads: a chest or hopper
 * minecart's slots, or a command block minecart's success count.
 *
 * @javaSee DetectorRailBlock.getAnalogOutputSignal
 */
export type MinecartContents =
    | {
          readonly kind: 'container';
          /** One entry per slot, `undefined` for an empty one, as {@link BlockEntityData.items}. */
          readonly items: readonly (ItemDrop | undefined)[];
          /** How many slots the minecart has, which the comparator divides by. */
          readonly capacity: number;
      }
    | {
          readonly kind: 'command_block';
          /** How many times its last command succeeded. */
          readonly successCount: number;
      };

/**
 * The per-state facts the overlay's `jsprismarine:block_properties`
 * component carries, derived from the component factory that declares them so
 * the field names and the `push_reaction` domain have one source.
 */
export type BlockProperties = Parameters<typeof blockProperties.create>[0];

/** The chance modifiers a resolved `minecraft:flammable` component carries. */
export interface BlockFlammability {
    /** Fire's odds of catching the block alight. */
    readonly igniteOdds: number;
    /** Fire's odds of consuming the block after it catches. */
    readonly burnOdds: number;
}

/** Whether the sky and weather report rain, thunder or clear. */
export type WorldWeather = 'clear' | 'rain' | 'thunder';

/** The four vanilla difficulty levels in increasing order, which is also Java's difficulty id order. */
export const WORLD_DIFFICULTIES = ['peaceful', 'easy', 'normal', 'hard'] as const;

/** One of {@link WORLD_DIFFICULTIES}. */
export type WorldDifficulty = (typeof WORLD_DIFFICULTIES)[number];

/** Java's numeric id for a difficulty, 0 for peaceful through 3 for hard. */
export const difficultyIdOf = (difficulty: WorldDifficulty): number => WORLD_DIFFICULTIES.indexOf(difficulty);

/** Options for removing a block without asking the family to guess its drops. */
export interface BlockDestroyOptions {
    /** Whether to roll the block's own loot, defaulting to true. */
    readonly drops?: boolean;
}

/** One of the four values `jsprismarine:block_properties.push_reaction` takes. */
export type PushReaction = BlockProperties['pushReaction'];

/** The values a block with no `jsprismarine:block_properties` component reads as. */
export const DEFAULT_BLOCK_PROPERTIES: BlockProperties = (() => {
    const parsed = blockProperties.schema({});
    if (!parsed.ok) throw new BlockBehaviorsErrors.BlockPropertiesDefaultsRejected({ message: parsed.message });
    return parsed.value;
})();

/**
 * A redstone component acting, as a host's scripts hear it: a piston moving, a lever flipped, a
 * button pressed, and a pressure plate's signal changing. `source` is the runtime id of the
 * entity that did it, when one did.
 */
export type RedstoneActivation =
    | { readonly kind: 'piston'; readonly position: BlockPosition; readonly extending: boolean }
    | { readonly kind: 'lever'; readonly position: BlockPosition; readonly powered: boolean; readonly source?: string }
    | { readonly kind: 'button'; readonly position: BlockPosition; readonly source?: string }
    | {
          readonly kind: 'pressurePlate';
          readonly position: BlockPosition;
          readonly power: number;
          readonly previousPower: number;
          readonly source?: string;
      };

/** The edition whose command syntax a command, such as a command block's, is written in. */
export type CommandDialect = 'java' | 'bedrock';

/** What one command a command block ran reported back. */
export interface CommandRun {
    /** Java's success count: how many times the command succeeded, 0 when it failed or did nothing. */
    readonly successCount: number;
    /** The last line the command answered with, which the block keeps as its last output. */
    readonly output: string;
}

/**
 * A sound a block makes of its own material when it moves: a door, a trapdoor or a fence gate
 * opening or closing, and a button or a pressure plate clicking on or off.
 *
 * Bedrock plays each as a level sound event with the block's runtime id, and has no named sound
 * for most of them, so a family names the event rather than a sound.
 */
export type BlockSound =
    | 'door-open'
    | 'door-close'
    | 'trapdoor-open'
    | 'trapdoor-close'
    | 'fence-gate-open'
    | 'fence-gate-close'
    | 'button-click-on'
    | 'button-click-off'
    | 'pressure-plate-click-on'
    | 'pressure-plate-click-off';

/** How a sound plays, beyond its name. */
export interface SoundOptions {
    /** A multiplier on the sound's volume; 1 when absent. */
    readonly volume?: number;
    /** A multiplier on the sound's pitch; 1 when absent. */
    readonly pitch?: number;
    /**
     * The runtime id of the player whose click made the sound, as {@link WorldActions.playBlockSound}
     * takes it. Java's block classes play such a sound with `Level.playSound(player, ...)`, which
     * leaves that player out because a Java client plays the sound of its own click itself.
     *
     * @javaSee Level.playSound(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
     */
    readonly source?: string;
}

/** How an entity a block spawns starts out. */
export interface EntitySpawnOptions {
    /**
     * The event the entity runs as it spawns, such as Bedrock's `minecraft:entity_born`, which
     * starts a hatchling as a baby.
     */
    readonly event?: string;
    /** The way it faces, in degrees. */
    readonly yaw?: number;
}

/**
 * Everything a block does to the world, for one dimension.
 *
 * Every position is in world coordinates and in this instance's dimension.
 * A behavior never crosses dimensions through one instance; it asks
 * {@link BlockWorld.at} for the other one.
 */
export interface WorldActions {
    /**
     * Tells the host a redstone component acted, after the change is written. A host without it
     * hears nothing.
     */
    redstoneActivated?(activation: RedstoneActivation): void;
    /** The block at a position, or undefined when the position is not loaded. */
    getBlock(position: BlockPosition): HookBlock | undefined;
    /**
     * What {@link getBlock} says about a position, less the position, for a rule that reads many
     * blocks to look at what they are. The server answers with one object for each block state,
     * wherever the state stands, so a read builds nothing and a rule may keep what a state means
     * to it by that object. A host that does the same answers with new objects when its content
     * changes. A host that leaves this out is asked {@link getBlock}.
     */
    blockStateAt?(x: number, y: number, z: number): WorldBlockState | undefined;
    /**
     * The data version of the Java release the world runs, which picks the release's copies of
     * Java code that changed, such as `Mth.sin`. A host without it runs the oldest release's.
     */
    javaDataVersion?(): number | undefined;
    /**
     * The liquid a position holds besides its block, which is how Bedrock keeps a waterlogged
     * block's water: in the position's second storage layer. Undefined when there is none, or when
     * the host keeps one layer only.
     */
    getLiquid?(position: BlockPosition): HookBlock | undefined;
    /**
     * The world's cells as the fluid rules read them, for a host that keeps what
     * {@link import('./rules/fluid').fluidCellOf} works out per block state. The rules read a few
     * dozen cells for one fluid tick, and a cell they read after a write has to show it.
     *
     * @returns Undefined where the host keeps none, as when the member is absent: the rules then
     *   read each block and ask the host about it.
     */
    fluidCells?(): FluidCells | undefined;
    /**
     * Puts a liquid in a position's second storage layer, beside its block, or takes it away for
     * `minecraft:air`. Neighbors are not notified; the caller does that.
     */
    setLiquid?(position: BlockPosition, identifier: string, states?: BlockStates): void;
    /**
     * Whether a block holds water beside itself rather than giving way to it, Java's
     * `LiquidBlockContainer`: a block with a `waterlogged` property, kelp or seagrass. A water
     * source that spreads into one waterlogs it. A host without it, or without
     * {@link setLiquid}, has fluids treat every block by its liquid reaction alone.
     */
    holdsWater?(block: HookBlock): boolean;
    /**
     * Replaces the block at a position.
     *
     * @param states - The whole state record, not a patch. Absent means the
     *   block's default state.
     * @param notifyNeighbors - Whether to run block behavior and engine neighbor updates.
     * @param placement - Player and hit details for a placement that raises `onPlace`.
     */
    setBlock(
        position: BlockPosition,
        identifier: string,
        states?: BlockStates,
        notifyNeighbors?: boolean,
        placement?: BlockPlacementContext
    ): void;
    /** Moves a block and its block entity without running placement hooks. */
    moveBlock?(from: BlockPosition, to: BlockPosition): void;
    /** The `jsprismarine:block_properties` of a block type, defaults included. */
    propertiesOf(identifier: string): BlockProperties;
    /** The block state's vanilla `minecraft:light_dampening` value, when the host can report it. */
    lightDampeningOf?(block: WorldBlockState): number;
    /** The resolved block state's `minecraft:flammable` odds, when content exposes them. */
    flammabilityOf?(block: HookBlock): BlockFlammability | undefined;
    /**
     * Whether the block belongs to a Java block tag such as `minecraft:infiniburn_overworld`.
     *
     * @returns Undefined when the loaded stack declares no such tag, which is not the same
     *   answer as `false`: a rule whose tag nobody loaded has to fall back to its own names
     *   rather than read every block as being outside it.
     */
    hasBlockTag?(block: HookBlock, tag: string): boolean | undefined;
    /**
     * What flowing water or lava does to the block: dams against it, washes it away with its drop,
     * destroys it outright, or shares its cell. A host answers by the rule its server is set to
     * follow; without one, Bedrock's own `liquidReactionOnTouch` data decides.
     *
     * @returns Undefined when the host cannot say, which falls back to the Bedrock data as well.
     */
    liquidReactionOf?(block: HookBlock): LiquidReaction | undefined;
    /** Whether this block has a sturdy top face, when the host can report its collision shape. */
    hasSturdyTopFace?(block: HookBlock): boolean;
    /** Whether this block fills its cell with a full cube collision shape. */
    isFullCube?(block: HookBlock): boolean;
    /**
     * Whether this block is solid ground for a new fluid source, Java's legacy
     * `BlockStateBase.isSolid`: a block that forces it on, or one whose collision shape's bounds
     * fill most of the cell or its full height, such as soul sand or a slab. A host without it
     * answers by {@link isFullCube}.
     *
     * @javaSee BlockBehaviour$BlockStateBase.isSolid
     */
    isSolid?(block: HookBlock): boolean;
    /**
     * Whether a face of this block holds what a support type needs, Java's
     * `BlockStateBase.isFaceSturdy`: the whole face (`full`), a post in its middle (`center`) or
     * its rim (`rigid`). `face` is the side of `block` the supported block is on. A ladder, a lever
     * or a coral wall fan asks for a full face, a lantern or a hanging bell for a center. A host
     * without it answers by {@link hasSturdyTopFace} for a top face and {@link isFullCube} for a
     * bottom one, and otherwise by whether the block is something a piston would not pop.
     *
     * @javaSee BlockBehaviour$BlockStateBase.isFaceSturdy(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Direction;Lnet/minecraft/world/level/block/SupportType;)Z
     */
    isFaceSturdy?(block: HookBlock, face: BlockFace, type: SupportType): boolean;
    /**
     * Whether two neighboring blocks' collision shapes together close the face between them, Java's
     * `Shapes.mergedFaceOccludes`, which decides where a fluid may pass. `face` is the side of
     * `block` that `neighbor` is on. A host without it lets a fluid pass any pair of blocks
     * neither of which is a full cube.
     */
    faceOccludes?(block: HookBlock, neighbor: HookBlock, face: BlockFace): boolean;
    /** Whether infinite sources form for a fluid kind; defaults to vanilla game-rule values. */
    fluidSourceConversion?(kind: 'water' | 'lava'): boolean;
    /** Drops an item stack as an entity at a position. */
    dropItem(position: BlockPosition, drop: ItemDrop): void;
    /**
     * Takes a block out of the world the way the world itself does: its own `onBreak` runs
     * and Java's loot table decides what falls.
     *
     * A family calls this rather than dropping one of the block, because one of the block
     * is a guess. Deepslate yields cobbled deepslate, a lapis block yields lapis, and a
     * block the table gives nothing for yields nothing.
     *
     * The write is still the caller's, and it has to come afterwards: a family reads the
     * block entity it is about to lose, which is what spills a chest a piston popped.
     *
     * Left out by a world with no loot behind it, such as the test voxel world, which
     * sends the caller back to the drop it would have made on its own.
     *
     * @param position - The block to destroy.
     * @param options - Whether the block's own loot is rolled. Defaults to true.
     * @returns True when the world took the drops, so the caller owes nothing more for them.
     */
    destroyBlock?(position: BlockPosition, options?: BlockDestroyOptions): boolean;
    /**
     * Spawns an entity.
     *
     * @param position - Where the entity stands, exactly. A block's own position is its corner, so
     *   a family passes the point Java spawns at, such as {@link import('./geometry').bottomCenterOf}.
     * @param data - The entity's own data, such as the block a falling block
     *   entity carries.
     * @param options - How the entity starts: the event it runs as it spawns and the way it faces.
     * @returns The id {@link WorldActions.removeEntity} takes.
     */
    spawnEntity(
        position: BlockPosition,
        identifier: string,
        data?: BlockEntityData,
        options?: EntitySpawnOptions
    ): number;
    /**
     * Ties every mob a player leads near a fence to a knot on it, Java's `LeadItem.bindPlayerMobs`.
     *
     * @param holder - The player's entity id.
     * @returns Whether any lead was tied; absent where nothing is leashed.
     * @javaSee LeadItem.bindPlayerMobs
     */
    tieLeashes?(holder: string, fence: BlockPosition): boolean;
    /**
     * The time of the day, 0 to 23999 from sunrise, which the day timeline's tracks are keyed by.
     * Absent where the host keeps no time, which a family reads as the middle of the day.
     */
    dayTime?(): number;
    /** Removes an entity by the id {@link WorldActions.spawnEntity} returned. */
    removeEntity(entity: number): void;
    /** Every entity whose position is inside the block at a position. */
    entitiesAt(position: BlockPosition): readonly WorldEntity[];
    /**
     * What a minecart carries, by the id {@link WorldActions.entitiesAt} reports: its slots for a
     * container minecart, its success count for a command block minecart, and undefined for any
     * other entity. Absent on a world that cannot tell, where every minecart holds nothing.
     */
    minecartContents?(entity: number): MinecartContents | undefined;
    /**
     * Whether an entity type is one of Java's `LivingEntity` types, the mobs, players and armor
     * stands a stone pressure plate senses, as opposed to an item, an arrow or a minecart.
     * Absent on a world that cannot tell, where every entity counts as living.
     */
    isLivingEntity?(identifier: string): boolean;
    /**
     * Hurts an entity, by the runtime id its {@link HookActor.entityId} carries, with a blow of a
     * Java damage type that no entity dealt, such as magma's `minecraft:hot_floor`. Absent where
     * the host deals no damage.
     *
     * @returns Whether the blow took health off it.
     */
    hurtEntity?(entity: number, amount: number, damageType: string): boolean;
    /**
     * Whether an entity type is in a Java entity type tag, such as
     * `minecraft:does_not_break_brittle_ice`. Absent on a world that cannot tell, where no entity
     * is in any tag.
     */
    hasEntityTag?(identifier: string, tag: string): boolean;
    /**
     * Moves an entity by an offset, as a piston carries one in front of the blocks it pushes.
     * Absent on a world that cannot move its entities, where a push leaves them standing.
     */
    moveEntity?(entity: number, by: BlockPosition): void;
    /**
     * Plays a sound event at the center of a block, such as `minecraft:block.lever.click`, or a
     * Bedrock sound definition, such as `random.fizz`.
     */
    playSound(position: BlockPosition, sound: string, options?: SoundOptions): void;
    /**
     * Plays the sound of the block at a position, in whatever the block is made of: an oak door
     * and an iron one open with different sounds, and the edition picks it from the block.
     *
     * @param source - The runtime id of the player whose click made the sound, such as the one who
     *   opened the door. A Java client plays that sound itself for its own player, so the server
     *   leaves that player's client out.
     */
    playBlockSound(position: BlockPosition, sound: BlockSound, source?: string): void;
    /**
     * Starts a music disc's song at a jukebox, or stops the one there.
     *
     * @param record - The record's sound event, such as `record.cat`, or undefined to stop.
     */
    playRecord?(position: BlockPosition, record: string | undefined): void;
    /**
     * Tells the living entities around a bell that it rang, Java's `BellBlockEntity.onHit`.
     *
     * @javaSee BellBlockEntity.onHit
     */
    ringBell?(position: BlockPosition): void;
    /** Emits a particle effect, such as `minecraft:crop_growth_emitter`. */
    spawnParticle(position: BlockPosition, particle: string): void;
    /**
     * Asks for `onTick` at a position after a delay.
     *
     * @param delay - Game ticks from now, at least 1.
     * @param kind - Whether the tick belongs to the block or fluid list; defaults to `block`.
     * @param priority - The scheduled tick's ordering priority; defaults to `normal`.
     */
    scheduleTick(position: BlockPosition, delay: number, kind?: 'block' | 'fluid', priority?: BlockTickPriority): void;
    /** Whether this block's scheduled tick is due in the batch currently running. */
    willTickThisTick?(position: BlockPosition): boolean;
    /**
     * Whether a block tick is already queued at a position for the block standing there, Java's
     * `LevelTicks.hasScheduledTick`. Absent on a world that cannot tell, where none is.
     */
    hasScheduledTick?(position: BlockPosition): boolean;
    /** A random integer in `[0, bound)`, using the host's world random when available. */
    randomInt?(bound: number): number;
    /** A random float in `[0, 1)`, using the host's world random when available. */
    randomFloat?(): number;
    /** The current world difficulty, which controls fire spread odds. */
    difficulty?(): WorldDifficulty;
    /** The current weather. */
    weather?(): WorldWeather;
    /** Whether rain reaches this position. */
    isRainingAt?(position: BlockPosition): boolean;
    /** Whether mobs may change blocks, the `mobGriefing` rule. Absent where the host cannot say, which counts as on. */
    mobGriefing?(): boolean;
    /** Whether TNT lights, the `tnt_explodes` rule. Absent where the host cannot say, which counts as on. */
    tntExplodes?(): boolean;
    /** Whether fire may spread around this position under the current world rule. */
    canFireSpreadAround?(position: BlockPosition): boolean;
    /** Whether this position has the humid biome attribute that increases fire burnout. */
    increasedFireBurnout?(position: BlockPosition): boolean;
    /** A block entity's data, or undefined when the position has none. */
    getBlockData(position: BlockPosition): BlockEntityData | undefined;
    /** Replaces a block entity's data whole. */
    setBlockData(position: BlockPosition, data: BlockEntityData): void;
    /**
     * Runs a command as a command block at a position does, Java's `BaseCommandBlock.performCommand`:
     * from the middle of the block, as the block's name, and with operator permission.
     *
     * @javaSee BaseCommandBlock.performCommand
     * @param name - Who the command runs as in its feedback, the block's custom name or `@`.
     * @param dialect - The edition whose syntax the command is written in.
     * @returns What it reported, or undefined where command blocks do not run, such as a world
     *   whose host has no command layer or a level that turned them off.
     */
    runCommand?(
        position: BlockPosition,
        command: string,
        name: string,
        dialect: CommandDialect
    ): CommandRun | undefined;
    /** Tells the six neighbors of a position that it changed. */
    notifyNeighbors(position: BlockPosition): void;
    /**
     * Tells the comparators that read a position, beside it or one block further on behind a
     * block that conducts, that what they read may have changed, Java's
     * `Level.updateNeighbourForOutputSignal`. Absent on a world that has the comparators read
     * again only when a block changes.
     *
     * @javaSee Level.updateNeighbourForOutputSignal
     */
    updateNeighborForOutputSignal?(position: BlockPosition): void;
    /**
     * Tells one block that its neighbor at `from` changed, and no other, Java's
     * `Level.neighborChanged`. A host without it is asked for {@link notifyNeighbors} of `from`
     * instead, which tells the block's other neighbors too.
     *
     * @javaSee Level.neighborChanged(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/Block;Lnet/minecraft/world/level/redstone/Orientation;)V
     */
    notifyNeighbor?(position: BlockPosition, from: BlockPosition): void;
    /** The redstone power reaching a position, 0 to 15. */
    redstonePower(position: BlockPosition): number;
    /**
     * Whether a block gives off redstone power of its own, such as a lever, a torch or dust,
     * whether or not it does now. Absent on a world that cannot tell, where no block is one.
     *
     * @javaSee BlockBehaviour.isSignalSource
     */
    isSignalSource?(block: HookBlock): boolean;
    /**
     * The power reaching a redstone wire at a position from everything but other wires, 0 to 15.
     * A wire takes power from another wire only one level lower, so counting wires here would let
     * two wires hold each other at full power. Absent, the wire reads {@link redstonePower}.
     *
     * @javaSee RedstoneWireBlock.getBlockSignal
     */
    redstonePowerToWire?(position: BlockPosition): number;
    /**
     * How a redstone wire at a position meets each horizontal side, which is what Bedrock's
     * `redstone_<side>` states draw: `none`, `side` along the ground, or `up` the block beside it.
     *
     * @javaSee RedstoneWireBlock.getConnectionState
     */
    redstoneWireShape?(position: BlockPosition): Readonly<Record<HorizontalFace, 'none' | 'side' | 'up'>> | undefined;
    /** The signal from a block, where direction points from the receiver to this source. */
    redstoneSignal?(position: BlockPosition, directionToSource: BlockFace): number;
    /** The strong signal from a block, where direction points from the receiver to this source. */
    redstoneDirectSignal?(position: BlockPosition, directionToSource: BlockFace): number;
    /** Whether a block carries redstone power through its direct signal. */
    redstoneConductor?(position: BlockPosition): boolean;
    /** The light level at a position, 0 to 15, as the growth and melt rules read it. */
    lightLevel(position: BlockPosition): number;
    /**
     * The block light at a position, 0 to 15, without the sky's: Java's
     * `getBrightness(LightLayer.BLOCK, pos)`. Absent where the host cannot separate the two, which
     * a rule reads as {@link WorldActions.lightLevel}.
     */
    blockLight?(position: BlockPosition): number;
    /**
     * Whether water evaporates in this dimension, its `minecraft:gameplay/water_evaporates`
     * attribute. Absent where the host cannot say, which a rule reads as true in the Nether only.
     *
     * @javaSee EnvironmentAttributes.WATER_EVAPORATES
     */
    waterEvaporates?(): boolean;
    /**
     * A number in [0, 1).
     *
     * Chance lives on the interface rather than in the families so a test can
     * drive a probabilistic rule to either outcome without patching globals.
     */
    random(): number;
}

/**
 * The dimensions a behavior can reach.
 *
 * A behavior resolves the event block's dimension once per event, so a
 * portal can look at the other side without every other family paying for a
 * dimension argument.
 */
export interface BlockWorld {
    /**
     * The actions for one world.
     *
     * @param dimension - The namespaced dimension, such as `minecraft:overworld`.
     * @param level - The level's name, from the event's block; left out for the default level.
     */
    at(dimension: string, level?: string): WorldActions;
}

/** Presents one {@link WorldActions} as a {@link BlockWorld} with a single dimension. */
export const singleDimensionWorld = (actions: WorldActions): BlockWorld => ({ at: () => actions });
