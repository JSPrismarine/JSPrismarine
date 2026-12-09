/**
 * Putting things in the world that are not blocks.
 *
 * Spawn eggs carry `minecraft:entity_data`, so the 88 of them are one
 * behavior over a data table. Boats, rafts, minecarts, cushions, end
 * crystals, armor stands and paintings carry nothing, so their entity comes
 * off the identifier, which is the rule Bedrock's own `entity_placer`
 * component encodes.
 */
import type { ItemHooks, ItemSource, ItemStack, ItemUseResult } from '@jsprismarine/items';
import { entityData } from '@jsprismarine/items';

import type { ItemBehaviorSpec } from '../behavior';
import { consumeOne } from '../behavior';
import { classifyItem } from '../families';
import { stringField } from '../raw';
import { isSource } from './fluids';
import type { BlockFace, BlockPosition, BlockReference, WorldActions } from '../world';

/** The face offsets a placement uses, which is the one direction table this package needs. */
export const FACE_OFFSETS: Readonly<Record<BlockFace, readonly [number, number, number]>> = {
    down: [0, -1, 0],
    up: [0, 1, 0],
    north: [0, 0, -1],
    south: [0, 0, 1],
    west: [-1, 0, 0],
    east: [1, 0, 0]
};

/** The position against a block's face. */
export const againstFace = (block: BlockReference, face: BlockFace): BlockPosition => {
    const [dx, dy, dz] = FACE_OFFSETS[face];
    return { x: block.position.x + dx, y: block.position.y + dy, z: block.position.z + dz };
};

/** The center of the cell beyond a block's face, where an entity fits. */
/** The liquids whose source a spawn egg's ray stops at, Java's `LiquidBlock`s. */
const LIQUIDS: ReadonlySet<string> = new Set(['minecraft:water', 'minecraft:lava']);

const spawnPositionAgainstFace = (block: BlockReference, face: BlockFace): BlockPosition => {
    const adjacent = againstFace(block, face);
    return { x: adjacent.x + 0.5, y: adjacent.y, z: adjacent.z + 0.5 };
};

/** Items whose entity is not simply the identifier with its suffix removed. */
const ENTITY_OVERRIDES: Readonly<Record<string, string>> = {
    'minecraft:minecart': 'minecraft:minecart',
    'minecraft:end_crystal': 'minecraft:end_crystal',
    'minecraft:armor_stand': 'minecraft:armor_stand',
    'minecraft:painting': 'minecraft:painting'
};

/**
 * The entity each item base spawns. Bedrock has no raft entity: a bamboo raft is a boat whose
 * variant is bamboo, and a chest raft a chest boat.
 */
const PLACED_BASES: readonly (readonly [base: string, entity: string])[] = [
    ['chest_boat', 'chest_boat'],
    ['chest_raft', 'chest_boat'],
    ['boat', 'boat'],
    ['raft', 'boat'],
    ['cushion', 'cushion']
];

/**
 * The entity one placement item spawns.
 *
 * A boat, raft or minecart item names a variant and a base: `oak_chest_boat`
 * is a `chest_boat` carrying `oak`, and `bamboo_raft` a `boat` carrying
 * `bamboo`. Bedrock models that as one entity with a variant, which is what
 * this returns.
 */
export const placedEntityOf = (identifier: string): { readonly entity: string; readonly variant?: string } => {
    const override = ENTITY_OVERRIDES[identifier];
    if (override !== undefined) return { entity: override };

    const bare = identifier.replace(/^minecraft:/, '');
    // Each minecart is an entity of its own in Bedrock, named as its item is.
    if (bare.endsWith('minecart')) return { entity: identifier };
    for (const [base, entity] of PLACED_BASES) {
        if (bare === base) return { entity: `minecraft:${entity}` };
        if (bare.endsWith(`_${base}`)) {
            return { entity: `minecraft:${entity}`, variant: bare.slice(0, -`_${base}`.length) };
        }
    }
    return { entity: identifier };
};

