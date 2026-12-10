import {
    VANILLA_BLOCK_FAMILIES,
    bindFamily,
    chestOpeningBlocked,
    heldItem,
    isFallingBlock
} from '@jsprismarine/block-behaviors';
import type { BlockEntityData, FamilyHarness, ItemDrop } from '@jsprismarine/block-behaviors';
import { createVoxelWorld } from '@jsprismarine/block-behaviors';
import { wireShapeOf } from '@jsprismarine/engine-systems';
import type { WorldAccess } from '@jsprismarine/engine-systems';
import { analogOutputOf } from '@jsprismarine/block-behaviors/rules/analog';
import { comparatorInput } from '@jsprismarine/block-behaviors/rules/diode';
import { ROD_POWER_TICKS, strikeLightning } from '@jsprismarine/block-behaviors/rules/lightning';
import {
    cauldronTakesDrip,
    LAVA_DRIP_CHANCE,
    SPELEOTHEM_GROWTH_CHANCE,
    transferDripstoneFluid,
    WATER_DRIP_CHANCE
} from '@jsprismarine/block-behaviors/rules/dripstone';
import { signStateOf } from '@jsprismarine/block-behaviors/rules/sign';
import { performPull, performPush, planPush } from '@jsprismarine/block-behaviors/rules/piston';
import { spreadLiquid } from '@jsprismarine/block-behaviors/rules/fluid';
import { PLACEMENT_RULE_NAMES, placementRuleOf } from '@jsprismarine/block-behaviors/rules/javaPlacement';
import {
    createTestWorld,
    isFaceSturdy,
    isFullCube,
    isRedstoneConductor,
    isSignalSource,
    isSolid,
    strongSignalOf,
    weakSignalOf
} from '@jsprismarine/engine-systems';
import { isJavaLivingEntity } from '@jsprismarine/entities/javaStats';
import { blockProperties } from '@jsprismarine/blocks/components';
import { faceOccludesIn } from '@jsprismarine/blocks/geometry';
import { behaviorFor } from '@jsprismarine/blocks';
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import {
    bedrockBlockEntityDyeIndexOf,
    bedrockBlockStateToJava,
    javaBlockStateToBedrock,
    javaEntityTypeToBedrock
} from '@jsprismarine/mapping';
import type { SupportType } from '@jsprismarine/mapping';
import { blocksTable } from '@jsprismarine/mapping/tables';
import { blockLootTableOf } from '@jsprismarine/prismarine/block/blockLoot';
import { DYE_INDEX_FIELD, blockEntityIdFor } from '@jsprismarine/prismarine/blockentity/contentRecord';
import { needsSupport } from '@jsprismarine/prismarine/world/physics/BlockRules';
import { blockContainerOf } from '@jsprismarine/prismarine/inventory/blockContainers';
import { WindowTypes } from '@jsprismarine/minecraft';
import { Dimensions } from '@jsprismarine/prismarine/world/DimensionType';
import { respawnBlockExplodesIn, respawnBlockWorksIn } from '@jsprismarine/prismarine/world/RespawnPoint';
import { placementStateOf } from '@jsprismarine/prismarine/item/placementState';
import { isUnwrittenItemAction } from '@jsprismarine/prismarine/item/actorPort';
import { isJavaLiquidContainer } from '@jsprismarine/prismarine/content/world/fluidReplacement';
import { expect, it } from 'vitest';

import { dimensionPlayingParityRelease, measuresRelease } from './javaRelease.ts';
import type analogFile from '../../block-behaviors/vectors/26.4/analog.json';
import { readVectors, VECTOR_RELEASE } from '../../block-behaviors/vectors/release.ts';
import type { SignalGroup } from '../../block-behaviors/vectors/signal.ts';
import { signalAnswerOf, signalStateFor, signalVectors } from '../../block-behaviors/vectors/signal.ts';
import type { ShapeGroup, ShapeMismatch, ShapeRunner } from '../../block-behaviors/vectors/shape.ts';
import { describeUpdate, shapeMismatches, shapeVectors, updateCount } from '../../block-behaviors/vectors/shape.ts';
import type { PlacementGroup, PlacementMember, PlacementMismatch } from '../../block-behaviors/vectors/placement.ts';
import {
    describePlacement,
    placementCount,
    placementGapOf,
    placementMismatches,
    placementVectors
} from '../../block-behaviors/vectors/placement.ts';

import type { BehaviorAspect, BehaviorScenario } from './behaviorScenarios.ts';
import { measureScenarios, reportCoverage, scenarioGroup } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { javaOperations, numericConstants, pinnedJavaClass, pinnedJavaClassFile } from './javaClassFile.ts';
import type { JavaMethod } from './javaClassFile.ts';
import { createCircuit } from './blockScenarios/circuit.ts';
import { circuitScenarios } from './blockScenarios/circuitVectors.ts';
import { creativeBreakScenarios } from './blockScenarios/creativeBreak.ts';
import { blockPropertyScenarios, hasMapColor, javaBlockRows } from './blockScenarios/properties.ts';
import {
    javaBlockBehaviors,
    javaBlockClassOf,
    javaBlockFactoryOperations,
    javaBlockHasBlockEntity,
    javaBlockIsA
} from './javaBlockClasses.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';
import { serverContent } from './serverStack.ts';

const analogVectors = readVectors<typeof analogFile>('analog.json');

/** A Java block with the Bedrock block and default states the server represents it with. */
interface BlockSubject {
    readonly javaId: string;
    readonly bedrock: string;
    readonly states: Readonly<Record<string, string | number | boolean>>;
    /** The family Java's own grouping of this block implies, for the scenarios that check it. */
    readonly expectedFamily?: string;
}

const subjectOf = (javaId: string): BlockSubject | undefined => {
    const mapping = javaBlockStateToBedrock(javaId);
    if (mapping.kind !== 'mapped') return undefined;
    return { javaId, bedrock: mapping.bedrock.name, states: mapping.bedrock.states };
};

const tagMembers = (tag: string): readonly BlockSubject[] =>
    serverContent()
        .tags.members('block', tag)
        .flatMap((javaId) => subjectOf(javaId) ?? []);

const bind = (subject: BlockSubject, harnessWorld?: Parameters<typeof bindFamily>[2]): FamilyHarness => {
    const name = behaviorFor(subject.bedrock);
    const family = VANILLA_BLOCK_FAMILIES.find((candidate) => candidate.name === name);
    if (family === undefined) throw new Error(`no family registered as ${name}`);
    return bindFamily(family, subject.bedrock, harnessWorld);
};

const ORIGIN = { x: 0, y: 5, z: 0 } as const;

const named = (...javaIds: readonly string[]): readonly BlockSubject[] =>
    javaIds.flatMap((javaId) => subjectOf(javaId) ?? []);

/** A Java copper block, the Java block one oxidation stage further along, and the server's identity for it. */
interface CopperChain {
    readonly subject: BlockSubject;
    readonly next: BlockSubject;
}

const COPPER_STAGES = ['exposed_', 'weathered_', 'oxidized_'] as const;

/** Java's `WeatheringCopper` pairs, read off the block names: each copper block that has a next stage. */
const weatheringCopper = (): readonly CopperChain[] =>
    Object.keys(blocksTable.blocks).flatMap((javaId) => {
        const bare = javaId.replace('minecraft:', '');
        if (!bare.includes('copper') || bare.startsWith('waxed_') || bare.startsWith('oxidized_')) return [];
        const stage = COPPER_STAGES.findIndex((prefix) => bare.startsWith(prefix));
        const base = stage === -1 ? bare : bare.slice(COPPER_STAGES[stage]?.length ?? 0);
        // `copper_block` is the only name whose unoxidized form is not the shape itself.
        const shape = base === 'copper_block' ? 'copper' : base;
        const nextShape = stage === -1 && base === 'copper_block' ? 'copper' : shape;
        const next = subjectOf(`minecraft:${COPPER_STAGES[stage + 1]}${nextShape}`);
        const subject = subjectOf(javaId);
        return subject === undefined || next === undefined ? [] : [{ subject, next }];
    });

const BELOW = { x: 0, y: 4, z: 0 } as const;

/** The most a comparator reads, Java's `Redstone.SIGNAL_MAX`. */
const MAX_SIGNAL = 15;

/**
 * What a comparator reads from a powered detector rail behind it with a minecart on the rail. The
 * rail puts out full power to the comparator, as a powered detector rail does.
 */
const detectorRailReading = (rail: BlockSubject, minecart: string, data?: BlockEntityData): number => {
    const world = dimensionPlayingParityRelease(createVoxelWorld().overworld);
    const behind = { ...ORIGIN, x: ORIGIN.x + 1 };
    const comparator = javaBlockStateToBedrock('minecraft:comparator', {
        facing: 'east',
        mode: 'compare',
        powered: 'false'
    });
    if (comparator.kind !== 'mapped') throw new Error('the comparator has no Bedrock state');
    world.set(ORIGIN, comparator.bedrock.name, comparator.bedrock.states);
    world.set(behind, rail.bedrock, { ...rail.states, rail_data_bit: true });
    world.setPower(behind, MAX_SIGNAL);
    world.addEntity(minecart, behind, data);
    return comparatorInput(world, world.block(ORIGIN));
};

/** What using each of these blocks does in Java, from the state it is used in. */
const SINGLE_BLOCK_USES: Readonly<
    Record<
        string,
        {
            readonly properties?: Readonly<Record<string, string>>;
            readonly check: (harness: FamilyHarness) => string | undefined;
        }
    >
> = {
    'minecraft:cave_vines': {
        properties: { berries: 'true' },
        check: (harness) =>
            harness.dimension.drops.map((entry) => entry.drop.identifier).join() === 'minecraft:glow_berries' &&
            !harness.dimension.identifierAt(ORIGIN).includes('berries')
                ? undefined
                : `it gave ${harness.dimension.drops.map((entry) => entry.drop.identifier).join() || 'nothing'} and became ${harness.dimension.identifierAt(ORIGIN)}`
    },
    'minecraft:cave_vines_plant': {
        properties: { berries: 'true' },
        check: (harness) =>
            harness.dimension.drops.map((entry) => entry.drop.identifier).join() === 'minecraft:glow_berries' &&
            !harness.dimension.identifierAt(ORIGIN).includes('berries')
                ? undefined
                : `it gave ${harness.dimension.drops.map((entry) => entry.drop.identifier).join() || 'nothing'} and became ${harness.dimension.identifierAt(ORIGIN)}`
    },
    'minecraft:redstone_ore': {
        check: (harness) =>
            harness.dimension.identifierAt(ORIGIN) === 'minecraft:lit_redstone_ore' ? undefined : 'it did not light'
    },
    'minecraft:deepslate_redstone_ore': {
        check: (harness) =>
            harness.dimension.identifierAt(ORIGIN) === 'minecraft:lit_deepslate_redstone_ore'
                ? undefined
                : 'it did not light'
    },
    'minecraft:dragon_egg': {
        check: (harness) =>
            harness.dimension.identifierAt(ORIGIN) === 'minecraft:dragon_egg' ? 'it stayed where it was' : undefined
    }
};

/** The Java block classes that open a menu, a subclass before its superclass, and the screen each opens. */
const MENU_SCREENS: readonly (readonly [string, (javaId: string) => WindowTypes | undefined])[] = [
    ['ChestBlock', () => WindowTypes.CONTAINER],
    ['EnderChestBlock', () => WindowTypes.CONTAINER],
    ['BarrelBlock', () => WindowTypes.CONTAINER],
    ['ShulkerBoxBlock', () => WindowTypes.CONTAINER],
    // The smithing, cartography and fletching tables are crafting tables to Java's class tree,
    // so they come first; the fletching table opens nothing.
    ['SmithingTableBlock', () => WindowTypes.SMITHING_TABLE],
    ['CartographyTableBlock', () => WindowTypes.CARTOGRAPHY],
    ['FletchingTableBlock', () => undefined],
    ['CraftingTableBlock', () => WindowTypes.WORKBENCH],
    ['BlastFurnaceBlock', () => WindowTypes.BLAST_FURNACE],
    ['SmokerBlock', () => WindowTypes.SMOKER],
    ['FurnaceBlock', () => WindowTypes.FURNACE],
    ['AnvilBlock', () => WindowTypes.ANVIL],
    ['GrindstoneBlock', () => WindowTypes.GRINDSTONE],
    ['StonecutterBlock', () => WindowTypes.STONECUTTER],
    ['LoomBlock', () => WindowTypes.LOOM],
    ['EnchantingTableBlock', () => WindowTypes.ENCHANTMENT],
    ['BrewingStandBlock', () => WindowTypes.BREWING_STAND],
    ['DropperBlock', () => WindowTypes.DROPPER],
    ['DispenserBlock', () => WindowTypes.DISPENSER],
    ['HopperBlock', () => WindowTypes.HOPPER],
    ['BeaconBlock', () => WindowTypes.BEACON],
    ['CrafterBlock', () => WindowTypes.CRAFTER],
    ['CommandBlock', () => WindowTypes.COMMAND_BLOCK]
];

/** What each plant the random-growth row tries stands on, and for cocoa what surrounds it. */
const RANDOM_GROWTH_GROUND: Readonly<
    Record<
        string,
        {
            readonly below: string;
            readonly states?: Readonly<Record<string, string | number | boolean>>;
            readonly sides?: string;
        }
    >
> = {
    'minecraft:cocoa': { below: 'minecraft:air', sides: 'minecraft:jungle_log' },
    'minecraft:nether_wart': { below: 'minecraft:soul_sand' },
    'minecraft:sweet_berry_bush': { below: 'minecraft:grass_block' },
    'minecraft:melon_stem': { below: 'minecraft:farmland', states: { moisturized_amount: 7 } },
    'minecraft:pumpkin_stem': { below: 'minecraft:farmland', states: { moisturized_amount: 7 } },
    'minecraft:pitcher_crop': { below: 'minecraft:farmland', states: { moisturized_amount: 7 } },
    'minecraft:bamboo_sapling': { below: 'minecraft:dirt' }
};

/** The bone meal targets that grow on farmland, which the scenario plants there. */
const FARMLAND_PLANTS: ReadonlySet<string> = new Set(
    ['wheat', 'carrots', 'potatoes', 'beetroots', 'torchflower_crop', 'pitcher_crop', 'melon_stem', 'pumpkin_stem'].map(
        (name) => `minecraft:${name}`
    )
);

/**
 * The Java properties one bone meal leaves on a block in its default state when every roll draws
 * 0.4, from each block's `performBonemeal`. A target absent here only has to change.
 */
const BONE_MEAL_GROWTH: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    'minecraft:wheat': { age: '3' },
    'minecraft:carrots': { age: '3' },
    'minecraft:potatoes': { age: '3' },
    'minecraft:melon_stem': { age: '3' },
    'minecraft:pumpkin_stem': { age: '3' },
    // `BeetrootBlock.getBonemealAgeIncrease`: three stages divided by three.
    'minecraft:beetroots': { age: '1' },
    'minecraft:torchflower_crop': { age: '1' },
    'minecraft:cocoa': { age: '1' },
    'minecraft:sweet_berry_bush': { age: '1' },
    'minecraft:cave_vines': { berries: 'true' },
    'minecraft:cave_vines_plant': { berries: 'true' },
    ...Object.fromEntries(
        ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'cherry', 'dark_oak', 'pale_oak', 'poplar'].map((wood) => [
            `minecraft:${wood}_sapling`,
            { stage: '1' }
        ])
    )
};

/** How far the stone floor reaches: past water's slope search, so no edge offers a shorter way down. */
const FLOOR_REACH = 6;

/**
 * A world whose full cubes and solid blocks are the ones the server's engine answers for, so a
 * slab is not walled in by the test double's own fallback, and whose floor is stone.
 */
const fluidWorld = () => {
    const world = dimensionPlayingParityRelease(createVoxelWorld().overworld);
    for (let x = -FLOOR_REACH; x <= FLOOR_REACH; x++) {
        for (let z = -FLOOR_REACH; z <= FLOOR_REACH; z++) world.set({ x, y: BELOW.y, z }, 'minecraft:stone');
    }
    type Block = { identifier: string; states: Readonly<Record<string, string | number | boolean>> };
    return Object.assign(world, {
        isFullCube: (block: Block) => isFullCube({ name: block.identifier, states: block.states }),
        // The server's answer, from the solid flag Java computed for each block state.
        isSolid: (block: Block) => isSolid({ name: block.identifier, states: block.states }),
        // The server's own answer, from the captured collision shapes.
        faceOccludes: (block: Block, neighbor: Block, face: BlockFace) =>
            faceOccludesIn(serverContent().blocks.types, block, neighbor, face),
        // The server's Java fluid rule, which the server follows by default.
        holdsWater: (block: Block) => isJavaLiquidContainer(block)
    });
};

/**
 * Java's four `GrowingPlantHeadBlock`s: the way each grows, what into, its Bedrock age state, and
 * any Bedrock head besides its own a new head may be (a cave vine head with berries).
 */
const GROWING_PLANT_HEADS: Readonly<
    Record<
        string,
        {
            readonly direction: 'up' | 'down';
            readonly into: 'air' | 'water';
            readonly ageState: string;
            readonly alsoGrows?: string;
        }
    >
> = {
    'minecraft:cave_vines': {
        direction: 'down',
        into: 'air',
        ageState: 'growing_plant_age',
        alsoGrows: 'minecraft:cave_vines_head_with_berries'
    },
    'minecraft:kelp': { direction: 'up', into: 'water', ageState: 'kelp_age' },
    'minecraft:twisting_vines': { direction: 'up', into: 'air', ageState: 'twisting_vines_age' },
    'minecraft:weeping_vines': { direction: 'down', into: 'air', ageState: 'weeping_vines_age' }
};

/** The server family each Java behavior tag maps to; a block in the tag running another family is misfiled. */
const FAMILY_BY_TAG: readonly (readonly [string, string])[] = [
    ['minecraft:doors', 'jsprismarine:door'],
    ['minecraft:trapdoors', 'jsprismarine:trapdoor'],
    ['minecraft:fence_gates', 'jsprismarine:fence_gate'],
    ['minecraft:buttons', 'jsprismarine:button'],
    ['minecraft:pressure_plates', 'jsprismarine:pressure_plate'],
    ['minecraft:slabs', 'jsprismarine:slab'],
    ['minecraft:stairs', 'jsprismarine:stairs'],
    ['minecraft:walls', 'jsprismarine:wall'],
    ['minecraft:leaves', 'jsprismarine:leaves'],
    ['minecraft:saplings', 'jsprismarine:sapling'],
    ['minecraft:crops', 'jsprismarine:crop'],
    ['minecraft:small_flowers', 'jsprismarine:flora'],
    ['minecraft:beds', 'jsprismarine:bed'],
    ['minecraft:candles', 'jsprismarine:candle'],
    ['minecraft:banners', 'jsprismarine:banner'],
    ['minecraft:all_signs', 'jsprismarine:sign'],
    ['minecraft:rails', 'jsprismarine:rail'],
    ['minecraft:shulker_boxes', 'jsprismarine:container'],
    ['minecraft:cauldrons', 'jsprismarine:cauldron'],
    ['minecraft:flower_pots', 'jsprismarine:flower_pot'],
    ['minecraft:logs', 'jsprismarine:log']
];

/**
 * The Java block classes that stay with nothing around them: farmland and a dirt path, whose
 * `canSurvive` asks only that nothing solid sits on top, a grindstone, whose `canSurvive`
 * answers yes everywhere, and a candle, whose `canSurvive` guards only its placement since its
 * `updateShape` never asks it. A candle cake is a `CandleCakeBlock` and does break.
 */
const SURVIVES_IN_AIR: readonly string[] = ['FarmlandBlock', 'PathBlock', 'GrindstoneBlock', 'CandleBlock'];

/** A state value as the palette holds it, where a boolean is 0 or 1. */
const paletteValue = (value: string | number | boolean | undefined): string | number | undefined =>
    typeof value === 'boolean' ? Number(value) : value;

/**
 * Placement overrides a later release moved to another class with the same body, by the class
 * that declares it there, and the class the server's rule is named after. 26.4 moves
 * `AmethystClusterBlock.getStateForPlacement` up to the `AbstractCrystalClusterBlock` it shares
 * with the new ice clusters; only its water check reads `isSourceOfType` in place of `is`.
 */
const MOVED_PLACEMENT_CLASSES: ReadonlyMap<string, string> = new Map([
    ['AbstractCrystalClusterBlock', 'AmethystClusterBlock']
]);

/**
 * The Java class whose getStateForPlacement a block runs: the nearest class that overrides it, by
 * the name the server's rule carries when a later release moved the override.
 */
const javaPlacementClassOf = (javaId: string): string | undefined => {
    const declaring = javaBlockBehaviors(javaId)
        .find(({ kind }) => kind.aspect === 'placement')
        ?.evidence.find((member) => member.endsWith('.getStateForPlacement'))
        ?.split('.')[0];
    return declaring === undefined ? undefined : (MOVED_PLACEMENT_CLASSES.get(declaring) ?? declaring);
};

/**
 * Every block the placement vectors record, by Java id, with its group. The blocks of a group
 * place alike in Java, and each still has its own row, since the port may bind them to different
 * families or Bedrock blocks.
 */
const PLACEMENT_VECTOR_BLOCKS = new Map(
    placementVectors.blocks.flatMap((group) =>
        group.blocks.flatMap((member): (readonly [string, { group: PlacementGroup; member: PlacementMember }])[] => {
            // A torch's item also puts down its wall torch, which no item places by itself, so
            // the torch's placements are the wall torch's too.
            const wall = member.block.replace(/torch$/, 'wall_torch');
            const entry = { group, member };
            return wall !== member.block && blocksTable.blocks[wall] !== undefined
                ? [
                      [member.block, entry],
                      [wall, entry]
                  ]
                : [[member.block, entry]];
        })
    )
);

