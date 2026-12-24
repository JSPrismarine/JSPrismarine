/**
 * The nine world interfaces the content packages declare, projected out of
 * the one {@link ServerWorldAdapter} the server implements.
 *
 * Each projection is thin on purpose. Where a package's member is a rename
 * of an adapter member it is a rename; where the package asks for something
 * only one subsystem can answer, the projection reads the optional adapter
 * group for it and throws {@link NotWiredError} when that group is absent.
 * Nothing here invents a value.
 */
import { DEFAULT_BLOCK_PROPERTIES } from '@jsprismarine/block-behaviors';
import type {
    BlockFlammability,
    BlockWorld,
    WorldActions as BlockWorldActions,
    WorldEntity
} from '@jsprismarine/block-behaviors';
import { DEFAULT_LIGHT_DAMPENING, blockProperties, flammable } from '@jsprismarine/blocks';
import type { HookBlock } from '@jsprismarine/blocks';
import { faceOccludesIn } from '@jsprismarine/blocks/geometry';
import {
    AIR,
    hasSturdyTopFace as engineHasSturdyTopFace,
    isFaceSturdy as engineIsFaceSturdy,
    isFullCube as engineIsFullCube,
    isSignalSource as engineIsSignalSource,
    isSolid as engineIsSolid,
    TICK_PRIORITIES
} from '@jsprismarine/engine-systems';
import type { BlockRef, WorldAccess } from '@jsprismarine/engine-systems';
import type { BlockTickPriority } from '@jsprismarine/block-behaviors';
import { isJavaLivingEntity } from '@jsprismarine/entities/javaStats';
import type { EntityActuator, EntityInstance } from '@jsprismarine/entities';
import type { BrainWorld } from '@jsprismarine/entity-brains';
import type { GoalWorld } from '@jsprismarine/entity-goals';
import type { FeatureWorld } from '@jsprismarine/features';
import type { BlockLightProperties, BlockLightView } from '@jsprismarine/lighting';
import type { BlockReference, WorldActions as ItemWorldActions } from '@jsprismarine/item-behaviors';
import type { SpawnWorld } from '@jsprismarine/spawning';

import { itemInteractionWorld } from '../../item/interactionContext';
import { liquidOf } from '../../world/physics/BlockRules';
import { overworldSkyDarken } from '../../world/skyDarken';

import type { ServerContent } from '../ServerContent';
import { bedrockEntityTypeTagsFor } from '../entityTypeTags';
import type { ContentBlock, ContentPosition, ServerWorldAdapter, ServerWorldSource } from './adapter';
import { hasBlockTag } from './blockTags';
import { fluidCellReader } from './fluidCells';
import { DEFAULT_FLUID_REPLACEMENT, isJavaLiquidContainer, liquidReactionOf } from './fluidReplacement';
import { CONTENT_AREAS, notWired } from './notWired';
import {
    FIRE_SPREAD_RADIUS,
    LAVA_SOURCE_CONVERSION,
    MOB_GRIEFING,
    TNT_EXPLODES,
    UNLIMITED_FIRE_SPREAD_RADIUS,
    WATER_SOURCE_CONVERSION,
    fireSpreadRadius,
    ruleIsOn
} from './gameRules';
import { PrismarineContentErrors } from '@jsprismarine/errors/prismarine/content';

/**
 * Reads the built content.
 *
 * The world views and the content build need each other: a behavior family
 * is registered before the block types exist, and it reads a block's
 * properties out of those types once it runs. The lookup closes that loop by
 * deferring the read to hook time, the same way
 * `@jsprismarine/item-behaviors`'s `deferredItemFactory` does.
 */
export type ContentLookup = () => ServerContent;

/**
 * `BlockWorld` as the server reads it. The block behaviors name a world by its dimension, which
 * means the default level's; the server's own callers pass the level of a world of another, so
 * a block placed in that level is written there.
 */
