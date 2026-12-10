/**
 * The families that hold something: chests and the other inventories,
 * furnaces, the cauldron, the composter, the flower pot, and the utility
 * blocks that open a screen.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { DEFAULT_PROVIDER_CONTEXT, evaluateNumberProvider } from '@jsprismarine/items';
import { javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { defineFamily } from '../family';
import type { HorizontalFace } from '../geometry';
import {
    axisOfFace,
    bottomCenterOf,
    compassDirectionOf,
    facingDirectionOf,
    HORIZONTAL_FACES,
    offset,
    opposite,
    samePosition
} from '../geometry';
import { placementFacing } from '../rules/placement';
import { AIR, isWater, isWaterOrWaterPlant } from '../identifiers';
import { beaconLevels } from '../rules/beacon';
import { emptyContainer, slotsOf, spillContainer } from '../rules/container';
import { cauldronTakesDrip, dripOverCauldron, javaCauldronOf } from '../rules/dripstone';
import type { DripFluid } from '../rules/dripstone';
import { isSolidSupport } from '../rules/support';
import { fallOneStep, isFallingBlock, scheduleFall } from '../rules/gravity';
import { bucketContents, bucketOf, isEmptyBucket, isGlassBottle, isIgniter, isWaterBottle } from '../rules/heldItem';
import { bareName, hasState, setStates, stateBoolean, stateNumber, stateString } from '../state';
import type { BlockEntityData, WorldActions } from '../world';
import { copperIdentifier, parseCopperName } from '../rules/weathering';
import { dropSelf, weatherOnRandomTick } from './shared';

/**
 * The position a chest's block entity records as its pair, or undefined when
 * it has none. The value comes back out of an open record, so it is checked
 * rather than assumed.
 */
export const pairedPosition = (data: BlockEntityData | undefined): BlockPosition | undefined => {
    const paired = data?.['pairedWith'];
    if (typeof paired !== 'object' || paired === null) return undefined;
    if (!('x' in paired) || !('y' in paired) || !('z' in paired)) return undefined;
    const { x, y, z } = paired;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return undefined;
    return { x, y, z };
};

/**
 * Whether a chest cannot open, Java's `ChestBlock.isChestBlockedAt` and the ender chest's check
 * in `EnderChestBlock.useWithoutItem`: a block that conducts redstone sits on it or on the other
 * half of a double chest. Java's other reason, a cat sitting on it, is the entity runtime's.
 *
 * @javaSource ChestBlock.isBlockedChestByBlock
 */
export const chestOpeningBlocked = (world: WorldActions, block: HookBlock): boolean => {
    const name = bareName(block.identifier);
    if (!name.endsWith('chest')) return false;
    const coveredAt = (position: BlockPosition): boolean =>
        world.redstoneConductor?.(offset(position, 'up')) ?? isSolidSupport(world, offset(position, 'up'));
    if (coveredAt(block.position)) return true;
    const partner = pairedPosition(world.getBlockData(block.position));
    return partner !== undefined && coveredAt(partner);
};

/** The blocks that keep their contents when they are broken. */
const KEEPS_CONTENTS = (identifier: string): boolean => bareName(identifier).endsWith('shulker_box');

/**
 * The field a shulker box's block entity keeps its facing in, as Bedrock's `facing` byte: the
 * index of the face in `BLOCK_FACES`, which is Bedrock's own numbering (down 0, up 1, north 2,
 * south 3, west 4, east 5). Java keeps it in the block state's `facing`, which the mapping drops
 * for every shulker box, so the block entity is the only place a placement can record it.
 *
 * @javaSee ShulkerBoxBlock.getStateForPlacement
 */
export const SHULKER_FACING_FIELD = 'facing';

/** The inventory family whose lit variant keeps the same block entity. */
const furnaceVariant = (identifier: string): string | undefined => {
    switch (bareName(identifier)) {
        case 'furnace':
        case 'lit_furnace':
            return 'furnace';
        case 'blast_furnace':
        case 'lit_blast_furnace':
            return 'blast_furnace';
        case 'smoker':
        case 'lit_smoker':
            return 'smoker';
        default:
            return undefined;
    }
};

/** How many layers a composter takes before it makes bone meal. */
export const COMPOSTER_FULL = 7;

/** The levels a cauldron fills to, which is the top of the `fill_level` domain. */
export const CAULDRON_FULL = 6;

