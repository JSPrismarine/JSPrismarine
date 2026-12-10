/**
 * What a behavior family is and how one becomes a `Behavior<BlockHooks>`.
 *
 * A family is a record of handlers, one per hook it implements. Each handler
 * receives the event, the world for the event block's dimension, and the
 * facts the block's own components carry. Resolving the dimension once per
 * event is the only thing this module adds over the registry's own shape, and
 * it is what keeps the dimension out of every family's code.
 */
import type {
    BlockBoneMealEvent,
    BlockBreakEvent,
    BlockEntityEvent,
    BlockEntityFallOnEvent,
    BlockExplosionHitEvent,
    BlockProjectileHitEvent,
    BlockEvent,
    BlockHookName,
    BlockHooks,
    BlockInteractResult,
    BlockNeighborChangedEvent,
    BlockPlaceEvent,
    BlockPlayerInteractEvent,
    BlockRedstoneUpdateEvent,
    BlockStateChangeEvent,
    BlockRemoveEvent,
    BlockPlayerPlaceBeforeEvent,
    BlockStepOnEvent,
    BlockTickEvent
} from '@jsprismarine/blocks';
import { BLOCK_HOOK_NAMES, blockProperties } from '@jsprismarine/blocks';
import type { Behavior, BindContext, Definition } from '@jsprismarine/content';

import type { BlockProperties, BlockWorld, WorldActions } from './world';
import { DEFAULT_BLOCK_PROPERTIES } from './world';
import { isRecord } from './isRecord';
import { placementAxis } from './rules/placement';
import { scratchWorld } from './scratchWorld';
import { offset } from './geometry';
import { AIR } from './identifiers';
import { hasState, setStates } from './state';

/** What a family handler knows about the block type it was built for. */
export interface FamilyContext {
    /** The namespaced identifier of the block type, such as `minecraft:oak_door`. */
    readonly identifier: string;
    /** The definition the type resolved from, which the component readers go through. */
    readonly definition: Definition;
    /** The block's `jsprismarine:block_properties`, defaults filled in. */
    readonly properties: BlockProperties;
    /** Every dimension, for the families that reach across one. */
    readonly world: BlockWorld;
}