export interface ServerBlockWorld extends BlockWorld {
    /**
     * The actions for one world.
     * @param dimension - The namespaced dimension identifier.
     * @param level - The level's name, or undefined for the default level.
     */
    at(dimension: string, level?: string): BlockWorldActions;
    /**
     * Settles one block against its neighbors; see `ContentBlockAccess.updateShape`.
     * @param at - The block's position.
     * @param dimension - The namespaced dimension identifier.
     * @param level - The level's name, or undefined for the default level.
     */
    updateShape(at: ContentPosition, dimension: string, level?: string): void;
    /**
     * Tells the six neighbors of a block that it changed, with what it replaced; see
     * `ContentBlockAccess.notifyNeighbors`.
     * @param at - The block's position.
     * @param previous - The block the change replaced.
     * @param dimension - The namespaced dimension identifier.
     * @param level - The level's name, or undefined for the default level.
     */
    notifyNeighbors(at: ContentPosition, previous: ContentBlock, dimension: string, level?: string): void;
}

/** The nine content world interfaces, all backed by one adapter. */
export interface ContentWorldViews {
    /** `BlockWorld` for `@jsprismarine/block-behaviors`, which resolves a dimension per event. */
    readonly blockWorld: ServerBlockWorld;
    /** `WorldActions` for `@jsprismarine/item-behaviors`, resolved per interaction. */
    readonly itemActions: ItemWorldActions;
    /** `BlockLightView` for `@jsprismarine/lighting`, in the default dimension. */
    readonly lightView: BlockLightView;
    /** `WorldAccess` for `@jsprismarine/engine-systems`, in the default dimension. */
    readonly engineWorld: WorldAccess;
    /** `SpawnWorld` for `@jsprismarine/spawning`, in the default dimension. */
    readonly spawnWorld: SpawnWorld;
    /** `GoalWorld` for `@jsprismarine/entity-goals`, resolved per entity. */
    goalWorld(entity: EntityInstance): GoalWorld | undefined;
    /** `EntityActuator` for `@jsprismarine/entities`, resolved per entity. */
    actuator(entity: EntityInstance): EntityActuator;
    /** `BrainWorld` for `@jsprismarine/entity-brains`. */
    brainWorld(): BrainWorld;
    /** `FeatureWorld` for `@jsprismarine/features`, for one chunk being decorated. */
    featureWorld(chunkX: number, chunkZ: number): FeatureWorld;
}

/** Builds every content world interface over one adapter source. */
export const contentWorldViews = (
    world: ServerWorldSource,
    content: ContentLookup,
    defaultDimension = 'minecraft:overworld'
): ContentWorldViews => {
    const main = () => world.at(defaultDimension);

    return {
        blockWorld: {
            at: (dimension, level) => blockActionsOf(world.at(dimension, level), content, level),
            updateShape: (at, dimension, level) => world.at(dimension, level).blocks.updateShape?.(at),
            notifyNeighbors: (at, previous, dimension, level) =>
                world.at(dimension, level).blocks.notifyNeighbors(at, previous)
        },
        // The world the interaction started in, level and all, so an item used in a second level
        // acts on that level, where `blockWorld.at` sends its block writes, and not on the
        // default level's world of the same dimension.
        itemActions: itemActionsOf(() => {
            const interaction = itemInteractionWorld();
            return interaction === undefined ? main() : world.at(interaction.dimension, interaction.level);
        }, content),
        lightView: lightViewOf(main(), content),
        engineWorld: engineWorldOf(main()),
        spawnWorld: spawnWorldOf(main(), content),
        goalWorld: (entity) =>
            world.goalWorld === undefined ? aiOf(main()).goalWorld(entity) : world.goalWorld(entity),
        actuator: (entity) => aiOf(main()).actuator(entity),
        brainWorld: () => aiOf(main()).brainWorld(),
        featureWorld: (chunkX, chunkZ) => generationOf(main()).featureWorld(chunkX, chunkZ)
    };
};

/** The runtime id of a block in the palette, or undefined when the palette has no such state. */
const runtimeIdOf = (content: ServerContent, block: ContentBlock): number | undefined => {
    const palette = content.blocks.palette;
    if (!palette.entry(block.identifier)) return undefined;
    return palette.runtimeId(block.identifier, block.states);
};

/** The `jsprismarine:block_properties` row of a block type, or the component's own defaults. */
const propertiesOf = (content: ServerContent, identifier: string) =>
    content.blocks.types.get(identifier)?.state().content.params(blockProperties) ?? DEFAULT_BLOCK_PROPERTIES;

/**
 * The light a block state gives off and swallows, from the content's block table, which holds a
 * pack's blocks beside the vanilla ones.
 * @returns Undefined for a state the content's palette does not have.
 */