/** Every block the shape vectors record, by Java id, with its group. */
const SHAPE_VECTOR_BLOCKS = new Map(
    shapeVectors.blocks.flatMap((group) => group.blocks.map((member): readonly [string, ShapeGroup] => [member, group]))
);

/** Every block the signal vectors record, by Java id, with its group. */
const SIGNAL_VECTOR_BLOCKS = new Map(
    signalVectors.blocks.flatMap((group) =>
        group.blocks.map((member): readonly [string, SignalGroup] => [member, group])
    )
);

const SIGNAL_AT = { x: 0, y: 64, z: 0 } as const;

/**
 * Where the server's signal model differs from Java's in one block's recorded states: each state
 * alone in a world, asked whether it is a source and what weak and strong signal it gives toward
 * each direction.
 */
const signalDifferences = (javaId: string): readonly string[] => {
    const group = SIGNAL_VECTOR_BLOCKS.get(javaId);
    if (group === undefined) return [];
    const differences: string[] = [];
    group.states.forEach((spelled, index) => {
        const state = signalStateFor(spelled, javaId);
        const open = state.indexOf('[');
        const properties = Object.fromEntries(
            open < 0
                ? []
                : state
                      .slice(open + 1, -1)
                      .split(',')
                      .map((pair) => pair.split('='))
        );
        const mapped = javaBlockStateToBedrock(open < 0 ? state : state.slice(0, open), properties);
        if (mapped.kind !== 'mapped') return;
        const world = createTestWorld();
        const block = { name: mapped.bedrock.name, states: mapped.bedrock.states };
        world.place(SIGNAL_AT, block);
        const java = signalAnswerOf(group.signals[index] ?? '');
        const wrong: string[] = [];
        if (isSignalSource(block) !== java.source) wrong.push(`source ${!java.source}`);
        for (const direction of signalVectors.directions) {
            const face = BLOCK_FACE_OF[direction];
            if (face === undefined) continue;
            const weak = weakSignalOf(world, SIGNAL_AT, face);
            const strong = strongSignalOf(world, SIGNAL_AT, face);
            if (weak !== java.weak[direction]) wrong.push(`weak ${direction} ${weak}, Java ${java.weak[direction]}`);
            if (strong !== java.strong[direction])
                wrong.push(`strong ${direction} ${strong}, Java ${java.strong[direction]}`);
        }
        if (wrong.length > 0) differences.push(`${state}: ${wrong.join(', ')}`);
    });
    return differences;
};

const BLOCK_FACE_OF: Readonly<Record<string, BlockFace>> = {
    down: 'down',
    up: 'up',
    north: 'north',
    south: 'south',
    west: 'west',
    east: 'east'
};

/** Every block the analog vectors record, by Java id, with its states and Java's readings. */
const ANALOG_VECTOR_BLOCKS = new Map(
    analogVectors.blocks.flatMap((group) =>
        group.blocks.map((member): readonly [string, (typeof analogVectors.blocks)[number]] => [member, group])
    )
);

/**
 * Where what a comparator reads from a block's state differs from Java's
 * `getAnalogOutputSignal`, in each recorded state. A block with nothing in its state to read,
 * such as an empty container, reads 0, and a reading Java takes from a block entity is skipped.
 */
const analogDifferences = (javaId: string): readonly string[] => {
    const group = ANALOG_VECTOR_BLOCKS.get(javaId);
    if (group === undefined) return [];
    return group.states.flatMap((spelled, index) => {
        const java = group.analog[index];
        if (java === undefined || java === '-') return [];
        const state = signalStateFor(spelled, javaId);
        const open = state.indexOf('[');
        const properties = Object.fromEntries(
            open < 0
                ? []
                : state
                      .slice(open + 1, -1)
                      .split(',')
                      .map((pair) => pair.split('='))
        );
        const mapped = javaBlockStateToBedrock(open < 0 ? state : state.slice(0, open), properties);
        if (mapped.kind !== 'mapped') return [];
        const port =
            analogOutputOf({
                identifier: mapped.bedrock.name,
                states: mapped.bedrock.states,
                position: SIGNAL_AT,
                dimension: 'minecraft:overworld'
            }) ?? 0;
        const expected = Number.parseInt(java, 16);
        return port === expected ? [] : [`${state} reads ${port}, Java ${expected}`];
    });
};

/** The family the server binds a Bedrock block to, as the content runtime does. */
const familyOfBedrock = (identifier: string) => {
    const name = behaviorFor(identifier);
    return VANILLA_BLOCK_FAMILIES.find((candidate) => candidate.name === name);
};

/**
 * The experience range a Java block gives when broken: the `UniformInt.of` or `ConstantInt.of` its
 * registration's factory builds for a `DropExperienceBlock` or 26.4's `DropExperienceEntityBlock`,
 * or the one its own `spawnAfterBreak` builds.
 */
const javaExperienceRange = (javaId: string): { readonly min: number; readonly max: number } | undefined => {
    // The nearest class up the chain that declares spawnAfterBreak, as a calibrated sensor
    // inherits its sensor's.
    let own: JavaMethod | undefined;
    for (let owner = javaBlockClassOf(javaId); owner !== undefined && own === undefined;) {
        own = pinnedJavaClass(owner).find((method) => method.name === 'spawnAfterBreak');
        owner = pinnedJavaClassFile(owner)?.superName;
    }
    // 26.4 gives the sculk blocks a `DropExperienceEntityBlock` whose factory passes the range in,
    // as a `DropExperienceBlock`'s does, where 26.3 builds it in their `spawnAfterBreak`.
    const operations =
        javaBlockIsA(javaId, 'DropExperienceBlock') || javaBlockIsA(javaId, 'DropExperienceEntityBlock')
            ? javaBlockFactoryOperations(javaId)
            : own === undefined
              ? []
              : javaOperations(own);
    for (let index = 0; index < operations.length; index += 1) {
        const operation = operations[index];
        if (operation?.kind !== 'call') continue;
        const before = (back: number) => {
            const previous = operations[index - back];
            return previous?.kind === 'number' ? previous.value : undefined;
        };
        if (operation.target === 'ConstantInt.of') {
            const value = before(1);
            if (value !== undefined) return { min: value, max: value };
        }
        if (operation.target === 'UniformInt.of') {
            const min = before(2);
            const max = before(1);
            if (min !== undefined && max !== undefined) return { min, max };
        }
    }
    return undefined;
};

/** Java's dot: a lone wire clicked so that it draws, and powers, no side. */
const REDSTONE_DOT = 'minecraft:redstone_wire[east=none,north=none,power=0,south=none,west=none]';

/**
 * Teaches a vector world what the server's host answers: the shape a wire draws from its
 * surroundings, and block tags.
 */
const answerAsServerHost: NonNullable<ShapeRunner['host']> = (dimension) => {
    const engine: WorldAccess = {
        getBlock: (position) => {
            const block = dimension.block(position);
            return { name: block.identifier, states: block.states };
        },
        setBlock: (position, to) => dimension.set(position, to.name, to.states),
        getBlockEntityData: () => undefined
    };
    Object.assign(dimension, {
        redstoneWireShape: (position: BlockPosition) => wireShapeOf(engine, position),
        hasBlockTag: (block: HookBlock, tag: string) => serverContent().tags.includes('block', tag, block.identifier)
    });
};

const shapeVectorMismatches = new Map<string, readonly ShapeMismatch[]>();

/** A shape vector block's updates that differ from Java's, computed once for the row and its classification. */
const shapeMismatchesOf = (javaId: string): readonly ShapeMismatch[] => {
    const cached = shapeVectorMismatches.get(javaId);
    if (cached !== undefined) return cached;
    const group = SHAPE_VECTOR_BLOCKS.get(javaId);
    const mismatches =
        group === undefined
            ? []
            : shapeMismatches(group, javaId, {
                  familyOf: familyOfBedrock,
                  host: answerAsServerHost,
                  // The server's BlockPhysics pops a block that rests on the ground once nothing
                  // is under it, beside what the block's family does.
                  engine: (dimension, at) => {
                      const block = dimension.block(at);
                      const below = dimension.block({ ...at, y: at.y - 1 });
                      if (needsSupport(block.identifier) && below.identifier === 'minecraft:air') {
                          dimension.set(at, 'minecraft:air', {});
                      }
                  }
              });
    shapeVectorMismatches.set(javaId, mismatches);
    return mismatches;
};

const placementVectorMismatches = new Map<string, readonly PlacementMismatch[]>();

/** A vector block's placements that differ from Java's, computed once for the row and its classification. */
const vectorMismatchesOf = (javaId: string): readonly PlacementMismatch[] => {
    const cached = placementVectorMismatches.get(javaId);
    if (cached !== undefined) return cached;
    const entry = PLACEMENT_VECTOR_BLOCKS.get(javaId);
    const mismatches =
        entry === undefined
            ? []
            : placementMismatches(entry.group, entry.member, {
                  decide: (held, input) => placementStateOf(serverContent(), held, input),
                  familyOf: familyOfBedrock,
                  host: answerAsServerHost
              });
    placementVectorMismatches.set(javaId, mismatches);
    return mismatches;
};

/** Minecraft yaws for a placer looking each horizontal way: 0 is south and 90 is west. */
const LOOKING: readonly (readonly [facing: string, yaw: number])[] = [
    ['south', 0],
    ['west', 90],
    ['north', 180],
    ['east', 270]
];

/** The clicks a placement scenario tries: each face, and a side low, at the middle and high. */
const CLICKS: readonly (readonly [face: BlockFace, y: number])[] = [
    ['up', 0.5],
    ['down', 0.5],
    ['north', 0.25],
    ['north', 0.5],
    ['north', 0.75]
];

/**
 * Places a block for every look direction and click, and compares each placed state with the
 * Bedrock state Java's state maps to, on the states Java's placement decides.
 */
const placementDifference = (
    subject: BlockSubject,
    java: (facing: string, face: BlockFace, y: number) => Readonly<Record<string, string>>
): string | undefined => {
    for (const [facing, yaw] of LOOKING) {
        for (const [face, y] of CLICKS) {
            const properties = { ...java(facing, face, y), waterlogged: 'false' };
            const mapped = javaBlockStateToBedrock(subject.javaId, properties);
            if (mapped.kind !== 'mapped') return `Java's ${JSON.stringify(properties)} maps to no Bedrock state`;
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.place(ORIGIN, {
                face,
                faceLocation: { x: 0.5, y, z: 0.5 },
                placedBy: { identifier: 'minecraft:player', position: { x: 0, y: 5, z: 0 }, yaw }
            });
            const placed = harness.block(ORIGIN).states;
            const differs = Object.entries(mapped.bedrock.states).find(
                ([name, value]) => paletteValue(placed[name]) !== paletteValue(value)
            );
            if (differs !== undefined) {
                return `looking ${facing} and clicking ${face} at ${y}, its ${differs[0]} is ${String(placed[differs[0]])}, Java's is ${String(differs[1])}`;
            }
        }
    }
    return undefined;
};

/**
 * Keeps each scenario's name as a literal, so {@link SCENARIO_ASPECTS} can require an entry for
 * every name at typecheck time instead of when the real-data suite loads.
 */
const defineBlockScenarios = <const Name extends string>(
    scenarios: readonly (BehaviorScenario<BlockSubject> & { readonly name: Name })[]
) => scenarios;