/** How many `fill_level` steps one bottle moves, so three bottles fill a cauldron. */
export const CAULDRON_BOTTLE_LEVELS = 2;

/** The sound each liquid makes going into or out of a cauldron. */
const LIQUID_SOUNDS: Readonly<Record<string, { readonly fill: string; readonly empty: string }>> = {
    water: { fill: 'bucket.fill_water', empty: 'bucket.empty_water' },
    lava: { fill: 'bucket.fill_lava', empty: 'bucket.empty_lava' },
    powder_snow: { fill: 'bucket.fill_powder_snow', empty: 'bucket.empty_powder_snow' }
};

/** The fill and empty sounds for a cauldron liquid, falling back to water's. */
const liquidSounds = (liquid: string): { readonly fill: string; readonly empty: string } =>
    LIQUID_SOUNDS[liquid] ?? { fill: 'bucket.fill_water', empty: 'bucket.empty_water' };

/** The horizontal face a quarter turn clockwise from each, seen from above. */
const CLOCKWISE: Readonly<Record<HorizontalFace, HorizontalFace>> = {
    north: 'east',
    east: 'south',
    south: 'west',
    west: 'north'
};

/** The way a chest faces, from Bedrock's `minecraft:cardinal_direction`. */
const chestFacingOf = (block: HookBlock): HorizontalFace | undefined => {
    const facing = stateString(block, 'minecraft:cardinal_direction');
    return HORIZONTAL_FACES.find((face) => face === facing);
};

/** Whether a block is one of the copper chests, at any stage of oxidation, waxed or not. */
const isCopperChest = (identifier: string): boolean => parseCopperName(identifier)?.shape === 'copper_chest';

/**
 * Whether a chest pairs with another block: a chest of its own kind, or for a copper chest any
 * copper chest, whatever its oxidation or wax.
 *
 * @javaSource CopperChestBlock.chestCanConnectTo
 */
const chestsConnect = (chest: string, other: string): boolean =>
    chest === other || (isCopperChest(chest) && isCopperChest(other));

/**
 * The copper chest a placed one becomes when it pairs: the less oxidized of the two, the placed
 * one on a tie, unwaxed when only one of the two was waxed.
 *
 * @javaSource CopperChestBlock.getLeastOxidizedChestOfConnectedBlocks
 */
const leastOxidizedChestOf = (placed: string, partner: string): string => {
    const own = parseCopperName(placed);
    const other = parseCopperName(partner);
    if (own === undefined || other === undefined) return placed;
    const waxed = own.waxed === other.waxed && own.waxed;
    return copperIdentifier(placed, { ...(own.stage <= other.stage ? own : other), waxed });
};

/**
 * Turns a copper chest into the copper chest its partner became, so a pair waxes, scrapes and
 * oxidizes as one: the half that changed tells its neighbors, and the other half follows it.
 *
 * @javaSource CopperChestBlock.updateShape
 */
const followCopperPartner = (world: WorldActions, chest: HookBlock, neighbor: HookBlock): void => {
    if (!isCopperChest(chest.identifier) || !isCopperChest(neighbor.identifier)) return;
    if (neighbor.identifier === chest.identifier) return;
    const partner = pairedPosition(world.getBlockData(chest.position));
    if (partner === undefined || !samePosition(partner, neighbor.position)) return;
    world.setBlock(chest.position, neighbor.identifier, chest.states);
};

/** A chest that pairs with the given kind at a position and has no partner yet, Java's single chest. */
const singleChestAt = (world: WorldActions, position: BlockPosition, identifier: string): HookBlock | undefined => {
    const block = world.getBlock(position);
    if (block === undefined || !chestsConnect(identifier, block.identifier)) return undefined;
    return world.getBlockData(position)?.['pairedWith'] === undefined ? block : undefined;
};

/**
 * The chest a newly placed one joins, and the way the pair faces.
 *
 * A placer who sneaks and clicks the side of a single chest joins that chest, whichever way the
 * placer looks, and the new chest turns to face its way; clicking its front or back joins
 * nothing. A placer who does not sneak joins a single chest to the new one's left or right that
 * faces the same way. A sneaking placer never joins a chest beside the one clicked.
 *
 * @javaSource ChestBlock.getStateForPlacement
 * @javaVerified vectors
 */