export const contentBlockLight = (
    content: ServerContent,
    block: ContentBlock
): { readonly lightEmission: number; readonly lightDampening: number } | undefined => {
    const id = runtimeIdOf(content, block);
    if (id === undefined) return undefined;
    return {
        lightEmission: content.blocks.table.lightEmission[id]!,
        lightDampening: content.blocks.table.lightFilter[id]!
    };
};

/** The `minecraft:light_dampening` value for one block state. */
const lightDampeningOf = (content: ServerContent, block: ContentBlock): number => {
    const runtimeId = runtimeIdOf(content, block);
    return runtimeId === undefined ? DEFAULT_LIGHT_DAMPENING : content.blocks.table.lightFilter[runtimeId]!;
};

/** The default chance modifiers `minecraft:flammable` supplies when set to true. */
const DEFAULT_FLAMMABLE = (() => {
    const parsed = flammable.schema({});
    if (!parsed.ok || typeof parsed.value === 'boolean') {
        throw new PrismarineContentErrors.FlammableDefaultsRejected();
    }
    return parsed.value;
})();

/**
 * Reads the active state's Bedrock flammability component, including permutations: the odds the
 * fire rule reads for a block, which the parity suite compares with Java's.
 */
export const flammabilityOf = (content: ServerContent, block: HookBlock): BlockFlammability | undefined => {
    const component = content.blocks.types.get(block.identifier)?.state(block.states).content.params(flammable);
    if (component === undefined) return undefined;
    if (component === false) return { igniteOdds: 0, burnOdds: 0 };
    if (component === true) {
        return {
            igniteOdds: DEFAULT_FLAMMABLE.catchChanceModifier,
            burnOdds: DEFAULT_FLAMMABLE.destroyChanceModifier
        };
    }
    return { igniteOdds: component.catchChanceModifier, burnOdds: component.destroyChanceModifier };
};

const blockActionsByAdapter = new WeakMap<ServerWorldAdapter, BlockWorldActions>();

/**
 * `WorldActions` as `@jsprismarine/block-behaviors` declares it, for one world.
 *
 * @param level - The level's name, which the hook blocks carry so a family that a hook in a
 *   second level runs acts on that level.
 */
