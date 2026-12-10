/**
 * Everything that grows: crops, saplings, leaves, flowers, the segmented
 * plants, the climbing blocks, the dripleaves and the eggs.
 */
import { BLOCK_FACES } from '@jsprismarine/blocks';
import type { BlockFace, BlockNeighborChangedEvent, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';
import { readsSince } from '@jsprismarine/packs/javaDataTarget';

import { defineFamily } from '../family';
import { CARDINAL_DIRECTIONS, centerOf, faceOfFacingDirection, HORIZONTAL_FACES, offset, opposite } from '../geometry';
import type { HorizontalFace } from '../geometry';
import { AIR, isWater, isWaterOrWaterPlant } from '../identifiers';
import type { GrowingPlantHead } from '../rules/growth';
import {
    advanceCounter,
    becomeHeadWhenCut,
    cropGrowthChance,
    growPlantHead,
    FARMLAND_NAMES,
    SUPPORTS_CROPS_TAG,
    hasNearbyLog,
    MAX_CROP_GROWTH,
    SOIL_NAMES
} from '../rules/growth';
import { boneMealGrowth, setJavaState } from '../rules/boneMeal';
import { clearLowerHalfQuietly } from '../rules/doublePlant';
import { fallOneStep, scheduleFall } from '../rules/gravity';
import { cutsCleanly } from '../rules/heldItem';
import {
    breakBlock,
    hasSupportedAttachment,
    isAttachedToward,
    isFaceSturdyAt,
    isSolidSupport,
    MULTI_FACE_STATE,
    popBlock,
    popUnsupportedMultiface,
    popWithoutAttachment,
    popWithoutGround,
    popWithoutSupport
} from '../rules/support';
import { bareName, hasState, setStates, sibling, stateBoolean, stateNumber, stateString } from '../state';
import type { WorldActions } from '../world';
import { dropSelf, selfDrop } from './shared';

/** The counter state each growing block uses, by bare name. */
const GROWTH_STATES: Readonly<Record<string, { readonly state: string; readonly max: number }>> = {
    cocoa: { state: 'age', max: 2 },
    nether_wart: { state: 'age', max: 3 },
    reeds: { state: 'age', max: 15 },
    cactus: { state: 'age', max: 15 },
    kelp: { state: 'kelp_age', max: 25 },
    cave_vines: { state: 'growing_plant_age', max: 25 },
    twisting_vines: { state: 'twisting_vines_age', max: 25 },
    weeping_vines: { state: 'weeping_vines_age', max: 25 },
    chorus_flower: { state: 'age', max: 5 },
    bamboo: { state: 'age_bit', max: 1 }
};

/** Bedrock's cave-vine identifiers, which share Java's hanging vine support rule. */
const CAVE_VINE_NAMES: ReadonlySet<string> = new Set([
    'cave_vines',
    'cave_vines_body_with_berries',
    'cave_vines_head_with_berries'
]);

/**
 * Cave vines as Java's `CaveVinesBlock` grows them: down into air at 0.1 a random tick, the new
 * head bearing berries at 0.11. Java's head and body are two blocks; Bedrock names a vine by its
 * berries instead, so the old head keeps its berries and becomes the body variant of them.
 */
const CAVE_VINE_HEAD: GrowingPlantHead = {
    direction: 'down',
    ageState: 'growing_plant_age',
    chance: 0.1,
    isPart: (name) => CAVE_VINE_NAMES.has(name),
    canGrowInto: (name) => name === 'air',
    grownHead: (world, head, age) => ({
        identifier: sibling(head.identifier, world.random() < 0.11 ? 'cave_vines_head_with_berries' : 'cave_vines'),
        states: { ...head.states, growing_plant_age: age }
    }),
    bodyOf: (head) =>
        bareName(head.identifier) === 'cave_vines_head_with_berries'
            ? sibling(head.identifier, 'cave_vines_body_with_berries')
            : undefined,
    headOf: (body) =>
        bareName(body.identifier) === 'cave_vines_body_with_berries'
            ? sibling(body.identifier, 'cave_vines_head_with_berries')
            : undefined
};

/** Kelp as Java's `KelpBlock` grows it: up into water at 0.14 a random tick. */
const KELP_HEAD: GrowingPlantHead = {
    direction: 'up',
    ageState: 'kelp_age',
    chance: 0.14,
    isPart: (name) => name === 'kelp',
    canGrowInto: (name) => name === 'water' || name === 'flowing_water',
    holdsWater: true,
    grownHead: (_world, head, age) => ({ identifier: head.identifier, states: { ...head.states, kelp_age: age } })
};

/**
 * Twisting vines as Java's `TwistingVinesBlock` grows them: up into air at 0.1 a random tick,
 * `NetherVines.isValidGrowthState` being air. Bedrock keeps head and body under one identifier.
 */
const TWISTING_VINES_HEAD: GrowingPlantHead = {
    direction: 'up',
    ageState: 'twisting_vines_age',
    chance: 0.1,
    isPart: (name) => name === 'twisting_vines',
    canGrowInto: (name) => name === 'air',
    grownHead: (_world, head, age) => ({
        identifier: head.identifier,
        states: { ...head.states, twisting_vines_age: age }
    })
};

/** Weeping vines as Java's `WeepingVinesBlock` grows them: down into air at 0.1 a random tick. */
const WEEPING_VINES_HEAD: GrowingPlantHead = {
    direction: 'down',
    ageState: 'weeping_vines_age',
    chance: 0.1,
    isPart: (name) => name === 'weeping_vines',
    canGrowInto: (name) => name === 'air',
    grownHead: (_world, head, age) => ({
        identifier: head.identifier,
        states: { ...head.states, weeping_vines_age: age }
    })
};

/** The nether vines, by bare name: how each grows, and the face it hangs from. */
const NETHER_VINES: Readonly<Record<string, { readonly head: GrowingPlantHead; readonly support: BlockFace }>> = {
    twisting_vines: { head: TWISTING_VINES_HEAD, support: 'down' },
    weeping_vines: { head: WEEPING_VINES_HEAD, support: 'up' }
};

/** Kelp and the vines that grow a block at a time, by bare name. */
const GROWING_PLANTS: Readonly<Record<string, GrowingPlantHead>> = {
    kelp: KELP_HEAD,
    twisting_vines: TWISTING_VINES_HEAD,
    weeping_vines: WEEPING_VINES_HEAD,
    ...Object.fromEntries([...CAVE_VINE_NAMES].map((name) => [name, CAVE_VINE_HEAD]))
};

/**
 * Whether kelp or a vine can stay: more of the same plant on the side it grows from, or a sturdy
 * face there, which kelp does not take from magma.
 *
 * @javaSource GrowingPlantBlock.canSurvive
 * @javaSource KelpBlock.canAttachTo
 */
const growingPlantSurvives = (world: WorldActions, plant: HookBlock, head: GrowingPlantHead): boolean => {
    const from = opposite(head.direction);
    const attached = world.getBlock(offset(plant.position, from));
    if (attached === undefined) return false;
    const name = bareName(attached.identifier);
    if (head.isPart(name)) return true;
    if (head === KELP_HEAD && name === 'magma') return false;
    return isAttachedToward(world, plant.position, from, 'full');
};

/**
 * Kelp or a vine whose support changed checks it a tick later, so a severed plant falls a block
 * a tick rather than all at once. A body whose plant beyond it is cut off becomes the head.
 *
 * @returns Whether the block is kelp or a vine, which no other rule handles.
 * @javaSource GrowingPlantHeadBlock.updateShape
 * @javaSee GrowingPlantBodyBlock.updateShape
 */
const checkGrowingPlantLater = (world: WorldActions, event: BlockNeighborChangedEvent): boolean => {
    const plant = event.block;
    const head = GROWING_PLANTS[bareName(plant.identifier)];
    if (head === undefined) return false;
    if (event.face === opposite(head.direction) && !growingPlantSurvives(world, plant, head)) {
        world.scheduleTick(plant.position, 1);
    }
    becomeHeadWhenCut(world, plant, head, event);
    return true;
};

/**
 * Kelp or a vine still without support on its tick breaks.
 *
 * @returns Whether the block is kelp or a vine.
 * @javaSource GrowingPlantBlock.tick
 */
const popUnsupportedGrowingPlant = (world: WorldActions, plant: HookBlock): boolean => {
    const head = GROWING_PLANTS[bareName(plant.identifier)];
    if (head === undefined) return false;
    if (!growingPlantSurvives(world, plant, head)) popBlock(world, plant);
    return true;
};

/** The side directions Bedrock packs into `vine_direction_bits`. */
const VINE_FACE_BITS = [
    { face: 'south', bit: 1 },
    { face: 'west', bit: 2 },
    { face: 'north', bit: 4 },
    { face: 'east', bit: 8 }
] as const satisfies readonly { readonly face: HorizontalFace; readonly bit: number }[];

const DRY_VEGETATION_FALLBACK_NAMES: ReadonlySet<string> = new Set([...SOIL_NAMES, 'sand', 'red_sand', 'terracotta']);
const CACTUS_SUPPORT_FALLBACK_NAMES: ReadonlySet<string> = new Set(['cactus', 'sand', 'red_sand']);
const SUGAR_CANE_SUPPORT_FALLBACK_NAMES: ReadonlySet<string> = new Set([...SOIL_NAMES, 'sand', 'red_sand']);
const WITHER_ROSE_SUPPORT_FALLBACK_NAMES: ReadonlySet<string> = new Set([...SOIL_NAMES, 'netherrack', 'soul_sand']);

/** Plant-specific Java support tags that differ from ordinary vegetation. */
const PLANT_SUPPORT_TAGS: Readonly<Record<string, string>> = {
    deadbush: 'minecraft:supports_dry_vegetation',
    dead_bush: 'minecraft:supports_dry_vegetation',
    cactus: 'minecraft:supports_cactus',
    reeds: 'minecraft:supports_sugar_cane',
    sugar_cane: 'minecraft:supports_sugar_cane',
    lily_pad: 'minecraft:supports_lily_pad',
    azalea: 'minecraft:supports_azalea',
    flowering_azalea: 'minecraft:supports_azalea',
    mangrove_propagule: 'minecraft:supports_mangrove_propagule',
    wither_rose: 'minecraft:supports_wither_rose'
};

/** The crops a ravager breaks by walking through them, Java's `CropBlock`s and the pitcher crop. */
const RAVAGER_TRAMPLED: ReadonlySet<string> = new Set([
    'wheat',
    'carrots',
    'potatoes',
    'beetroot',
    'torchflower_crop',
    'pitcher_crop'
]);

/** Java's `CropBlock`s, which need light to stay as well as farmland. */
const LIGHT_NEEDING_CROPS: ReadonlySet<string> = new Set([
    'wheat',
    'carrots',
    'potatoes',
    'beetroot',
    'torchflower_crop'
]);

/**
 * The light a crop needs to stay, Java's `CropBlock.hasSufficientLight`: a raw brightness of 8.
 *
 * @javaSource CropBlock.hasSufficientLight
 * @javaSource CropBlock.canSurvive
 */
const CROP_MIN_LIGHT = 8;

/** The two small mushrooms, which Java's `MushroomBlock` holds up by light rather than by soil. */
const MUSHROOM_NAMES: ReadonlySet<string> = new Set(['brown_mushroom', 'red_mushroom']);

/** The ground that holds a mushroom up in any light. */
const MUSHROOM_LIGHT_OVERRIDE_TAG = 'minecraft:overrides_mushroom_light_requirement';

/** The tag's four members, for a host that answers no tags. */
const MUSHROOM_LIGHT_OVERRIDE_FALLBACK_NAMES: ReadonlySet<string> = new Set([
    'mycelium',
    'podzol',
    'crimson_nylium',
    'warped_nylium'
]);

/**
 * The light a mushroom stands in from which only {@link MUSHROOM_LIGHT_OVERRIDE_TAG} ground holds
 * it up. Java's `MushroomBlock.canSurvive` compares `getRawBrightness` against 13.
 *
 * @javaSource MushroomBlock.canSurvive
 */
const MUSHROOM_MAX_LIGHT = 12;

/** The top of `minecraft:light_dampening`'s range: a block that lets no light through. */
const OPAQUE_LIGHT_DAMPENING = 15;

/**
 * 26.4 holds a small mushroom up by the block under it alone, in any light: Java's
 * `MushroomBlock.canSurvive` became `canSupportCenter(level, pos.below(), UP)`, where 26.3 asked
 * for the override tag or for dark and solid ground. First measured in 26.4 Pre-Release 1, data
 * version 5131.
 */
export const SINCE_MUSHROOM_CENTER_SUPPORT = 5131;

/**
 * Java's `MushroomBlock.canSurvive`. In 26.3, mycelium, podzol and nylium hold a mushroom up in
 * any light, and any other block whose faces render solid holds one up in the dark. From
 * {@link SINCE_MUSHROOM_CENTER_SUPPORT} on, any block whose top face can hold up the center of
 * another holds one up, in any light.
 *
 * Solid render reads as a full cube that lets no light through, since this world reports
 * collision shapes and light dampening but not occlusion shapes.
 *
 * @javaSource MushroomBlock.canSurvive
 */
const mushroomHasSupport = (world: WorldActions, block: HookBlock, below: HookBlock): boolean => {
    if (readsSince(world.javaDataVersion?.(), SINCE_MUSHROOM_CENTER_SUPPORT)) {
        return isFaceSturdyAt(world, below.position, 'up', 'center');
    }
    const overrides =
        world.hasBlockTag?.(below, MUSHROOM_LIGHT_OVERRIDE_TAG) ??
        MUSHROOM_LIGHT_OVERRIDE_FALLBACK_NAMES.has(bareName(below.identifier));
    if (overrides) return true;
    if (world.lightLevel(block.position) > MUSHROOM_MAX_LIGHT) return false;

    const fullCube = world.isFullCube?.(below) ?? isSolidSupport(world, below.position);
    return fullCube && (world.lightDampeningOf?.(below) ?? OPAQUE_LIGHT_DAMPENING) >= OPAQUE_LIGHT_DAMPENING;
};

/** Whether a block is a valid substrate for the plant at `block`. */
const hasPlantSupport = (world: WorldActions, block: HookBlock): boolean => {
    const below = world.getBlock(offset(block.position, 'down'));
    if (below === undefined) return false;

    const name = bareName(block.identifier);
    if (MUSHROOM_NAMES.has(name)) return mushroomHasSupport(world, block, below);
    // Java's `CactusFlowerBlock.mayPlaceOn`: a block in its override tag, or one whose top
    // holds its center.
    if (name === 'cactus_flower') {
        return (
            world.hasBlockTag?.(below, 'minecraft:support_override_cactus_flower') === true ||
            isFaceSturdyAt(world, below.position, 'up', 'center')
        );
    }
    // Java's WaterlilyBlock and FrogspawnBlock sit on water; a lily pad takes ice as well.
    if (name === 'waterlily' || name === 'frog_spawn') {
        return isWater(below.identifier) || (name === 'waterlily' && bareName(below.identifier).endsWith('ice'));
    }
    const tag = PLANT_SUPPORT_TAGS[name] ?? 'minecraft:supports_vegetation';
    const tagged = world.hasBlockTag?.(below, tag);
    if (tagged !== undefined) return tagged;

    const groundName = bareName(below.identifier);
    switch (tag) {
        case 'minecraft:supports_dry_vegetation':
            return (
                DRY_VEGETATION_FALLBACK_NAMES.has(groundName) ||
                (groundName.endsWith('_terracotta') && !groundName.endsWith('_glazed_terracotta'))
            );
        case 'minecraft:supports_cactus':
            return CACTUS_SUPPORT_FALLBACK_NAMES.has(groundName);
        case 'minecraft:supports_sugar_cane':
            return SUGAR_CANE_SUPPORT_FALLBACK_NAMES.has(groundName);
        case 'minecraft:supports_lily_pad':
            return isWater(below.identifier);
        case 'minecraft:supports_wither_rose':
            return WITHER_ROSE_SUPPORT_FALLBACK_NAMES.has(groundName);
        default:
            return SOIL_NAMES.has(groundName);
    }
};

const growthOf = (identifier: string): { readonly state: string; readonly max: number } =>
    GROWTH_STATES[bareName(identifier)] ?? { state: 'growth', max: MAX_CROP_GROWTH };

/** How many blocks a stalk of sugar cane, cactus or bamboo grows to. */
export const MAX_STALK_HEIGHT: Readonly<Record<string, number>> = { reeds: 3, cactus: 3, bamboo: 16 };

/** Grows a stalk upward by one when its counter wraps, which is how reeds and cactus work. */
const growStalk = (world: WorldActions, block: HookBlock, maxHeight: number, growthState: string): boolean => {
    let height = 1;
    while (height < maxHeight) {
        const below = world.getBlock(offset(block.position, 'down', height));
        if (below === undefined || below.identifier !== block.identifier) break;
        height += 1;
    }
    if (height >= maxHeight) return false;

    const above = offset(block.position, 'up');
    const target = world.getBlock(above);
    if (target === undefined || target.identifier !== AIR) return false;

    world.setBlock(above, block.identifier, { ...block.states, [growthState]: 0 });
    world.notifyNeighbors(above);
    return true;
};

/** Crops, including the two-block pitcher crop and the berry bushes. */
export const cropFamily = defineFamily(
    'jsprismarine:crop',
    'Advances growth on a random tick at a chance the farmland moisture sets, grows cave vines a block at a time, pops off anything but farmland, and harvests the berry blocks on interact.',
    {
        onRandomTick: (event, world) => {
            const growth = growthOf(event.block.identifier);
            const name = bareName(event.block.identifier);

            if (name === 'nether_wart') {
                advanceCounter(world, event.block, growth.state, growth.max, 1 / 10);
                return;
            }
            if (CAVE_VINE_NAMES.has(name)) {
                growPlantHead(world, event.block, CAVE_VINE_HEAD);
                return;
            }
            if (name === 'cocoa' || name === 'sweet_berry_bush') {
                advanceCounter(world, event.block, growth.state, growth.max, 1 / 5);
                return;
            }

            const chance = cropGrowthChance(world, event.block);
            if (chance === 0) return;
            advanceCounter(world, event.block, growth.state, growth.max, chance);
        },
        onBoneMeal: (event, world) => boneMealGrowth(world, event.block),
        /**
         * A ravager walking through crops breaks them while mobs may change blocks.
         *
         * @javaSource CropBlock.entityInside
         * @javaSource PitcherCropBlock.entityInside
         */
        onStepOn: (event, world) => {
            if (!RAVAGER_TRAMPLED.has(bareName(event.block.identifier))) return;
            if (bareName(event.entity.identifier) !== 'ravager' || world.mobGriefing?.() === false) return;
            breakBlock(world, event.block);
        },
        onTick: (event, world) => {
            popUnsupportedGrowingPlant(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            const name = bareName(event.block.identifier);
            if (checkGrowingPlantLater(world, event)) return;
            if (name === 'sweet_berry_bush') {
                if (event.face === 'down' && !hasPlantSupport(world, event.block)) popBlock(world, event.block);
                return;
            }
            if (name === 'cocoa') {
                // Java's CocoaBlock.canSurvive needs `#minecraft:supports_cocoa` (jungle logs) on
                // the side it faces, which Bedrock's `direction` names in cardinal order.
                const attached = CARDINAL_DIRECTIONS[stateNumber(event.block, 'direction')] ?? 'south';
                if (event.face !== attached) return;
                const log = world.getBlock(offset(event.block.position, attached));
                const supported =
                    log !== undefined &&
                    (world.hasBlockTag?.(log, 'minecraft:supports_cocoa') ??
                        /jungle_(log|wood)$/.test(bareName(log.identifier)));
                if (!supported) popBlock(world, event.block);
                return;
            }
            if (name === 'nether_wart') return;
            // A crop in the dark breaks whichever neighbor changed, as Java's CropBlock needs
            // light as well as farmland.
            if (LIGHT_NEEDING_CROPS.has(name) && world.lightLevel(event.block.position) < CROP_MIN_LIGHT) {
                popBlock(world, event.block);
                return;
            }
            if (event.face !== 'down') return;
            if (stateBoolean(event.block, 'upper_block_bit')) return;
            popWithoutGround(world, event.block, FARMLAND_NAMES, SUPPORTS_CROPS_TAG);
        },
        onPlayerInteract: (event, world) => {
            const name = bareName(event.block.identifier);
            if (
                name !== 'sweet_berry_bush' &&
                name !== 'cave_vines_head_with_berries' &&
                name !== 'cave_vines_body_with_berries'
            ) {
                return undefined;
            }
            if (name !== 'sweet_berry_bush') {
                // Java's `CaveVines.use`: one glow berry, and the vine keeps growing without them.
                world.dropItem(event.block.position, { identifier: 'minecraft:glow_berries', count: 1 });
                const java = bedrockBlockStateToJava(event.block.identifier, event.block.states);
                if (java.kind === 'mapped') {
                    setJavaState(world, event.block, java.java.name, { ...java.java.properties, berries: 'false' });
                }
                return true;
            }
            const growth = stateNumber(event.block, 'growth');
            if (growth < 2) return undefined;
            // Java's `SweetBerryBushBlock.useWithoutItem`: one or two berries, and one more when ripe.
            const count = 1 + Math.floor(world.random() * 2) + (growth >= 3 ? 1 : 0);
            world.dropItem(event.block.position, { identifier: 'minecraft:sweet_berries', count });
            setStates(world, event.block, { growth: 1 });
            return true;
        },
        onBreak: (event, world) => {
            clearLowerHalfQuietly(world, event);
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** How tall a grown tree's trunk is, and how wide its canopy reaches. */
export const TREE_TRUNK_HEIGHT = 5;

/**
 * Grows the tree a sapling becomes.
 *
 * The shape is a trunk with a two-layer canopy, which is the oak outline.
 * The real species features live in the feature runtime; this is enough for
 * the sapling's own rule to be observable and tested, and it is the one
 * deliberately provisional piece of this package.
 *
 * A trunk with anything but air in its way does not grow, as Java's tree feature does not place a
 * tree whose trunk is blocked; the sapling and the block above it stay as they were.
 *
 * @returns Whether the tree grew.
 */
export const growTree = (world: WorldActions, block: HookBlock, species: string): boolean => {
    for (let height = 1; height < TREE_TRUNK_HEIGHT; height += 1) {
        if (world.getBlock(offset(block.position, 'up', height))?.identifier !== AIR) return false;
    }

    const log = sibling(block.identifier, `${species}_log`);
    const leaves = sibling(block.identifier, `${species}_leaves`);

    for (let height = 0; height < TREE_TRUNK_HEIGHT; height += 1) {
        world.setBlock(offset(block.position, 'up', height), log, { pillar_axis: 'y' });
    }
    for (let layer = TREE_TRUNK_HEIGHT - 2; layer <= TREE_TRUNK_HEIGHT; layer += 1) {
        const reach = layer === TREE_TRUNK_HEIGHT ? 0 : 1;
        for (let x = -reach; x <= reach; x += 1) {
            for (let z = -reach; z <= reach; z += 1) {
                const position = {
                    x: block.position.x + x,
                    y: block.position.y + layer,
                    z: block.position.z + z
                };
                const existing = world.getBlock(position);
                if (existing !== undefined && existing.identifier !== AIR) continue;
                world.setBlock(position, leaves, { persistent_bit: false, update_bit: false });
            }
        }
    }
    world.notifyNeighbors(block.position);
    return true;
};

/**
 * The last stage of a hanging mangrove propagule, Java's `MangrovePropaguleBlock.MAX_AGE`.
 *
 * @javaSource MangrovePropaguleBlock.MAX_AGE
 */
const MAX_PROPAGULE_STAGE = 4;

/** `SaplingBlock.isBonemealSuccess`: the chance bone meal advances a sapling. */
export const SAPLING_BONE_MEAL_CHANCE = 0.45;

/**
 * Java's `SaplingBlock.advanceTree`: a young sapling takes its second stage, and one at that
 * stage grows into its tree. Bedrock's mangrove propagule has no second stage, so it grows at once.
 *
 * @javaSource SaplingBlock.advanceTree
 */
const advanceSapling = (world: WorldActions, block: HookBlock): void => {
    if (hasState(block, 'propagule_stage')) {
        growTree(world, block, 'mangrove');
        return;
    }
    if (!stateBoolean(block, 'age_bit')) {
        setStates(world, block, { age_bit: true });
        return;
    }
    growTree(world, block, bareName(block.identifier).replace(/_sapling$/, ''));
};

/** Whether a sapling is Java's bamboo sapling, which grows a bamboo shoot rather than a tree. */
const isBambooSapling = (block: HookBlock): boolean => bareName(block.identifier) === 'bamboo_sapling';

/** Whether the block above a bamboo sapling is air, which it needs to grow. */
const hasAirAbove = (world: WorldActions, block: HookBlock): boolean =>
    (world.getBlock(offset(block.position, 'up'))?.identifier ?? AIR) === AIR;

/**
 * Java's `BambooSaplingBlock.growBamboo`: a bamboo with small leaves above the sapling. Java's
 * `BambooSaplingBlock.updateShape` then turns the sapling into plain bamboo once bamboo is above
 * it, which this does in the same step since the sapling has no shape update here.
 *
 * @javaSource BambooSaplingBlock.growBamboo
 */
const growBamboo = (world: WorldActions, block: HookBlock): void => {
    const shoot = javaBlockStateToBedrock('minecraft:bamboo', { age: '0', leaves: 'small', stage: '0' });
    const stalk = javaBlockStateToBedrock('minecraft:bamboo');
    if (shoot.kind !== 'mapped' || stalk.kind !== 'mapped') return;
    world.setBlock(offset(block.position, 'up'), shoot.bedrock.name, shoot.bedrock.states);
    world.setBlock(block.position, stalk.bedrock.name, stalk.bedrock.states);
};

/** Saplings, the bamboo sapling and the mangrove propagule. */
export const saplingFamily = defineFamily(
    'jsprismarine:sapling',
    'Advances age_bit on one random tick in seven and grows a tree on the next, as bone meal does on 45% of uses; ages a hanging mangrove propagule and grows a planted one into a mangrove; grows bamboo out of a bamboo sapling. The tree shape is provisional until the feature runtime owns it.',
    {
        onRandomTick: (event, world) => {
            if (isBambooSapling(event.block)) {
                // Java's `BambooSaplingBlock.randomTick`: one in three, into air lit 9 or more.
                if (world.random() * 3 >= 1 || !hasAirAbove(world, event.block)) return;
                if (world.lightLevel(offset(event.block.position, 'up')) >= 9) growBamboo(world, event.block);
                return;
            }
            const propagule = hasState(event.block, 'propagule_stage');
            // Java's `MangrovePropaguleBlock.randomTick`: a hanging propagule ages every random
            // tick whatever the light, and only a planted one grows into a tree.
            if (propagule && stateBoolean(event.block, 'hanging')) {
                advanceCounter(world, event.block, 'propagule_stage', MAX_PROPAGULE_STAGE, 1);
                return;
            }
            // Java's `SaplingBlock.randomTick` rolls one in seven at either stage.
            if (world.lightLevel(offset(event.block.position, 'up')) < 9 || world.random() >= 1 / 7) return;
            advanceSapling(world, event.block);
        },
        onBoneMeal: (event, world) => {
            // `BambooSaplingBlock.isValidBonemealTarget`: air above, and then it always grows.
            if (isBambooSapling(event.block)) {
                if (!hasAirAbove(world, event.block)) return undefined;
                growBamboo(world, event.block);
                return true;
            }
            // Java's `MangrovePropaguleBlock.performBonemeal` ages a hanging propagule until it
            // is grown, and a grown one is no target.
            if (hasState(event.block, 'propagule_stage') && stateBoolean(event.block, 'hanging')) {
                const stage = stateNumber(event.block, 'propagule_stage');
                if (stage >= MAX_PROPAGULE_STAGE) return undefined;
                setStates(world, event.block, { propagule_stage: stage + 1 });
                return true;
            }
            // `SaplingBlock.isBonemealSuccess`: every sapling is a target, and it grows on a 45
            // percent roll, which spends the bone meal either way.
            if (world.random() < SAPLING_BONE_MEAL_CHANCE) advanceSapling(world, event.block);
            return true;
        },
        onNeighborChanged: (event, world) => {
            if (event.face === 'down' && !hasPlantSupport(world, event.block)) popBlock(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * Leaves, which decay when no log is within six blocks and come away to shears.
 *
 * No `onNeighborChanged`, deliberately. Java recomputes a leaf's `distance` state when a
 * neighbor changes, and Bedrock's `update_bit` is the engine's own marker for the same
 * check. This server has neither: {@link hasNearbyLog} walks the canopy from scratch on
 * every random tick, so nothing reads a scheduling flag back. Writing one cost two block
 * writes per leaf per tick forever - the clearing write notified the six neighbors, each
 * un-flagged leaf flagged itself again, and the canopy never settled - and every write
 * carried a block-change packet, a light update, seven scheduled physics positions and six
 * more neighbor notifications. Leaving the hook off also keeps leaves out of the neighbor
 * walk entirely, because the adapter skips a block whose families declare no reaction.
 */
export const leavesFamily = defineFamily(
    'jsprismarine:leaves',
    'Decays on a random tick when no log is within six blocks through other leaves, unless persistent_bit is set, drops a sapling by chance, and drops itself to shears or silk touch.',
    {
        /**
         * Leaves out of reach of a log decay, and what they drop is their loot table's: a sapling
         * or a propagule by chance, sticks, and an oak's apple.
         *
         * @javaSource LeavesBlock.randomTick
         */
        onRandomTick: (event, world) => {
            if (stateBoolean(event.block, 'persistent_bit')) return;
            if (hasNearbyLog(world, event.block)) return;
            popBlock(world, event.block);
        },
        onBreak: (event, world) => {
            // Leaves come away whole to shears or silk touch; anything else
            // shreds them and the random sapling is the loot table's job.
            if (cutsCleanly(event.itemStack)) {
                world.dropItem(event.brokenBlock.position, selfDrop(event.brokenBlock));
                return;
            }
            world.spawnParticle(event.brokenBlock.position, 'minecraft:leaf_particle');
        }
    }
);

/** The ticks frogspawn waits to hatch after it is placed, Java's `FrogspawnBlock` hatch delay. */
const FROGSPAWN_HATCH_TICKS = { min: 3600, max: 12_000 } as const;

/**
 * Where across its block a tadpole swims out of frogspawn, kept off the block's edges.
 *
 * @javaSource FrogspawnBlock.getRandomTadpolePositionOffset
 */
const tadpoleOffset = (world: WorldActions): number => Math.min(0.8, Math.max(0.2, world.random()));

/**
 * Hatches frogspawn on its scheduled tick: it goes, and two to five tadpoles swim out into the
 * water under it. Frogspawn nothing holds up any more just goes.
 *
 * @javaSource FrogspawnBlock.tick
 * @javaSource FrogspawnBlock.spawnTadpoles
 */
const hatchFrogspawn = (world: WorldActions, block: HookBlock): void => {
    const supported = hasPlantSupport(world, block);
    breakBlock(world, block);
    if (!supported) return;
    world.playSound(block.position, 'block.frogspawn.hatch');
    const tadpoles = 2 + Math.floor(world.random() * 4);
    for (let tadpole = 0; tadpole < tadpoles; tadpole += 1) {
        const x = block.position.x + tadpoleOffset(world);
        const z = block.position.z + tadpoleOffset(world);
        world.spawnEntity({ x, y: block.position.y - 0.5, z }, 'minecraft:tadpole');
    }
};

/** The one-block plants that need ground under them. */
export const floraFamily = defineFamily(
    'jsprismarine:flora',
    'Pops without soil below, keeps the two halves of a tall plant together, hatches frogspawn on its scheduled tick, and marks an entity that walks into a wither rose. The effect itself is the entity runtime.',
    {
        /** @javaSource FrogspawnBlock.onPlace */
        onPlace: (event, world) => {
            if (bareName(event.block.identifier) !== 'frog_spawn') return;
            const { min, max } = FROGSPAWN_HATCH_TICKS;
            world.scheduleTick(event.block.position, min + Math.floor(world.random() * (max - min)));
        },
        onTick: (event, world) => {
            if (bareName(event.block.identifier) === 'frog_spawn') hatchFrogspawn(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            if (bareName(event.block.identifier) === 'shelf_mushroom') {
                // Java's ShelfMushroomBlock hangs on the wall behind the way it faces, which needs a
                // sturdy face toward it; nothing else it touches matters.
                const facing = HORIZONTAL_FACES.find(
                    (face) => face === stateString(event.block, 'minecraft:cardinal_direction', 'north')
                );
                if (facing !== undefined && event.face === opposite(facing)) {
                    popWithoutAttachment(world, event.block, opposite(facing), 'full');
                }
                return;
            }
            if (stateBoolean(event.block, 'upper_block_bit')) {
                if (event.face !== 'down') return;
                const lower = world.getBlock(offset(event.block.position, 'down'));
                if (lower === undefined || lower.identifier !== event.block.identifier) popBlock(world, event.block);
                return;
            }
            if (hasState(event.block, 'upper_block_bit')) {
                if (event.face !== 'up') {
                    if (event.face === 'down' && !hasPlantSupport(world, event.block)) popBlock(world, event.block);
                    return;
                }
                const upper = world.getBlock(offset(event.block.position, 'up'));
                if (upper === undefined || upper.identifier !== event.block.identifier) {
                    popBlock(world, event.block);
                    return;
                }
                return;
            }
            // A mushroom's hold rests on its light as much as the ground, so Java's
            // VegetationBlock.updateShape checks it whichever neighbor changed.
            const checks = event.face === 'down' || MUSHROOM_NAMES.has(bareName(event.block.identifier));
            if (checks && !hasPlantSupport(world, event.block)) popBlock(world, event.block);
        },
        onStepOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'wither_rose') return;
            world.spawnParticle(event.entity.position, 'minecraft:wither_boss_particle');
        },
        onBreak: (event, world) => {
            clearLowerHalfQuietly(world, event);
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** A coral wall fan's `coral_direction`, the way it faces: west, east, north and south. */
const CORAL_FACINGS: readonly HorizontalFace[] = ['west', 'east', 'north', 'south'];

/** The plants that grow only underwater, which a placement into the air refuses. */
const WATER_PLANTS: ReadonlySet<string> = new Set(['seagrass', 'kelp']);

/**
 * Whether a position holds water: the block there is water or a plant that only stands in
 * water, or Bedrock's liquid layer holds water there.
 */
const inWaterAt = (world: WorldActions, position: BlockPosition, there: HookBlock | undefined): boolean => {
    const liquid = world.getLiquid?.(position)?.identifier;
    return isWaterOrWaterPlant(there?.identifier ?? AIR) || (liquid !== undefined && isWater(liquid));
};

/**
 * Whether living coral has water to live on: water it stands in, or water on any of its six sides.
 *
 * @javaSource BaseCoralPlantTypeBlock.scanForWater
 * @javaSource CoralBlock.scanForWater
 */
const coralHasWater = (world: WorldActions, coral: HookBlock): boolean => {
    if (inWaterAt(world, coral.position, undefined)) return true;
    return BLOCK_FACES.some((face) => {
        const position = offset(coral.position, face);
        return inWaterAt(world, position, world.getBlock(position));
    });
};

/**
 * Gives living coral out of water the 60 to 99 ticks it has before it dies.
 *
 * @javaSource BaseCoralPlantTypeBlock.tryScheduleDieTick
 */
const scheduleCoralDeath = (world: WorldActions, coral: HookBlock): void => {
    if (bareName(coral.identifier).startsWith('dead_') || coralHasWater(world, coral)) return;
    world.scheduleTick(coral.position, 60 + Math.floor(world.random() * 40));
};

/** Whether a block holds a chorus plant from below, Java's `supports_chorus_plant`, end stone without tags. */
const supportsChorus = (world: WorldActions, block: HookBlock | undefined): boolean =>
    block !== undefined &&
    (world.hasBlockTag?.(block, 'minecraft:supports_chorus_plant') ?? bareName(block.identifier) === 'end_stone');

/**
 * Whether a chorus plant can stay: on more chorus or end stone, or beside a chorus plant that
 * stands on either, unless blocks above and below shut it in, which no side branch survives.
 *
 * @javaSource ChorusPlantBlock.canSurvive
 * @javaSource ChorusPlantBlock.tick
 */
const chorusSurvives = (world: WorldActions, plant: HookBlock): boolean => {
    const below = world.getBlock(offset(plant.position, 'down'));
    const above = world.getBlock(offset(plant.position, 'up'));
    const shutIn = (above?.identifier ?? AIR) !== AIR && (below?.identifier ?? AIR) !== AIR;
    for (const face of HORIZONTAL_FACES) {
        const side = offset(plant.position, face);
        if (world.getBlock(side)?.identifier !== plant.identifier) continue;
        if (shutIn) return false;
        const underSide = world.getBlock(offset(side, 'down'));
        if (underSide?.identifier === plant.identifier || supportsChorus(world, underSide)) return true;
    }
    return below?.identifier === plant.identifier || supportsChorus(world, below);
};

/**
 * A chorus plant that lost its hold breaks a tick later; one that holds connects toward the side
 * that changed when more chorus or a chorus flower is there, or end stone below it.
 *
 * @javaSource ChorusPlantBlock.updateShape
 */
const updateChorusPlant = (world: WorldActions, plant: HookBlock, face: BlockFace): void => {
    if (!chorusSurvives(world, plant)) {
        world.scheduleTick(plant.position, 1);
        return;
    }
    setStates(world, plant, { [`minecraft:connection_${face}`]: chorusConnects(world, plant, face) });
};

/**
 * Whether a chorus plant reaches toward one side: more chorus or a chorus flower there, or end
 * stone below it.
 *
 * @javaSource ChorusPlantBlock.getStateWithConnections
 */
const chorusConnects = (world: WorldActions, plant: HookBlock, face: BlockFace): boolean => {
    const neighbor = world.getBlock(offset(plant.position, face));
    const name = neighbor === undefined ? '' : bareName(neighbor.identifier);
    return name === 'chorus_plant' || name === 'chorus_flower' || (face === 'down' && supportsChorus(world, neighbor));
};

/** The stalks and the water plants: bamboo, kelp, chorus, coral and sea pickles. */
export const bambooFamily = defineFamily(
    'jsprismarine:bamboo',
    'Grows a stalk upward to its height limit, takes every block above with it when it breaks, kills coral that is not in water, places a sea pickle dead out of water, refuses bamboo in water and a chorus plant with nothing to hold it, and breaks a chorus flower a projectile hits.',
    {
        /**
         * A projectile that may break blocks breaks a chorus flower.
         *
         * @javaSource ChorusFlowerBlock.onProjectileHit
         */
        onProjectileHit: (event, world) => {
            if (bareName(event.block.identifier) !== 'chorus_flower') return;
            if (event.mayInteract && event.mayBreak) popBlock(world, event.block);
        },
        // Java's `SeagrassBlock` and `KelpBlock` go down only into water, as their
        // `getStateForPlacement` reads the fluid at the position.
        beforeOnPlayerPlace: (event, world) => {
            const name = bareName(event.block.identifier);
            const wet = inWaterAt(world, event.block.position, world.getBlock(event.block.position));
            if (WATER_PLANTS.has(name)) return wet ? undefined : true;
            // Java's `BambooStalkBlock.getStateForPlacement` gives no state where there is fluid.
            if (name === 'bamboo') return wet ? true : undefined;
            // A chorus plant's survival waits a tick on a neighbor change, so the survival check
            // run through the neighbor rules never sees it break: Java's `BlockItem.canPlace`
            // asks `ChorusPlantBlock.canSurvive` here instead.
            if (name === 'chorus_plant') return chorusSurvives(world, event.block) ? undefined : true;
            return undefined;
        },
        onPlace: (event, world) => {
            if (bareName(event.block.identifier) === 'chorus_plant') {
                // Java's `ChorusPlantBlock.getStateForPlacement` reaches toward every side that
                // connects.
                setStates(
                    world,
                    event.block,
                    Object.fromEntries(
                        BLOCK_FACES.map((face) => [
                            `minecraft:connection_${face}`,
                            chorusConnects(world, event.block, face)
                        ])
                    )
                );
                return;
            }
            if (bareName(event.block.identifier).includes('coral')) {
                scheduleCoralDeath(world, event.block);
                return;
            }
            // Java's sea pickle is alive only waterlogged, which Bedrock spells as `dead_bit`
            // off: one placed into water lives, and one placed in the air does not.
            if (bareName(event.block.identifier) !== 'sea_pickle') return;
            // A pickle stacked onto one keeps that one's water, as Java's `cycle` keeps
            // `waterlogged`.
            const previous = event.previous;
            const wet =
                previous?.identifier === event.block.identifier
                    ? !stateBoolean(previous, 'dead_bit')
                    : inWaterAt(world, event.block.position, previous);
            if (stateBoolean(event.block, 'dead_bit') === wet) setStates(world, event.block, { dead_bit: !wet });
        },
        onRandomTick: (event, world) => {
            const name = bareName(event.block.identifier);
            const growth = growthOf(event.block.identifier);
            const limit = MAX_STALK_HEIGHT[name];
            if (limit !== undefined) {
                if (world.random() >= 1 / 16) return;
                growStalk(world, event.block, limit, growth.state);
                return;
            }
            if (name === 'kelp') {
                growPlantHead(world, event.block, KELP_HEAD);
                return;
            }
            advanceCounter(world, event.block, growth.state, growth.max, 1 / 7);
        },
        onNeighborChanged: (event, world) => {
            if (checkGrowingPlantLater(world, event)) return;
            const name = bareName(event.block.identifier);
            if (name === 'chorus_plant') {
                updateChorusPlant(world, event.block, event.face);
                return;
            }
            if (name.includes('coral')) {
                // Java's coral plants and fans need a sturdy face below, and a wall fan the wall it
                // hangs on, which is behind the way it faces; dead or alive.
                if (!name.endsWith('coral_block')) {
                    const attached = name.endsWith('wall_fan')
                        ? opposite(CORAL_FACINGS[stateNumber(event.block, 'coral_direction')] ?? 'north')
                        : 'down';
                    if (event.face === attached && popWithoutAttachment(world, event.block, attached, 'full')) return;
                }
                scheduleCoralDeath(world, event.block);
                return;
            }
            // Tall seagrass is Bedrock's seagrass with a `sea_grass_type` of `double_bot` or
            // `double_top`. Each half needs the other on its far side, or it goes, as Java's
            // DoublePlantBlock.updateShape takes it.
            const half = name === 'seagrass' ? stateString(event.block, 'sea_grass_type', 'default') : 'default';
            if (half !== 'default') {
                const partnerFace = half === 'double_bot' ? 'up' : 'down';
                if (event.face === partnerFace) {
                    const partner = world.getBlock(offset(event.block.position, partnerFace));
                    const wanted = half === 'double_bot' ? 'double_top' : 'double_bot';
                    if (
                        partner?.identifier !== event.block.identifier ||
                        stateString(partner, 'sea_grass_type', 'default') !== wanted
                    ) {
                        popBlock(world, event.block);
                    }
                    return;
                }
                if (half === 'double_top') return;
            }
            if (event.face !== 'down') return;
            const below = world.getBlock(offset(event.block.position, 'down'));
            // Java's `SeaPickleBlock.mayPlaceOn` and `SeagrassBlock.mayPlaceOn`: any block whose
            // top face holds them, stone as much as sand, not only soil.
            if (name === 'sea_pickle' || name === 'seagrass') {
                const held =
                    below !== undefined && (world.hasSturdyTopFace?.(below) ?? isSolidSupport(world, below.position));
                if (!held) popBlock(world, event.block);
                return;
            }
            if (below !== undefined && below.identifier === event.block.identifier) return;
            if (name === 'bamboo') {
                const supported =
                    below !== undefined &&
                    (world.hasBlockTag?.(below, 'minecraft:supports_bamboo') ??
                        SOIL_NAMES.has(bareName(below.identifier)));
                if (!supported) popBlock(world, event.block);
                return;
            }
            popWithoutGround(world, event.block, SOIL_NAMES);
        },
        /**
         * Coral still out of water when its tick comes dies; coral that found water lives on.
         *
         * @javaSource CoralBlock.tick
         */
        onTick: (event, world) => {
            if (popUnsupportedGrowingPlant(world, event.block)) return;
            const name = bareName(event.block.identifier);
            // A chorus plant still without its hold on the tick its update gave it breaks.
            if (name === 'chorus_plant') {
                if (!chorusSurvives(world, event.block)) popBlock(world, event.block);
                return;
            }
            if (!name.includes('coral') || name.startsWith('dead_') || coralHasWater(world, event.block)) return;
            world.setBlock(event.block.position, sibling(event.block.identifier, `dead_${name}`), event.block.states);
        },
        onBreak: (event, world) => {
            clearLowerHalfQuietly(world, event);
            // Only the stalks take the run above them along at once; kelp, chorus and tall
            // seagrass each answer their own neighbor change.
            if (MAX_STALK_HEIGHT[bareName(event.brokenBlock.identifier)] === undefined) {
                world.dropItem(event.brokenBlock.position, { identifier: event.brokenBlock.identifier, count: 1 });
                return;
            }
            let height = 1;
            for (;;) {
                const above = world.getBlock(offset(event.brokenBlock.position, 'up', height));
                if (above === undefined || above.identifier !== event.brokenBlock.identifier) break;
                breakBlock(world, above, [{ identifier: above.identifier, count: 1 }]);
                height += 1;
            }
            world.dropItem(event.brokenBlock.position, { identifier: event.brokenBlock.identifier, count: 1 });
        }
    }
);

/**
 * The blocks in {@link climbingFamily} that come away only to shears or silk
 * touch. The rest of the family, the ladders, chains and scaffolding, drops
 * to a bare hand.
 */
export const SHEARED_CLIMBERS: ReadonlySet<string> = new Set([
    'vine',
    'glow_lichen',
    'hanging_roots',
    'resin_clump',
    'leaf_litter',
    'wildflowers'
]);

/** Ladders, vines, chains, scaffolding and the lichens. */
export const climbingFamily = defineFamily(
    'jsprismarine:climbing',
    'Pops without the face it hangs on, gives scaffolding its stability distance from the supported block, grows twisting and weeping vines on a random tick, and holds a vine or a lichen back from anything but shears.',
    {
        onPlace: (event, world) => {
            if (!hasState(event.block, 'stability')) return;
            setStates(world, event.block, scaffoldingStates(world, event.block));
        },
        onNeighborChanged: (event, world) => {
            const name = bareName(event.block.identifier);
            if (hasState(event.block, 'stability')) {
                const states = scaffoldingStates(world, event.block);
                setStates(world, event.block, states);
                if (states['stability'] === 7) world.scheduleTick(event.block.position, 1);
                return;
            }
            if (name === 'vine') {
                const sideBit = VINE_FACE_BITS.find(({ face }) => face === event.face)?.bit;
                if (
                    event.face !== 'up' &&
                    (sideBit === undefined || (stateNumber(event.block, 'vine_direction_bits') & sideBit) === 0)
                ) {
                    return;
                }
                if (!hasSupportedAttachment(world, event.block, 'vine_direction_bits', VINE_FACE_BITS)) {
                    popWithoutSupport(world, event.block, 'up');
                }
                return;
            }
            if (checkGrowingPlantLater(world, event)) return;
            if (hasState(event.block, MULTI_FACE_STATE)) {
                popUnsupportedMultiface(world, event.block, event.face);
                return;
            }
            if (name === 'wildflowers') {
                if (event.face === 'down' && !hasPlantSupport(world, event.block)) popBlock(world, event.block);
                return;
            }
            if (name === 'leaf_litter') {
                if (event.face !== 'down') return;
                const below = world.getBlock(offset(event.block.position, 'down'));
                const supported =
                    below !== undefined && (world.hasSturdyTopFace?.(below) ?? isSolidSupport(world, below.position));
                if (!supported) popBlock(world, event.block);
                return;
            }
            if (hasState(event.block, 'facing_direction')) {
                const face = faceOfFacingDirection(stateNumber(event.block, 'facing_direction'));
                if (face !== undefined) {
                    // A ladder needs a sturdy face on the wall behind it, Java's `LadderBlock.canSurvive`.
                    const supportFace = opposite(face);
                    if (face !== 'up' && face !== 'down' && event.face === supportFace) {
                        popWithoutAttachment(world, event.block, supportFace, 'full');
                    }
                    return;
                }
            }
            if (name === 'chain') {
                const axis = event.block.states['pillar_axis'];
                const supportFaces: readonly BlockFace[] =
                    axis === 'x' ? ['west', 'east'] : axis === 'z' ? ['north', 'south'] : ['down', 'up'];
                if (!supportFaces.includes(event.face)) return;
                if (!supportFaces.some((face) => isSolidSupport(world, offset(event.block.position, face)))) {
                    popBlock(world, event.block);
                }
                return;
            }
            if (name === 'hanging_roots') {
                if (event.face === 'up') popWithoutSupport(world, event.block, 'up');
                return;
            }
            if (event.face === 'up') popWithoutSupport(world, event.block, 'up');
        },
        onTick: (event, world) => {
            if (popUnsupportedGrowingPlant(world, event.block)) return;
            if (!hasState(event.block, 'stability')) return;
            if (stateNumber(event.block, 'stability') >= 7) popBlock(world, event.block);
        },
        onRandomTick: (event, world) => {
            const netherVine = NETHER_VINES[bareName(event.block.identifier)];
            if (netherVine !== undefined) growPlantHead(world, event.block, netherVine.head);
        },
        onBreak: (event, world) => {
            const name = bareName(event.brokenBlock.identifier);
            if (SHEARED_CLIMBERS.has(name) && !cutsCleanly(event.itemStack)) return;
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * The stability distance scaffolding takes: the distance of scaffolding under it, 0 on a sturdy
 * top face, or one more than the nearest scaffolding beside it, at most 7.
 *
 * `stability_check` is always set, as every Java state maps to it. Java's `bottom` property is
 * written only where the palette has it: protocol 2259 added a `bottom` state, and earlier
 * protocols have none, their clients drawing the bottom of scaffolding themselves.
 *
 * @javaSource ScaffoldingBlock.getDistance
 * @javaSource ScaffoldingBlock.isBottom
 */
export const scaffoldingStates = (world: WorldActions, block: HookBlock): Record<string, number | boolean> => {
    const belowAt = offset(block.position, 'down');
    const below = world.getBlock(belowAt);
    const onScaffolding = below?.identifier === block.identifier;
    const withBottom = (stability: number): Record<string, number | boolean> =>
        hasState(block, 'bottom')
            ? { stability, stability_check: true, bottom: stability > 0 && !onScaffolding }
            : { stability, stability_check: true };
    let best = 7;
    if (onScaffolding) best = stateNumber(below, 'stability');
    else if (isFaceSturdyAt(world, belowAt, 'up')) return withBottom(0);

    for (const face of ['north', 'south', 'west', 'east'] as const) {
        const neighbor = world.getBlock(offset(block.position, face));
        if (neighbor === undefined || neighbor.identifier !== block.identifier) continue;
        best = Math.min(best, stateNumber(neighbor, 'stability') + 1);
        if (best === 1) break;
    }
    return withBottom(best);
};

/** The big and small dripleaf, which tilt under a standing entity. */
export const dripleafFamily = defineFamily(
    'jsprismarine:dripleaf',
    'Tilts a big dripleaf a stage per scheduled tick while an entity stands on it, or all the way when a projectile hits it, then drops it and resets.',
    {
        /**
         * A projectile tips a big dripleaf straight over, and it rights itself 100 ticks later.
         *
         * @javaSource BigDripleafBlock.onProjectileHit
         */
        onProjectileHit: (event, world) => {
            if (!hasState(event.block, 'big_dripleaf_tilt')) return;
            setStates(world, event.block, { big_dripleaf_tilt: 'full_tilt' });
            world.playSound(event.block.position, 'block.big_dripleaf.tilt_down');
            world.scheduleTick(event.block.position, 100);
        },
        onStepOn: (event, world) => {
            if (!hasState(event.block, 'big_dripleaf_tilt')) return;
            setStates(world, event.block, { big_dripleaf_tilt: 'unstable' });
            world.scheduleTick(event.block.position, 10);
        },
        onTick: (event, world) => {
            if (!hasState(event.block, 'big_dripleaf_tilt')) return;
            const tilt = event.block.states['big_dripleaf_tilt'];
            if (tilt === 'unstable') {
                setStates(world, event.block, { big_dripleaf_tilt: 'partial_tilt' });
                world.scheduleTick(event.block.position, 10);
                return;
            }
            if (tilt === 'partial_tilt') {
                setStates(world, event.block, { big_dripleaf_tilt: 'full_tilt' });
                world.scheduleTick(event.block.position, 100);
                return;
            }
            setStates(world, event.block, { big_dripleaf_tilt: 'none' });
        },
        onNeighborChanged: (event, world) => {
            if (bareName(event.block.identifier) === 'spore_blossom') {
                // Java's `SporeBlossomBlock.canSurvive`: the block above holds the center of its
                // underside.
                if (event.face === 'up') popWithoutAttachment(world, event.block, 'up', 'center');
                return;
            }
            if (event.face !== 'down') return;
            if (bareName(event.block.identifier) === 'big_dripleaf' && stateBoolean(event.block, 'big_dripleaf_head')) {
                // Java's BigDripleafBlock stands on more dripleaf or a block that supports it, a
                // tag of soils rather than any solid block, so stone does not hold it.
                const below = world.getBlock(offset(event.block.position, 'down'));
                const held =
                    below !== undefined &&
                    (bareName(below.identifier) === 'big_dripleaf' ||
                        (world.hasBlockTag?.(below, 'minecraft:supports_big_dripleaf') ??
                            isSolidSupport(world, below.position)));
                if (!held) popBlock(world, event.block);
                return;
            }
            popWithoutSupport(world, event.block);
        },
        onBreak: (event, world) => {
            clearLowerHalfQuietly(world, event);
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** How many spots a dragon egg tries before it gives up moving, Java's 1000. */
const DRAGON_EGG_TRIES = 1000;

/**
 * Moves a dragon egg to the first air within 15 blocks across and 7 up or down, Java's
 * `DragonEggBlock.teleport`, which a use or an attack runs.
 *
 * @javaSource DragonEggBlock.teleport
 */
const teleportDragonEgg = (world: WorldActions, block: HookBlock): void => {
    const step = (spread: number): number => Math.floor(world.random() * spread) - Math.floor(world.random() * spread);
    for (let tries = 0; tries < DRAGON_EGG_TRIES; tries++) {
        const target = {
            x: block.position.x + step(16),
            y: block.position.y + step(8),
            z: block.position.z + step(16)
        };
        if ((world.getBlock(target)?.identifier ?? AIR) !== AIR) continue;
        world.setBlock(target, block.identifier, block.states);
        world.setBlock(block.position, AIR, {});
        return;
    }
};

/** The cracks an egg goes through, Bedrock's `cracked_state` for Java's `hatch` 0 to 2. */
const CRACKS = ['no_cracks', 'cracked', 'max_cracked'] as const;

/** The event that starts a hatchling as a baby, in Bedrock's turtle and sniffer files. */
const BORN = 'minecraft:entity_born';

/**
 * Moves an egg one crack on, or hatches it once it has all of them.
 *
 * @returns Whether the egg hatched, which leaves its position empty.
 */
const crackOrHatch = (world: WorldActions, block: HookBlock): boolean => {
    const cracked = stateString(block, 'cracked_state');
    const crack = CRACKS.findIndex((state) => state === cracked);
    const next = CRACKS[crack + 1];
    if (next !== undefined) {
        setStates(world, block, { cracked_state: next });
        return false;
    }
    breakBlock(world, block);
    return true;
};

/**
 * The ticks a sniffer egg waits for its next crack: a third of a day, or of half a day on the moss
 * that hurries it, and up to 300 more.
 *
 * @javaSource SnifferEggBlock.onPlace
 */
const snifferEggDelay = (world: WorldActions, block: HookBlock): number => {
    const below = world.getBlock(offset(block.position, 'down'));
    const boosted = below !== undefined && world.hasBlockTag?.(below, 'minecraft:sniffer_egg_hatch_boost') === true;
    return Math.floor((boosted ? 12_000 : 24_000) / 3) + Math.floor(world.random() * 300);
};

/**
 * The stretch before dawn in which every random tick moves a turtle egg's hatching on: the
 * `minecraft:gameplay/turtle_egg_hatch_chance` track of `data/minecraft/timeline/day.json`, which
 * is 1 from 21062 and 0.002 from 21905.
 */
const TURTLE_HATCH_HOURS = { from: 21_062, until: 21_905, chance: 1, otherwise: 0.002 } as const;

/**
 * Whether a turtle egg's random tick moves its hatching on: always just before dawn, and once in
 * 500 at any other time.
 *
 * @javaSource TurtleEggBlock.shouldUpdateHatchLevel
 */
const turtleEggMovesOn = (world: WorldActions): boolean => {
    const time = world.dayTime?.() ?? 6000;
    const before = time >= TURTLE_HATCH_HOURS.from && time < TURTLE_HATCH_HOURS.until;
    const chance = before ? TURTLE_HATCH_HOURS.chance : TURTLE_HATCH_HOURS.otherwise;
    return chance > 0 && world.random() < chance;
};

/** How many eggs a turtle egg block holds, Bedrock's `turtle_egg_count` for Java's `eggs`. */
const TURTLE_EGG_COUNTS = ['one_egg', 'two_egg', 'three_egg', 'four_egg'] as const;

/**
 * A turtle egg cracks on sand when its hour comes, and hatches a baby turtle for each egg in it,
 * side by side along the block.
 *
 * @javaSource TurtleEggBlock.randomTick
 */
const tickTurtleEgg = (world: WorldActions, block: HookBlock): void => {
    const below = world.getBlock(offset(block.position, 'down'));
    if (below === undefined || world.hasBlockTag?.(below, 'minecraft:sand') !== true) return;
    if (!turtleEggMovesOn(world)) return;
    const count = stateString(block, 'turtle_egg_count');
    const eggs = TURTLE_EGG_COUNTS.findIndex((state) => state === count) + 1;
    if (!crackOrHatch(world, block)) return;
    const { x, y, z } = block.position;
    for (let egg = 0; egg < Math.max(1, eggs); egg += 1) {
        world.spawnEntity({ x: x + 0.3 + egg * 0.2, y, z: z + 0.3 }, 'minecraft:turtle', undefined, { event: BORN });
    }
};

/** Turtle eggs and sniffer eggs, and the dragon egg. */
export const eggFamily = defineFamily(
    'jsprismarine:egg',
    'Cracks a turtle egg on sand on a random tick, at its hour before dawn and rarely otherwise, and a sniffer egg on a scheduled tick sooner on moss, hatching babies from the last crack; a dragon egg falls when nothing holds it up and teleports away when used.',
    {
        onPlayerInteract: (event, world) => {
            if (bareName(event.block.identifier) !== 'dragon_egg') return undefined;
            teleportDragonEgg(world, event.block);
            return true;
        },
        onPlace: (event, world) => {
            const name = bareName(event.block.identifier);
            // The dragon egg is a `FallingBlock`: it falls when nothing holds it up.
            if (name === 'dragon_egg') scheduleFall(world, event.block);
            if (name !== 'sniffer_egg') return;
            world.scheduleTick(event.block.position, snifferEggDelay(world, event.block));
        },
        onNeighborChanged: (event, world) => {
            if (bareName(event.block.identifier) === 'dragon_egg') scheduleFall(world, event.block);
        },
        /**
         * A sniffer egg cracks on each scheduled tick and hatches a baby sniffer from its middle,
         * facing anywhere, after the last.
         *
         * @javaSource SnifferEggBlock.tick
         */
        onTick: (event, world) => {
            if (bareName(event.block.identifier) === 'dragon_egg') {
                fallOneStep(world, event.block);
                return;
            }
            if (bareName(event.block.identifier) !== 'sniffer_egg') return;
            if (!crackOrHatch(world, event.block)) {
                world.scheduleTick(event.block.position, snifferEggDelay(world, event.block));
                return;
            }
            world.spawnEntity(centerOf(event.block.position), 'minecraft:sniffer', undefined, {
                event: BORN,
                yaw: world.random() * 360 - 180
            });
        },
        onRandomTick: (event, world) => {
            if (bareName(event.block.identifier) === 'turtle_egg') tickTurtleEgg(world, event.block);
        },
        onEntityFallOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'turtle_egg') return;
            if (world.random() >= 1 / 3) return;
            breakBlock(world, event.block);
        }
    }
);