const blockScenarios = defineBlockScenarios([
    {
        name: 'family-matches-java-group',
        java: 'Every block in a Java behavior tag (doors, crops, saplings, small flowers, and so on) runs the matching server behavior family.',
        reference:
            'Java block tags under data/minecraft/tags/block, which group blocks by the class that implements them',
        subjects: () =>
            FAMILY_BY_TAG.flatMap(([tag, family]) =>
                tagMembers(tag)
                    // Azaleas sit in Java's sapling tag but only grow with bone meal, which flora handles.
                    .filter((subject) => !subject.javaId.endsWith('azalea'))
                    .map((subject) => ({ ...subject, expectedFamily: family }))
            ),
        idOf: (subject) => subject.javaId,
        // Which family a block runs is not its behavior, so a right answer evidences nothing.
        guard: true,
        covers: () => undefined,
        run: (subject) => {
            const actual = behaviorFor(subject.bedrock);
            return actual === subject.expectedFamily
                ? undefined
                : `it runs ${actual}, Java's grouping implies ${subject.expectedFamily}`;
        }
    },
    {
        name: 'hand-toggle',
        java: 'A door, trapdoor or fence gate opens and closes when a player uses it with an empty hand; iron doors and trapdoors need redstone.',
        reference: 'Java DoorBlock, TrapDoorBlock and FenceGateBlock useWithoutItem',
        subjects: () => [
            ...tagMembers('minecraft:doors'),
            ...tagMembers('minecraft:trapdoors'),
            ...tagMembers('minecraft:fence_gates')
        ],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            const handled = harness.interact(ORIGIN);
            const open = harness.dimension.stateAt(ORIGIN, 'open_bit') === true;
            const byHand = subject.javaId !== 'minecraft:iron_door' && subject.javaId !== 'minecraft:iron_trapdoor';
            if (byHand && !open) return `a bare hand did not open it (interact returned ${String(handled)})`;
            if (!byHand && open) return 'a bare hand opened an iron block';
            return undefined;
        }
    },
    {
        name: 'button-pulse',
        java: 'A button powers for 30 ticks (wood) or 20 ticks (stone) after a press, then releases.',
        reference: 'Java ButtonBlock ticksToStayPressed',
        subjects: () => tagMembers('minecraft:buttons'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.interact(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'button_pressed_bit') !== true) return 'pressing it did not power it';
            const wanted = subject.javaId.includes('stone') || subject.javaId.includes('blackstone') ? 20 : 30;
            const tick = harness.dimension.scheduled.at(-1);
            if (tick?.delay !== wanted)
                return `it scheduled its release after ${tick?.delay} ticks, Java uses ${wanted}`;
            harness.tick(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'button_pressed_bit') === true)
                return 'it stayed powered after its release tick';
            return undefined;
        }
    },
    {
        name: 'arrow-holds-button',
        java: "An arrow in a wooden button's block presses it, and the button stays down while the arrow stays there, checking again each 30 ticks; stone and polished blackstone buttons take no arrows.",
        reference:
            'Java ButtonBlock.entityInside, tick and checkPressed, and BlockSetType.canButtonBeActivatedByArrows',
        subjects: () => tagMembers('minecraft:buttons'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const wooden = tagMembers('minecraft:wooden_buttons').some((member) => member.javaId === subject.javaId);
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.addEntity('minecraft:arrow', ORIGIN);
            harness.stepOn(ORIGIN, { identifier: 'minecraft:arrow', position: ORIGIN });
            const pressed = harness.dimension.stateAt(ORIGIN, 'button_pressed_bit') === true;
            if (!wooden) return pressed ? 'an arrow pressed a button that takes none' : undefined;
            if (!pressed) return 'an arrow in it did not press it';
            harness.tick(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'button_pressed_bit') !== true)
                return 'it released with the arrow still in it';
            for (const entity of harness.dimension.entities) harness.dimension.removeEntity(entity.id);
            harness.tick(ORIGIN);
            return harness.dimension.stateAt(ORIGIN, 'button_pressed_bit') === true
                ? 'it stayed down once the arrow was gone'
                : undefined;
        }
    },
    {
        name: 'ravager-tramples-crops',
        java: 'A ravager walking through a crop breaks it while mobGriefing holds; any other entity, or a ravager with the rule off, leaves it.',
        reference: 'Java CropBlock.entityInside and PitcherCropBlock.entityInside',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'CropBlock') || javaBlockIsA(javaId, 'PitcherCropBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const left = (entity: string, griefing: boolean) => {
                const harness = bind(subject);
                Object.assign(harness.dimension, { mobGriefing: () => griefing });
                harness.dimension.set({ ...ORIGIN, y: ORIGIN.y - 1 }, 'minecraft:farmland');
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                harness.stepOn(ORIGIN, { identifier: entity, position: ORIGIN });
                return harness.dimension.identifierAt(ORIGIN) === subject.bedrock;
            };
            if (left('minecraft:ravager', true)) return 'a ravager walked through it and left it';
            if (!left('minecraft:zombie', true)) return 'a zombie broke it';
            return left('minecraft:ravager', false) ? undefined : 'a ravager broke it with mobGriefing off';
        }
    },
    {
        name: 'stood-on-blocks-step-on',
        java: "Entity.applyEffectsFromBlocks calls Block.stepOn every tick on the block under an entity on the ground, and only there: an entity walking into a block's space runs its entityInside. Redstone ore lights from stepOn unless the entity steps carefully, magma hurts a living entity that does not with hot_floor, a sculk shrieker shrieks for a player, and a sculk sensor that is inactive activates for anything but the warden.",
        reference:
            'Java RedStoneOreBlock.stepOn, MagmaBlock.stepOn, SculkShriekerBlock.stepOn and SculkSensorBlock.stepOn, read from the pinned jar; issue #4292',
        subjects: () =>
            named(
                'minecraft:redstone_ore',
                'minecraft:deepslate_redstone_ore',
                'minecraft:magma_block',
                'minecraft:sculk_shrieker',
                'minecraft:sculk_sensor',
                'minecraft:calibrated_sculk_sensor'
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // The nearest class up the chain that declares stepOn, as a calibrated sensor inherits
            // its sensor's. Block's own does nothing.
            let stepOn: JavaMethod | undefined;
            for (let owner = javaBlockClassOf(subject.javaId); owner !== undefined && stepOn === undefined;) {
                if (owner === 'net/minecraft/world/level/block/Block') break;
                stepOn = pinnedJavaClass(owner).find((method) => method.name === 'stepOn');
                owner = pinnedJavaClassFile(owner)?.superName;
            }
            if (stepOn === undefined) return 'Java runs nothing from stepOn for it';
            const calls = new Set(
                javaOperations(stepOn).flatMap((operation) => (operation.kind === 'call' ? [operation.target] : []))
            );
            const careful = calls.has('Entity.isSteppingCarefully');

            const ore = subject.javaId.endsWith('redstone_ore');
            const magma = subject.javaId === 'minecraft:magma_block';
            const shrieker = subject.javaId === 'minecraft:sculk_shrieker';
            const blows: string[] = [];
            const fresh = () => {
                const harness = bind(subject);
                harness.dimension.set(
                    ORIGIN,
                    subject.bedrock,
                    shrieker ? { active: false } : ore || magma ? {} : { sculk_sensor_phase: 0 }
                );
                Object.assign(harness.dimension, {
                    isLivingEntity: () => true,
                    hurtEntity: (_entity: number, _amount: number, damageType: string) => {
                        blows.push(damageType);
                        return true;
                    }
                });
                return harness;
            };
            const fired = (harness: FamilyHarness) =>
                ore
                    ? harness.dimension.identifierAt(ORIGIN) !== subject.bedrock
                    : magma
                      ? blows.length > 0
                      : shrieker
                        ? harness.dimension.stateAt(ORIGIN, 'active') === true
                        : harness.dimension.stateAt(ORIGIN, 'sculk_sensor_phase') === 1;
            const player = { identifier: 'minecraft:player', entityId: '1', position: ORIGIN };

            const walked = fresh();
            walked.stepOn(ORIGIN, player);
            if (fired(walked)) return 'walking into it ran what Java runs from stepOn';

            const stood = fresh();
            stood.standOn(ORIGIN, player);
            if (!fired(stood)) return 'standing on it did not run what Java runs from stepOn';
            if (magma && !calls.has('DamageSources.hotFloor'))
                return "Java's MagmaBlock.stepOn no longer deals hot_floor";
            if (magma && blows[0] !== 'minecraft:hot_floor') return `it dealt ${blows[0]}, Java deals hot_floor`;

            blows.length = 0;
            const sneaking = fresh();
            sneaking.standOn(ORIGIN, { ...player, sneaking: true });
            if (careful && fired(sneaking)) return 'a sneaking player set it off, which Java spares';
            if (!careful && !fired(sneaking)) return 'a sneaking player did not set it off, which Java does not spare';
            return undefined;
        }
    },
    {
        name: 'brittle-ice-cracks',
        java: 'Brittle ice cracks a stage under an entity standing on it, at most once per 24-tick tick it schedules, with the crack sound, then breaks into air with no drop and cracks the brittle ice around it. A player always cracks it, a living entity in #minecraft:does_not_break_brittle_ice never does, and anything else only while mobGriefing holds. Walking into it is not standing on it.',
        reference:
            'Java BrittleIceBlock.stepOn, shouldEntityIncreaseCracking, melt and getTickDelay, CrackingIceBlock.slightlyMelt and propagateMelting, and the does_not_break_brittle_ice entity type tag; issue #4270',
        subjects: () => named('minecraft:brittle_ice'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const holdsUp = new Set(
                content.tags.members('entity_type', 'minecraft:does_not_break_brittle_ice').flatMap((javaId) => {
                    const mapping = javaEntityTypeToBedrock(javaId);
                    return mapping.kind === 'mapped' || mapping.kind === 'passthrough' ? [mapping.bedrock] : [];
                })
            );
            const [heldUp] = [...holdsUp];
            if (heldUp === undefined) return 'Java tags no entity the server runs as one brittle ice holds up';
            const east = { ...ORIGIN, x: ORIGIN.x + 1 };
            const ice = (griefing: boolean) => {
                const harness = bind(subject);
                const queued = new Set<string>();
                const keyOf = ({ x, y, z }: BlockPosition) => `${x},${y},${z}`;
                const scheduleTick = harness.dimension.scheduleTick.bind(harness.dimension);
                Object.assign(harness.dimension, {
                    mobGriefing: () => griefing,
                    isLivingEntity: (identifier: string) => isJavaLivingEntity(identifier, content.entities.javaStats),
                    hasEntityTag: (identifier: string, tag: string) =>
                        tag === 'minecraft:does_not_break_brittle_ice' && holdsUp.has(identifier),
                    hasScheduledTick: (at: BlockPosition) => queued.has(keyOf(at)),
                    scheduleTick: (at: BlockPosition, delay: number) => {
                        queued.add(keyOf(at));
                        scheduleTick(at, delay);
                    }
                });
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                return { harness, runTicks: () => queued.clear() };
            };
            const age = (harness: FamilyHarness, at: BlockPosition = ORIGIN) => harness.dimension.stateAt(at, 'age');
            const on = (identifier: string) => ({ identifier, position: ORIGIN });

            const { harness, runTicks } = ice(false);
            harness.dimension.set(east, subject.bedrock, subject.states);
            harness.stepOn(ORIGIN);
            if (age(harness) !== 0) return 'a player walking into it cracked it';
            harness.standOn(ORIGIN, on(heldUp));
            if (age(harness) !== 0) return `${heldUp} standing on it cracked it`;
            harness.standOn(ORIGIN, on('minecraft:zombie'));
            if (age(harness) !== 0) return 'a zombie cracked it with mobGriefing off';
            for (const stage of [1, 2, 3]) {
                harness.standOn(ORIGIN);
                if (age(harness) !== stage) return `a player standing on it did not crack it to age ${stage}`;
                if (harness.dimension.scheduled.at(-1)?.delay !== 24) return 'its crack scheduled no 24-tick tick';
                harness.standOn(ORIGIN);
                if (age(harness) !== stage) return 'it cracked again before its scheduled tick ran';
                runTicks();
            }
            if (harness.dimension.sounds.filter((sound) => sound.name === 'block.brittle_ice.crack').length !== 3)
                return 'its three cracks did not each play block.brittle_ice.crack';
            harness.standOn(ORIGIN);
            if (harness.dimension.identifierAt(ORIGIN) !== 'minecraft:air') return 'it held after its last stage';
            if (harness.dimension.drops.length > 0) return 'it dropped something as it broke';
            if (age(harness, east) !== 1) return 'it broke without cracking the brittle ice beside it';

            const griefed = ice(true).harness;
            griefed.standOn(ORIGIN, on('minecraft:zombie'));
            return age(griefed) === 1 ? undefined : 'a zombie did not crack it with mobGriefing on';
        }
    },
    {
        name: 'pressure-plate-trigger',
        java: 'A pressure plate powers while an entity stands on it and releases once it is empty.',
        reference: 'Java BasePressurePlateBlock entityInside and tick',
        subjects: () => tagMembers('minecraft:pressure_plates'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.addEntity('minecraft:player', ORIGIN);
            harness.stepOn(ORIGIN);
            const powered = harness.dimension.stateAt(ORIGIN, 'redstone_signal');
            if (typeof powered !== 'number' || powered === 0) return 'an entity standing on it did not power it';
            for (const entity of harness.dimension.entities) harness.dimension.removeEntity(entity.id);
            harness.tick(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'redstone_signal') !== 0)
                return 'it stayed powered with nothing on it';
            return undefined;
        }
    },
    {
        name: 'pressure-plate-sensitivity',
        java: 'A stone or polished blackstone pressure plate senses only living entities, so a dropped item leaves it up, while every other plate senses any entity.',
        reference: 'Java PressurePlateBlock.getSignalStrength and BlockSetType pressurePlateSensitivity',
        subjects: () => tagMembers('minecraft:pressure_plates'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            Object.assign(harness.dimension, {
                isLivingEntity: (identifier: string) =>
                    isJavaLivingEntity(identifier, serverContent().entities.javaStats)
            });
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.addEntity('minecraft:item', ORIGIN);
            harness.stepOn(ORIGIN, { identifier: 'minecraft:item', position: ORIGIN });
            const powered = harness.dimension.stateAt(ORIGIN, 'redstone_signal') !== 0;
            const mobsOnly = /^minecraft:(stone|polished_blackstone)_pressure_plate$/.test(subject.javaId);
            if (mobsOnly && powered) return 'a dropped item powered it, Java senses only living entities';
            if (!mobsOnly && !powered) return 'a dropped item did not power it';
            return undefined;
        }
    },
    {
        name: 'pressure-plate-needs-ground',
        java: 'A pressure plate goes only on a block whose top face is rigid or holds a post at its center: stone or a fence, never another pressure plate.',
        reference: 'Java BasePressurePlateBlock.canSurvive',
        subjects: () => tagMembers('minecraft:pressure_plates'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            type Block = { identifier: string; states: Readonly<Record<string, string | number | boolean>> };
            // The server's own sturdiness, from the captured collision shapes.
            Object.assign(harness.dimension, {
                isFaceSturdy: (block: Block, face: BlockFace, type: SupportType) =>
                    isFaceSturdy({ name: block.identifier, states: block.states }, face, type)
            });
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            const grounds: readonly (readonly [string, boolean])[] = [
                ['minecraft:stone', true],
                ['minecraft:oak_fence', true],
                [subject.bedrock, false]
            ];
            for (const [ground, holds] of grounds) {
                harness.dimension.set(BELOW, ground);
                if (harness.beforePlace(ORIGIN) === holds)
                    return holds ? `it refused to go on ${ground}` : `it went on ${ground}`;
            }
            return undefined;
        }
    },
    {
        name: 'detector-rail-trigger',
        java: 'A detector rail powers while a minecart is on it, ignores anything else, and releases once the minecart has gone.',
        reference: 'Java DetectorRailBlock entityInside, checkPressed and tick',
        subjects: () => [subjectOf('minecraft:detector_rail')].flatMap((subject) => subject ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.addEntity('minecraft:player', ORIGIN);
            harness.stepOn(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'rail_data_bit') === true) return 'a player on it powered it';
            const cart = harness.dimension.addEntity('minecraft:minecart', ORIGIN);
            harness.stepOn(ORIGIN, { identifier: 'minecraft:minecart', position: ORIGIN });
            if (harness.dimension.stateAt(ORIGIN, 'rail_data_bit') !== true) return 'a minecart on it did not power it';
            harness.dimension.removeEntity(cart);
            harness.tick(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'rail_data_bit') !== false)
                return 'it stayed powered once the minecart had gone';
            return undefined;
        }
    },
    {
        name: 'detector-rail-comparator',
        java: "A comparator behind a powered detector rail reads what the minecart on it holds, not the rail's power, so a plain minecart gives it 0.",
        reference: 'Java DetectorRailBlock getAnalogOutputSignal and ComparatorBlock getInputSignal',
        subjects: () => [subjectOf('minecraft:detector_rail')].flatMap((subject) => subject ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const reading = detectorRailReading(subject, 'minecraft:minecart');
            return reading === 0 ? undefined : `a comparator reads ${reading}, Java 0`;
        }
    },
    {
        name: 'detector-rail-comparator-contents',
        java: "A comparator behind a powered detector rail reads how full a chest minecart on it is, 15 for one with a stack in every slot, and a command block minecart's success count.",
        reference:
            'Java DetectorRailBlock getAnalogOutputSignal and AbstractContainerMenu getRedstoneSignalFromContainer',
        subjects: () => [subjectOf('minecraft:detector_rail')].flatMap((subject) => subject ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const full = new Array<ItemDrop>(27).fill({ identifier: 'minecraft:stone', count: 64 });
            const chest = detectorRailReading(subject, 'minecraft:chest_minecart', { items: full });
            if (chest !== MAX_SIGNAL) return `a full chest minecart reads ${chest}, Java ${MAX_SIGNAL}`;
            const command = detectorRailReading(subject, 'minecraft:command_block_minecart', { successCount: 6 });
            return command === 6 ? undefined : `a command block minecart that succeeded 6 times reads ${command}`;
        }
    },
    {
        name: 'plant-needs-ground',
        java: 'A flower or sapling breaks and drops when the block it grows on is removed.',
        reference: 'Java BushBlock updateShape and canSurvive',
        subjects: () => [...tagMembers('minecraft:small_flowers'), ...tagMembers('minecraft:saplings')],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:grass_block');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.set(BELOW, 'minecraft:air');
            harness.neighborChanged(ORIGIN, 'down');
            if (harness.dimension.identifierAt(ORIGIN) !== 'minecraft:air')
                return 'it stayed in the air after its ground was removed';
            if (harness.dimension.drops.length === 0) return 'it broke without dropping an item';
            return undefined;
        }
    },
    {
        name: 'mushroom-needs-dark-or-mycelium',
        java: 'A small mushroom stays on stone in light below 13, breaks on stone in brighter light, and stays on mycelium in any light.',
        reference: 'Java MushroomBlock canSurvive and BushBlock updateShape',
        subjects: () => named('minecraft:brown_mushroom', 'minecraft:red_mushroom'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.setLight(ORIGIN, 12);
            harness.neighborChanged(ORIGIN, 'down');
            if (harness.dimension.identifierAt(ORIGIN) !== subject.bedrock) return 'it broke on stone in the dark';

            harness.dimension.set(BELOW, 'minecraft:mycelium');
            harness.dimension.setLight(ORIGIN, 15);
            harness.neighborChanged(ORIGIN, 'down');
            if (harness.dimension.identifierAt(ORIGIN) !== subject.bedrock) return 'it broke on mycelium in daylight';

            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.neighborChanged(ORIGIN, 'down');
            if (harness.dimension.identifierAt(ORIGIN) !== 'minecraft:air') return 'it stayed on stone in daylight';
            return undefined;
        }
    },
    {
        name: 'door-needs-ground',
        java: 'A door breaks and drops when the block below its lower half is removed.',
        reference: 'Java DoorBlock updateShape and canSurvive',
        subjects: () => tagMembers('minecraft:doors'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, upper_block_bit: false });
            harness.dimension.set({ ...ORIGIN, y: 6 }, subject.bedrock, { ...subject.states, upper_block_bit: true });
            harness.dimension.set(BELOW, 'minecraft:air');
            harness.neighborChanged(ORIGIN, 'down');
            if (harness.dimension.identifierAt(ORIGIN) !== 'minecraft:air') return 'its lower half stayed in the air';
            return undefined;
        }
    },
    {
        name: 'falls-without-support',
        java: 'Sand, gravel, concrete powder, anvils and the dragon egg fall when nothing holds them up.',
        reference: 'Java FallingBlock, ConcretePowderBlock, AnvilBlock and DragonEggBlock',
        subjects: () => [
            ...named(
                'minecraft:sand',
                'minecraft:red_sand',
                'minecraft:gravel',
                'minecraft:dragon_egg',
                'minecraft:suspicious_sand',
                'minecraft:suspicious_gravel'
            ),
            ...tagMembers('minecraft:concrete_powders'),
            ...tagMembers('minecraft:anvil')
        ],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.neighborChanged(ORIGIN, 'down');
            harness.tick(ORIGIN);
            const moved = harness.dimension.identifierAt(ORIGIN) !== subject.bedrock;
            // The engine's BlockPhysics also drops any block `falls` names, whatever its family does.
            if (!moved && harness.dimension.entities.length === 0 && !isFallingBlock(subject.bedrock))
                return 'it stayed in the air';
            return undefined;
        }
    },
    {
        name: 'falling-block-tick',
        java: 'A falling block schedules a tick two ticks out when a neighbor changes, and on that tick falls if the block under it lets it and stays if not.',
        reference: 'Java FallingBlock.updateShape, getDelayAfterPlace (2) and tick',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'FallingBlock') && !javaBlockIsA(javaId, 'BrushableBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const loose = bind(subject);
            loose.dimension.set(ORIGIN, subject.bedrock, subject.states);
            loose.neighborChanged(ORIGIN, 'down');
            const scheduled = loose.dimension.scheduled.at(-1);
            if (scheduled?.delay !== 2) return `a neighbor change scheduled ${String(scheduled?.delay)} ticks, Java 2`;
            loose.tick(ORIGIN);
            const fell =
                loose.dimension.identifierAt(ORIGIN) !== subject.bedrock || loose.dimension.entities.length > 0;
            if (!fell) return 'its tick left it in the air';

            const held = bind(subject);
            held.dimension.set(BELOW, 'minecraft:stone');
            held.dimension.set(ORIGIN, subject.bedrock, subject.states);
            held.tick(ORIGIN);
            return held.dimension.identifierAt(ORIGIN) === subject.bedrock ? undefined : 'it fell off stone';
        }
    },
    {
        name: 'crop-growth',
        java: 'A crop on moist farmland advances its growth stage on random ticks.',
        reference: 'Java CropBlock randomTick',
        subjects: () =>
            named(
                'minecraft:wheat',
                'minecraft:carrots',
                'minecraft:potatoes',
                'minecraft:beetroots',
                'minecraft:torchflower_crop'
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:farmland', { moisturized_amount: 7 });
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.setLight(ORIGIN, 15);
            harness.dimension.queueRandom(...Array.from({ length: 64 }, () => 0));
            const before = JSON.stringify(harness.block(ORIGIN).states);
            harness.randomTicks(ORIGIN, 32);
            if (JSON.stringify(harness.block(ORIGIN).states) === before) return 'its growth stage never advanced';
            return undefined;
        }
    },
    {
        name: 'ages-on-random-tick',
        java: 'A growing plant on the ground its Java class needs, in full light, takes a growth stage on a random tick whose roll passes: cocoa on a jungle log, nether wart on soul sand, a sweet berry bush, the melon and pumpkin stems and the pitcher crop, and a bamboo sapling grows bamboo.',
        reference:
            'Java CocoaBlock, NetherWartBlock, SweetBerryBushBlock, StemBlock, PitcherCropBlock and BambooSaplingBlock randomTick',
        subjects: () => named(...Object.keys(RANDOM_GROWTH_GROUND)),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            const ground = RANDOM_GROWTH_GROUND[subject.javaId];
            if (ground === undefined) return 'no ground recorded for it';
            harness.dimension.set(BELOW, ground.below, ground.states ?? {});
            if (ground.sides !== undefined) {
                for (const side of [
                    { x: 1, y: ORIGIN.y, z: 0 },
                    { x: -1, y: ORIGIN.y, z: 0 },
                    { x: 0, y: ORIGIN.y, z: 1 },
                    { x: 0, y: ORIGIN.y, z: -1 }
                ]) {
                    harness.dimension.set(side, ground.sides);
                }
            }
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.setLight(ORIGIN, 15);
            harness.dimension.setLight({ ...ORIGIN, y: ORIGIN.y + 1 }, 15);
            harness.dimension.queueRandom(...Array.from({ length: 256 }, () => 0));
            const before = JSON.stringify(harness.block(ORIGIN));
            harness.randomTicks(ORIGIN, 32);
            return JSON.stringify(harness.block(ORIGIN)) === before ? 'it never grew' : undefined;
        }
    },
    {
        name: 'potted-plant-returns',
        java: "Using an empty hand on a potted plant hands the player the plant and leaves the pot empty, as Java's FlowerPotBlock.useWithoutItem does, rather than dropping it on the ground.",
        reference: 'Java FlowerPotBlock.useWithoutItem',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaId.startsWith('minecraft:potted_'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // A potted azalea is `potted_azalea_bush`, and the plant in it plain `azalea`.
            const plant = javaBlockStateToBedrock(
                subject.javaId.replace('potted_', '').replace(/azalea_bush$/, 'azalea')
            );
            if (plant.kind !== 'mapped') return 'its plant maps to no Bedrock block';
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.setBlockData(ORIGIN, {
                capacity: 1,
                items: [{ identifier: plant.bedrock.name, count: 1 }]
            });
            const result = harness.interact(ORIGIN);
            const given = typeof result === 'object' ? result.givesItem : undefined;
            if (given?.identifier !== plant.bedrock.name) return `the player got ${given?.identifier ?? 'nothing'}`;
            if (harness.dimension.drops.length > 0) return 'the plant also dropped on the ground';
            return harness.dimension.getBlockData(ORIGIN)?.items?.[0] === undefined
                ? undefined
                : 'the pot kept its plant';
        }
    },
    {
        name: 'component-toggles',
        java: 'Using a comparator flips it between comparing and subtracting, using a daylight detector turns it between the day and the night sensor, and using a jukebox that holds a record pops the record out, while an empty one takes no click.',
        reference:
            'Java ComparatorBlock.useWithoutItem, DaylightDetectorBlock.useWithoutItem and JukeboxBlock.useWithoutItem',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) =>
                    ['ComparatorBlock', 'DaylightDetectorBlock', 'JukeboxBlock'].some((simple) =>
                        javaBlockIsA(javaId, simple)
                    )
                )
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            if (javaBlockIsA(subject.javaId, 'ComparatorBlock')) {
                const before = harness.dimension.stateAt(ORIGIN, 'output_subtract_bit');
                harness.interact(ORIGIN);
                return harness.dimension.stateAt(ORIGIN, 'output_subtract_bit') !== before
                    ? undefined
                    : 'using it left its mode as it was';
            }
            if (javaBlockIsA(subject.javaId, 'DaylightDetectorBlock')) {
                harness.interact(ORIGIN);
                return harness.dimension.identifierAt(ORIGIN) !== subject.bedrock
                    ? undefined
                    : 'using it left it the same sensor';
            }
            if (harness.interact(ORIGIN) !== undefined) return 'an empty jukebox took the click';
            harness.dimension.setBlockData(ORIGIN, {
                items: [{ identifier: 'minecraft:music_disc_cat', count: 1 }],
                capacity: 1
            });
            harness.interact(ORIGIN);
            return harness.dimension.drops.some((drop) => drop.drop.identifier === 'minecraft:music_disc_cat')
                ? undefined
                : 'using it kept its record';
        }
    },
    {
        name: 'fence-ties-leads',
        java: 'Clicking a fence ties the mobs the player leads near it to a knot on the fence, whatever the hand holds; with nothing tied the click is left to the item.',
        reference: 'Java FenceBlock.useWithoutItem and LeadItem.bindPlayerMobs',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'FenceBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const tieWith = (tied: boolean) => {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                const asked: string[] = [];
                Object.assign(harness.dimension, {
                    tieLeashes: (holder: string) => {
                        asked.push(holder);
                        return tied;
                    }
                });
                return { harness, asked };
            };
            const player = { identifier: 'minecraft:player', entityId: '7', position: { x: 2, y: 1, z: 0 } };
            const tying = tieWith(true);
            if (tying.harness.interact(ORIGIN, { player }) !== true) return 'a click with leashed mobs tied nothing';
            if (tying.asked[0] !== '7') return 'it tied the leads of someone other than the clicking player';
            const loose = tieWith(false);
            if (loose.harness.interact(ORIGIN, { player }) !== undefined)
                return 'a click with nothing to tie was taken';
            const lead = tieWith(true);
            return lead.harness.interact(ORIGIN, { player, itemStack: heldItem('minecraft:lead') }) === true
                ? undefined
                : 'a click with a lead in hand tied nothing';
        }
    },
    {
        name: 'sign-applicators',
        java: 'A dye colors the face of a written sign the player looks at and is spent only on a change, a glow ink sac makes it glow and an ink sac takes the glow away, none of them touches a blank face, and honeycomb waxes the sign so it takes nothing more.',
        reference:
            'Java SignBlock.useItemOn and useWithoutItem, DyeItem, GlowInkSacItem, InkSacItem and HoneycombItem tryApplyToSign',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'SignBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            const written = { text: 'hello', color: 'black', glowing: false };
            harness.dimension.setBlockData(ORIGIN, { sign: { waxed: false, front: written, back: written } });
            const player = {
                identifier: 'minecraft:player',
                position: { x: ORIGIN.x + 0.5, y: ORIGIN.y, z: ORIGIN.z + 4 }
            };
            const use = (item: string) => harness.interact(ORIGIN, { player, itemStack: heldItem(item) });
            const sign = () => signStateOf(harness.dimension.getBlockData(ORIGIN));
            const face = () => {
                const now = sign();
                return now.front.color !== 'black' || now.front.glowing ? now.front : now.back;
            };
            const spent = (result: ReturnType<typeof use>) =>
                typeof result === 'object' && result.consumesHeldItem === true;
            if (!spent(use('minecraft:red_dye')) || face().color !== 'red') return 'red dye did not color the face';
            if (spent(use('minecraft:red_dye'))) return 'a second red dye was spent on a face already red';
            use('minecraft:glow_ink_sac');
            if (!face().glowing) return 'a glow ink sac did not make the face glow';
            use('minecraft:ink_sac');
            if (sign().front.glowing || sign().back.glowing) return 'an ink sac left the face glowing';
            if (!spent(use('minecraft:honeycomb')) || !sign().waxed) return 'honeycomb did not wax it';
            if (spent(use('minecraft:blue_dye'))) return 'a waxed sign took a dye';
            return undefined;
        }
    },
    {
        name: 'projectile-hit-reactions',
        java: 'A burning projectile lights a candle and a campfire and primes TNT; a fast thrown trident breaks pointed dripstone; a projectile that may break blocks breaks a chorus flower; a projectile rings a bell and amethyst and tips a big dripleaf over.',
        reference:
            'Java onProjectileHit of AbstractCandleBlock, CampfireBlock, TntBlock, SpeleothemBlock, ChorusFlowerBlock, BellBlock, AmethystBlock and BigDripleafBlock',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => PROJECTILE_REACTING.some((simple) => javaBlockIsA(javaId, simple)))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            const is = (simple: string): boolean => javaBlockIsA(subject.javaId, simple);
            const state = (name: string) => harness.dimension.stateAt(ORIGIN, name);
            const gone = (): boolean => harness.dimension.identifierAt(ORIGIN) === 'minecraft:air';
            if (is('AbstractCandleBlock')) {
                harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, lit: false });
                harness.projectileHit(ORIGIN, { onFire: true });
                return state('lit') === true ? undefined : 'a burning arrow left it unlit';
            }
            if (is('CampfireBlock')) {
                harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, extinguished: true });
                harness.projectileHit(ORIGIN, { onFire: true });
                return state('extinguished') === false ? undefined : 'a burning arrow left it out';
            }
            if (is('TntBlock')) {
                harness.projectileHit(ORIGIN, { onFire: true });
                return gone() ? undefined : 'a burning arrow did not prime it';
            }
            if (is('SpeleothemBlock')) {
                harness.projectileHit(ORIGIN, { projectile: 'minecraft:thrown_trident', speed: 1 });
                return gone() ? undefined : 'a fast trident did not break it';
            }
            if (is('ChorusFlowerBlock')) {
                harness.projectileHit(ORIGIN);
                return gone() ? undefined : 'an arrow did not break it';
            }
            harness.projectileHit(ORIGIN);
            if (is('BellBlock')) return harness.dimension.bells.length === 1 ? undefined : 'an arrow did not ring it';
            if (is('BigDripleafBlock'))
                return state('big_dripleaf_tilt') === 'full_tilt' ? undefined : 'an arrow left it up';
            return harness.dimension.sounds.some((sound) => sound.name === 'block.amethyst_block.chime')
                ? undefined
                : 'an arrow did not ring it';
        }
    },
    {
        name: 'egg-hatches',
        java: 'Frogspawn hatches two to five tadpoles into its water on a scheduled tick 3600 to 12000 ticks after it is placed; a sniffer egg cracks twice on scheduled ticks and hatches a baby sniffer; a turtle egg on sand cracks twice on random ticks and hatches a baby turtle for each egg.',
        reference: 'Java FrogspawnBlock.onPlace and tick, SnifferEggBlock.onPlace and tick, TurtleEggBlock.randomTick',
        subjects: () => named('minecraft:frogspawn', 'minecraft:sniffer_egg', 'minecraft:turtle_egg'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.tag('minecraft:sand', 'minecraft:sand');
            harness.dimension.set(
                BELOW,
                subject.javaId === 'minecraft:frogspawn' ? 'minecraft:water' : 'minecraft:sand'
            );
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.queueRandom(...Array.from({ length: 64 }, () => 0));
            const born = (identifier: string) =>
                harness.dimension.entities.filter((entity) => entity.identifier === identifier);
            if (subject.javaId === 'minecraft:turtle_egg') {
                harness.randomTicks(ORIGIN, 3);
                const turtles = born('minecraft:turtle');
                if (turtles.length === 0) return 'three random ticks on sand hatched nothing';
                return turtles.every((turtle) => turtle.options?.event === 'minecraft:entity_born')
                    ? undefined
                    : 'it hatched a turtle that is not a baby';
            }
            harness.place(ORIGIN);
            const delay = harness.dimension.scheduled.at(-1)?.delay;
            if (delay === undefined) return 'placing it scheduled no tick';
            if (subject.javaId === 'minecraft:frogspawn') {
                if (delay < 3600 || delay >= 12_000)
                    return `it scheduled its hatching ${delay} ticks out, Java 3600 to 12000`;
                harness.tick(ORIGIN);
                const tadpoles = born('minecraft:tadpole').length;
                return tadpoles >= 2 && tadpoles <= 5 ? undefined : `it hatched ${tadpoles} tadpoles, Java 2 to 5`;
            }
            for (let tick = 0; tick < 3; tick += 1) harness.tick(ORIGIN);
            const sniffers = born('minecraft:sniffer');
            if (sniffers.length !== 1) return `it hatched ${sniffers.length} sniffers, Java one`;
            return sniffers[0]?.options?.event === 'minecraft:entity_born' ? undefined : 'it hatched an adult sniffer';
        }
    },
    {
        name: 'wind-burst-triggers',
        java: "A wind charge's burst presses a button, pulls a lever, swings a door, trapdoor or fence gate unless it is iron or powered, rings a bell and puts a lit candle out.",
        reference:
            'Java onExplosionHit of ButtonBlock, LeverBlock, DoorBlock, TrapDoorBlock, FenceGateBlock, BellBlock and AbstractCandleBlock, and BlockSetType.canOpenByWindCharge',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => WIND_TRIGGERED.some((simple) => javaBlockIsA(javaId, simple)))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            const is = (simple: string): boolean => javaBlockIsA(subject.javaId, simple);
            // Java's `BlockSetType.IRON` is the one set a wind charge cannot open.
            const iron = subject.javaId === 'minecraft:iron_door' || subject.javaId === 'minecraft:iron_trapdoor';
            if (is('DoorBlock'))
                harness.place(ORIGIN, { placedBy: { identifier: 'minecraft:player', position: ORIGIN } });
            if (is('AbstractCandleBlock'))
                harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, lit: true });
            harness.explosionHit(ORIGIN);
            const state = (name: string) => harness.dimension.stateAt(ORIGIN, name);
            if (is('ButtonBlock')) return state('button_pressed_bit') === true ? undefined : 'the burst left it up';
            if (is('LeverBlock')) return state('open_bit') === true ? undefined : 'the burst left it off';
            if (is('BellBlock')) {
                return harness.dimension.sounds.some((sound) => sound.name === 'block.bell.hit')
                    ? undefined
                    : 'the burst did not ring it';
            }
            if (is('AbstractCandleBlock')) return state('lit') === false ? undefined : 'the burst left it lit';
            const opened = state('open_bit') === true;
            if (iron) return opened ? 'the burst opened an iron one' : undefined;
            return opened ? undefined : 'the burst left it shut';
        }
    },
    {
        name: 'chest-blocked-from-above',
        java: "A chest, trapped chest, copper chest or ender chest stays shut when a block that conducts redstone sits on it, and opens when air does, as Java's ChestBlock.isChestBlockedAt and EnderChestBlock.useWithoutItem decide.",
        reference: 'Java ChestBlock.isBlockedChestByBlock and EnderChestBlock.useWithoutItem',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'ChestBlock') || javaBlockIsA(javaId, 'EnderChestBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            // The server's world answers from the engine's conductor table.
            Object.assign(harness.dimension, {
                redstoneConductor: (position: typeof ORIGIN) => {
                    const block = harness.dimension.block(position);
                    return isRedstoneConductor({ name: block.identifier, states: block.states });
                }
            });
            if (chestOpeningBlocked(harness.dimension, harness.block(ORIGIN))) return 'it stays shut under air';
            harness.dimension.set({ ...ORIGIN, y: ORIGIN.y + 1 }, 'minecraft:stone');
            return chestOpeningBlocked(harness.dimension, harness.block(ORIGIN)) ? undefined : 'it opens under stone';
        }
    },
    {
        name: 'bed-follows-dimension-rule',
        java: "Using a bed in each vanilla dimension does what that dimension type's rule for the bed's class says: a BedBlock follows bed_rule and a StrawBedBlock straw_bed_rule, setting a spawn unless can_set_spawn is never and blowing up where destroy_on_use is set.",
        reference: 'Java BedBlock.useWithoutItem and the 26.3 dimension_type bed_rule and straw_bed_rule attributes',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'AbstractBedBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const attribute = javaBlockIsA(subject.javaId, 'StrawBedBlock')
                ? 'minecraft:gameplay/straw_bed_rule'
                : 'minecraft:gameplay/bed_rule';
            const wrong = Object.entries(Dimensions).flatMap(([name, type]) => {
                const rule = type.java.attributes.get(attribute);
                const fields: Readonly<Record<string, unknown>> =
                    typeof rule === 'object' && rule !== null ? Object.fromEntries(Object.entries(rule)) : {};
                const setsSpawn = fields['can_set_spawn'] !== 'never';
                const explodes = fields['destroy_on_use'] === true;
                const differences: string[] = [];
                if (respawnBlockWorksIn(subject.bedrock, type.java.attributes) !== setsSpawn) {
                    differences.push(`${name} ${setsSpawn ? 'sets no spawn' : 'sets a spawn'}`);
                }
                if (respawnBlockExplodesIn(subject.bedrock, type.java.attributes) !== explodes) {
                    differences.push(`${name} ${explodes ? 'does not blow up' : 'blows up'}`);
                }
                return differences;
            });
            return wrong.length === 0 ? undefined : wrong.join('; ');
        }
    },
    {
        name: 'opens-its-menu',
        java: "Using a block whose Java class opens a menu opens that menu's screen: a chest, barrel, ender chest or shulker box its container, a furnace, smoker or blast furnace its own, and each workstation, dispenser, hopper, beacon, crafter and command block the screen of its kind.",
        reference: 'Each Java block class useWithoutItem that calls Player.openMenu',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => MENU_SCREENS.some(([simple]) => javaBlockIsA(javaId, simple)))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const expected = MENU_SCREENS.find(([simple]) => javaBlockIsA(subject.javaId, simple))?.[1](subject.javaId);
            const screen = blockContainerOf(subject.bedrock)?.screen;
            if (screen === expected) return undefined;
            return `it opens ${screen === undefined ? 'nothing' : WindowTypes[screen]}, Java ${expected === undefined ? 'nothing' : WindowTypes[expected]}`;
        }
    },
    {
        name: 'single-block-use',
        java: 'Using a block does what its Java class does: a cave vine with berries gives one glow berry and loses them, a redstone ore lights, and a dragon egg moves away.',
        reference: 'Java CaveVines.use, RedStoneOreBlock.useItemOn and DragonEggBlock.useWithoutItem',
        subjects: () => Object.keys(SINGLE_BLOCK_USES).flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const use = SINGLE_BLOCK_USES[subject.javaId];
            if (use === undefined) return 'no use recorded for it';
            const start = javaBlockStateToBedrock(subject.javaId, use.properties ?? {});
            if (start.kind !== 'mapped') return 'its state maps to no Bedrock block';
            const harness = bind({ ...subject, bedrock: start.bedrock.name, states: start.bedrock.states });
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set({ ...ORIGIN, y: ORIGIN.y + 1 }, 'minecraft:stone');
            harness.dimension.set(ORIGIN, start.bedrock.name, start.bedrock.states);
            harness.interact(ORIGIN);
            return use.check(harness);
        }
    },
    {
        name: 'waterlogged-by-two-sources',
        java: 'A waterloggable block between two water sources over solid ground takes the source water its spread makes there, as LiquidBlockContainer.placeLiquid does.',
        reference:
            'Java FlowingFluid.spreadTo and getNewLiquid, SimpleWaterloggedBlock.canPlaceLiquid and placeLiquid; issue #3093',
        subjects: () => named('minecraft:stone_slab'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const world = fluidWorld();
            const west = { ...ORIGIN, x: ORIGIN.x - 1 };
            const east = { ...ORIGIN, x: ORIGIN.x + 1 };
            world.set(ORIGIN, subject.bedrock, subject.states);
            world.set(west, 'minecraft:water', { liquid_depth: 0 });
            world.set(east, 'minecraft:water', { liquid_depth: 0 });
            spreadLiquid(world, world.block(west));
            if (world.getLiquid(ORIGIN)?.identifier !== 'minecraft:water') {
                return 'the block between two sources was not waterlogged';
            }
            return undefined;
        },
        classify: () => ({
            kind: 'defect',
            reason: 'Flowing water never enters a waterloggable block here, and nothing writes the liquid layer at runtime, so a spread cannot waterlog one.'
        })
    },
    {
        name: 'source-forms-on-solid-ground',
        java: 'Water between two sources becomes a source over any block whose legacy solid flag is on, such as soul sand, a cactus or a slab, not only over a full cube.',
        reference: 'Java FlowingFluid.getNewLiquid and BlockStateBase.isSolid; issue #3783',
        subjects: () => named('minecraft:soul_sand', 'minecraft:cactus', 'minecraft:stone_slab'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const world = fluidWorld();
            world.set(BELOW, subject.bedrock, subject.states);
            const west = { ...ORIGIN, x: ORIGIN.x - 1 };
            world.set(west, 'minecraft:water', { liquid_depth: 0 });
            world.set({ ...ORIGIN, x: ORIGIN.x + 1 }, 'minecraft:water', { liquid_depth: 0 });
            spreadLiquid(world, world.block(west));
            if (world.identifierAt(ORIGIN) !== 'minecraft:water') return 'the water between the sources stayed flowing';
            return undefined;
        }
    },
    {
        name: 'bottom-slab-holds-water',
        java: "A waterlogged bottom slab's full bottom face keeps its water from flowing down into the air below.",
        reference: 'Java FlowingFluid.canPassThroughWall over the block shapes; issue #3093',
        subjects: () => named('minecraft:stone_slab'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const world = fluidWorld();
            const below = { ...ORIGIN, y: ORIGIN.y - 1 };
            world.set(below, 'minecraft:air');
            world.set(ORIGIN, subject.bedrock, subject.states);
            world.setLiquid(ORIGIN, 'minecraft:water');
            spreadLiquid(world, { ...world.block(ORIGIN), identifier: 'minecraft:water', states: {} });
            if (world.identifierAt(below) !== 'minecraft:air')
                return 'its water flowed down through the full bottom face';
            return undefined;
        },
        classify: () => ({
            kind: 'defect',
            reason: 'Fluid rules treat a block as a full cube or as open, so a bottom slab lets its water out of its full bottom face.'
        })
    },
    {
        name: 'top-slab-lets-water-down',
        java: "A waterlogged top slab's open bottom half lets its water flow down into the air below.",
        reference: 'Java FlowingFluid.canPassThroughWall over the block shapes; issue #4269',
        subjects: () => tagMembers('minecraft:slabs'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const world = fluidWorld();
            const below = { ...ORIGIN, y: ORIGIN.y - 1 };
            world.set(below, 'minecraft:air');
            world.set(ORIGIN, subject.bedrock, { ...subject.states, 'minecraft:vertical_half': 'top' });
            world.setLiquid(ORIGIN, 'minecraft:water');
            spreadLiquid(world, { ...world.block(ORIGIN), identifier: 'minecraft:water', states: {} });
            // Java's falling water is a flowing water state, which Bedrock calls flowing_water.
            if (world.identifierAt(below) !== 'minecraft:flowing_water')
                return 'its water did not flow down past the open bottom half';
            return undefined;
        }
    },
    {
        name: 'grass-spread',
        java: 'A grass or mycelium block in light 9 or more makes four attempts at a random block within one across, three below and one above, and spreads onto dirt there.',
        reference: 'Java SpreadingSnowyBlock randomTick and canPropagate; issue #3092',
        subjects: () => named('minecraft:grass_block', 'minecraft:mycelium'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            const target = { x: ORIGIN.x + 1, y: ORIGIN.y - 1, z: ORIGIN.z + 1 };
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.set(target, 'minecraft:dirt');
            harness.dimension.setLight({ ...ORIGIN, y: ORIGIN.y + 1 }, 15);
            harness.dimension.setLight({ ...target, y: target.y + 1 }, 15);
            // Java's three nextInt draws of an attempt: 0.9 gives +1 across, 0.5 gives -1 down.
            harness.dimension.queueRandom(...Array.from({ length: 4 }, () => [0.9, 0.5, 0.9]).flat());
            harness.randomTick(ORIGIN);
            if (harness.dimension.identifierAt(target) !== subject.bedrock) {
                return 'it did not spread onto the dirt one across and one below';
            }
            return undefined;
        }
    },
    {
        name: 'growing-plant-head',
        java: 'A growing plant head younger than 25 grows one block in its direction on a random tick, into the block its plant grows into, and its body does not grow.',
        reference:
            'Java GrowingPlantHeadBlock randomTick and its CaveVinesBlock, KelpBlock, TwistingVinesBlock and WeepingVinesBlock subclasses; issue #3091',
        subjects: () =>
            named('minecraft:cave_vines', 'minecraft:kelp', 'minecraft:twisting_vines', 'minecraft:weeping_vines'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const grows = GROWING_PLANT_HEADS[subject.javaId];
            if (grows === undefined) return 'no growth direction is recorded for this head';
            const harness = bind(subject);
            const target = { ...ORIGIN, y: ORIGIN.y + (grows.direction === 'up' ? 1 : -1) };
            if (grows.into === 'water') harness.dimension.set(target, 'minecraft:water', { liquid_depth: 0 });
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, [grows.ageState]: 0 });
            // Every draw passes Java's growPerTickProbability, and a cave vine's berry chance too.
            harness.dimension.queueRandom(...Array.from({ length: 8 }, () => 0.05));
            harness.randomTick(ORIGIN);
            const grown = harness.dimension.identifierAt(target);
            if (grown === 'minecraft:air' || grown === 'minecraft:water')
                return 'the head did not grow on a random tick';
            if (grown !== subject.bedrock && grown !== grows.alsoGrows)
                return `the head grew ${grown} rather than more of itself`;
            if (harness.block(target).states[grows.ageState] !== 1) return 'the grown head is not one year older';
            return undefined;
        }
    },
    {
        name: 'growing-plant-body-cut',
        java: 'A growing plant body whose plant beyond it is cut away becomes the head, at an age drawn afresh below 25; a head whose neighbor beyond it changes keeps its age.',
        reference: 'Java GrowingPlantBodyBlock.updateShape and GrowingPlantHeadBlock.getStateForPlacement; issue #3993',
        subjects: () =>
            named(
                'minecraft:cave_vines_plant',
                'minecraft:kelp_plant',
                'minecraft:twisting_vines_plant',
                'minecraft:weeping_vines_plant'
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const head = Object.entries(GROWING_PLANT_HEADS).find(([javaId]) => `${javaId}_plant` === subject.javaId);
            if (head === undefined) return 'no growth direction is recorded for this body';
            const [, grows] = head;
            const harness = bind(subject);
            const beyond = { ...ORIGIN, y: ORIGIN.y + (grows.direction === 'up' ? 1 : -1) };
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, [grows.ageState]: 3 });
            const plant = harness.block(ORIGIN);
            const cutTo = grows.into === 'water' ? 'minecraft:water' : 'minecraft:air';
            harness.dimension.set(beyond, cutTo, grows.into === 'water' ? { liquid_depth: 0 } : {});
            // Java's RandomSource.nextInt(25) landing on 10.
            harness.dimension.queueRandom(0.41);
            harness.neighborChanged(ORIGIN, grows.direction, harness.block(beyond), { ...plant, position: beyond });
            const cut = harness.block(ORIGIN);
            if (cut.states[grows.ageState] !== 10)
                return 'the body did not take a fresh age when the plant beyond it went';

            // The new head's neighbor beyond changes again, from something not of the plant: it
            // is a head already and keeps its age.
            harness.dimension.queueRandom(0.81);
            harness.neighborChanged(ORIGIN, grows.direction, harness.block(beyond), {
                ...harness.block(beyond),
                identifier: 'minecraft:stone',
                states: {}
            });
            if (harness.block(ORIGIN).states[grows.ageState] !== 10) return 'a head took a fresh age';
            return undefined;
        }
    },
    {
        name: 'leaves-decay',
        java: 'Leaves with no log within six blocks and not placed by a player decay and drop.',
        reference: 'Java LeavesBlock randomTick and decaying',
        subjects: () => tagMembers('minecraft:leaves'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, {
                ...subject.states,
                persistent_bit: false,
                update_bit: true
            });
            harness.dimension.queueRandom(...Array.from({ length: 16 }, () => 0));
            harness.randomTicks(ORIGIN, 4);
            if (harness.dimension.identifierAt(ORIGIN) === subject.bedrock) return 'isolated leaves never decayed';
            return undefined;
        }
    },
    {
        name: 'leaves-distance',
        java: 'Leaves keep their distance from the nearest log through other leaves up to 7, which their scheduled tick sets after a neighbor changes: a leaf six from a log stays, one seven away decays on a random tick, and one whose log is gone decays.',
        reference: 'Java LeavesBlock.tick, updateDistance and decaying',
        subjects: () => tagMembers('minecraft:leaves'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const leaf = { ...subject.states, persistent_bit: false, update_bit: true };
            const line = (count: number) => {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, 'minecraft:oak_log');
                for (let step = 1; step <= count; step += 1) {
                    harness.dimension.set({ ...ORIGIN, x: ORIGIN.x + step }, subject.bedrock, leaf);
                }
                harness.dimension.queueRandom(...Array.from({ length: 16 }, () => 0.99));
                return harness;
            };
            const six = line(6);
            const sixth = { ...ORIGIN, x: ORIGIN.x + 6 };
            six.neighborChanged(sixth, 'west');
            six.tick(sixth);
            six.randomTick(sixth);
            if (six.dimension.identifierAt(sixth) !== subject.bedrock) return 'a leaf six from a log decayed';

            const seven = line(7);
            const seventh = { ...ORIGIN, x: ORIGIN.x + 7 };
            seven.neighborChanged(seventh, 'west');
            seven.tick(seventh);
            seven.randomTick(seventh);
            if (seven.dimension.identifierAt(seventh) === subject.bedrock) return 'a leaf seven from a log stayed';

            const cut = line(1);
            const first = { ...ORIGIN, x: ORIGIN.x + 1 };
            cut.dimension.set(ORIGIN, 'minecraft:air');
            cut.neighborChanged(first, 'west');
            cut.tick(first);
            cut.randomTick(first);
            return cut.dimension.identifierAt(first) === subject.bedrock ? 'a leaf whose log went stayed' : undefined;
        }
    },
    {
        name: 'coral-dies-dry',
        java: 'Living coral with no water in it or on any side gets 60 to 99 ticks after it is placed or a neighbor changes, and its tick turns it into its dead form unless it found water in the meantime.',
        reference:
            'Java BaseCoralPlantTypeBlock.tryScheduleDieTick and scanForWater, and CoralBlock, CoralPlantBlock, CoralFanBlock and CoralWallFanBlock tick',
        subjects: () => [
            ...tagMembers('minecraft:coral_blocks'),
            ...tagMembers('minecraft:corals'),
            ...tagMembers('minecraft:wall_corals')
        ],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const dead = subjectOf(subject.javaId.replace('minecraft:', 'minecraft:dead_'));
            if (dead === undefined) return `${subject.javaId} has no dead form`;
            const grown = () => {
                const harness = bind(subject);
                // Stone below and round it holds up a plant, a fan and a wall fan whichever way it faces.
                for (const [x, y, z] of [
                    [0, -1, 0],
                    [0, 0, -1],
                    [0, 0, 1],
                    [1, 0, 0],
                    [-1, 0, 0]
                ] as const) {
                    harness.dimension.set({ x: ORIGIN.x + x, y: ORIGIN.y + y, z: ORIGIN.z + z }, 'minecraft:stone');
                }
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                return harness;
            };

            const dry = grown();
            dry.dimension.queueRandom(0.99);
            dry.neighborChanged(ORIGIN, 'up');
            const delay = dry.dimension.scheduled.find((tick) => tick.position.y === ORIGIN.y)?.delay;
            if (delay !== 99) return `dry coral got ${delay ?? 'no'} ticks, not 99`;
            dry.tick(ORIGIN);
            if (dry.dimension.identifierAt(ORIGIN) !== dead.bedrock) return 'dry coral lived through its tick';

            const wet = grown();
            wet.dimension.set({ ...ORIGIN, y: ORIGIN.y + 1 }, 'minecraft:water');
            wet.neighborChanged(ORIGIN, 'up');
            if (wet.dimension.scheduled.length > 0) return 'coral beside water was given ticks to die';
            wet.tick(ORIGIN);
            return wet.dimension.identifierAt(ORIGIN) === subject.bedrock ? undefined : 'coral beside water died';
        }
    },
    {
        name: 'rod-strike-pulse',
        java: 'A lightning rod that lightning strikes powers for the 8 ticks LightningRodBlock.onLightningStrike schedules, and its tick turns it off again.',
        reference: 'Java LightningRodBlock.onLightningStrike and tick, read from the pinned jar',
        subjects: () =>
            named(
                ...['', 'exposed_', 'weathered_', 'oxidized_'].flatMap((stage) => [
                    `minecraft:${stage}lightning_rod`,
                    `minecraft:waxed_${stage}lightning_rod`
                ])
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const strike = pinnedJavaClass('net/minecraft/world/level/block/LightningRodBlock').find(
                (method) => method.name === 'onLightningStrike'
            );
            if (strike === undefined) return 'the pinned LightningRodBlock declares no onLightningStrike';
            const numbers = javaOperations(strike).flatMap((operation) =>
                operation.kind === 'number' ? [operation.value] : []
            );
            if (!numbers.includes(ROD_POWER_TICKS)) return `Java's rod no longer powers for ${ROD_POWER_TICKS} ticks`;

            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, powered_bit: false });
            strikeLightning(harness.dimension, { ...ORIGIN, y: ORIGIN.y + 1 }, false);
            if (harness.dimension.stateAt(ORIGIN, 'powered_bit') !== true) return 'the strike left the rod unpowered';
            const tick = harness.dimension.scheduled.find((entry) => entry.position.y === ORIGIN.y);
            if (tick?.delay !== ROD_POWER_TICKS) return `the rod scheduled its tick after ${tick?.delay} ticks`;
            harness.tick(ORIGIN);
            return harness.dimension.stateAt(ORIGIN, 'powered_bit') === false
                ? undefined
                : 'the rod stayed powered after its tick';
        }
    },
    {
        name: 'growing-plant-falls-a-tick-later',
        java: 'Kelp and the cave, twisting and weeping vines check their support a tick after the block they grow from changes, so a severed plant falls a block a tick, and one whose support came back stays.',
        reference:
            'Java GrowingPlantHeadBlock and GrowingPlantBodyBlock updateShape, and GrowingPlantBlock tick and canSurvive',
        subjects: () =>
            named(
                ...['kelp', 'cave_vines', 'twisting_vines', 'weeping_vines'].flatMap((plant) => [
                    `minecraft:${plant}`,
                    `minecraft:${plant}_plant`
                ])
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const hangs = subject.javaId.includes('cave_vines') || subject.javaId.includes('weeping');
            const from = { ...ORIGIN, y: ORIGIN.y + (hangs ? 1 : -1) };
            const support = subject.javaId.includes('kelp') ? 'minecraft:sand' : 'minecraft:stone';
            const severed = bind(subject);
            severed.dimension.set(ORIGIN, subject.bedrock, subject.states);
            severed.neighborChanged(ORIGIN, hangs ? 'up' : 'down');
            if (severed.dimension.identifierAt(ORIGIN) !== subject.bedrock) return 'it broke before its tick';
            const tick = severed.dimension.scheduled.find((entry) => entry.position.y === ORIGIN.y);
            if (tick?.delay !== 1) return `it checked its support after ${tick?.delay ?? 'no'} ticks, Java waits 1`;
            severed.tick(ORIGIN);
            if (severed.dimension.identifierAt(ORIGIN) === subject.bedrock) return 'it stayed without support';

            const mended = bind(subject);
            mended.dimension.set(ORIGIN, subject.bedrock, subject.states);
            mended.neighborChanged(ORIGIN, hangs ? 'up' : 'down');
            mended.dimension.set(from, support);
            mended.tick(ORIGIN);
            return mended.dimension.identifierAt(ORIGIN) === subject.bedrock
                ? undefined
                : 'it broke although its support came back';
        }
    },
    {
        name: 'cauldron-takes-a-drip',
        java: "A stalactite under a water or lava source gives the cauldron below its tip a tick 50 ticks plus the drop's fall later, which fills an empty cauldron a level of water or whole with lava and tops up one holding water; a cauldron of lava or powder snow takes no drip.",
        reference:
            "Java PointedDripstoneBlock.maybeTransferFluid (26.4 reads the odds from the fluid's properties in Fluids), AbstractCauldronBlock.tick and receiveStalactiteDrip, read from the pinned jar",
        subjects: () =>
            named(
                'minecraft:cauldron',
                'minecraft:water_cauldron',
                'minecraft:lava_cauldron',
                'minecraft:powder_snow_cauldron'
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const transfer = pinnedJavaClass('net/minecraft/world/level/block/PointedDripstoneBlock').find(
                (method) => method.name === 'maybeTransferFluid'
            );
            if (transfer === undefined) return 'the pinned PointedDripstoneBlock declares no maybeTransferFluid';
            // 26.3 pushes each fluid's odds in maybeTransferFluid; 26.4 reads them from the fluid,
            // whose properties Fluids.<clinit> builds.
            const fluids = pinnedJavaClass('net/minecraft/world/level/material/Fluids').find(
                (method) => method.name === '<clinit>'
            );
            const numbers = [transfer, ...(fluids === undefined ? [] : [fluids])].flatMap((method) =>
                javaOperations(method).flatMap((operation) => (operation.kind === 'number' ? [operation.value] : []))
            );
            for (const odds of [WATER_DRIP_CHANCE, LAVA_DRIP_CHANCE, 50]) {
                if (!numbers.includes(odds)) return `Java's maybeTransferFluid no longer uses ${odds}`;
            }

            const javaLevel = (at: typeof ORIGIN, harness: FamilyHarness) => {
                const block = harness.dimension.getBlock(at);
                const java = block === undefined ? undefined : bedrockBlockStateToJava(block.identifier, block.states);
                return java?.kind === 'mapped' ? java.java : undefined;
            };
            for (const source of ['minecraft:water', 'minecraft:lava'] as const) {
                const harness = bind(subject);
                const world = harness.dimension;
                world.set({ ...ORIGIN, y: ORIGIN.y + 6 }, source, { liquid_depth: 0 });
                world.set({ ...ORIGIN, y: ORIGIN.y + 5 }, 'minecraft:stone');
                world.set({ ...ORIGIN, y: ORIGIN.y + 4 }, 'minecraft:pointed_dripstone', {
                    hanging: true,
                    dripstone_thickness: 'tip'
                });
                world.set(ORIGIN, subject.bedrock, subject.states);
                const before = javaLevel(ORIGIN, harness);
                const stalactite = world.getBlock({ ...ORIGIN, y: ORIGIN.y + 4 });
                if (stalactite === undefined) return 'the stalactite went missing';
                const drip = transferDripstoneFluid(world, stalactite, 0, cauldronTakesDrip);

                const fluid = source === 'minecraft:water' ? 'water' : 'lava';
                const takes =
                    subject.javaId === 'minecraft:cauldron' ||
                    (subject.javaId === 'minecraft:water_cauldron' && fluid === 'water');
                if (!takes) {
                    if (drip !== undefined) return `a ${fluid} drip went for a cauldron that takes none`;
                    continue;
                }
                if (drip?.kind !== 'cauldron' || drip.delay !== 54)
                    return `a ${fluid} drip gave the cauldron ${drip?.kind === 'cauldron' ? drip.delay : 'no'} ticks, Java gives 54`;
                harness.tick(ORIGIN);
                const after = javaLevel(ORIGIN, harness);
                const wanted =
                    subject.javaId === 'minecraft:cauldron'
                        ? fluid === 'water'
                            ? { name: 'minecraft:water_cauldron', level: '1' }
                            : { name: 'minecraft:lava_cauldron', level: undefined }
                        : { name: 'minecraft:water_cauldron', level: String(Number(before?.properties['level']) + 1) };
                if (after?.name !== wanted.name || after.properties['level'] !== wanted.level)
                    return `a ${fluid} drip made ${after?.name}[level=${after?.properties['level']}], Java makes ${wanted.name}[level=${wanted.level}]`;
            }
            return undefined;
        }
    },
    {
        name: 'speleothem-grows',
        java: "A stalactite hanging from the block its kind grows on, with a water source on top of that block for pointed dripstone, grows at SpeleothemBlock.randomTick's chance while its column is no longer than seven blocks for dripstone and two for a sulfur spike: a coin either lengthens its tip or grows a stalagmite on the first block below that holds one. Pointed dripstone's tick also drips the fluid above it.",
        reference:
            'Java SpeleothemBlock.randomTick and growStalactiteOrStalagmiteIfPossible, PointedDripstoneBlock.canGrow and maybeTransferFluid, read from the pinned jar',
        subjects: () => named('minecraft:pointed_dripstone', 'minecraft:sulfur_spike'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const tick = pinnedJavaClass('net/minecraft/world/level/block/SpeleothemBlock').find(
                (method) => method.name === 'randomTick'
            );
            const odds =
                tick === undefined
                    ? []
                    : javaOperations(tick).flatMap((operation) =>
                          operation.kind === 'number' ? [operation.value] : []
                      );
            if (!odds.some((value) => Math.abs(value - SPELEOTHEM_GROWTH_CHANCE) < 1e-9))
                return `Java's SpeleothemBlock.randomTick no longer grows at ${SPELEOTHEM_GROWTH_CHANCE}`;

            const dripstone = subject.javaId === 'minecraft:pointed_dripstone';
            const base = javaBlockStateToBedrock(dripstone ? 'minecraft:dripstone_block' : 'minecraft:sulfur');
            if (base.kind !== 'mapped') return 'the block it grows on has no Bedrock spelling';
            // findTip looks for the tip within the growth length less one below the top, so a column
            // as long as the growth length still grows a block: eight for dripstone, three for a spike.
            const longest = (dripstone ? 7 : 2) + 1;
            const cave = () => {
                const harness = bind(subject);
                const ceiling = { ...ORIGIN, y: ORIGIN.y + 12 };
                harness.dimension.set({ ...ceiling, y: ceiling.y + 1 }, 'minecraft:water', { liquid_depth: 0 });
                harness.dimension.set(ceiling, base.bedrock.name, base.bedrock.states);
                harness.dimension.set(ORIGIN, 'minecraft:stone');
                const top = { ...ceiling, y: ceiling.y - 1 };
                harness.dimension.set(top, subject.bedrock, { hanging: true, dripstone_thickness: 'tip' });
                return { harness, top };
            };
            // The drip's draw, which only pointed dripstone's tick makes, ahead of the growth roll.
            const draws = (...rest: number[]) => (dripstone ? [0.99, ...rest] : rest);
            // The server tells every segment its neighbor changed, which sets each one's thickness;
            // the harness does not pass the update on, so the scenario does.
            const settle = (harness: FamilyHarness, top: BlockPosition) => {
                for (
                    let step = 0;
                    harness.dimension.identifierAt({ ...top, y: top.y - step }) === subject.bedrock;
                    step += 1
                ) {
                    harness.neighborChanged({ ...top, y: top.y - step }, 'down');
                }
            };
            const grownLength = (harness: FamilyHarness, top: BlockPosition) => {
                let length = 0;
                while (harness.dimension.identifierAt({ ...top, y: top.y - length }) === subject.bedrock) length += 1;
                return length;
            };

            const { harness, top } = cave();
            // A missed growth roll, then winning rolls that each lengthen the tip.
            harness.dimension.queueRandom(...draws(SPELEOTHEM_GROWTH_CHANCE + 0.001));
            harness.randomTick(top);
            if (grownLength(harness, top) !== 1) return 'it grew on a missed roll';
            for (let tickCount = 0; tickCount < 10; tickCount += 1) {
                harness.dimension.queueRandom(...draws(0, 0));
                harness.randomTick(top);
                settle(harness, top);
            }
            if (grownLength(harness, top) !== longest)
                return `it grew to ${grownLength(harness, top)} blocks, Java stops at ${longest}`;

            const below = cave();
            below.harness.dimension.queueRandom(...draws(0, 0.99));
            below.harness.randomTick(below.top);
            const stalagmite = { ...ORIGIN, y: ORIGIN.y + 1 };
            if (
                below.harness.dimension.identifierAt(stalagmite) !== subject.bedrock ||
                below.harness.dimension.stateAt(stalagmite, 'hanging') !== false
            )
                return 'the coin for a stalagmite grew none on the floor below';

            if (!dripstone) return undefined;
            const dry = bind(subject);
            dry.dimension.set({ ...ORIGIN, y: ORIGIN.y + 13 }, 'minecraft:mud');
            dry.dimension.set({ ...ORIGIN, y: ORIGIN.y + 12 }, 'minecraft:stone');
            dry.dimension.set(top, subject.bedrock, { hanging: true, dripstone_thickness: 'tip' });
            dry.dimension.queueRandom(0, 0.99);
            dry.randomTick(top);
            return dry.dimension.identifierAt({ ...ORIGIN, y: ORIGIN.y + 13 }) === 'minecraft:clay'
                ? undefined
                : 'a drip from under mud did not dry it into clay';
        }
    },
    {
        name: 'icicle-grows-and-melts',
        java: "An icicle hanging from packed ice grows down on SpeleothemBlock.randomTick's chance to IcicleBlock.getMaxGrowthLength, never grows a stalagmite and never merges with an opposing tip. A segment that does not start its column melts where block light is above 4, water evaporates, or a #minecraft:melts_icicle_above block is one or two below it: a tip with something under it breaks with its drop, and any other stalactite segment falls. Neither melts nor grows the first segment where it would melt.",
        reference:
            'Java IcicleBlock.randomTick, canGrow, wouldMelt, getMaxGrowthLength, getNaturalGrowthDirections and shouldMergeTips, read from the pinned jar; issue #4290',
        subjects: () => named('minecraft:icicle'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const length = pinnedJavaClass('net/minecraft/world/level/block/IcicleBlock').find(
                (method) => method.name === 'getMaxGrowthLength'
            );
            const maxLength = length === undefined ? undefined : numericConstants(length)[0];
            if (maxLength === undefined) return "Java's IcicleBlock has no getMaxGrowthLength to read";
            const packedIce = javaBlockStateToBedrock('minecraft:packed_ice');
            if (packedIce.kind !== 'mapped') return 'packed ice has no Bedrock spelling';
            const [melter] = serverContent().tags.members('block', 'minecraft:melts_icicle_above');
            const melting = melter === undefined ? undefined : javaBlockStateToBedrock(melter);
            if (melting?.kind !== 'mapped') return 'no block in #minecraft:melts_icicle_above has a Bedrock spelling';

            const ceiling = { ...ORIGIN, y: ORIGIN.y + 12 };
            const top = { ...ceiling, y: ceiling.y - 1 };
            const second = { ...top, y: top.y - 1 };
            const segment = (thickness: string) => ({ hanging: true, dripstone_thickness: thickness });
            const cave = (twoLong: boolean) => {
                const harness = bind(subject);
                // Java's tags name Java blocks, so the world asks about the Java block it maps to.
                Object.assign(harness.dimension, {
                    hasBlockTag: (block: HookBlock, tag: string) => {
                        const java = bedrockBlockStateToJava(block.identifier, block.states);
                        return java.kind === 'mapped'
                            ? serverContent().tags.includes('block', tag, java.java.name)
                            : undefined;
                    }
                });
                harness.dimension.set(ceiling, packedIce.bedrock.name, packedIce.bedrock.states);
                harness.dimension.set(ORIGIN, 'minecraft:stone');
                harness.dimension.set(top, subject.bedrock, segment(twoLong ? 'frustum' : 'tip'));
                if (twoLong) harness.dimension.set(second, subject.bedrock, segment('tip'));
                return harness;
            };
            const lengthOf = (harness: FamilyHarness) => {
                let grown = 0;
                while (harness.dimension.identifierAt({ ...top, y: top.y - grown }) === subject.bedrock) grown += 1;
                return grown;
            };

            const growing = cave(false);
            for (let tickCount = 0; tickCount < 10; tickCount += 1) {
                growing.dimension.queueRandom(0);
                growing.randomTick(top);
                for (let step = 0; step < lengthOf(growing); step += 1)
                    growing.neighborChanged({ ...top, y: top.y - step }, 'down');
            }
            // findTip looks for the tip within the growth length less one below the top, as it does
            // for pointed dripstone, so a column as long as the growth length still grows a block.
            if (lengthOf(growing) !== maxLength + 1)
                return `it grew to ${lengthOf(growing)} blocks, Java stops at ${maxLength + 1}`;
            if (growing.dimension.identifierAt({ ...ORIGIN, y: ORIGIN.y + 1 }) !== 'minecraft:air')
                return 'it grew a stalagmite';

            const lit = cave(true);
            lit.dimension.setBlockLight(top, 5);
            lit.dimension.queueRandom(0);
            lit.randomTick(top);
            if (lit.dimension.identifierAt(top) !== subject.bedrock || lengthOf(lit) !== 2)
                return 'the first segment melted or grew in block light 5';

            lit.dimension.setBlockLight(second, 5);
            lit.randomTick(second);
            if (lit.dimension.identifierAt(second) !== 'minecraft:air') return 'a segment in block light 5 stayed';
            if (!lit.dimension.entities.some((entity) => entity.identifier === 'minecraft:falling_block'))
                return 'a melted stalactite segment did not fall';

            const heated = cave(true);
            heated.dimension.set({ ...second, y: second.y - 1 }, melting.bedrock.name, melting.bedrock.states);
            heated.randomTick(second);
            if (heated.dimension.identifierAt(second) !== 'minecraft:air') return `a tip over ${melter} stayed`;
            return heated.dimension.drops.some(({ drop }) => drop.identifier === subject.bedrock)
                ? undefined
                : `a tip over ${melter} broke without its drop`;
        }
    },
    {
        name: 'experience-after-break',
        java: "Breaking a block that gives experience releases an orb worth a draw from the block's range, read from the IntProvider its registration or its spawnAfterBreak builds: coal ore 0 to 2, diamond ore 3 to 7, a sculk sensor 5. Silk touch, a creative break and a break that drops nothing give none.",
        reference:
            'Java DropExperienceBlock, RedStoneOreBlock and the sculk blocks spawnAfterBreak, and Block.tryDropExperience, read from the pinned jar',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) =>
                    javaBlockBehaviors(javaId).some(
                        ({ kind, evidence }) =>
                            kind.aspect === 'breaking' && evidence.some((hook) => hook.endsWith('spawnAfterBreak'))
                    )
                )
                .filter((javaId) =>
                    ['DropExperienceBlock', 'RedStoneOreBlock', 'SculkSensorBlock', 'SculkShriekerBlock'].some(
                        (simple) => javaBlockIsA(javaId, simple)
                    )
                )
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const range = javaExperienceRange(subject.javaId);
            if (range === undefined) return 'the pinned jar builds no experience range for it';
            const orbs = (draw: number, options: Parameters<FamilyHarness['breakBlock']>[1] = {}) => {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                harness.dimension.queueRandom(draw);
                harness.breakBlock(ORIGIN, {
                    itemStack: heldItem('minecraft:netherite_pickaxe'),
                    dropsExperience: true,
                    ...options
                });
                return harness.dimension.entities
                    .filter((entity) => entity.identifier === 'minecraft:xp_orb')
                    .map((entity) => Number(entity.data?.['value'] ?? 0));
            };
            const worth = (draw: number) => orbs(draw).reduce((total, value) => total + value, 0);
            if (worth(0) !== range.min) return `the lowest draw gave ${worth(0)}, Java's range starts at ${range.min}`;
            if (worth(0.9999) !== range.max)
                return `the highest draw gave ${worth(0.9999)}, Java's range ends at ${range.max}`;
            const silk = heldItem('minecraft:netherite_pickaxe', {
                'minecraft:enchantments': { 'minecraft:silk_touch': 1 }
            });
            if (orbs(0.9999, { itemStack: silk }).length > 0) return 'silk touch still gave experience';
            if (orbs(0.9999, { dropsExperience: false }).length > 0) return 'a creative break gave experience';
            return undefined;
        }
    },
    {
        name: 'creative-break-takes-other-half',
        java: "A creative player breaking a bed's foot or a tall plant's upper half takes the other half away at once, before it could break for losing its partner and drop; tall seagrass leaves its water. A survival break leaves the other half to its own neighbor update.",
        reference:
            'Java AbstractBedBlock.playerWillDestroy and DoublePlantBlock.playerWillDestroy and preventDropFromBottomPart',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter(
                    (javaId) => javaBlockIsA(javaId, 'AbstractBedBlock') || javaBlockIsA(javaId, 'DoublePlantBlock')
                )
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const bed = javaBlockIsA(subject.javaId, 'AbstractBedBlock');
            const spelled = (properties: Readonly<Record<string, string>>) => {
                const mapped = javaBlockStateToBedrock(subject.javaId, properties);
                return mapped.kind === 'mapped' ? mapped.bedrock : undefined;
            };
            // The half a creative break starts from, and the half it takes along.
            const broken = bed ? spelled({ part: 'foot', facing: 'north' }) : spelled({ half: 'upper' });
            const other = bed ? spelled({ part: 'head', facing: 'north' }) : spelled({ half: 'lower' });
            if (broken === undefined || other === undefined) return 'its halves have no Bedrock spelling';
            const brokenAt = bed ? ORIGIN : { ...ORIGIN, y: ORIGIN.y + 1 };
            const otherAt = bed ? { ...ORIGIN, z: ORIGIN.z - 1 } : ORIGIN;
            const run = (preventsDrops: boolean) => {
                const harness = bind(subject);
                harness.dimension.set({ ...ORIGIN, y: ORIGIN.y - 1 }, 'minecraft:grass_block');
                harness.dimension.set(otherAt, other.name, other.states);
                harness.dimension.set(brokenAt, broken.name, broken.states);
                harness.breakBlock(brokenAt, { preventsDrops });
                return harness.dimension.identifierAt(otherAt);
            };
            if (run(false) !== other.name) return 'a survival break took the other half along at once';
            const left = run(true);
            const wanted = javaBlockIsA(subject.javaId, 'TallSeagrassBlock') ? 'minecraft:water' : 'minecraft:air';
            return left === wanted ? undefined : `a creative break left ${left} where Java leaves ${wanted}`;
        }
    },
    {
        name: 'copper-bulb-latch',
        java: 'A copper bulb flips its light on each rising edge of power and holds it while power stays or goes, and one placed where power already reaches it lights.',
        reference: 'Java CopperBulbBlock.neighborChanged, onPlace and checkAndFlip',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'CopperBulbBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const lit = (harness: FamilyHarness) => harness.dimension.stateAt(ORIGIN, 'lit') === true;
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, lit: false, powered_bit: false });
            harness.redstone(ORIGIN, 15);
            if (!lit(harness)) return 'power arriving left it dark';
            harness.redstone(ORIGIN, 0);
            if (!lit(harness)) return 'power going put it out';
            harness.redstone(ORIGIN, 15);
            if (lit(harness)) return 'the next rising edge left it lit';

            const powered = bind(subject);
            Object.assign(powered.dimension, { redstonePower: () => 15 });
            powered.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, lit: false, powered_bit: false });
            powered.place(ORIGIN);
            return lit(powered) ? undefined : 'placed beside power it stayed dark';
        }
    },
    {
        name: 'infested-releases-silverfish',
        java: 'An infested block broken without silk touch, or caught in a blast, releases a silverfish at its bottom center; silk touch and a creative break release none.',
        reference:
            'Java InfestedBlock.spawnAfterBreak and spawnInfestation, and the prevents_infested_spawns enchantment tag',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'InfestedBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const silverfish = (act: (harness: FamilyHarness) => void) => {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                act(harness);
                return harness.dimension.entities.filter((entity) => entity.identifier === 'minecraft:silverfish');
            };
            const broken = silverfish((harness) =>
                harness.breakBlock(ORIGIN, { itemStack: heldItem('minecraft:iron_pickaxe'), dropsExperience: true })
            );
            const at = broken[0]?.position;
            if (broken.length !== 1 || at?.x !== ORIGIN.x + 0.5 || at.y !== ORIGIN.y || at.z !== ORIGIN.z + 0.5)
                return 'a survival break did not release one silverfish at its bottom center';
            const silk = heldItem('minecraft:iron_pickaxe', {
                'minecraft:enchantments': { 'minecraft:silk_touch': 1 }
            });
            if (
                silverfish((harness) => harness.breakBlock(ORIGIN, { itemStack: silk, dropsExperience: true })).length >
                0
            )
                return 'silk touch released a silverfish';
            if (silverfish((harness) => harness.breakBlock(ORIGIN, { dropsExperience: false })).length > 0)
                return 'a creative break released a silverfish';
            return silverfish((harness) => harness.explosionHit(ORIGIN)).length === 1
                ? undefined
                : 'a blast released none';
        }
    },
    {
        name: 'vegetation-needs-light',
        java: 'A crop needs a raw brightness of 8 as well as farmland, and a small mushroom a brightness under 13 on a full block or any light on mycelium, podzol or nylium; a neighbor change from any side breaks one that lost either.',
        reference:
            'Java VegetationBlock.updateShape, CropBlock.canSurvive and hasSufficientLight, and MushroomBlock.canSurvive',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter(
                    (javaId) =>
                        (javaBlockIsA(javaId, 'CropBlock') && !javaBlockIsA(javaId, 'PitcherCropBlock')) ||
                        javaBlockIsA(javaId, 'MushroomBlock')
                )
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const crop = javaBlockIsA(subject.javaId, 'CropBlock');
            const stays = (ground: string, light: number) => {
                const harness = bind(subject);
                harness.dimension.tag('minecraft:overrides_mushroom_light_requirement', 'minecraft:mycelium');
                harness.dimension.set({ ...ORIGIN, y: ORIGIN.y - 1 }, ground);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                harness.dimension.setLight(ORIGIN, light);
                harness.neighborChanged(ORIGIN, 'west');
                return harness.dimension.identifierAt(ORIGIN) === subject.bedrock;
            };
            if (crop) {
                if (!stays('minecraft:farmland', 8)) return 'it broke on farmland in light 8';
                return stays('minecraft:farmland', 7) ? 'it stayed in light 7, where Java breaks it' : undefined;
            }
            if (!stays('minecraft:stone', 12)) return 'it broke on stone in light 12';
            if (stays('minecraft:stone', 13)) return 'it stayed on stone in light 13, where Java breaks it';
            return stays('minecraft:mycelium', 15) ? undefined : 'it broke on mycelium in full light';
        }
    },
    {
        name: 'brushing-uncovers',
        java: 'A brush works suspicious sand and gravel a stage at a time, uncovering the item from its archaeology loot table, and a block left unbrushed settles back a stage on its tick.',
        reference: 'Java BrushItem, BrushableBlock.tick and BrushableBlockEntity.brush',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'BrushableBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        classify: () => ({
            kind: 'defect',
            reason: 'The server has no brushing system: a brush asks for the brush action and nothing performs it.',
            reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4011'
        }),
        run: () => (isUnwrittenItemAction('brush') ? 'the server performs no brush action' : undefined)
    },
    {
        name: 'lamp-follows-power',
        java: 'A redstone lamp lights when powered and goes out when power is removed.',
        reference: 'Java RedstoneLampBlock neighborChanged',
        subjects: () => named('minecraft:redstone_lamp'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.redstone(ORIGIN, 15);
            if (harness.dimension.identifierAt(ORIGIN) !== 'minecraft:lit_redstone_lamp')
                return 'it did not light under power';
            return undefined;
        }
    },
    {
        name: 'concrete-powder-hardens',
        java: 'Concrete powder turns into concrete of the same color when it touches water.',
        reference: 'Java ConcretePowderBlock updateShape and onPlace',
        subjects: () => tagMembers('minecraft:concrete_powders'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:stone');
            harness.dimension.set({ x: 1, y: 5, z: 0 }, 'minecraft:water');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.place(ORIGIN);
            harness.neighborChanged(ORIGIN, 'east');
            const hardened = subject.bedrock.replace('_powder', '');
            if (harness.dimension.identifierAt(ORIGIN) !== hardened) return 'it stayed powder next to water';
            return undefined;
        }
    },
    {
        name: 'tnt-ignites-on-power',
        java: 'TNT becomes a primed TNT entity when it receives a redstone signal.',
        reference: 'Java TntBlock neighborChanged',
        subjects: () => named('minecraft:tnt'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.redstone(ORIGIN, 15);
            if (harness.dimension.identifierAt(ORIGIN) === subject.bedrock) return 'it stayed a block under power';
            if (!harness.dimension.entities.some((entity) => entity.identifier === 'minecraft:tnt'))
                return 'no primed TNT entity appeared';
            return undefined;
        }
    },
    {
        name: 'stalk-grows-upward',
        java: 'Sugar cane and cactus add a block on top on random ticks until three high.',
        reference: 'Java SugarCaneBlock and CactusBlock randomTick',
        subjects: () => named('minecraft:sugar_cane', 'minecraft:cactus'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:sand');
            if (subject.javaId === 'minecraft:sugar_cane')
                harness.dimension.set({ x: 1, y: 4, z: 0 }, 'minecraft:water');
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, age: 15 });
            harness.dimension.queueRandom(...Array.from({ length: 64 }, () => 0));
            harness.randomTicks(ORIGIN, 8);
            if (harness.dimension.identifierAt({ ...ORIGIN, y: 6 }) !== subject.bedrock)
                return 'no block grew on top of it';
            return undefined;
        }
    },
    {
        name: 'sapling-grows-tree',
        java: 'A sapling turns into a tree on random ticks once it reaches its second stage.',
        reference: 'Java SaplingBlock randomTick and advanceTree; issue #2909',
        subjects: () => tagMembers('minecraft:saplings').filter((subject) => !subject.javaId.endsWith('azalea')),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(BELOW, 'minecraft:grass_block');
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, age_bit: true });
            harness.dimension.setLight(ORIGIN, 15);
            harness.dimension.queueRandom(...Array.from({ length: 64 }, () => 0));
            harness.randomTicks(ORIGIN, 16);
            if (harness.dimension.identifierAt(ORIGIN) === subject.bedrock) return 'it never grew into a tree';
            return undefined;
        }
    },
    {
        name: 'bone-meal-grows',
        java: "Bone meal on a block whose Java class is a BonemealableBlock runs that block's performBonemeal: a crop grows two to five stages, a beetroot a third of that, cocoa and a sweet berry bush one, a cave vine grows berries and a sapling advances a stage 45% of the time.",
        reference:
            'Java BonemealableBlock.performBonemeal, CropBlock.getBonemealAgeIncrease and SaplingBlock; issue #3989',
        subjects: () =>
            Object.keys(javaBlockRows())
                .filter((javaId) => javaBlockBehaviors(javaId).some(({ kind }) => kind.aspect === 'bonemeal'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(
                BELOW,
                FARMLAND_PLANTS.has(subject.javaId) ? 'minecraft:farmland' : 'minecraft:grass_block'
            );
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.setLight(ORIGIN, 15);
            // One draw of 0.4 for every roll: `Mth.nextInt(random, 2, 5)` is 3, and the sapling's
            // `random.nextFloat() < 0.45` passes.
            harness.dimension.queueRandom(...Array.from({ length: 64 }, () => 0.4));
            const before = JSON.stringify(harness.block(ORIGIN));
            if (harness.boneMeal(ORIGIN) !== true) return 'bone meal does nothing to it';
            // `BambooSaplingBlock.growBamboo`: bamboo above, which `updateShape` turns the sapling into too.
            if (subject.javaId === 'minecraft:bamboo_sapling') {
                const grown = [ORIGIN, { ...ORIGIN, y: ORIGIN.y + 1 }].map((at) => harness.dimension.identifierAt(at));
                return grown.every((identifier) => identifier === 'minecraft:bamboo')
                    ? undefined
                    : `it left ${grown.join(' under ')}, Java grows bamboo out of it`;
            }
            const expected = BONE_MEAL_GROWTH[subject.javaId];
            const after = harness.block(ORIGIN);
            if (expected === undefined) {
                return JSON.stringify(after) === before ? 'bone meal is spent but nothing grows' : undefined;
            }
            const java = bedrockBlockStateToJava(after.identifier, after.states);
            if (java.kind !== 'mapped') return `it became ${after.identifier}, which has no Java state`;
            const wrong = Object.entries(expected).filter(([name, value]) => java.java.properties[name] !== value);
            return wrong.length === 0
                ? undefined
                : wrong
                      .map(([name, value]) => `${name} is ${java.java.properties[name]}, Java gives ${value}`)
                      .join('; ');
        }
    },
    {
        name: 'cake-bites',
        java: 'Eating from a cake takes one bite and removes the cake after the seventh.',
        reference: 'Java CakeBlock useWithoutItem',
        subjects: () => named('minecraft:cake'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            for (let bite = 0; bite < 7; bite += 1) harness.interact(ORIGIN);
            if (harness.dimension.identifierAt(ORIGIN) !== 'minecraft:air')
                return 'the cake was still there after seven bites';
            return undefined;
        }
    },
    {
        name: 'lever-toggles',
        java: 'A lever flips between on and off when used and powers the block it is on.',
        reference: 'Java LeverBlock useWithoutItem',
        subjects: () => named('minecraft:lever'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.interact(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'open_bit') !== true) return 'using it did not switch it on';
            harness.interact(ORIGIN);
            if (harness.dimension.stateAt(ORIGIN, 'open_bit') !== false) return 'using it again did not switch it off';
            return undefined;
        }
    },
    {
        name: 'copper-oxidizes',
        java: 'An exposed copper block advances one oxidation stage on random ticks until oxidized; waxed copper never does.',
        reference: 'Java WeatheringCopper.getNext and ChangeOverTimeBlock.changeOverTime',
        subjects: () => weatheringCopper().map((chain) => chain.subject),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const next = weatheringCopper().find((chain) => chain.subject.javaId === subject.javaId)?.next;
            if (next === undefined) return undefined;
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.queueRandom(...Array.from({ length: 4096 }, () => 0));
            for (let tick = 0; tick < 512 && harness.dimension.identifierAt(ORIGIN) === subject.bedrock; tick += 1) {
                harness.randomTick(ORIGIN, tick);
            }
            const now = harness.dimension.identifierAt(ORIGIN);
            if (now === subject.bedrock) return 'it never oxidized';
            if (now !== next.bedrock) return `it oxidized into ${now}, Java's next stage is ${next.bedrock}`;
            return undefined;
        }
    },
    {
        name: 'copper-waxes',
        java: 'Honeycomb seals a copper block into its waxed form, which keeps its oxidation stage.',
        reference: 'Java HoneycombItem.WAXABLES',
        // Java waxes a door, a trapdoor or a chest only for a sneaking player, since a click
        // without sneaking opens it, and the harness cannot send a sneaking click.
        subjects: () =>
            weatheringCopper()
                .map((chain) => chain.subject)
                .filter((subject) => !/_(door|trapdoor|chest)$/.test(subject.javaId)),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const waxed = subjectOf(`minecraft:waxed_${subject.javaId.replace('minecraft:', '')}`);
            if (waxed === undefined) return undefined;
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.interact(ORIGIN, { itemStack: heldItem('minecraft:honeycomb') });
            const now = harness.dimension.identifierAt(ORIGIN);
            return now === waxed.bedrock ? undefined : `honeycomb left ${now}, Java gives ${waxed.bedrock}`;
        }
    },
    {
        name: 'candle-lights',
        java: 'A candle or candle cake lights when used with flint and steel.',
        reference: 'Java CandleBlock and CandleCakeBlock useItemOn',
        subjects: () => [...tagMembers('minecraft:candles'), ...tagMembers('minecraft:candle_cakes')],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.interact(ORIGIN, { itemStack: heldItem('minecraft:flint_and_steel') });
            const lit = harness.dimension.stateAt(ORIGIN, 'lit');
            if (lit !== true) return 'flint and steel did not light it';
            return undefined;
        }
    },
    {
        name: 'water-spreads-seven',
        java: 'Water flows seven blocks from a source over a flat floor and no further.',
        reference: 'Java FlowingFluid.getSpreadDelay and WaterFluid.getDropOff',
        subjects: () => named('minecraft:water'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.fill({ x: -10, y: 4, z: -10 }, { x: 10, y: 4, z: 10 }, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            for (let round = 0; round < 64; round += 1) {
                for (let x = -9; x <= 9; x += 1) {
                    for (let z = -9; z <= 9; z += 1) {
                        const id = harness.dimension.identifierAt({ x, y: 5, z });
                        if (id === 'minecraft:water' || id === 'minecraft:flowing_water') harness.tick({ x, y: 5, z });
                    }
                }
            }
            let reach = 0;
            for (let x = 0; x <= 9; x += 1) {
                const id = harness.dimension.identifierAt({ x, y: 5, z: 0 });
                if (id === 'minecraft:water' || id === 'minecraft:flowing_water') reach = x;
            }
            return reach === 7 ? undefined : `water reached ${reach} blocks from the source`;
        }
    },
    {
        name: 'lava-spreads-three',
        java: 'Lava flows three blocks from a source in the overworld and no further.',
        reference: 'Java LavaFluid.getSlopeFindDistance and getDropOff',
        subjects: () => named('minecraft:lava'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.fill({ x: -10, y: 4, z: -10 }, { x: 10, y: 4, z: 10 }, 'minecraft:stone');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            for (let round = 0; round < 64; round += 1) {
                for (let x = -9; x <= 9; x += 1) {
                    for (let z = -9; z <= 9; z += 1) {
                        const id = harness.dimension.identifierAt({ x, y: 5, z });
                        if (id === 'minecraft:lava' || id === 'minecraft:flowing_lava') harness.tick({ x, y: 5, z });
                    }
                }
            }
            let reach = 0;
            for (let x = 0; x <= 9; x += 1) {
                const id = harness.dimension.identifierAt({ x, y: 5, z: 0 });
                if (id === 'minecraft:lava' || id === 'minecraft:flowing_lava') reach = x;
            }
            return reach === 3 ? undefined : `lava reached ${reach} blocks from the source`;
        }
    },
    {
        name: 'composter-chance',
        java: "A composter takes only compostable items, and each adds a layer with the item's composting chance.",
        reference: 'Java ComposterBlock.addItem and ComposterBlock.COMPOSTABLES; issue #2908',
        subjects: () => named('minecraft:composter'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const layers = (item: string, components: Record<string, unknown>, roll: number): number => {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, composter_fill_level: 1 });
                harness.dimension.queueRandom(roll);
                harness.interact(ORIGIN, { itemStack: heldItem(item, components) });
                const level = harness.dimension.stateAt(ORIGIN, 'composter_fill_level');
                return typeof level === 'number' ? level - 1 : 0;
            };
            if (layers('minecraft:stone', {}, 0) !== 0) return 'a stone added a layer, though it is not compostable';
            if (
                layers(
                    'minecraft:wheat_seeds',
                    { 'minecraft:compostable': { layers: 'minecraft:compostable/low' } },
                    0.99
                ) !== 0
            ) {
                return 'a failed 30 percent roll still added a layer';
            }
            return undefined;
        }
    },
    {
        name: 'sponge-absorbs-water',
        java: 'A sponge placed next to water soaks it up and becomes a wet sponge.',
        reference: 'Java SpongeBlock.tryAbsorbWater; issue #2907',
        subjects: () => named('minecraft:sponge'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set({ x: 1, y: 5, z: 0 }, 'minecraft:water');
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.place(ORIGIN);
            if (harness.dimension.identifierAt({ x: 1, y: 5, z: 0 }) === 'minecraft:water')
                return 'the water stayed after the sponge was placed';
            if (harness.dimension.identifierAt(ORIGIN) === subject.bedrock) return 'the sponge did not become wet';
            return undefined;
        }
    },
    {
        name: 'ice-melts-in-light',
        java: 'Ice melts into water on a random tick when the block light is above 11.',
        reference: 'Java IceBlock.randomTick',
        subjects: () => named('minecraft:ice'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            harness.dimension.setLight(ORIGIN, 14);
            harness.randomTick(ORIGIN);
            return harness.dimension.identifierAt(ORIGIN) === 'minecraft:water'
                ? undefined
                : 'it did not melt in bright light';
        }
    },
    {
        name: 'carries-block-entity',
        java: "Placing a block whose class implements EntityBlock gives it a block entity, as Level.setBlock asks the new state's block for one; /setblock, /fill and /clone place it that way.",
        reference: 'Java EntityBlock.newBlockEntity and LevelChunk.setBlockState',
        subjects: () =>
            Object.keys(javaBlockRows())
                .filter((javaId) => javaBlockHasBlockEntity(javaId))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        // A block Bedrock keeps no block entity on gets this server's own namespace, which no
        // client reads.
        run: (subject) =>
            blockEntityIdFor(subject.bedrock).startsWith('jsprismarine:')
                ? `${subject.bedrock} names no Bedrock block entity, so a command places it without one`
                : undefined,
        classify: (subject) =>
            subject.javaId === 'minecraft:potent_sulfur'
                ? {
                      kind: 'intentional',
                      reason: "Bedrock has no counterpart for Java's potent_sulfur block entity, so the block it maps to carries none."
                  }
                : undefined
    },
    {
        name: 'piston-pushes',
        java: 'A piston receiving power pushes the block in front of it one position.',
        reference: 'Java PistonBaseBlock.checkIfExtend and moveBlocks',
        subjects: () => named('minecraft:piston', 'minecraft:sticky_piston'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // Bedrock reverses a piston's horizontal facing values, so try each one and look for any push.
            for (const facing of [2, 3, 4, 5]) {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, facing_direction: facing });
                for (const [dx, dz] of [
                    [1, 0],
                    [-1, 0],
                    [0, 1],
                    [0, -1]
                ] as const) {
                    harness.dimension.set({ x: dx, y: 5, z: dz }, 'minecraft:stone');
                }
                harness.redstone(ORIGIN, 15);
                const pushed = (
                    [
                        [2, 0],
                        [-2, 0],
                        [0, 2],
                        [0, -2]
                    ] as const
                ).some(([dx, dz]) => harness.dimension.identifierAt({ x: dx, y: 5, z: dz }) === 'minecraft:stone');
                if (pushed) return undefined;
            }
            return 'it never pushed the block in front of it';
        }
    },
    {
        name: 'breaking-drops-loot',
        java: 'Breaking a block rolls the block loot table Java names for it, and a block with no table drops nothing.',
        reference: 'Java block loot tables, data/minecraft/loot_table/blocks; issue #2914',
        classify: (subject) =>
            subject.javaId.startsWith('minecraft:potted_')
                ? {
                      kind: 'intentional',
                      reason: 'Bedrock has one flower pot block and keeps the plant in its block entity, so the pot rolls the pot table and the plant comes from the entity.'
                  }
                : subject.javaId.endsWith('_plant')
                  ? {
                        kind: 'intentional',
                        reason: 'Bedrock merges a vine or kelp body into its head block, and both tables drop the same item.'
                    }
                  : undefined,
        subjects: () => Object.keys(blocksTable.blocks).flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const tables = content.definitions.lootTablesJava;
            const wanted = `minecraft:blocks/${subject.javaId.replace('minecraft:', '')}`;
            // Java ties some blocks to another block's table (wall signs to the standing sign), so only a block with its own table is compared.
            if (!tables.has(wanted)) return undefined;
            // A bed or banner keeps its color in the block entity rather than the state, so the
            // block is broken with the record Bedrock would hold for it.
            const dyeIndex = bedrockBlockEntityDyeIndexOf(subject.javaId, subject.bedrock);
            const blockEntity = dyeIndex === undefined ? undefined : { [DYE_INDEX_FIELD]: dyeIndex };
            const table = blockLootTableOf(content, subject.bedrock, subject.states, blockEntity);
            if (table === wanted) return undefined;
            const same =
                table !== undefined &&
                JSON.stringify(tables.get(table)?.data) === JSON.stringify(tables.get(wanted)?.data);
            return same ? undefined : `it rolls ${String(table)}, Java's table is ${wanted}`;
        }
    },
    {
        name: 'stairs-placement',
        java: "A stair faces the way its placer looks, and sits upside down when placed against a block's underside or the upper half of a side.",
        reference: 'Java StairBlock.getStateForPlacement',
        subjects: () => tagMembers('minecraft:stairs'),
        idOf: (subject) => subject.javaId,
        run: (subject) =>
            placementDifference(subject, (facing, face, y) => ({
                facing,
                half: face !== 'down' && (face === 'up' || y <= 0.5) ? 'bottom' : 'top',
                shape: 'straight'
            }))
    },
    {
        name: 'slab-placement',
        java: "A slab takes the top half when placed against a block's underside or the upper half of a side, and the bottom half otherwise.",
        reference: 'Java SlabBlock.getStateForPlacement',
        subjects: () => tagMembers('minecraft:slabs'),
        idOf: (subject) => subject.javaId,
        run: (subject) =>
            placementDifference(subject, (_facing, face, y) => ({
                type: face === 'down' || (face !== 'up' && y > 0.5) ? 'top' : 'bottom'
            }))
    },
    {
        name: 'placement-rule-matches-java-class',
        java: "A block a player places takes its state from its Java class's getStateForPlacement: the class whose override the block runs picks the server's placement rule.",
        reference: 'Each Java block class that overrides getStateForPlacement, read from the pinned server jar',
        subjects: () =>
            Object.keys(blocksTable.blocks).flatMap((javaId) => {
                const subject = subjectOf(javaId);
                const javaClass = javaPlacementClassOf(javaId);
                const covered = javaClass !== undefined && PLACEMENT_RULE_NAMES.includes(javaClass);
                return subject !== undefined && (covered || placementRuleOf(javaId) !== undefined) ? [subject] : [];
            }),
        idOf: (subject) => subject.javaId,
        // Which rule a block runs is not its placement, so a right answer evidences nothing.
        guard: true,
        covers: () => undefined,
        run: (subject) => {
            const javaClass = javaPlacementClassOf(subject.javaId);
            const rule = placementRuleOf(subject.javaId);
            return rule === javaClass
                ? undefined
                : `it runs the ${String(rule)} rule, Java runs ${String(javaClass)}'s`;
        }
    },
    {
        name: 'placement-vectors',
        java: "A block a player places takes the state Java's getStateForPlacement gives it, or is refused where Java's item refuses it, for every click, look, neighbor layout, water and sneak the placement vectors record; a block whose placement the port copies no rule for goes down through the server's own placement decision.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/placement.json, Java's getStateForPlacement run against the pinned server jar; issue #3997`,
        subjects: () =>
            measuresRelease(placementVectors.version)
                ? [...PLACEMENT_VECTOR_BLOCKS.keys()].flatMap((javaId) => subjectOf(javaId) ?? [])
                : [],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const mismatches = vectorMismatchesOf(subject.javaId);
            const first = mismatches[0];
            if (first === undefined) return undefined;
            return `${mismatches.length} of ${placementCount} placements differ, first ${describePlacement(first.placement)}: Java ${first.java}, port ${first.port}`;
        },
        classify: (subject) => {
            const group = PLACEMENT_VECTOR_BLOCKS.get(subject.javaId)?.group;
            if (group === undefined) return undefined;
            const gaps = new Set(vectorMismatchesOf(subject.javaId).map((mismatch) => placementGapOf(group, mismatch)));
            if (gaps.has(undefined)) return undefined;
            const known = [...gaps].filter((gap) => gap !== undefined);
            return {
                kind: 'defect',
                reason: known.map((gap) => gap.reason).join(' '),
                reference: known.map((gap) => `issue #${gap.issue.split('/').pop() ?? ''}`).join(', ')
            };
        }
    },
    {
        name: 'shape-vectors',
        java: "A block whose neighbor changes takes the state Java's neighborChanged and updateShape give it, or breaks where Java's break it, in each of its states, from each side, with air or stone around and the neighbor becoming air, stone or the block itself, wherever the block could stand before the change.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/shape.json, Java's neighborChanged and updateShape run against the pinned server jar; issue #3993`,
        subjects: () =>
            measuresRelease(shapeVectors.version)
                ? [...SHAPE_VECTOR_BLOCKS.keys()].flatMap((javaId) => subjectOf(javaId) ?? [])
                : [],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const mismatches = shapeMismatchesOf(subject.javaId);
            const first = mismatches[0];
            if (first === undefined) return undefined;
            const group = SHAPE_VECTOR_BLOCKS.get(subject.javaId);
            const total = group === undefined ? 0 : updateCount(group);
            return `${mismatches.length} of ${total} updates differ, first ${describeUpdate(first.update)}: Java ${first.java}, port ${first.port}`;
        },
        classify: (subject) => {
            const mismatches = shapeMismatchesOf(subject.javaId);
            if (
                subject.javaId === 'minecraft:redstone_wire' &&
                mismatches.every(({ update }) => update.state === REDSTONE_DOT)
            ) {
                return {
                    kind: 'intentional',
                    reason: "Every difference starts from a dot, a wire with no side drawn, which a Java player makes by clicking a lone wire. Bedrock has no such toggle, so the server's wires are always the cross Java places and never reach a dot."
                };
            }
            const grows = GROWING_PLANT_HEADS[subject.javaId.replace(/_plant$/, '')];
            if (
                subject.javaId.endsWith('_plant') &&
                grows !== undefined &&
                mismatches.every(({ update }) => update.direction === grows.direction)
            ) {
                return {
                    kind: 'intentional',
                    reason: 'Every difference starts from a body with none of its plant beyond it, which no Java world reaches: a body is only ever made with more of the plant there. Bedrock keeps head and body as one block, so that body reads as a head and keeps its age. A body whose plant beyond it is cut away becomes the head at a fresh age, which the growing-plant-body-cut row compares.'
                };
            }
            return undefined;
        }
    },
    {
        name: 'signal-vectors',
        java: "A redstone source gives the weak and strong signal Java's getSignal and getDirectSignal give toward each direction, in each of its states, and a block is a signal source where Java's isSignalSource says so.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/signal.json, Java's getSignal, getDirectSignal and isSignalSource run against the pinned server jar; issue #4004`,
        subjects: () =>
            measuresRelease(signalVectors.version)
                ? [...SIGNAL_VECTOR_BLOCKS.keys()].flatMap((javaId) => subjectOf(javaId) ?? [])
                : [],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const differences = signalDifferences(subject.javaId);
            return differences.length === 0
                ? undefined
                : `${differences.length} states differ, first ${differences[0] ?? ''}`;
        }
    },
    {
        name: 'analog-vectors',
        java: "A comparator reads from a block what Java's getAnalogOutputSignal gives in each of its states: a cake's bites, a cauldron's level, a composter's fill, a hive's honey, an anchor's charges, an end portal frame's eye, a copper bulb's light, and 0 from an empty container.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/analog.json, Java's getAnalogOutputSignal run against the pinned server jar; issue #4004`,
        subjects: () =>
            measuresRelease(analogVectors.version)
                ? [...ANALOG_VECTOR_BLOCKS.keys()].flatMap((javaId) => subjectOf(javaId) ?? [])
                : [],
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const differences = analogDifferences(subject.javaId);
            return differences.length === 0
                ? undefined
                : `${differences.length} states differ, first ${differences[0] ?? ''}`;
        }
    },
    {
        name: 'speleothem-placement',
        java: "Pointed dripstone points away from where its placer looks, or the other way when only that way has support, and takes the column's thickness: base, middle, frustum and tip, or a merged tip where two tips meet. An icicle is also attached when it starts its column.",
        reference:
            'Java SpeleothemBlock.getStateForPlacement, calculateTipDirection and calculateSpeleothemThickness, and IcicleBlock.getStateForPlacement',
        subjects: () => tagMembers('minecraft:speleothems'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const placer = (pitch: number) => ({ identifier: 'minecraft:player', position: ORIGIN, pitch });
            const at = (y: number) => ({ x: 0, y, z: 0 });
            const mapped = (properties: Readonly<Record<string, string>>) =>
                javaBlockStateToBedrock(subject.javaId, { ...properties, waterlogged: 'false' });
            // Each case is the column's blocks from the top down, the placer's pitch, and the
            // Java state the new segment at y 5 takes. Every segment but the last case's, which
            // hangs from another, starts its column, so an icicle there is attached.
            const cases: readonly (readonly [
                name: string,
                build: (harness: FamilyHarness) => void,
                pitch: number,
                java: Readonly<Record<string, string>>,
                sneaking?: boolean
            ])[] = [
                [
                    'looking up under a ceiling with a floor below',
                    (harness) => {
                        harness.dimension.set(at(6), 'minecraft:stone');
                        harness.dimension.set(at(4), 'minecraft:stone');
                    },
                    -45,
                    { vertical_direction: 'down', thickness: 'tip' }
                ],
                [
                    'looking down with a ceiling and a floor',
                    (harness) => {
                        harness.dimension.set(at(6), 'minecraft:stone');
                        harness.dimension.set(at(4), 'minecraft:stone');
                    },
                    45,
                    { vertical_direction: 'up', thickness: 'tip' }
                ],
                [
                    'looking down with only a ceiling',
                    (harness) => harness.dimension.set(at(6), 'minecraft:stone'),
                    45,
                    { vertical_direction: 'down', thickness: 'tip' }
                ],
                [
                    'looking up at a ceiling over a stalagmite tip',
                    (harness) => {
                        harness.dimension.set(at(6), 'minecraft:stone');
                        harness.dimension.set(at(3), 'minecraft:stone');
                        const tip = mapped({ vertical_direction: 'up', thickness: 'tip' });
                        if (tip.kind === 'mapped') harness.dimension.set(at(4), tip.bedrock.name, tip.bedrock.states);
                    },
                    -45,
                    { vertical_direction: 'down', thickness: 'tip_merge' }
                ],
                [
                    'sneaking and looking up at a ceiling over a stalagmite tip',
                    (harness) => {
                        harness.dimension.set(at(6), 'minecraft:stone');
                        harness.dimension.set(at(3), 'minecraft:stone');
                        const tip = mapped({ vertical_direction: 'up', thickness: 'tip' });
                        if (tip.kind === 'mapped') harness.dimension.set(at(4), tip.bedrock.name, tip.bedrock.states);
                    },
                    -45,
                    { vertical_direction: 'down', thickness: 'tip' },
                    true
                ],
                [
                    'looking up under a stalactite above a tip',
                    (harness) => {
                        harness.dimension.set(at(7), 'minecraft:stone');
                        const base = mapped({ vertical_direction: 'down', thickness: 'base' });
                        const tip = mapped({ vertical_direction: 'down', thickness: 'tip' });
                        if (base.kind === 'mapped')
                            harness.dimension.set(at(6), base.bedrock.name, base.bedrock.states);
                        if (tip.kind === 'mapped') harness.dimension.set(at(4), tip.bedrock.name, tip.bedrock.states);
                    },
                    -45,
                    { vertical_direction: 'down', thickness: 'frustum', attached: 'false' }
                ]
            ];
            // Java's icicle alone has `attached`, which `IcicleBlock.getStateForPlacement` sets.
            const icicle = subject.javaId === 'minecraft:icicle';
            for (const [name, build, pitch, java, sneaking] of cases) {
                const { attached = 'true', ...rest } = java;
                const expected = mapped(icicle ? { ...rest, attached } : rest);
                if (expected.kind !== 'mapped') return `Java's ${JSON.stringify(java)} maps to no Bedrock state`;
                const harness = bind(subject);
                build(harness);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                if (harness.beforePlace(ORIGIN, 'north', placer(pitch))) return `${name}, it refused the placement`;
                harness.place(ORIGIN, { face: 'north', placedBy: placer(pitch), sneaking });
                const placed = harness.block(ORIGIN).states;
                const differs = Object.entries(expected.bedrock.states).find(
                    ([state, value]) => paletteValue(placed[state]) !== paletteValue(value)
                );
                if (differs !== undefined) {
                    return `${name}, its ${differs[0]} is ${String(placed[differs[0]])}, Java's is ${String(differs[1])}`;
                }
            }
            const floating = bind(subject);
            floating.dimension.set(ORIGIN, subject.bedrock, subject.states);
            if (!floating.beforePlace(ORIGIN, 'north', placer(45))) return 'it placed with nothing above or below';
            return undefined;
        }
    },
    {
        name: 'stalactite-falls',
        java: "A stalactite whose ceiling goes becomes falling blocks on a scheduled tick, one per segment down to its tip, each carrying its state and breaking into its item where it lands; the tip hurts what it lands in by the column's length, at least 6, per block fallen, up to 40.",
        reference: 'Java SpeleothemBlock.updateShape, tick and spawnFallingStalactite',
        subjects: () => tagMembers('minecraft:speleothems'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const segment = (thickness: string) =>
                javaBlockStateToBedrock(subject.javaId, {
                    vertical_direction: 'down',
                    thickness,
                    waterlogged: 'false'
                });
            const base = segment('base');
            const tip = segment('tip');
            if (base.kind !== 'mapped' || tip.kind !== 'mapped') return "Java's stalactite maps to no Bedrock state";
            const harness = bind(subject);
            const below = { x: 0, y: ORIGIN.y - 1, z: 0 };
            harness.dimension.set(ORIGIN, base.bedrock.name, base.bedrock.states);
            harness.dimension.set(below, tip.bedrock.name, tip.bedrock.states);
            harness.neighborChanged(ORIGIN, 'up');
            if (harness.dimension.identifierAt(ORIGIN) !== base.bedrock.name)
                return 'it broke at once, Java waits a tick';
            if (harness.dimension.scheduled.length === 0) return 'it scheduled no tick to fall on';
            harness.tick(ORIGIN);
            if (
                harness.dimension.identifierAt(ORIGIN) !== 'minecraft:air' ||
                harness.dimension.identifierAt(below) !== 'minecraft:air'
            )
                return 'its column stayed where it hung';
            if (harness.dimension.drops.length > 0)
                return 'it dropped items where it hung, Java drops them where it lands';
            const falling = harness.dimension.entities.filter(
                (entity) => entity.identifier === 'minecraft:falling_block'
            );
            const expected = [
                { block: base.bedrock.name, states: base.bedrock.states, breaks_on_landing: true },
                {
                    block: tip.bedrock.name,
                    states: tip.bedrock.states,
                    breaks_on_landing: true,
                    hurts: { per_block: 6, max: 40, cause: 'stalactite' }
                }
            ];
            const carried = falling.map((entity) => entity.data);
            return JSON.stringify(carried) === JSON.stringify(expected)
                ? undefined
                : `its falling blocks carry ${JSON.stringify(carried)}, Java's are ${JSON.stringify(expected)}`;
        }
    },
    {
        name: 'lantern-placement',
        java: 'A lantern hangs when the vertical direction its placer looks nearest to is up and a block above holds it, and otherwise stands on the block below; with neither it is not placed.',
        reference: 'Java LanternBlock.getStateForPlacement',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'LanternBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const placer = (pitch: number) => ({ identifier: 'minecraft:player', position: ORIGIN, pitch });
            const above = { x: 0, y: 6, z: 0 };
            for (const [name, supports, pitch, hanging] of [
                ['looking up between a ceiling and a floor', [above, BELOW], -45, 'true'],
                ['looking down between a ceiling and a floor', [above, BELOW], 45, 'false'],
                ['looking down under only a ceiling', [above], 45, 'true'],
                ['looking up over only a floor', [BELOW], -45, 'false']
            ] as const) {
                const expected = javaBlockStateToBedrock(subject.javaId, { hanging, waterlogged: 'false' });
                if (expected.kind !== 'mapped') return `Java's hanging ${hanging} maps to no Bedrock state`;
                const harness = bind(subject);
                for (const support of supports) harness.dimension.set(support, 'minecraft:stone');
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                harness.place(ORIGIN, { face: 'north', placedBy: placer(pitch) });
                const placed = paletteValue(harness.block(ORIGIN).states['hanging']);
                const wanted = paletteValue(expected.bedrock.states['hanging']);
                if (placed !== wanted) return `${name}, it hangs ${String(placed)}, Java's is ${String(wanted)}`;
            }
            const floating = bind(subject);
            floating.dimension.set(ORIGIN, subject.bedrock, subject.states);
            return floating.beforePlace(ORIGIN, 'north', placer(45)) ? undefined : 'it placed with nothing to hold it';
        }
    },
    {
        name: 'shulker-box-placement',
        java: "A shulker box a player places faces the face clicked, so one against a wall opens away from it; Bedrock keeps the facing in the block entity's facing byte, in Java's own down, up, north, south, west, east order.",
        reference: 'Java ShulkerBoxBlock.getStateForPlacement; issue #3730',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'ShulkerBoxBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // Java's `Direction` ordinals, which are the numbers Bedrock's byte holds.
            const faces = ['down', 'up', 'north', 'south', 'west', 'east'] as const;
            for (const [facing, face] of faces.entries()) {
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                harness.place(ORIGIN, {
                    face,
                    placedBy: { identifier: 'minecraft:player', position: ORIGIN, yaw: 0 }
                });
                const placed = harness.dimension.getBlockData(ORIGIN)?.['facing'];
                if (placed !== facing) return `clicking ${face}, its facing is ${String(placed)}, Java's is ${facing}`;
            }
            return undefined;
        }
    },
    {
        name: 'pops-without-support',
        classify: () => ({
            kind: 'defect',
            reason: "The server's family for this block has no support rule for where Java's canSurvive keeps it, so it stays in thin air.",
            reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/3557'
        }),
        java: 'A block whose Java class decides where it can stay (canSurvive) breaks off when nothing around it holds it, once a neighbor changes; farmland and a dirt path, which only mind what is on top, stay.',
        reference: "Each Java block class's canSurvive and updateShape",
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockBehaviors(javaId).some(({ kind }) => kind.aspect === 'support'))
                .flatMap((javaId): readonly BlockSubject[] => {
                    // A multiface block's default state has no face, which no world holds, so it
                    // is tried hanging under a block, as one placed on a ceiling is.
                    if (!javaBlockIsA(javaId, 'MultifaceBlock')) {
                        const subject = subjectOf(javaId);
                        return subject === undefined ? [] : [subject];
                    }
                    const mapped = javaBlockStateToBedrock(javaId, { up: 'true' });
                    return mapped.kind === 'mapped'
                        ? [{ javaId, bedrock: mapped.bedrock.name, states: mapped.bedrock.states }]
                        : [];
                }),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
            // A neighbor change from each face, since a block checks the face it hangs on when
            // that neighbor changes: below for a candle, above for a vine, behind for a ladder.
            for (const face of ['down', 'up', 'north', 'south', 'west', 'east'] as const) {
                if (harness.dimension.identifierAt(ORIGIN) !== subject.bedrock) break;
                harness.neighborChanged(ORIGIN, face);
            }
            // Only a tick the block asked for runs, as in a world: a dirt path's tick turns it to
            // dirt whatever is on top, since Java schedules one only under a solid block.
            const asked = harness.dimension.scheduled.some(
                ({ position }) => position.x === ORIGIN.x && position.y === ORIGIN.y && position.z === ORIGIN.z
            );
            if (asked && harness.dimension.identifierAt(ORIGIN) === subject.bedrock) harness.tick(ORIGIN);
            // The world's own block physics pops what a liquid would wash away once nothing holds
            // it up, beside what the block's family does.
            const stays = harness.dimension.identifierAt(ORIGIN) === subject.bedrock && !needsSupport(subject.bedrock);
            const javaStays = SURVIVES_IN_AIR.some((simple) => javaBlockIsA(subject.javaId, simple));
            if (stays === javaStays) return undefined;
            return stays ? 'it stayed in thin air' : 'it broke in thin air, where Java keeps it';
        }
    },
    {
        name: 'pillar-axis',
        java: "A log, pillar or other rotated pillar placed against a face lies along that face's axis.",
        reference: 'Java RotatedPillarBlock.getStateForPlacement',
        subjects: () =>
            Object.keys(blocksTable.blocks)
                .filter((javaId) => javaBlockIsA(javaId, 'RotatedPillarBlock'))
                .flatMap((javaId) => subjectOf(javaId) ?? []),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            for (const [face, axis] of [
                ['up', 'y'],
                ['down', 'y'],
                ['east', 'x'],
                ['west', 'x'],
                ['north', 'z'],
                ['south', 'z']
            ] as const) {
                const java = javaBlockStateToBedrock(subject.javaId, { axis });
                if (java.kind !== 'mapped') return `Java's ${axis} axis maps to no Bedrock state`;
                const harness = bind(subject);
                harness.dimension.set(ORIGIN, subject.bedrock, subject.states);
                harness.place(ORIGIN, { face });
                const placed = harness.block(ORIGIN).states;
                const differs = Object.entries(java.bedrock.states).find(([name, value]) => placed[name] !== value);
                if (differs !== undefined) {
                    return `placed against ${face} its ${differs[0]} is ${String(placed[differs[0]])}, Java's ${axis} axis is ${String(differs[1])}`;
                }
            }
            return undefined;
        }
    },
    {
        name: 'observer-pulse-delay',
        java: 'An observer schedules its pulse two game ticks after the block in front of it changes.',
        reference: 'Java ObserverBlock.updateShape and startSignal (2 ticks)',
        subjects: () => named('minecraft:observer'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, subject.bedrock, {
                ...subject.states,
                'minecraft:facing_direction': 'east',
                powered_bit: false
            });
            harness.neighborChanged(ORIGIN, 'east');
            const delay = harness.dimension.scheduled.at(-1)?.delay;
            return delay === 2 ? undefined : `it schedules its pulse after ${String(delay)} ticks, Java uses 2`;
        }
    },
    {
        name: 'torch-inversion-delay',
        java: 'A redstone torch inverts two game ticks after its support changes power.',
        reference: 'Java RedstoneTorchBlock.neighborChanged (2 ticks)',
        subjects: () => named('minecraft:redstone_torch'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set({ x: 0, y: 4, z: 0 }, 'minecraft:stone');
            harness.dimension.setPower({ x: 0, y: 4, z: 0 }, 15);
            harness.dimension.set(ORIGIN, subject.bedrock, { ...subject.states, torch_facing_direction: 'top' });
            harness.place(ORIGIN);
            const delay = harness.dimension.scheduled.at(-1)?.delay;
            return delay === 2 ? undefined : `it inverts after ${String(delay)} ticks, Java uses 2`;
        }
    },
    {
        name: 'lamp-off-delay',
        java: 'A lit redstone lamp stays lit for four game ticks after it loses power.',
        reference: 'Java RedstoneLampBlock.neighborChanged (4 ticks)',
        subjects: () => named('minecraft:redstone_lamp'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const harness = bind(subject);
            harness.dimension.set(ORIGIN, 'minecraft:lit_redstone_lamp');
            harness.redstone(ORIGIN, 0);
            const stillLit = harness.dimension.identifierAt(ORIGIN) === 'minecraft:lit_redstone_lamp';
            const delay = harness.dimension.scheduled.at(-1)?.delay;
            if (!stillLit) return 'it went dark the moment power was removed';
            return delay === 4 ? undefined : `it goes dark after ${String(delay)} ticks, Java uses 4`;
        }
    },
    {
        name: 'wire-fades-from-its-source',
        java: 'Redstone dust carries one level less with each block from its source, and goes dark when the source goes, because a wire reads power from everything but other wires.',
        reference: 'Java DefaultRedstoneWireEvaluator.calculateTargetStrength',
        subjects: () => named('minecraft:redstone_wire'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const circuit = createCircuit();
            const run = [1, 2, 3, 4, 5].map((x) => ({ x, y: 5, z: 0 }));
            for (let x = 0; x <= 5; x++) circuit.set({ x, y: 4, z: 0 }, 'minecraft:stone');
            circuit.place({ x: 0, y: 5, z: 0 }, 'minecraft:redstone_block');
            for (const at of run) circuit.place(at, subject.bedrock, subject.states);

            const lit = run.map((at) => circuit.wireStrength(at)).join(', ');
            if (lit !== '15, 14, 13, 12, 11') return `the run carried ${lit}, Java carries 15, 14, 13, 12, 11`;
            circuit.remove({ x: 0, y: 5, z: 0 });
            const dark = run.map((at) => circuit.wireStrength(at)).join(', ');
            return dark === '0, 0, 0, 0, 0' ? undefined : `the run held ${dark} after its source was removed`;
        }
    },
    {
        name: 'wire-climbs-a-step',
        java: 'Redstone dust connects to dust one block up or down beside it, draws itself up the face of the block between them, and carries its signal over the step.',
        reference: 'Java RedstoneWireBlock.getConnectingSide and RedstoneWireEvaluator.getIncomingWireSignal',
        subjects: () => named('minecraft:redstone_wire'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const circuit = createCircuit();
            for (let x = 0; x <= 3; x++) circuit.set({ x, y: 4, z: 0 }, 'minecraft:stone');
            circuit.set({ x: 2, y: 5, z: 0 }, 'minecraft:stone');
            const steps = [
                { x: 1, y: 5, z: 0 },
                { x: 2, y: 6, z: 0 },
                { x: 3, y: 5, z: 0 }
            ];
            circuit.place({ x: 0, y: 5, z: 0 }, 'minecraft:redstone_block');
            for (const at of steps) circuit.place(at, subject.bedrock, subject.states);

            const carried = steps.map((at) => circuit.wireStrength(at)).join(', ');
            if (carried !== '15, 14, 13') return `the step carried ${carried}, Java carries 15, 14, 13`;
            const [below] = steps;
            const climbs = below === undefined ? undefined : circuit.stateAt(below, 'redstone_east');
            return climbs === 'up'
                ? undefined
                : `the dust below the step draws ${String(climbs)} toward it, Java draws up`;
        }
    },
    {
        name: 'wire-removal-reaches-corners',
        java: 'Removing redstone dust on top of a step turns off the dust a step below it and stops it drawing a climb to the dust that is gone.',
        reference: 'Java RedstoneWireBlock.affectNeighborsAfterRemoval',
        subjects: () => named('minecraft:redstone_wire'),
        idOf: (subject) => subject.javaId,
        classify: () => ({
            kind: 'deferred',
            reason: 'Removing a block tells only its six neighbors, and the content hooks have no hook that runs after a block is gone, so the dust a step below removed dust keeps its signal and its climb until something beside it changes.',
            reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/3755'
        }),
        run: (subject) => {
            const circuit = createCircuit();
            for (let x = 0; x <= 3; x++) circuit.set({ x, y: 4, z: 0 }, 'minecraft:stone');
            circuit.set({ x: 2, y: 5, z: 0 }, 'minecraft:stone');
            const top = { x: 2, y: 6, z: 0 };
            const below = { x: 3, y: 5, z: 0 };
            circuit.place({ x: 0, y: 5, z: 0 }, 'minecraft:redstone_block');
            for (const at of [{ x: 1, y: 5, z: 0 }, top, below]) circuit.place(at, subject.bedrock, subject.states);

            circuit.remove(top);
            const left = circuit.wireStrength(below);
            if (left !== 0) return `the dust below the removed step still carries ${String(left)}`;
            const drawn = circuit.stateAt(below, 'redstone_west');
            return drawn === 'side' ? undefined : `the dust below still draws ${String(drawn)} toward the removed dust`;
        }
    },
    {
        name: 'wire-draws-its-shape',
        java: 'Lone redstone dust is a cross pointing every way; dust in a run points along it, out of both ends.',
        reference: 'Java RedstoneWireBlock.getConnectionState',
        subjects: () => named('minecraft:redstone_wire'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const circuit = createCircuit();
            for (let x = 0; x <= 2; x++) circuit.set({ x, y: 4, z: 0 }, 'minecraft:stone');
            const shape = (x: number) =>
                ['north', 'south', 'west', 'east']
                    .map((side) => circuit.stateAt({ x, y: 5, z: 0 }, `redstone_${side}`))
                    .join(' ');

            circuit.place({ x: 0, y: 5, z: 0 }, subject.bedrock, subject.states);
            if (shape(0) !== 'side side side side') return `lone dust draws ${shape(0)}, Java draws a cross`;
            circuit.place({ x: 1, y: 5, z: 0 }, subject.bedrock, subject.states);
            circuit.place({ x: 2, y: 5, z: 0 }, subject.bedrock, subject.states);
            const run = [0, 1, 2].map(shape);
            return run.every((drawn) => drawn === 'none none side side')
                ? undefined
                : `a run of three draws ${run.join(' / ')}, Java draws each along the run`;
        }
    }
]);
/**
 * The aspects each block scenario compares, by the Java behavior kind it exercises: the hooks of
 * the Java class it names in its reference, or the property it reads.
 */