const blockActionsOf = (
    adapter: ServerWorldAdapter,
    content: ContentLookup,
    level: string | undefined
): BlockWorldActions => {
    const cached = blockActionsByAdapter.get(adapter);
    if (cached !== undefined) return cached;

    const dimension = adapter.level.dimension;

    const hookBlock = (at: ContentPosition): HookBlock | undefined => {
        const block = adapter.blocks.get(at);
        return block && { identifier: block.identifier, position: at, dimension, level, states: block.states };
    };

    // By runtime id, which is a hash of the block and its states, so it names one state for good. What
    // the state means is the content's, and a rule may keep that by the object, so another build of
    // the content starts over.
    let statesById = new Map<number, ContentBlock>();
    let statesContent: ServerContent | undefined;
    const blockStateAt = (x: number, y: number, z: number): ContentBlock | undefined => {
        const at = { x, y, z };
        const runtimeId = adapter.blocks.runtimeIdAt?.(at);
        // Not loaded, or an adapter that has only the whole block to give.
        if (runtimeId === undefined) return adapter.blocks.get(at);

        const built = content();
        if (statesContent !== built) {
            statesContent = built;
            statesById = new Map();
        }

        let state = statesById.get(runtimeId);
        if (state === undefined) {
            state = adapter.blocks.get(at);
            if (state !== undefined) statesById.set(runtimeId, state);
        }
        return state;
    };

    /**
     * What a tick at a position is filed under: its block, except that a fluid tick names the
     * fluid. Java's `scheduleTick(pos, Fluids.WATER, delay)` names the water, and for a waterlogged
     * block that water is in the liquid layer, so filing it under the block would hand the water's
     * tick to the block's own hooks.
     */
    const tickTypeAt = (position: ContentPosition, kind: 'block' | 'fluid'): string => {
        const block = adapter.blocks.get(position)?.identifier ?? 'minecraft:air';
        if (kind !== 'fluid' || liquidOf(block) !== null) return block;
        return adapter.blocks.liquid?.(position)?.identifier ?? block;
    };

    const destroy = adapter.blocks.destroy;
    const engineWorld = engineWorldOf(adapter);
    const tickPriority: Record<BlockTickPriority, number> = {
        extremely_high: TICK_PRIORITIES.EXTREMELY_HIGH,
        very_high: TICK_PRIORITIES.VERY_HIGH,
        high: TICK_PRIORITIES.HIGH,
        normal: TICK_PRIORITIES.NORMAL
    };

    const actions: BlockWorldActions = {
        getBlock: hookBlock,
        blockStateAt,
        javaDataVersion: () => adapter.level.javaDataVersion,
        getLiquid: (at) => {
            const liquid = adapter.blocks.liquid?.(at);
            return liquid && { identifier: liquid.identifier, position: at, dimension, states: liquid.states };
        },
        ...(adapter.blocks.setLiquid === undefined
            ? {}
            : {
                  setLiquid: (position: ContentPosition, identifier: string, states = {}) =>
                      adapter.blocks.setLiquid?.(
                          position,
                          identifier === 'minecraft:air' ? undefined : { identifier, states }
                      )
              }),
        // Java's rule only: Bedrock's own decides a waterloggable block by its liquid reaction.
        holdsWater: (block) =>
            (adapter.level.fluidReplacement?.() ?? DEFAULT_FLUID_REPLACEMENT) === 'java' &&
            isJavaLiquidContainer(block),
        setBlock: (position, identifier, states = {}, notifyNeighbors = true, placement) =>
            adapter.blocks.set(position, { identifier, states }, notifyNeighbors, placement),
        ...(adapter.blocks.move === undefined
            ? {}
            : { moveBlock: (from: ContentPosition, to: ContentPosition) => adapter.blocks.move?.(from, to) }),
        propertiesOf: (identifier) => propertiesOf(content(), identifier),
        lightDampeningOf: (block) => lightDampeningOf(content(), block),
        flammabilityOf: (block) => flammabilityOf(content(), block),
        hasBlockTag: (block, tag) => hasBlockTag(content(), block, tag),
        liquidReactionOf: (block) =>
            liquidReactionOf(content(), block, adapter.level.fluidReplacement?.() ?? DEFAULT_FLUID_REPLACEMENT),
        hasSturdyTopFace: (block) => engineHasSturdyTopFace(engineWorld.getBlock(block.position)),
        isFullCube: (block) => engineIsFullCube(engineWorld.getBlock(block.position)),
        // Java's legacy solid flag, which a new fluid source asks of the block below it.
        isSolid: (block) => engineIsSolid({ name: block.identifier, states: block.states }),
        // Java's face sturdiness, which a ladder, a lever, a lantern or a bell asks of the block
        // it hangs on.
        isFaceSturdy: (block, face, type) =>
            engineIsFaceSturdy({ name: block.identifier, states: block.states }, face, type),
        faceOccludes: (block, neighbor, face) => faceOccludesIn(content().blocks.types, block, neighbor, face),
        fluidCells: fluidCellReader(adapter, content, () => actions),
        fluidSourceConversion: (kind) => {
            const value = adapter.level.gameRule(kind === 'water' ? WATER_SOURCE_CONVERSION : LAVA_SOURCE_CONVERSION);
            return typeof value === 'boolean' ? value : kind === 'water';
        },
        dropItem: (position, drop) => adapter.entities.drop(position, drop),
        // Left out rather than made to throw when the adapter cannot destroy, because a
        // family that cannot reach the table still has its own drop to fall back on.
        destroyBlock: destroy && ((position, options) => destroy(position, options)),
        tieLeashes: (holder, fence) =>
            adapter.items?.tieLeashes?.({ identifier: 'minecraft:player', runtimeId: Number(holder) }, fence) ?? false,
        spawnEntity: (position, identifier, data, options) =>
            adapter.entities.spawn(identifier, position, data, options),
        dayTime: () => adapter.level.dayTime(),
        removeEntity: (entity) => adapter.entities.remove(entity),
        ...(adapter.entities.move === undefined
            ? {}
            : { moveEntity: (entity: number, by: ContentPosition) => adapter.entities.move?.(entity, by) }),
        entitiesAt: (position) =>
            adapter.entities.at(position).map((entity): WorldEntity => ({
                id: entity.id,
                identifier: entity.identifier,
                position: entity.position
            })),
        ...(adapter.entities.minecartContents === undefined
            ? {}
            : { minecartContents: (entity: number) => adapter.entities.minecartContents?.(entity) }),
        hurtEntity: (entity, amount, damageType) => adapter.entities.hurt?.(entity, amount, damageType) ?? false,
        isLivingEntity: (identifier) => isJavaLivingEntity(identifier, content().entities.javaStats),
        hasEntityTag: (identifier, tag) => bedrockEntityTypeTagsFor(content().tags, identifier).includes(tag),
        playSound: (position, sound, options) => adapter.effects.playSound(position, sound, options),
        playBlockSound: (position, sound, source) => adapter.effects.playBlockSound?.(position, sound, source),
        playRecord: (position, record) => adapter.effects.playRecord?.(position, record),
        ringBell: (position) => adapter.entities.ringBell?.(position),
        redstoneActivated: (activation) => adapter.effects.redstoneActivated?.(activation),
        runCommand: (position, command, name, dialect) => adapter.level.runCommand?.(position, command, name, dialect),
        spawnParticle: (position, particle) => adapter.effects.spawnParticle(position, particle),
        // The block hook carries no tick type, so the tick is scheduled for whatever stands
        // at the position now, which is what Java's `Block.scheduleTick` does too.
        scheduleTick: (position, delay, kind = 'block', priority = 'normal') =>
            adapter.ticks.schedule(kind, position, tickTypeAt(position, kind), delay, tickPriority[priority]),
        willTickThisTick: (position) =>
            adapter.ticks.runsThisTick('block', position, adapter.blocks.get(position)?.identifier ?? 'minecraft:air'),
        hasScheduledTick: (position) =>
            adapter.ticks.isScheduled('block', position, adapter.blocks.get(position)?.identifier ?? 'minecraft:air'),
        randomInt: (bound) => adapter.random.nextInt(bound),
        randomFloat: () => adapter.random.nextFloat(),
        difficulty: () => adapter.level.difficulty(),
        weather: () => adapter.level.weather(),
        isRainingAt: (position) => adapter.level.isRainingAt(position),
        mobGriefing: () => ruleIsOn(adapter.level, MOB_GRIEFING),
        tntExplodes: () => ruleIsOn(adapter.level, TNT_EXPLODES),
        canFireSpreadAround: (position) => {
            const radius = fireSpreadRadius(adapter.level.gameRule(FIRE_SPREAD_RADIUS));
            if (radius === UNLIMITED_FIRE_SPREAD_RADIUS) return true;

            return adapter.entities.players().some((player) => {
                if (player.spectator === true) return false;
                const dx = player.position.x - position.x;
                const dy = player.position.y - position.y;
                const dz = player.position.z - position.z;
                return Math.sqrt(dx * dx + dy * dy + dz * dz) < radius;
            });
        },
        getBlockData: (position) => adapter.blocks.data(position),
        setBlockData: (position, data) => adapter.blocks.setData(position, data),
        notifyNeighbors: (position) => adapter.blocks.notifyNeighbors(position),
        ...(adapter.blocks.updateNeighborForOutputSignal === undefined
            ? {}
            : {
                  updateNeighborForOutputSignal: (position: ContentPosition) =>
                      adapter.blocks.updateNeighborForOutputSignal?.(position)
              }),
        notifyNeighbor: (position, from) =>
            adapter.blocks.notifyNeighbor === undefined
                ? adapter.blocks.notifyNeighbors(from)
                : adapter.blocks.notifyNeighbor(position, from),
        redstonePower: (position) => adapter.blocks.power(position),
        redstonePowerToWire: (position) => adapter.blocks.powerToWire?.(position) ?? adapter.blocks.power(position),
        redstoneWireShape: (position) => adapter.blocks.wireShape?.(position),
        redstoneSignal: (position, directionToSource) =>
            adapter.blocks.signal?.(position, directionToSource) ?? adapter.blocks.power(position),
        redstoneDirectSignal: (position, directionToSource) =>
            adapter.blocks.directSignal?.(position, directionToSource) ??
            adapter.blocks.signal?.(position, directionToSource) ??
            adapter.blocks.power(position),
        redstoneConductor: (position) => adapter.blocks.isRedstoneConductor?.(position) ?? false,
        isSignalSource: (block) => engineIsSignalSource({ name: block.identifier, states: block.states }),
        lightLevel: (position) => adapter.blocks.light(position),
        blockLight: (position) => adapter.blocks.blockLight?.(position) ?? adapter.blocks.light(position),
        waterEvaporates: () => adapter.level.waterEvaporates === true,
        random: () => adapter.random.nextFloat()
    };

    // Adapters belong to one content build and are replaced on reload, so this cache shares only
    // the action closures; each call still reads the live adapter and its current content lookup.
    blockActionsByAdapter.set(adapter, actions);
    return actions;
};