const chestPartnerOf = (
    world: WorldActions,
    block: HookBlock,
    face: BlockFace | undefined,
    sneaking: boolean
): { readonly position: BlockPosition; readonly facing: HorizontalFace } | undefined => {
    if (sneaking) {
        if (face === undefined || face === 'up' || face === 'down') return undefined;
        const position = offset(block.position, opposite(face));
        const clicked = singleChestAt(world, position, block.identifier);
        const facing = clicked === undefined ? undefined : chestFacingOf(clicked);
        if (facing === undefined || axisOfFace(facing) === axisOfFace(face)) return undefined;
        return { position, facing };
    }
    const facing = chestFacingOf(block);
    if (facing === undefined) return undefined;
    for (const side of [CLOCKWISE[facing], opposite(CLOCKWISE[facing])]) {
        const position = offset(block.position, side);
        const beside = singleChestAt(world, position, block.identifier);
        if (beside !== undefined && chestFacingOf(beside) === facing) return { position, facing };
    }
    return undefined;
};

/**
 * Chests, barrels, shulker boxes and decorated pots.
 *
 * Pairing is the one rule a chest decides for itself: a chest placed beside
 * another chest of the same kind and facing joins it into one inventory,
 * which this family records in the block entity of both.
 */
export const containerFamily = defineFamily(
    'jsprismarine:container',
    'Gives a container its block entity, faces a shulker box toward the face it was placed against, pairs a chest with a same-facing chest to its side or, for a sneaking placer, only with the chest clicked, spills its contents on break unless it is a shulker box, marks a barrel open while a player uses it, and waxes, scrapes and oxidizes a copper chest with its partner.',
    {
        onPlace: (event, world) => {
            // A copper chest waxed, scraped or oxidized into another is the same chest to Java,
            // whose block entity outlives a change of block of its own type: it keeps what it
            // holds and its partner.
            if (
                event.previous !== undefined &&
                isCopperChest(event.previous.identifier) &&
                isCopperChest(event.block.identifier)
            ) {
                return;
            }
            if (event.placedBy !== undefined && hasState(event.block, 'minecraft:cardinal_direction')) {
                // Java's `ChestBlock.getStateForPlacement` opposes the placer's horizontal
                // direction, so the chest faces the player, and the identity state mapping
                // keeps that value in Bedrock's `minecraft:cardinal_direction`. The chests
                // are the family's only blocks with the state; the boxes, the barrel and
                // the decorated pot spell their rotation in other states.
                const facing = placementFacing(event);
                if (facing !== undefined) {
                    setStates(world, event.block, { 'minecraft:cardinal_direction': opposite(facing) });
                }
            }
            if (event.placedBy !== undefined && hasState(event.block, 'direction')) {
                // Java's `DecoratedPotBlock.getStateForPlacement` keeps the placer's
                // horizontal direction unopposed, and the Geyser-derived table spells it in
                // the pot's numeric `direction` on the compass order. The pot is the
                // family's only block with the state.
                const facing = placementFacing(event);
                if (facing !== undefined) {
                    setStates(world, event.block, { direction: compassDirectionOf(facing) });
                }
            }
            // Java's `ShulkerBoxBlock.getStateForPlacement` faces the box toward the clicked face,
            // so one placed against a wall opens away from it. Without a face the box keeps
            // the block entity's default, which is up, as Java's default state is.
            const shulkerFacing =
                KEEPS_CONTENTS(event.block.identifier) && event.face !== undefined
                    ? { [SHULKER_FACING_FIELD]: facingDirectionOf(event.face) }
                    : {};
            world.setBlockData(event.block.position, {
                ...emptyContainer(event.block.identifier),
                ...shulkerFacing
            });
            if (!bareName(event.block.identifier).endsWith('chest')) return;

            const placed = world.getBlock(event.block.position) ?? event.block;
            const partner = chestPartnerOf(world, placed, event.face, event.sneaking === true);
            if (partner === undefined) return;
            if (partner.facing !== chestFacingOf(placed)) {
                setStates(world, placed, { 'minecraft:cardinal_direction': partner.facing });
            }
            world.setBlockData(partner.position, {
                ...world.getBlockData(partner.position),
                pairedWith: placed.position
            });
            world.setBlockData(placed.position, { ...emptyContainer(placed.identifier), pairedWith: partner.position });

            // A copper chest pairs with any copper chest and becomes the less oxidized of the
            // two; the partner follows it through `onNeighborChanged`.
            const other = world.getBlock(partner.position);
            if (other === undefined || !isCopperChest(placed.identifier)) return;
            const chest = leastOxidizedChestOf(placed.identifier, other.identifier);
            if (chest !== placed.identifier) {
                world.setBlock(placed.position, chest, world.getBlock(placed.position)?.states ?? placed.states);
            }
        },
        onNeighborChanged: (event, world) => {
            followCopperPartner(world, event.block, event.neighbor);
        },
        onPlayerInteract: (event, world) => {
            if (hasState(event.block, 'open_bit')) {
                setStates(world, event.block, { open_bit: true });
                return true;
            }
            return undefined;
        },
        onRandomTick: (event, world) => {
            if (!isCopperChest(event.block.identifier)) return;
            // Java weathers a single chest or the left half of a pair, and the right half follows.
            // The right half is the one whose partner stands counterclockwise of its facing,
            // `ChestBlock.getConnectedDirection`.
            const partner = pairedPosition(world.getBlockData(event.block.position));
            const facing = chestFacingOf(event.block);
            if (partner !== undefined && facing !== undefined) {
                if (samePosition(partner, offset(event.block.position, opposite(CLOCKWISE[facing])))) return;
            }
            weatherOnRandomTick(world, event.block);
        },
        onBreak: (event, world) => {
            const partner = pairedPosition(world.getBlockData(event.brokenBlock.position));
            if (partner !== undefined) {
                const partnerData = world.getBlockData(partner);
                if (partnerData !== undefined) {
                    world.setBlockData(partner, { ...partnerData, pairedWith: undefined });
                }
            }
            if (KEEPS_CONTENTS(event.brokenBlock.identifier)) {
                // Not spilled and not lost either: the box goes on the ground still holding
                // what was in it, and putting it back down puts the items back in it.
                const held = world.getBlockData(event.brokenBlock.position)?.items ?? [];
                dropSelf(world, event.brokenBlock, 1, held.length === 0 ? {} : { contents: held });
                return;
            }

            spillContainer(world, event.brokenBlock);
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Furnaces, smokers, blast furnaces, campfires and the brewing stand. */
export const furnaceFamily = defineFamily(
    'jsprismarine:furnace',
    'Gives the block its slots, faces the placer, drops its contents on break, extinguishes a campfire that water reaches, and relights one with flint and steel or a burning projectile.',
    {
        /**
         * A burning projectile relights a campfire, where it may change the world.
         *
         * @javaSource CampfireBlock.onProjectileHit
         */
        onProjectileHit: (event, world) => {
            if (!event.onFire || !event.mayInteract || !stateBoolean(event.block, 'extinguished')) return;
            setStates(world, event.block, { extinguished: false });
        },
        onPlayerInteract: (event, world) => {
            if (!hasState(event.block, 'extinguished')) return undefined;
            if (!stateBoolean(event.block, 'extinguished')) return undefined;
            if (!isIgniter(event.itemStack)) return undefined;
            setStates(world, event.block, { extinguished: false });
            world.playSound(event.block.position, 'ignite');
            return true;
        },
        onPlace: (event, world) => {
            if (event.placedBy !== undefined && hasState(event.block, 'minecraft:cardinal_direction')) {
                const facing = placementFacing(event);
                if (facing !== undefined) {
                    // Java's `AbstractFurnaceBlock.getStateForPlacement` opposes the placer's
                    // horizontal direction, so the mouth faces the player. A campfire keeps
                    // the placer's own: `CampfireBlock` writes it unopposed, which lays the
                    // logs the way the placer looks.
                    const cardinal = bareName(event.block.identifier).endsWith('campfire') ? facing : opposite(facing);
                    setStates(world, event.block, { 'minecraft:cardinal_direction': cardinal });
                }
            }
            // Java's `CampfireBlock.getStateForPlacement` lights a campfire only out of water.
            if (
                hasState(event.block, 'extinguished') &&
                !stateBoolean(event.block, 'extinguished') &&
                isWaterOrWaterPlant(event.previous?.identifier ?? AIR)
            ) {
                // The facing written above is in the world, not in the event's block.
                setStates(world, world.getBlock(event.block.position) ?? event.block, { extinguished: true });
            }
            const previousVariant =
                event.previous === undefined ? undefined : furnaceVariant(event.previous.identifier);
            const nextVariant = furnaceVariant(event.block.identifier);
            if (nextVariant === undefined || previousVariant !== nextVariant) {
                world.setBlockData(event.block.position, emptyContainer(event.block.identifier));
            }
        },
        onNeighborChanged: (event, world) => {
            if (!hasState(event.block, 'extinguished')) return;
            // A campfire that is already out has nothing left to put out. Without this, every
            // neighbor change reaching a drowned campfire played the fizz again, so one under
            // water hissed at anything that moved near it.
            if (stateBoolean(event.block, 'extinguished')) return;

            const above = world.getBlock(offset(event.block.position, 'up'));
            if (above === undefined || !isWater(above.identifier)) return;
            setStates(world, event.block, { extinguished: true });
            world.playSound(event.block.position, 'random.fizz');
        },
        onStepOn: (event, world) => {
            if (!hasState(event.block, 'extinguished')) return;
            if (event.block.states['extinguished'] === true) return;
            world.spawnParticle(event.entity.position, 'minecraft:campfire_smoke_particle');
        },
        onBreak: (event, world) => {
            spillContainer(world, event.brokenBlock);
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * A drop landing in a cauldron: water fills an empty one a third and adds a third to one holding
 * water short of full, and lava fills an empty one.
 *
 * @javaSource CauldronBlock.receiveStalactiteDrip
 * @javaSource LayeredCauldronBlock.receiveStalactiteDrip
 */
const receiveDrip = (world: WorldActions, cauldron: HookBlock, fluid: DripFluid): void => {
    const java = javaCauldronOf(cauldron);
    if (java === undefined) return;
    const level = Number(java.properties['level'] ?? 0);
    const next =
        java.name === 'minecraft:cauldron'
            ? fluid === 'water'
                ? javaBlockStateToBedrock('minecraft:water_cauldron', { level: '1' })
                : javaBlockStateToBedrock('minecraft:lava_cauldron')
            : level < 3
              ? javaBlockStateToBedrock('minecraft:water_cauldron', { level: String(level + 1) })
              : undefined;
    if (next?.kind !== 'mapped') return;
    setStates(world, cauldron, next.bedrock.states);
    world.playSound(cauldron.position, `cauldron_drip.${fluid}.pointed_dripstone`);
};

/**
 * The cauldron, which holds one of three liquids.
 *
 * A bucket moves the whole six levels and a bottle moves two, so three
 * bottles fill what one bucket does. The container the exchange gives back is
 * named in the answer's `heldItemBecomes`, because `WorldActions` has no
 * inventory to put it in, and the server swaps it for the one in hand.
 */
export const cauldronFamily = defineFamily(
    'jsprismarine:cauldron',
    'Takes a whole bucket or two levels from a bottle, gives back the emptied or filled container, refuses a bottle against lava or powder snow, and fills from the drip of a stalactite over it.',
    {
        onPlayerInteract: (event, world) => {
            const level = stateNumber(event.block, 'fill_level');
            const liquid = stateString(event.block, 'cauldron_liquid', 'water');
            const poured = bucketContents(event.itemStack);

            if (poured !== undefined) {
                if (level >= CAULDRON_FULL) return undefined;
                setStates(world, event.block, { fill_level: CAULDRON_FULL, cauldron_liquid: poured });
                world.playSound(event.block.position, liquidSounds(poured).empty);
                return { consumed: true, heldItemBecomes: 'minecraft:bucket' };
            }

            if (isEmptyBucket(event.itemStack)) {
                if (level < CAULDRON_FULL) return undefined;
                setStates(world, event.block, { fill_level: 0 });
                world.playSound(event.block.position, liquidSounds(liquid).fill);
                return { consumed: true, heldItemBecomes: bucketOf(liquid) };
            }

            // A bottle only ever carries water, so lava and powder snow are
            // left for the item's own use rather than drained two at a time.
            if (liquid !== 'water') return undefined;

            if (isGlassBottle(event.itemStack)) {
                if (level < CAULDRON_BOTTLE_LEVELS) return undefined;
                setStates(world, event.block, { fill_level: level - CAULDRON_BOTTLE_LEVELS });
                world.playSound(event.block.position, 'bucket.fill_water');
                return { consumed: true, heldItemBecomes: 'minecraft:potion' };
            }

            if (isWaterBottle(event.itemStack)) {
                if (level > CAULDRON_FULL - CAULDRON_BOTTLE_LEVELS) return undefined;
                setStates(world, event.block, {
                    fill_level: level + CAULDRON_BOTTLE_LEVELS,
                    cauldron_liquid: 'water'
                });
                world.playSound(event.block.position, 'bucket.empty_water');
                return { consumed: true, heldItemBecomes: 'minecraft:glass_bottle' };
            }

            return undefined;
        },
        /**
         * The tick a stalactite's drip gave the cauldron, when the drop lands: it takes the fluid
         * still dripping over it.
         *
         * @javaSource AbstractCauldronBlock.tick
         */
        onTick: (event, world) => {
            const fluid = dripOverCauldron(world, event.block.position);
            if (fluid !== undefined && cauldronTakesDrip(event.block, fluid)) receiveDrip(world, event.block, fluid);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * The chance an item adds a composter layer, or undefined when it is not compostable.
 *
 * Java's `minecraft:compostable` names a `context_int_provider` such as
 * `minecraft:compostable/low`, a weighted list of one layer or none whose mean is the chance. An
 * empty composter is the dispatcher's case that always adds one, which the family handles itself.
 */
const compostChance = (item: { get(name: string): unknown } | undefined): number | undefined => {
    const component = item?.get('minecraft:compostable');
    if (typeof component !== 'object' || component === null) return undefined;
    const layers: unknown = Reflect.get(component, 'layers');
    if (layers === undefined) return undefined;
    return evaluateNumberProvider(layers, DEFAULT_PROVIDER_CONTEXT);
};

/** The composter, which turns a stack of plant matter into bone meal. */
export const composterFamily = defineFamily(
    'jsprismarine:composter',
    'Adds a layer per use and gives back bone meal at the eighth, which is the level Java calls full.',
    {
        onPlayerInteract: (event, world) => {
            const level = stateNumber(event.block, 'composter_fill_level');
            if (level > COMPOSTER_FULL) {
                setStates(world, event.block, { composter_fill_level: 0 });
                world.dropItem(event.block.position, { identifier: 'minecraft:bone_meal', count: 1 });
                world.playSound(event.block.position, 'block.composter.empty');
                return true;
            }
            const chance = compostChance(event.itemStack);
            if (chance === undefined) return undefined;
            // The first item into an empty composter always lands; the rest roll against the chance.
            if (level === 0 || world.random() < chance) {
                setStates(world, event.block, { composter_fill_level: level + 1 });
                world.playSound(event.block.position, 'block.composter.fill');
            }
            return true;
        }
    }
);

/**
 * The flower pot, which holds one plant.
 *
 * `update_bit` says whether the pot has contents: `false` is an empty pot. Taking the
 * plant out therefore clears it. It used to set it, which left an emptied pot claiming
 * to be full and put a `minecraft:flower_pot[update_bit=1]` on the wire, a state the
 * Java-to-Bedrock table never emits. All 40 Java `potted_*` blocks and the empty
 * `minecraft:flower_pot` collapse onto `update_bit=0`, because the plant travels in the
 * block entity rather than in the state.
 */
export const flowerPotFamily = defineFamily(
    'jsprismarine:flower_pot',
    'Hands the player the plant it holds on use and drops it on break; which plants fit is the item runtime decision.',
    {
        onPlayerInteract: (event, world) => {
            const data = world.getBlockData(event.block.position);
            const held = data?.items?.[0];
            if (held !== undefined) {
                world.setBlockData(event.block.position, { items: [undefined], capacity: 1 });
                setStates(world, event.block, { update_bit: false });
                // Java's `FlowerPotBlock.useWithoutItem` hands the plant to the player, who
                // drops it only when the inventory is full.
                return { consumed: true, givesItem: { identifier: held.identifier, count: held.count } };
            }
            return undefined;
        },
        onBreak: (event, world) => {
            spillContainer(world, event.brokenBlock);
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** How far from a sponge, in steps, water is soaked up, and the most blocks one sponge soaks. */
const SPONGE_RANGE = 6;
const SPONGE_LIMIT = 65;

/**
 * Java's `SpongeBlock.removeWaterBreadthFirstSearch`: water within six steps, up to 65 blocks.
 *
 * @javaSource SpongeBlock.removeWaterBreadthFirstSearch
 * @returns Whether any water was removed.
 */
const soakUpWater = (world: WorldActions, origin: BlockPosition): boolean => {
    const queue: { position: BlockPosition; steps: number }[] = [{ position: origin, steps: 0 }];
    const seen = new Set<string>([`${origin.x},${origin.y},${origin.z}`]);
    let removed = 0;
    for (let index = 0; index < queue.length && removed < SPONGE_LIMIT; index += 1) {
        const { position, steps } = queue[index]!;
        for (const face of ['down', 'up', 'north', 'south', 'west', 'east'] as const) {
            const next = offset(position, face);
            const key = `${next.x},${next.y},${next.z}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const found = world.getBlock(next);
            if (found === undefined) continue;
            if (isWater(found.identifier)) {
                world.setBlock(next, 'minecraft:air');
                removed += 1;
                if (steps < SPONGE_RANGE) queue.push({ position: next, steps: steps + 1 });
            } else if (found.identifier === 'minecraft:air' && steps < SPONGE_RANGE) {
                queue.push({ position: next, steps: steps + 1 });
            }
        }
    }
    return removed > 0;
};

/** Turns a dry sponge wet when it soaked up water. */
const absorbWater = (world: WorldActions, block: { position: BlockPosition; identifier: string }): void => {
    if (bareName(block.identifier) !== 'sponge') return;
    if (soakUpWater(world, block.position)) world.setBlock(block.position, 'minecraft:wet_sponge');
};

/** The damage type magma deals what stands on it. */
export const HOT_FLOOR = 'minecraft:hot_floor';

/**
 * How much magma hurts what stands on it each time.
 *
 * @javaSee MagmaBlock.stepOn
 */
export const MAGMA_DAMAGE = 1;

/**
 * The workstations, the beacon, the conduit, the spawners and the sticky and
 * damaging blocks.
 *
 * Forty-seven blocks with little in common, so the family answers the ones
 * whose rule is a block rule: the beacon's pyramid, the anvil's fall, the
 * spawner's timer and the blocks that hurt what stands on them.
 */
export const utilityFamily = defineFamily(
    'jsprismarine:utility',
    'Counts a beacon pyramid, soaks up water when it is a sponge, falls when it is an anvil, runs the spawner timer, and hurts an entity standing on magma. The screens the workstations open belong to the item runtime.',
    {
        onPlace: (event, world) => {
            if (isFallingBlock(event.block.identifier)) scheduleFall(world, event.block);
            absorbWater(world, event.block);
            if (bareName(event.block.identifier) === 'beacon') {
                world.setBlockData(event.block.position, { levels: beaconLevels(world, event.block.position) });
            }
        },
        onNeighborChanged: (event, world) => {
            if (isFallingBlock(event.block.identifier)) {
                scheduleFall(world, event.block);
                return;
            }
            absorbWater(world, event.block);
            // A grindstone stays where it is put whatever goes from around it, as Java's
            // `GrindstoneBlock.canSurvive` answers yes everywhere.
            if (bareName(event.block.identifier) !== 'beacon') return;
            world.setBlockData(event.block.position, { levels: beaconLevels(world, event.block.position) });
        },
        onTick: (event, world) => {
            if (isFallingBlock(event.block.identifier)) {
                fallOneStep(world, event.block);
                return;
            }
            if (bareName(event.block.identifier) !== 'mob_spawner') return;
            const data = world.getBlockData(event.block.position);
            const entity = typeof data?.['entity'] === 'string' ? data['entity'] : 'minecraft:pig';
            world.spawnEntity(bottomCenterOf(offset(event.block.position, 'up')), entity);
            world.scheduleTick(event.block.position, 200 + Math.floor(world.random() * 600));
        },
        onStepOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'magma') return;
            world.spawnParticle(event.entity.position, 'minecraft:basic_flame_particle');
        },
        /**
         * Magma burns a living entity standing on it for one point of `minecraft:hot_floor`,
         * unless it steps carefully. The damage type's tags spare a fire-immune mob.
         *
         * @javaSource MagmaBlock.stepOn
         */
        onStandOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'magma' || event.entity.sneaking === true) return;
            if (world.isLivingEntity?.(event.entity.identifier) === false) return;
            const id = Number(event.entity.entityId);
            if (event.entity.entityId === undefined || !Number.isInteger(id)) return;
            world.hurtEntity?.(id, MAGMA_DAMAGE, HOT_FLOOR);
        },
        onEntityFallOn: (event, world) => {
            if (!isFallingBlock(event.block.identifier)) return;
            if (event.fallDistance < 1) return;
            world.playSound(event.block.position, 'random.anvil_land');
        },
        onBreak: (event, world) => {
            if (slotsOf(event.brokenBlock.identifier) > 0) spillContainer(world, event.brokenBlock);
            dropSelf(world, event.brokenBlock);
        }
    }
);