/** The classes whose `onProjectileHit` the server runs; a target block and a decorated pot are still open. */
const PROJECTILE_REACTING = [
    'AbstractCandleBlock',
    'CampfireBlock',
    'TntBlock',
    'SpeleothemBlock',
    'ChorusFlowerBlock',
    'BellBlock',
    'AmethystBlock',
    'BigDripleafBlock'
] as const;

/** The classes whose `onExplosionHit` acts on a blast that triggers blocks, a wind charge's. */
const WIND_TRIGGERED = [
    'ButtonBlock',
    'LeverBlock',
    'DoorBlock',
    'TrapDoorBlock',
    'FenceGateBlock',
    'BellBlock',
    'AbstractCandleBlock'
] as const;

/** The aspects each block scenario measures. Its type needs an entry for every scenario's name. */
const SCENARIO_ASPECTS: Readonly<Record<(typeof blockScenarios)[number]['name'], readonly string[]>> = {
    'family-matches-java-group': [],
    'wind-burst-triggers': ['breaking'],
    'egg-hatches': ['scheduled-tick', 'random-tick'],
    'projectile-hit-reactions': ['projectile'],
    'sign-applicators': ['interaction'],
    'fence-ties-leads': ['interaction'],
    'component-toggles': ['interaction'],
    'hand-toggle': ['interaction'],
    'button-pulse': ['interaction', 'scheduled-tick'],
    'pressure-plate-trigger': ['entity-contact', 'scheduled-tick'],
    'arrow-holds-button': ['entity-contact'],
    'ravager-tramples-crops': ['entity-contact'],
    'brittle-ice-cracks': ['entity-contact', 'scheduled-tick', 'drops'],
    'stood-on-blocks-step-on': ['entity-contact'],
    'pressure-plate-sensitivity': ['entity-contact'],
    'pressure-plate-needs-ground': ['support'],
    'detector-rail-trigger': ['entity-contact', 'scheduled-tick'],
    'detector-rail-comparator': ['entity-contact'],
    'detector-rail-comparator-contents': ['entity-contact'],
    'plant-needs-ground': ['support'],
    'mushroom-needs-dark-or-mycelium': ['support'],
    'door-needs-ground': ['support'],
    'falls-without-support': ['falling'],
    'falling-block-tick': ['scheduled-tick', 'falling'],
    'crop-growth': ['random-tick'],
    'single-block-use': ['interaction'],
    'opens-its-menu': ['interaction'],
    'bed-follows-dimension-rule': ['interaction'],
    'chest-blocked-from-above': ['interaction'],
    'potted-plant-returns': ['interaction'],
    'ages-on-random-tick': ['random-tick'],
    'waterlogged-by-two-sources': ['waterlogging'],
    'bottom-slab-holds-water': ['waterlogging'],
    'top-slab-lets-water-down': ['waterlogging', 'fluid-flow'],
    'source-forms-on-solid-ground': ['fluid-flow'],
    'grass-spread': ['random-tick'],
    'growing-plant-head': ['random-tick'],
    'growing-plant-body-cut': ['neighbor-update'],
    'leaves-decay': ['random-tick'],
    'leaves-distance': ['scheduled-tick', 'neighbor-update'],
    'coral-dies-dry': ['scheduled-tick'],
    'rod-strike-pulse': ['scheduled-tick'],
    'growing-plant-falls-a-tick-later': ['scheduled-tick'],
    'experience-after-break': ['breaking'],
    'infested-releases-silverfish': ['breaking'],
    'creative-break-takes-other-half': ['breaking'],
    'cauldron-takes-a-drip': ['scheduled-tick'],
    'speleothem-grows': ['random-tick'],
    'icicle-grows-and-melts': ['random-tick'],
    'lamp-follows-power': ['neighbor-update'],
    'brushing-uncovers': ['scheduled-tick'],
    'copper-bulb-latch': ['neighbor-update'],
    'vegetation-needs-light': ['neighbor-update'],
    'wire-fades-from-its-source': ['neighbor-update'],
    'wire-climbs-a-step': ['neighbor-update'],
    'wire-draws-its-shape': ['neighbor-update'],
    'wire-removal-reaches-corners': ['neighbor-update'],
    'concrete-powder-hardens': ['neighbor-update'],
    'tnt-ignites-on-power': ['neighbor-update'],
    'stalk-grows-upward': ['random-tick'],
    'sapling-grows-tree': ['random-tick'],
    'bone-meal-grows': ['bonemeal'],
    'cake-bites': ['interaction'],
    'lever-toggles': ['interaction'],
    'copper-oxidizes': ['random-tick'],
    'copper-waxes': ['waxing'],
    'candle-lights': ['interaction'],
    'water-spreads-seven': ['fluid-flow'],
    'lava-spreads-three': ['fluid-flow'],
    'composter-chance': ['interaction'],
    'sponge-absorbs-water': ['neighbor-update'],
    'ice-melts-in-light': ['random-tick'],
    'piston-pushes': ['neighbor-update'],
    'breaking-drops-loot': ['drops'],
    'observer-pulse-delay': ['neighbor-update'],
    'torch-inversion-delay': ['neighbor-update'],
    'lamp-off-delay': ['neighbor-update', 'scheduled-tick'],
    'carries-block-entity': ['block-entity'],
    'pillar-axis': ['placement'],
    'pops-without-support': ['support'],
    'stairs-placement': ['placement'],
    'speleothem-placement': ['placement', 'neighbor-update'],
    'placement-vectors': ['placement'],
    'shape-vectors': ['neighbor-update'],
    'signal-vectors': ['redstone'],
    'analog-vectors': ['redstone'],
    'placement-rule-matches-java-class': ['placement'],
    'stalactite-falls': ['support', 'falling', 'scheduled-tick'],
    'lantern-placement': ['placement'],
    'shulker-box-placement': ['placement', 'block-entity'],
    'slab-placement': ['placement']
};