/** `WorldActions` as `@jsprismarine/item-behaviors` declares it, which is a different interface. */
const itemActionsOf = (adapter: () => ServerWorldAdapter, content: ContentLookup): ItemWorldActions => {
    const items = () => adapter().items ?? notWired('items', CONTENT_AREAS.blocksAndItems)();

    return {
        blockAt: (position): BlockReference | undefined => {
            const world = adapter();
            const block = world.blocks.get(position);
            return (
                block && {
                    identifier: block.identifier,
                    states: block.states,
                    position: { x: position.x, y: position.y, z: position.z },
                    dimension: world.level.dimension
                }
            );
        },
        hardnessOf: (block) => {
            const built = content();
            const id = runtimeIdOf(built, block);
            return id === undefined ? 0 : built.blocks.table.hardness[id]!;
        },
        stateOf: (source) => items().stateOf(source),
        environment: () => items().environment(),
        targetOf: (source) => items().targetOf(source),
        boostMount: (source, item) => items().boostMount?.(source, item) ?? false,
        canNameEntity: (target) => items().canNameEntity?.(target) ?? true,
        canDyeEntity: (target, color) => items().canDyeEntity?.(target, color) ?? true,
        placeEndCrystal: (base) => items().placeEndCrystal?.(base) ?? false,
        tieLeashes: (source, fence) => items().tieLeashes?.(source, fence) ?? false,
        hangPainting: (position, face) => items().hangPainting?.(position, face) ?? false,
        viewHit: (source, fluid) => items().viewHit?.(source, fluid),
        eyesInEntity: (source) => items().eyesInEntity?.(source) ?? false,
        entityFits: (identifier, position) => items().entityFits?.(identifier, position) ?? true,
        equipOnTarget: (target, slot, item) => items().equipOnTarget?.(target, slot, item) ?? false,
        locate: (destination, origin) => items().locate?.(destination, origin),
        instrumentSound: (instrument) => items().instrumentSound?.(instrument),
        supports: (action) => items().supports?.(action) ?? true,
        includes: (set, member) => items().includes(set, member),
        transform: (transformer, block, face) => items().transform(transformer, block, face),
        fertilize: (block) => items().fertilize(block),
        effectsOf: (potion) => items().effectsOf(potion),
        random: () => adapter().random.nextFloat(),
        perform: (action) => items().perform(action)
    };
};