/** The 88 spawn eggs, which spawn what `minecraft:entity_data` names. */
export const spawnEggBehavior: ItemBehaviorSpec = {
    name: 'vanilla:spawn_egg',
    hooks: ['onUse', 'onUseOn'],
    create: (context) => {
        if (!('minecraft:entity_data' in context.components)) return {};
        // From 26.4 a boat, a minecart and their kin name their entity in `minecraft:entity_data`
        // too, but they are placed along the view or on a rail by the entity placement behavior.
        if (classifyItem(context) === 'entity placement') return {};

        const onUse: ItemHooks['onUse'] = ({ itemStack, source }) => {
            const target = context.world.targetOf(source);
            if (target?.position === undefined) return undefined;

            const data = itemStack.params(entityData);
            const identifier = stringField(data, 'id');
            if (identifier === undefined) return undefined;

            context.world.perform({
                kind: 'spawn-entity',
                identifier,
                position: target.position,
                ...(data === undefined ? {} : { data })
            });
            return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
        };

        const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block, blockFace }) => {
            const data = itemStack.params(entityData);
            const identifier = stringField(data, 'id');
            if (identifier === undefined) return undefined;

            // A Bedrock client reports a spawn egg used at water or lava as a click on the
            // liquid. Java's `SpawnEggItem.use` stops its ray at a liquid source and spawns the
            // mob in it, where a fish swims rather than flops on the surface.
            const inLiquid = LIQUIDS.has(block.identifier) && isSource(block);
            context.world.perform({
                kind: 'spawn-entity',
                identifier,
                position: inLiquid
                    ? { x: block.position.x + 0.5, y: block.position.y, z: block.position.z + 0.5 }
                    : spawnPositionAgainstFace(block, blockFace),
                ...(data === undefined ? {} : { data })
            });
            return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
        };

        return { onUse, onUseOn };
    }
};

/** How far above its rail's cell a placed minecart starts. */
const MINECART_RAIL_LIFT = 0.0625;

/** What a placed entity takes from its stack: the name `minecraft:custom_name` gives it. */
const stackName = (itemStack: ItemStack): { readonly name?: string } => {
    const name = itemStack.get('minecraft:custom_name');
    return typeof name === 'string' ? { name } : {};
};

/** The entity a boat item spawns, and the wood it carries. */
type PlacedEntity = ReturnType<typeof placedEntityOf>;

/** Spawns a boat at a position facing its user's way, and spends one item outside creative. */
const spawnBoat = (
    world: WorldActions,
    placed: PlacedEntity,
    itemStack: ItemStack,
    source: ItemSource,
    position: BlockPosition
): ItemUseResult | undefined => {
    if (world.entityFits?.(placed.entity, position) === false) return undefined;
    const state = world.stateOf(source);
    world.perform({
        kind: 'spawn-entity',
        identifier: placed.entity,
        position,
        ...(state.yaw === undefined ? {} : { yaw: state.yaw }),
        ...(placed.variant === undefined ? {} : { data: { variant: placed.variant } }),
        ...stackName(itemStack)
    });
    return { stack: consumeOne(itemStack, state.creative) };
};

/**
 * Puts a boat or raft down where its user looks, as Java's `BoatItem.use` does.
 *
 * The view ray stops at water as at a block, so a boat goes onto the water's surface. Nothing is
 * placed when the ray meets nothing in reach and no click names a point, when the user's eyes are inside an entity, or when
 * the boat would overlap a block or another boat there. The boat faces the way its user does
 * and carries the stack's custom name. A click on a block names the point it hit, which stands in
 * for a view that meets nothing, as a Bedrock Dedicated Server places the boat where a click on
 * water hit it.
 *
 * @javaSource BoatItem.use
 * @bdsSee place-boat-on-water
 */
const placeBoatAlongView = (
    world: WorldActions,
    placed: PlacedEntity,
    itemStack: ItemStack,
    source: ItemSource,
    clicked?: BlockPosition
): ItemUseResult | undefined => {
    const location = world.viewHit?.(source, 'any')?.location ?? clicked;
    if (location === undefined) return undefined;
    if (world.eyesInEntity?.(source) === true) return undefined;
    return spawnBoat(world, placed, itemStack, source, location);
};

/**
 * Boats, rafts, minecarts, cushions, end crystals, armor stands and paintings.
 *
 * @javaSee MinecartItem.useOn
 * @javaSee BoatItem.use
 * @javaSee ArmorStandItem.useOn
 * @javaSee CushionItem.useOn
 */