const scenarios: readonly BehaviorScenario<BlockSubject>[] = blockScenarios.map((scenario) => {
    const aspects = SCENARIO_ASPECTS[scenario.name];
    return { ...scenario, aspects: scenario.aspects ?? (() => aspects) };
});

/** Java's defaults for the movement properties, which only a block that changes one has a row for. */
const MOVEMENT_DEFAULTS: Readonly<Record<string, number>> = {
    friction: 0.6,
    speedFactor: 1,
    jumpFactor: 1,
    bounceRestitution: 0,
    fallDistanceReduction: 0
};

/**
 * The behaviors one Java block has that full parity has to compare with Java, all read from Java's
 * own data rather than from what the server implements:
 *
 * - its drops when Java gives it a loot table, and its random tick when Java random-ticks a state;
 * - how long it takes to mine, what a blast does to it, and how a piston moves it, for every block
 *   a player can target;
 * - the light it gives, fire's odds on it and how it changes an entity's movement, when Java's
 *   property dump gives it any;
 * - each behavior kind its Java class adds to the plain block: the `BlockBehaviour` hooks it
 *   overrides (using it, its scheduled tick, its support, its neighbor updates, its placement,
 *   its redstone signal, entity contact, projectiles, breaking) and the interfaces it implements
 *   (a block entity, bone meal, falling, holding water). See `javaBlockClasses.ts`.
 */