/** `BlockLightView`, whose two per-state numbers come from the flattened block table. */
const lightViewOf = (adapter: ServerWorldAdapter, content: ContentLookup): BlockLightView => ({
    minY: adapter.level.minY,
    maxY: adapter.level.maxY,
    hasSkyLight: adapter.level.hasSkyLight,
    blockAt: (x, y, z): BlockLightProperties | undefined => {
        const block = adapter.blocks.get({ x, y, z });
        if (!block) return undefined;

        const built = content();
        const id = runtimeIdOf(built, block);
        if (id === undefined) return undefined;

        return {
            lightEmission: built.blocks.table.lightEmission[id]!,
            lightDampening: built.blocks.table.lightFilter[id]!
        };
    }
});

/** `WorldAccess` as `@jsprismarine/engine-systems` declares it. */
const engineWorldOf = (adapter: ServerWorldAdapter): WorldAccess => ({
    getBlock: (at): BlockRef => {
        const block = adapter.blocks.get(at);
        return block ? { name: block.identifier, states: block.states } : AIR;
    },
    setBlock: (at, to, notifyNeighbors) =>
        adapter.blocks.set(at, { identifier: to.name, states: to.states }, notifyNeighbors),
    getBlockEntityData: (at) => {
        const data = adapter.blocks.data(at);
        if (!data) return undefined;
        // The adapter's block entity record is open, because Bedrock block entities share no
        // schema, so the two numbers this package reads are narrowed rather than asserted.
        const analogOutput = typeof data.analogOutput === 'number' ? data.analogOutput : undefined;
        const comparatorOutput = typeof data.comparatorOutput === 'number' ? data.comparatorOutput : undefined;
        return { analogOutput, comparatorOutput };
    }
});