export const entityPlacementBehavior: ItemBehaviorSpec = {
    name: 'vanilla:entity_placement',
    hooks: ['onUse', 'onUseOn'],
    create: (context) => {
        const placed = placedEntityOf(context.identifier);

        if (context.identifier === 'minecraft:end_crystal') {
            const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block }) => {
                if (context.world.placeEndCrystal?.(block.position) !== true) return undefined;
                return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
            };

            return { onUseOn };
        }

        if (context.identifier === 'minecraft:painting' && context.world.hangPainting !== undefined) {
            const { hangPainting } = context.world;
            // Java's `HangingEntityItem` hangs a painting only on a wall, never on a floor or a
            // ceiling, and keeps the item when no picture fits there.
            const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block, blockFace }) => {
                if (blockFace === 'up' || blockFace === 'down') return undefined;
                if (!hangPainting(againstFace(block, blockFace), blockFace)) return undefined;
                return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
            };

            return { onUseOn };
        }

        if (context.identifier.endsWith('minecart')) {
            // Java's `MinecartItem.useOn` puts a cart only on a rail, at the bottom center of the
            // rail's cell, raised a sixteenth, and half a block more on a slope. It sets no yaw:
            // the cart turns to its rail as it moves.
            const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block }) => {
                if (!context.world.includes({ kind: 'tag', tag: 'minecraft:rails' }, block.identifier))
                    return undefined;
                const direction = block.states['rail_direction'];
                const slope = typeof direction === 'number' && direction >= 2 && direction <= 5 ? 0.5 : 0;
                context.world.perform({
                    kind: 'spawn-entity',
                    identifier: placed.entity,
                    position: {
                        x: block.position.x + 0.5,
                        y: block.position.y + MINECART_RAIL_LIFT + slope,
                        z: block.position.z + 0.5
                    },
                    ...stackName(itemStack)
                });
                return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
            };

            return { onUseOn };
        }

        if (placed.entity === 'minecraft:boat' || placed.entity === 'minecraft:chest_boat') {
            // Java's boat has no `useOn`: a click on a block is a use, and its view ray decides
            // where the boat goes, the water in front of the block included. A Bedrock client
            // reports a click at water as a click on the water block, and a Java client follows a
            // click on a block with a use, so both routes run the same placement. Whichever comes
            // second finds the first boat in the way and places nothing.
            const onUse: ItemHooks['onUse'] = ({ itemStack, source }) =>
                placeBoatAlongView(context.world, placed, itemStack, source);
            // Where the click hit stands in for the view when the view the server holds meets
            // nothing, as when the look the client clicked with is a tick ahead of the server's,
            // or the host cannot trace a view.
            const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block, faceLocation }) =>
                placeBoatAlongView(context.world, placed, itemStack, source, {
                    x: block.position.x + faceLocation.x,
                    y: block.position.y + faceLocation.y,
                    z: block.position.z + faceLocation.z
                });

            return { onUse, onUseOn };
        }

        // An armor stand stands at the bottom center of the cell against the face; a cushion
        // goes only on top of a block, centered, at the height the click hit.
        const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block, blockFace, faceLocation }) => {
            const cushion = placed.entity === 'minecraft:cushion';
            if (cushion && blockFace !== 'up') return undefined;
            const cell = againstFace(block, blockFace);
            const position = cushion
                ? { x: block.position.x + 0.5, y: block.position.y + faceLocation.y, z: block.position.z + 0.5 }
                : { x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5 };
            context.world.perform({
                kind: 'spawn-entity',
                identifier: placed.entity,
                position,
                ...(placed.variant === undefined ? {} : { data: { variant: placed.variant } })
            });
            return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
        };

        return { onUseOn };
    }
};

/**
 * A banner placed as a block, carrying its patterns.
 *
 * Bedrock keeps the banner's color in the item's damage value and its
 * patterns in NBT, and Java keeps both in `minecraft:banner_patterns` plus
 * the identifier. The placement hands the world both, and the block entity is
 * the world's to write.
 */
export const bannerBehavior: ItemBehaviorSpec = {
    name: 'vanilla:banner',
    hooks: ['onUseOn'],
    create: (context) => {
        const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, block, blockFace }) => {
            const position = againstFace(block, blockFace);
            context.world.perform({
                kind: 'place-block',
                position,
                placement: {
                    identifier: blockFace === 'up' ? 'minecraft:standing_banner' : 'minecraft:wall_banner',
                    states: {}
                }
            });
            return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
        };

        return { onUseOn };
    }
};

/** Every behavior this file declares. */
export const PLACEMENT_BEHAVIORS: readonly ItemBehaviorSpec[] = [
    spawnEggBehavior,
    entityPlacementBehavior,
    bannerBehavior
];