const blockAspects = (javaId: string): readonly BehaviorAspect[] => {
    const java = javaBlockRows()[javaId];
    const states = [java?.base ?? {}, ...Object.values(java?.stateOverrides ?? {})];
    const any = (field: string, test: (value: unknown) => boolean) => states.some((values) => test(values[field]));
    const aspects: BehaviorAspect[] = [];
    const lootTable = `minecraft:blocks/${javaId.replace('minecraft:', '')}`;
    if (serverContent().definitions.lootTablesJava.has(lootTable)) {
        aspects.push({ id: 'drops', description: `what breaking it drops, against Java's ${lootTable}` });
    }
    if (any('randomTick', (value) => value === true)) {
        aspects.push({ id: 'random-tick', description: 'what a random tick does to it, against Java' });
    }
    if (!javaBlockIsA(javaId, 'AirBlock')) {
        if (!javaBlockIsA(javaId, 'LiquidBlock')) {
            aspects.push(
                {
                    id: 'mining',
                    description: 'how many ticks it takes to break by hand and with each tool, against Java'
                },
                { id: 'explosion', description: 'what a blast does to it, against Java' }
            );
        }
        aspects.push({ id: 'piston', description: 'whether a piston moves, destroys or stops at it, against Java' });
    }
    if (!javaBlockIsA(javaId, 'AirBlock') && java !== undefined && hasMapColor(java)) {
        aspects.push({ id: 'map-color', description: 'the color a held map draws it in, against Java' });
    }
    if (any('lightEmission', (value) => typeof value === 'number' && value > 0)) {
        aspects.push({ id: 'light', description: 'the light it gives in each state, against Java' });
    }
    if (
        any('igniteOdds', (value) => typeof value === 'number' && value > 0) ||
        any('burnOdds', (value) => typeof value === 'number' && value > 0)
    ) {
        aspects.push({
            id: 'flammability',
            description: "fire's odds of catching on it and burning it away, against Java"
        });
    }
    if (
        Object.entries(MOVEMENT_DEFAULTS).some(([field, value]) =>
            any(field, (actual) => typeof actual === 'number' && actual !== value)
        )
    ) {
        aspects.push({
            id: 'movement',
            description: 'how it changes the speed, jump, sliding or fall of an entity on it, against Java'
        });
    }
    for (const { kind, evidence } of javaBlockBehaviors(javaId)) {
        aspects.push({ id: kind.aspect, description: `${kind.description} (${evidence.join(', ')}), against Java` });
    }
    return aspects;
};