/**
 * `SpawnWorld`.
 *
 * `biome` is left out rather than implemented. It returns a `string` where
 * the adapter returns `string | undefined` for an unloaded chunk, and
 * `SpawnWorld` declares it optional so that a world which cannot always
 * answer omits it; a spawn rule's `is_biome` then refuses rather than
 * matching a biome the server guessed.
 */
const spawnWorldOf = (adapter: ServerWorldAdapter, content: ContentLookup): SpawnWorld => {
    const spawning = () => adapter.spawning ?? notWired('spawning', CONTENT_AREAS.entities)();

    return {
        site: (flag, at) => spawning().site(flag, at),
        block: (at) => adapter.blocks.get(at)?.identifier,
        // Off the flattened solidity column rather than off a name list, so a pack's own
        // block answers for itself. An unloaded position counts as solid: nothing may be
        // spawned into a chunk the server cannot see.
        solid: (at) => {
            const block = adapter.blocks.get(at);
            if (!block) return true;

            const built = content();
            const id = runtimeIdOf(built, block);
            return id === undefined ? true : built.blocks.table.solid[id] === 1;
        },
        light: (at) => adapter.blocks.light(at),
        ...skyDarkenedLightOf(adapter),
        biomeTags: (at) => adapter.blocks.biomeTags(at),
        surfaceY: (x, z) => adapter.blocks.surfaceY(x, z),
        chunkReady: (chunkX, chunkZ) => adapter.blocks.lightReady?.(chunkX, chunkZ) ?? true,
        minY: () => adapter.level.minY,
        players: () => adapter.entities.players().map((player) => ({ position: player.position })),
        worldSpawn: () =>
            adapter.level.dimension === 'minecraft:overworld' ? adapter.level.spawnPosition() : undefined,
        poolCount: (pool) => spawning().poolCount(pool),
        typeCount: (identifier, at, radius) => adapter.entities.countOfType(identifier, at, radius),
        difficulty: () => adapter.level.difficulty(),
        weather: () => adapter.level.weather(),
        age: () => adapter.level.gameTime(),
        mobEventActive: (event) => spawning().mobEventActive(event),
        villageBorderDistance: (at) => spawning().villageBorderDistance?.(at),
        ...(adapter.spawning?.structureSpawnOverrideAt === undefined
            ? {}
            : {
                  structureSpawnOverrideAt: (identifier: string, at: ContentPosition) =>
                      adapter.spawning?.structureSpawnOverrideAt?.(identifier, at)
              })
    };
};

/**
 * How far a thunderstorm darkens the sky for a monster spawn, whatever the hour.
 *
 * @javaSee Monster.isDarkEnoughToSpawn
 */
const THUNDER_SKY_DARKEN = 10;

/**
 * `SpawnWorld.skyDarkenedLight` for one dimension, the light Java's monsters compare: the
 * brighter of the block light and the sky light less the darkening, which is the hour's in
 * clear weather and rain and a flat 10 in a thunderstorm. A dimension without a sky or with a
 * fixed clock has no darkening to apply, and a host that cannot split its light leaves the member
 * out, so the spawn rules fall back on their own weather table.
 *
 * @javaSee Monster.isDarkEnoughToSpawn
 */
const skyDarkenedLightOf = (adapter: ServerWorldAdapter): Pick<SpawnWorld, 'skyDarkenedLight'> => {
    const { blocks, level } = adapter;
    const skyLight = blocks.skyLight?.bind(blocks);
    const blockLight = blocks.blockLight?.bind(blocks);
    if (skyLight === undefined || blockLight === undefined) return {};
    return {
        skyDarkenedLight: (at) => {
            if (!level.hasSkyLight || level.hasFixedTime === true) return blocks.light(at);
            const weather = level.weather();
            const darken = weather === 'thunder' ? THUNDER_SKY_DARKEN : overworldSkyDarken(level.dayTime(), weather);
            return Math.max(blockLight(at), skyLight(at) - darken);
        }
    };
};

/** The AI group, or a clear failure naming the subsystem that owes it. */
const aiOf = (adapter: ServerWorldAdapter) => adapter.ai ?? notWired('ai', CONTENT_AREAS.entities)();

/** The generation group, or a clear failure naming the subsystem that owes it. */
const generationOf = (adapter: ServerWorldAdapter) =>
    adapter.generation ?? notWired('generation', CONTENT_AREAS.world)();