/** The handlers one family implements, keyed by hook name. */
export interface FamilyHandlers {
    readonly onPlace?: (event: BlockPlaceEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onBreak?: (event: BlockBreakEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onNeighborChanged?: (
        event: BlockNeighborChangedEvent,
        world: WorldActions,
        context: FamilyContext
    ) => void;
    readonly onRandomTick?: (event: BlockTickEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onTick?: (event: BlockTickEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onPlayerInteract?: (
        event: BlockPlayerInteractEvent,
        world: WorldActions,
        context: FamilyContext
    ) => boolean | BlockInteractResult | undefined;
    /** An entity's box moved into the block, Java's `entityInside`. */
    readonly onStepOn?: (event: BlockStepOnEvent, world: WorldActions, context: FamilyContext) => void;
    /**
     * An entity on the ground stands on top of the block, each tick it stays there, Java's
     * `Block.stepOn`. It arrives as an `onStepOn` event whose `standing` is true.
     */
    readonly onStandOn?: (event: BlockStepOnEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onEntityFallOn?: (event: BlockEntityFallOnEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onEntity?: (event: BlockEntityEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onRedstoneUpdate?: (event: BlockRedstoneUpdateEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onBlockStateChange?: (event: BlockStateChangeEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onRemove?: (event: BlockRemoveEvent, world: WorldActions, context: FamilyContext) => void;
    readonly beforeOnPlayerPlace?: (
        event: BlockPlayerPlaceBeforeEvent,
        world: WorldActions,
        context: FamilyContext
    ) => boolean | undefined;
    readonly onBoneMeal?: (
        event: BlockBoneMealEvent,
        world: WorldActions,
        context: FamilyContext
    ) => boolean | undefined;
    readonly onExplosionHit?: (event: BlockExplosionHitEvent, world: WorldActions, context: FamilyContext) => void;
    readonly onProjectileHit?: (event: BlockProjectileHitEvent, world: WorldActions, context: FamilyContext) => void;
}

/** One behavior family: a name in this project's namespace and its handlers. */
export interface BlockFamily {
    /** The name `behaviorFor` produces for the block identifiers this family covers. */
    readonly name: string;
    readonly handlers: FamilyHandlers;
    /** What the family does and what it leaves out, for the README table and for readers. */
    readonly summary: string;
}

/** Names a family. The hook list comes from the handlers, so the two cannot drift. */
export const defineFamily = (name: string, summary: string, handlers: FamilyHandlers): BlockFamily => ({
    name,
    summary,
    handlers
});

/**
 * Whether a family implements a hook. Its placement survival check is no handler of its own: it
 * comes from the family's `onPlace` and neighbor rules.
 */
const implementsHook = (handlers: FamilyHandlers, hook: BlockHookName): boolean => {
    if (hook === 'survivesPlacement') return handlers.onNeighborChanged !== undefined || handlers.onPlace !== undefined;
    if (hook === 'onStepOn') return handlers.onStepOn !== undefined || handlers.onStandOn !== undefined;
    return handlers[hook] !== undefined;
};

/** Every hook a family implements, in {@link BLOCK_HOOK_NAMES} order. */
export const familyHooks = (family: BlockFamily): readonly BlockHookName[] =>
    BLOCK_HOOK_NAMES.filter((hook) => implementsHook(family.handlers, hook));

/** Whether a value is a plain JSON object rather than an array or null. */
/**
 * The `components` map of a block definition.
 *
 * The definition's `data` is parsed JSON the compiler cannot see into, so the
 * walk down to `minecraft:block.components` is guarded at every step and an
 * unexpected shape reads as a block with no components.
 */
export const componentsOf = (definition: Definition): Readonly<Record<string, unknown>> => {
    const data = definition.data;
    if (!isRecord(data)) return {};
    const block = data['minecraft:block'];
    if (!isRecord(block)) return {};
    const components = block['components'];
    return isRecord(components) ? components : {};
};

/** One component's raw value, or undefined when the block does not carry it. */
export const componentValue = (definition: Definition, name: string): unknown => componentsOf(definition)[name];

/**
 * The block's `jsprismarine:block_properties`.
 *
 * A block with no such component, or one whose value the schema rejects,
 * reads as {@link DEFAULT_BLOCK_PROPERTIES} rather than failing the load,
 * because a behavior that cannot run is worse than one running on Bedrock's
 * own defaults.
 */
export const blockPropertiesOf = (definition: Definition): BlockProperties => {
    const value = componentValue(definition, blockProperties.name);
    if (value === undefined) return DEFAULT_BLOCK_PROPERTIES;
    const parsed = blockProperties.schema(value);
    return parsed.ok ? parsed.value : DEFAULT_BLOCK_PROPERTIES;
};

/** Builds the context one family handler set runs against. */
export const familyContextOf = (bind: BindContext, world: BlockWorld): FamilyContext => ({
    identifier: bind.identifier,
    definition: bind.definition,
    properties: blockPropertiesOf(bind.definition),
    world
});

/** The faces a survival check tells the block of, each in turn. */
const SURVIVAL_FACES = ['down', 'up', 'north', 'south', 'west', 'east'] as const;

const bindHandlers = (handlers: FamilyHandlers, context: FamilyContext): Partial<BlockHooks> => {
    const actions = (event: BlockEvent): WorldActions => context.world.at(event.block.dimension, event.block.level);
    const bound: Partial<BlockHooks> = {};

    const {
        onPlace,
        onBreak,
        onNeighborChanged,
        onRandomTick,
        onTick,
        onPlayerInteract,
        onStepOn,
        onStandOn,
        onEntityFallOn,
        onEntity,
        onRedstoneUpdate,
        onBlockStateChange,
        onRemove,
        beforeOnPlayerPlace,
        onBoneMeal,
        onExplosionHit,
        onProjectileHit
    } = handlers;

    // Java's `RotatedPillarBlock` lies along the axis of the face it was placed against, whatever
    // else the block does, so every block with a `pillar_axis` takes it here before its family:
    // basalt, deepslate, bone blocks, chains and froglights as well as the logs.
    bound.onPlace = (event) => {
        const world = actions(event);
        const axis = hasState(event.block, 'pillar_axis') ? placementAxis(event) : undefined;
        if (axis !== undefined) setStates(world, event.block, { pillar_axis: axis });
        onPlace?.(event, world, context);
    };
    if (onBreak !== undefined) bound.onBreak = (event) => onBreak(event, actions(event), context);
    if (onNeighborChanged !== undefined) {
        bound.onNeighborChanged = (event) => onNeighborChanged(event, actions(event), context);
    }
    if (onRandomTick !== undefined) bound.onRandomTick = (event) => onRandomTick(event, actions(event), context);
    if (onTick !== undefined) bound.onTick = (event) => onTick(event, actions(event), context);
    if (onPlayerInteract !== undefined) {
        bound.onPlayerInteract = (event) => onPlayerInteract(event, actions(event), context);
    }
    // One Bedrock hook carries both of Java's: a box moving into the block and a body standing
    // on it, which only the families that answer the second hear.
    if (onStepOn !== undefined || onStandOn !== undefined) {
        bound.onStepOn = (event) => {
            const handler = event.standing === true ? onStandOn : onStepOn;
            handler?.(event, actions(event), context);
        };
    }
    if (onEntityFallOn !== undefined) bound.onEntityFallOn = (event) => onEntityFallOn(event, actions(event), context);
    if (onEntity !== undefined) bound.onEntity = (event) => onEntity(event, actions(event), context);
    if (onRedstoneUpdate !== undefined) {
        bound.onRedstoneUpdate = (event) => onRedstoneUpdate(event, actions(event), context);
    }
    if (onBlockStateChange !== undefined) {
        bound.onBlockStateChange = (event) => onBlockStateChange(event, actions(event), context);
    }
    if (onRemove !== undefined) bound.onRemove = (event) => onRemove(event, actions(event), context);
    if (beforeOnPlayerPlace !== undefined) {
        bound.beforeOnPlayerPlace = (event) => beforeOnPlayerPlace(event, actions(event), context);
    }
    if (onBoneMeal !== undefined) bound.onBoneMeal = (event) => onBoneMeal(event, actions(event), context);
    if (onExplosionHit !== undefined) bound.onExplosionHit = (event) => onExplosionHit(event, actions(event), context);
    if (onProjectileHit !== undefined) {
        bound.onProjectileHit = (event) => onProjectileHit(event, actions(event), context);
    }
    // Java's `BlockItem.canPlace` asks `canSurvive` before the block goes down. A family's
    // survival rules are its neighbor rules, so the block is put down in a scratch world, given
    // its `onPlace` there, which writes a door's or a tall plant's other half, and told of each
    // neighbor; it survives when it is still standing afterwards.
    if (onNeighborChanged !== undefined || onPlace !== undefined) {
        bound.survivesPlacement = (event) => {
            const world = scratchWorld(actions(event));
            const { position } = event.block;
            world.setBlock(position, event.block.identifier, event.block.states);
            onPlace?.(event, world, context);
            for (const face of SURVIVAL_FACES) {
                const block = world.getBlock(position);
                if (block === undefined || block.identifier !== event.block.identifier) break;
                const neighbor = world.getBlock(offset(position, face));
                onNeighborChanged?.(
                    { block, face, neighbor: neighbor ?? { ...block, identifier: AIR, states: {} } },
                    world,
                    context
                );
            }
            const after = world.getBlock(position);
            return after !== undefined && after.identifier !== AIR ? undefined : false;
        };
    }

    return bound;
};

/** Turns a family into the behavior `BehaviorRegistry.register` takes. */
export const familyBehavior = (family: BlockFamily, world: BlockWorld): Behavior<BlockHooks> => ({
    name: family.name,
    // Every family places, for the pillar axis `bindHandlers` gives any block that has one.
    hooks: BLOCK_HOOK_NAMES.filter((hook) => hook === 'onPlace' || implementsHook(family.handlers, hook)),
    create: (bind) => bindHandlers(family.handlers, familyContextOf(bind, world))
});