const REFERENCES_NEEDED = [
    REFERENCES.javaBlockRegistry,
    REFERENCES.javaServerJar,
    REFERENCES.bedrockBehaviorPack,
    REFERENCES.javaWorldgenData
] as const;

describeFamily(
    FAMILIES.blocksBehavior,
    REFERENCES_NEEDED,
    () => {
        // The first read of the server content builds the whole pinned stack, overlays and all.
        it('prevents pushing and pulling bedrock using the shipped server definition', { timeout: 180_000 }, () => {
            const world = dimensionPlayingParityRelease(createVoxelWorld().overworld);
            const properties = serverContent()
                .blocks.types.get('minecraft:bedrock')!
                .state()
                .content.params(blockProperties)!;
            world.defineProperties('minecraft:bedrock', properties);
            const origin = { x: 0, y: 0, z: 0 };
            const front = { x: 1, y: 0, z: 0 };
            const beyond = { x: 2, y: 0, z: 0 };
            world.set(front, 'minecraft:bedrock');
            expect(planPush(world, origin, 'east')).toMatchObject({ blocked: true, moved: [] });
            expect(performPush(world, origin, 'east')).toBe(false);
            expect(world.identifierAt(front)).toBe('minecraft:bedrock');
            expect(world.identifierAt(beyond)).toBe('minecraft:air');
            world.set(front, 'minecraft:air');
            world.set(beyond, 'minecraft:bedrock');
            expect(performPull(world, origin, 'east')).toBe(false);
            expect(world.identifierAt(beyond)).toBe('minecraft:bedrock');
            expect(world.identifierAt(front)).toBe('minecraft:air');
        });

        // A guard against a hang, not a measure: every block in every placement and shape vector
        // runs here, which takes minutes on a loaded runner beside the rest of the suite.
        it('exercises each Java block behavior against the server block families', { timeout: 600_000 }, () => {
            const rows = measureScenarios(
                FAMILIES.blocksBehavior,
                import.meta.filename,
                scenarioGroup(scenarios),
                scenarioGroup(blockPropertyScenarios),
                scenarioGroup(creativeBreakScenarios),
                scenarioGroup(circuitScenarios)
            );

            reportCoverage(
                FAMILIES.blocksBehavior,
                import.meta.filename,
                Object.keys(blocksTable.blocks).sort((left, right) => left.localeCompare(right, 'en')),
                rows,
                "No scenario compares this block's Java placement, update, ticking, interaction or block-entity behavior with the server.",
                blockAspects
            );
            expect(rows.length).toBeGreaterThan(0);
        });
    },
    { tags: ['real-data'] }
);
