/**
 * The three questions `BoatItem.use` asks of the world before it puts a boat down: where its
 * user's view meets a block or water, whether its user's eyes are inside an entity, and whether
 * the boat fits where the view landed.
 *
 * Answered over one live world, its players' sessions and its entity runtime, for the item actor
 * port to hand to the item behaviors.
 *
 * @javaSee BoatItem.use
 */
import { Gametype } from '@jsprismarine/minecraft';
import type { BlockPosition, FluidClip, ItemSource, ViewHit } from '@jsprismarine/item-behaviors';

import { bodyBounds, bodyCanOccupy } from '../entity/data/collision';
import { boxOf } from '../entity/data/facts';
import { viewVector } from '../entity/data/lookingAt';
import type { World } from '../world/World';
import { clipView } from './viewHit';

/**
 * How far a player reaches to use a block, Java's `block_interaction_range` attribute.
 *
 * @javaSee Player.DEFAULT_BLOCK_INTERACTION_RANGE
 */
const BLOCK_INTERACTION_RANGE = 4.5;

/**
 * What creative mode adds to that reach.
 *
 * @javaSee ServerPlayer.CREATIVE_BLOCK_INTERACTION_RANGE_MODIFIER
 */
const CREATIVE_BLOCK_INTERACTION_RANGE_BONUS = 0.5;

/**
 * A player's block interaction range in a game mode: Java's default attribute value, with the
 * creative bonus.
 *
 * @javaSee Player.blockInteractionRange
 */
export const blockInteractionRangeOf = (gamemode: Gametype): number =>
    BLOCK_INTERACTION_RANGE + (gamemode === Gametype.CREATIVE ? CREATIVE_BLOCK_INTERACTION_RANGE_BONUS : 0);

/**
 * The entities Java's `EntitySelector.CAN_BE_PICKED` passes over: a dropped stack, an experience
 * orb, a cloud, a bolt and the projectiles, whose `isPickable` is false.
 *
 * @javaSee Entity.isPickable
 */
const UNPICKABLE: ReadonlySet<string> = new Set([
    'minecraft:item',
    'minecraft:xp_orb',
    'minecraft:area_effect_cloud',
    'minecraft:lightning_bolt',
    'minecraft:fireworks_rocket'
]);

/** The Bedrock component that marks an entity others collide with, Java's `canBeCollidedWith`. */
const COLLIDABLE = 'minecraft:is_collidable';

/** The player a source names, through its session in the world. */
const sessionOf = (world: World, source: ItemSource) => world.viewerOf(BigInt(source.runtimeId));

/** Where a source's eyes are, or undefined for a source that is no player here. */
const eyesOf = (world: World, source: ItemSource): BlockPosition | undefined => {
    const eyes = sessionOf(world, source)?.getViewPosition();
    return eyes === undefined ? undefined : { x: eyes.getX(), y: eyes.getY(), z: eyes.getZ() };
};

/**
 * Where a player's view first meets a block, or a fluid as `fluid` says, within its block
 * interaction range: Java's `Item.getPlayerPOVHitResult`.
 *
 * @javaSource Item.getPlayerPOVHitResult
 */
export const viewHitOf = (world: World, source: ItemSource, fluid: FluidClip): ViewHit | undefined => {
    const session = sessionOf(world, source);
    if (session === undefined) return undefined;
    const eyes = session.getViewPosition();
    const from = { x: eyes.getX(), y: eyes.getY(), z: eyes.getZ() };
    const { yaw, pitch } = session.getPlayer();
    const look = viewVector({ yaw, pitch });
    const reach = blockInteractionRangeOf(session.gamemode);
    const to = { x: from.x + look.x * reach, y: from.y + look.y * reach, z: from.z + look.z * reach };

    const shapes = world.dataEntities().runtime.navigation();
    const hit = clipView(
        from,
        to,
        {
            blockAt: (cell) => {
                const block = world.loadedBlockAt(cell.x, cell.y, cell.z);
                return block === undefined
                    ? undefined
                    : { identifier: block.name, states: block.states, shape: shapes.collisionAt(cell) ?? [] };
            },
            liquidAt: (cell) => {
                const liquid = world.loadedLiquidAt(cell.x, cell.y, cell.z);
                return liquid === undefined ? undefined : { identifier: liquid.name, states: liquid.states };
            }
        },
        fluid
    );
    if (hit === undefined) return undefined;
    return {
        block: {
            identifier: hit.block.identifier,
            states: hit.block.states,
            position: hit.cell,
            dimension: world.getDimension().name
        },
        face: hit.face,
        location: hit.location
    };
};

/**
 * Whether a player's eyes are inside the box of an entity it could pick, which every entity's
 * pick radius of 0 leaves the box itself: the check that stops `BoatItem.use`.
 *
 * @javaSee BoatItem.use
 * @javaSee Entity.getPickRadius
 */
export const eyesInEntityOf = (world: World, source: ItemSource): boolean => {
    const eyes = eyesOf(world, source);
    if (eyes === undefined) return false;
    return world
        .dataEntities()
        .runtime.inBox(eyes, eyes)
        .some(
            (entity) =>
                entity.id !== source.runtimeId &&
                entity.removed === undefined &&
                !UNPICKABLE.has(entity.identifier) &&
                !entity.instance.hasComponent('minecraft:projectile')
        );
};

/**
 * Whether a new entity of a type, its feet at a position, would overlap no block's collision
 * shape and no entity others collide with: Java's `noCollision` over the entity's box.
 *
 * @javaSee CollisionGetter.noCollision(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/phys/AABB;)Z
 */
export const entityFitsIn = (world: World, identifier: string, position: BlockPosition): boolean => {
    const { runtime } = world.dataEntities();
    const box = boxOf(runtime.content().entities.registry, identifier);
    if (!bodyCanOccupy(position, box, runtime.navigation())) return false;
    const { min, max } = bodyBounds(position, box);
    return !runtime
        .inBox(min, max)
        .some((entity) => entity.removed === undefined && entity.instance.hasComponent(COLLIDABLE));
};
