/**
 * Everything that grows: crops, saplings, leaves, flowers, the segmented
 * plants, the climbing blocks, the dripleaves and the eggs.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { defineFamily } from '../family';
import { bottomCenterOf, CARDINAL_DIRECTIONS, faceOfFacingDirection, offset, opposite } from '../geometry';
import type { HorizontalFace } from '../geometry';
import { AIR, isWater, isWaterOrWaterPlant } from '../identifiers';
import type { GrowingPlantHead } from '../rules/growth';
import {
    advanceCounter,
    cropGrowthChance,
    growPlantHead,
    FARMLAND_NAMES,
    SUPPORTS_CROPS_TAG,
    hasNearbyLog,
    MAX_CROP_GROWTH,
    SOIL_NAMES
} from '../rules/growth';
import { boneMealGrowth, setJavaState } from '../rules/boneMeal';
import { cutsCleanly } from '../rules/heldItem';
import {
    breakBlock,
    hasSupportedAttachment,
    isFaceSturdyAt,
    isSolidSupport,
    MULTI_FACE_STATE,
    popBlock,
    popUnsupportedMultiface,
    popWithoutAttachment,
    popWithoutGround,
    popWithoutSupport
} from '../rules/support';
import { bareName, hasState, setStates, sibling, stateBoolean, stateNumber } from '../state';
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
            : undefined
};

/** Kelp as Java's `KelpBlock` grows it: up into water at 0.14 a random tick. */
const KELP_HEAD: GrowingPlantHead = {
    direction: 'up',
    ageState: 'kelp_age',
    chance: 0.14,
    isPart: (name) => name === 'kelp',
    canGrowInto: (name) => name === 'water' || name === 'flowing_water',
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
 * Java's `MushroomBlock.canSurvive`: mycelium, podzol and nylium hold a mushroom up in any light,
 * and any other block whose faces render solid holds one up in the dark.
 *
 * Solid render reads as a full cube that lets no light through, since this world reports
 * collision shapes and light dampening but not occlusion shapes.
 *
 * @javaSource MushroomBlock.canSurvive
 */
const mushroomHasSupport = (world: WorldActions, block: HookBlock, below: HookBlock): boolean => {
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
        onNeighborChanged: (event, world) => {
            const name = bareName(event.block.identifier);
            if (CAVE_VINE_NAMES.has(name)) {
                if (event.face !== 'up') return;
                const above = world.getBlock(offset(event.block.position, 'up'));
                if (above === undefined || CAVE_VINE_NAMES.has(bareName(above.identifier))) return;
                popWithoutSupport(world, event.block, 'up');
                return;
            }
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

/** The chance a decaying leaf block drops a sapling. */
export const SAPLING_DROP_CHANCE = 1 / 20;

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
        onRandomTick: (event, world) => {
            if (stateBoolean(event.block, 'persistent_bit')) return;
            if (hasNearbyLog(world, event.block)) return;

            const species = bareName(event.block.identifier).replace(/_leaves$/, '');
            const drops =
                world.random() < SAPLING_DROP_CHANCE
                    ? [{ identifier: sibling(event.block.identifier, `${species}_sapling`), count: 1 }]
                    : [];
            breakBlock(world, event.block, drops);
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

/** The one-block plants that need ground under them. */
export const floraFamily = defineFamily(
    'jsprismarine:flora',
    'Pops without soil below, keeps the two halves of a tall plant together, and marks an entity that walks into a wither rose. The effect itself is the entity runtime.',
    {
        onNeighborChanged: (event, world) => {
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
            if (event.face === 'down' && !hasPlantSupport(world, event.block)) popBlock(world, event.block);
        },
        onStepOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'wither_rose') return;
            world.spawnParticle(event.entity.position, 'minecraft:wither_boss_particle');
        },
        onBreak: (event, world) => {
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

/** The stalks and the water plants: bamboo, kelp, chorus, coral and sea pickles. */
export const bambooFamily = defineFamily(
    'jsprismarine:bamboo',
    'Grows a stalk upward to its height limit, takes every block above with it when it breaks, kills coral that is not in water, and places a sea pickle dead out of water.',
    {
        // Java's `SeagrassBlock` and `KelpBlock` go down only into water, as their
        // `getStateForPlacement` reads the fluid at the position.
        beforeOnPlayerPlace: (event, world) =>
            WATER_PLANTS.has(bareName(event.block.identifier)) &&
            !inWaterAt(world, event.block.position, world.getBlock(event.block.position))
                ? true
                : undefined,
        onPlace: (event, world) => {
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
            const name = bareName(event.block.identifier);
            if (name.includes('coral')) {
                // Java's coral plants and fans need a sturdy face below, and a wall fan the wall it
                // hangs on, which is behind the way it faces; dead or alive.
                if (!name.endsWith('coral_block')) {
                    const attached = name.endsWith('wall_fan')
                        ? opposite(CORAL_FACINGS[stateNumber(event.block, 'coral_direction')] ?? 'north')
                        : 'down';
                    if (event.face === attached && popWithoutAttachment(world, event.block, attached, 'full')) return;
                }
                if (event.face !== 'up') return;
                const wet = isWater(world.getBlock(offset(event.block.position, 'up'))?.identifier ?? AIR);
                if (!wet && !name.startsWith('dead_')) world.scheduleTick(event.block.position, 60);
                return;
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
            if (name === 'kelp') {
                const supported =
                    below !== undefined && (world.hasSturdyTopFace?.(below) ?? isSolidSupport(world, below.position));
                if (!supported) popBlock(world, event.block);
                return;
            }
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
        onTick: (event, world) => {
            const name = bareName(event.block.identifier);
            if (!name.includes('coral') || name.startsWith('dead_')) return;
            world.setBlock(event.block.position, sibling(event.block.identifier, `dead_${name}`), event.block.states);
        },
        onBreak: (event, world) => {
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
            const netherVine = NETHER_VINES[name];
            if (netherVine !== undefined) {
                // Held by the block it grows from, below a twisting vine and above a weeping one,
                // or by more of the same vine.
                if (event.face !== netherVine.support) return;
                const support = world.getBlock(offset(event.block.position, netherVine.support));
                if (support === undefined || bareName(support.identifier) === name) return;
                popWithoutSupport(world, event.block, netherVine.support);
                return;
            }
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
 * `stability_check` is always set, as every Java state maps to it: Java's `bottom` property,
 * which only changes how the block looks, has no Bedrock state, and a Bedrock client draws the
 * bottom of scaffolding itself.
 *
 * @javaSource ScaffoldingBlock.getDistance
 */
export const scaffoldingStates = (world: WorldActions, block: HookBlock): Record<string, number | boolean> => {
    const belowAt = offset(block.position, 'down');
    const below = world.getBlock(belowAt);
    let best = 7;
    if (below?.identifier === block.identifier) best = stateNumber(below, 'stability');
    else if (isFaceSturdyAt(world, belowAt, 'up')) return { stability: 0, stability_check: true };

    for (const face of ['north', 'south', 'west', 'east'] as const) {
        const neighbor = world.getBlock(offset(block.position, face));
        if (neighbor === undefined || neighbor.identifier !== block.identifier) continue;
        best = Math.min(best, stateNumber(neighbor, 'stability') + 1);
        if (best === 1) break;
    }
    return { stability: best, stability_check: true };
};

/** The big and small dripleaf, which tilt under a standing entity. */
export const dripleafFamily = defineFamily(
    'jsprismarine:dripleaf',
    'Tilts a big dripleaf a stage per scheduled tick while an entity stands on it, then drops it and resets.',
    {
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
            if (event.face === 'down') popWithoutSupport(world, event.block);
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

/** Turtle eggs, sniffer eggs and frogspawn, and the dragon egg. */
export const eggFamily = defineFamily(
    'jsprismarine:egg',
    'Cracks through cracked_state on a random tick and hatches the entity when it is fully cracked, and a dragon egg teleports away when used.',
    {
        onPlayerInteract: (event, world) => {
            if (bareName(event.block.identifier) !== 'dragon_egg') return undefined;
            teleportDragonEgg(world, event.block);
            return true;
        },
        onRandomTick: (event, world) => {
            if (bareName(event.block.identifier) === 'frogspawn') {
                if (world.random() >= 1 / 100) return;
                breakBlock(world, event.block);
                world.spawnEntity(bottomCenterOf(event.block.position), 'minecraft:tadpole');
                return;
            }
            if (!hasState(event.block, 'cracked_state')) return;
            if (world.random() >= 1 / 500) return;

            const cracked = event.block.states['cracked_state'];
            if (cracked === 'no_cracks') {
                setStates(world, event.block, { cracked_state: 'cracked' });
                return;
            }
            if (cracked === 'cracked') {
                setStates(world, event.block, { cracked_state: 'max_cracked' });
                return;
            }

            const hatchling =
                bareName(event.block.identifier) === 'sniffer_egg' ? 'minecraft:sniffer' : 'minecraft:turtle';
            breakBlock(world, event.block);
            world.spawnEntity(bottomCenterOf(event.block.position), hatchling);
        },
        onEntityFallOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'turtle_egg') return;
            if (world.random() >= 1 / 3) return;
            breakBlock(world, event.block);
        }
    }
);
