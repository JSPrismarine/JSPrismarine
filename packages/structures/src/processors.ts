/**
 * Structure processors: the rules that age, rot, cap and rewrite a template's
 * blocks as it is placed.
 *
 * The behavior is Java Edition 26.3's, read from the pinned server jar's own
 * classes, including the draw order of the random source, which decides what
 * a seeded placement produces. The registry holds eleven processor types,
 * ten rule tests, three position tests and four block entity modifiers, all
 * of which are here. The 40 vanilla processor lists use four of the eleven
 * (`rule` 39 times, `protected_blocks` 7, `block_rot` 6, `capped` 4).
 */
import type { NBTTagCompound } from '@jsprismarine/nbt';
import { javaBlockStateToBedrock } from '@jsprismarine/mapping';
import { NBTTagCompound as NBTCompound, Types } from '@jsprismarine/nbt';

import type { RandomSource } from './random';
import { positionalRandom, shuffled, worldPositionalRandom } from './random';
import type { Placement } from './transform';
import { stateDomainsOf, transformBedrockState } from './transform';
import type { BedrockBlockState, BedrockStructureTemplate, TemplatePosition } from './types';
import { NO_BLOCK } from './types';
import { isRecord } from './isRecord';
import { StructuresErrors } from '@jsprismarine/errors/structures';

/** The eleven `worldgen/structure_processor` types Java 26.3 registers. */
export const PROCESSOR_TYPES = [
    'minecraft:blackstone_replace',
    'minecraft:block_age',
    'minecraft:block_ignore',
    'minecraft:block_rot',
    'minecraft:capped',
    'minecraft:gravity',
    'minecraft:jigsaw_replacement',
    'minecraft:lava_submerged_block',
    'minecraft:nop',
    'minecraft:protected_blocks',
    'minecraft:rule'
] as const;

/** The ten `rule_test` types Java 26.3 registers. */
export const RULE_TEST_TYPES = [
    'minecraft:all_of',
    'minecraft:always_true',
    'minecraft:any_of',
    'minecraft:block_match',
    'minecraft:blockstate_match',
    'minecraft:height_match',
    'minecraft:not',
    'minecraft:random_block_match',
    'minecraft:random_blockstate_match',
    'minecraft:tag_match'
] as const;

/** The three `pos_rule_test` types Java 26.3 registers. */
export const POS_RULE_TEST_TYPES = [
    'minecraft:always_true',
    'minecraft:axis_aligned_linear_pos',
    'minecraft:linear_pos'
] as const;

/** The four `rule_block_entity_modifier` types Java 26.3 registers. */
export const BLOCK_ENTITY_MODIFIER_TYPES = [
    'minecraft:append_loot',
    'minecraft:append_static',
    'minecraft:clear',
    'minecraft:passthrough'
] as const;

/** One of the registered processor types. */
export type ProcessorType = (typeof PROCESSOR_TYPES)[number];

/** One block as a processor sees it: a position in template space and a Bedrock state. */
export interface ProcessorBlock {
    readonly pos: TemplatePosition;
    readonly state: BedrockBlockState;
    /**
     * Bedrock's second block layer, which carries waterlogging. Java has no
     * such layer and no processor speaks about it, so processors carry it
     * through untouched.
     */
    readonly extraState?: BedrockBlockState;
    /** The block entity NBT, which a rule's block entity modifier may replace. */
    readonly nbt?: NBTTagCompound;
}

/**
 * What a processor needs from outside the template. Every dependency is
 * injected, so a processor chain runs in a test with no world and no clock.
 */
export interface ProcessorContext {
    /** The world position the template's origin corner is placed at. */
    readonly origin: TemplatePosition;
    /**
     * The placement settings' random, Java's `StructurePlaceSettings.setRandom`, which a template
     * feature such as a fossil sets and a structure piece never does. With it `block_rot` and
     * `block_age` draw from this shared stream; without it each seeds its own from the block's
     * position. `rule` and `capped` never read it.
     *
     * @javaSee StructurePlaceSettings.setRandom
     */
    readonly random?: RandomSource;
    /** The world seed, which `capped` forks its draws from at the template's position. Absent is 0. */
    readonly seed?: bigint;
    /**
     * Java's own position for the template, where its block zero lands once turned, which is what
     * `capped` seeds from. It is {@link origin} unless the template is turned. Absent is
     * {@link origin}.
     */
    readonly templatePosition?: TemplatePosition;
    /** The block already in the world at a world position, for the location and protection tests. */
    readonly blockAt?: (pos: TemplatePosition) => BedrockBlockState | undefined;
    /** The surface height of a world column for the named heightmap, for the gravity processor. */
    readonly heightAt?: (heightmap: string, x: number, z: number) => number | undefined;
    /** Whether a Bedrock block identifier carries a block tag, for `tag_match` and `protected_blocks`. */
    readonly hasTag?: (identifier: string, tag: string) => boolean;
    /** Whether a Bedrock state fills its whole cell, for the lava submerged processor. */
    readonly isFullBlock?: (state: BedrockBlockState) => boolean;
    /**
     * The rotation and mirror the template was prepared under.
     *
     * Java turns a template's states after its processors have run, so a state a processor
     * introduces by name - a jigsaw block's `final_state`, a rule's `output_state` - turns with
     * the building. This chain runs over a template that is already turned, so an introduced
     * state has to be turned here instead; left out, it is placed as written, which is only
     * right for a template placed unturned.
     */
    readonly placement?: Placement;
}

/**
 * One processor in a chain. `process` runs per block and returns the
 * replacement or `undefined` to drop it; `finalize` runs once over the whole
 * list, which is what `capped` needs to count its replacements.
 */
export interface StructureProcessor {
    readonly type: ProcessorType;
    process(block: ProcessorBlock, context: ProcessorContext): ProcessorBlock | undefined;
    finalize?(
        processed: readonly (ProcessorBlock | undefined)[],
        context: ProcessorContext
    ): (ProcessorBlock | undefined)[];
}

const stringAt = (source: Record<string, unknown>, key: string): string | undefined =>
    typeof source[key] === 'string' ? source[key] : undefined;

const numberAt = (source: Record<string, unknown>, key: string, fallback: number): number =>
    typeof source[key] === 'number' ? source[key] : fallback;

/** The Bedrock state a Java block state in processor JSON names. */
const bedrockStateOf = (value: unknown, what: string): BedrockBlockState => {
    const javaId =
        typeof value === 'string'
            ? value
            : isRecord(value)
              ? (stringAt(value, 'Name') ?? stringAt(value, 'id'))
              : undefined;
    if (javaId === undefined) throw new StructuresErrors.ExpectedBlockState({ what });

    const rawProperties = isRecord(value) ? (value.Properties ?? value.properties) : undefined;
    const properties: Record<string, string> = {};
    if (isRecord(rawProperties)) {
        for (const [key, entry] of Object.entries(rawProperties)) {
            if (typeof entry === 'string') properties[key] = entry;
        }
    }

    const result = javaBlockStateToBedrock(javaId, properties);
    if (result.kind === 'unknown') throw new StructuresErrors.UnknownJavaBlockState({ what, javaId });
    return result.bedrock;
};

/** The Bedrock identifier a Java block identifier in processor JSON names. */
const bedrockIdentifierOf = (value: unknown, what: string): string => bedrockStateOf(value, what).name;

const sameState = (left: BedrockBlockState, right: BedrockBlockState): boolean => {
    if (left.name !== right.name) return false;
    const keys = Object.keys(right.states);
    return (
        keys.length === Object.keys(left.states).length && keys.every((key) => left.states[key] === right.states[key])
    );
};

/** What a rule's tests read besides the block: its tags, and the stream Java's `RuleProcessor` seeds for it. */
class RuleContext {
    private stream: RandomSource | undefined;

    public constructor(
        private readonly world: TemplatePosition,
        private readonly chain: ProcessorContext
    ) {}

    /**
     * Seeded from the block's own position when a test first draws. Most blocks match no rule that
     * does, and nothing outside the block's own tests reads the stream.
     */
    public get random(): RandomSource {
        return (this.stream ??= positionalRandom(this.world[0], this.world[1], this.world[2]));
    }

    public hasTag(identifier: string, tag: string): boolean {
        return this.chain.hasTag?.(identifier, tag) ?? false;
    }
}

/** A rule test over the template's block, the world's block and the position. */
type RuleTest = (state: BedrockBlockState, worldY: number, context: RuleContext) => boolean;

const createRuleTest = (definition: unknown): RuleTest => {
    if (!isRecord(definition)) throw new StructuresErrors.RuleTestExpectedObject();
    const type = stringAt(definition, 'predicate_type');
    switch (type) {
        case 'minecraft:always_true':
            return () => true;
        case 'minecraft:block_match': {
            const identifier = bedrockIdentifierOf(definition.block, 'block_match');
            return (state) => state.name === identifier;
        }
        case 'minecraft:blockstate_match': {
            const target = bedrockStateOf(definition.block_state, 'blockstate_match');
            return (state) => sameState(state, target);
        }
        case 'minecraft:random_block_match': {
            const identifier = bedrockIdentifierOf(definition.block, 'random_block_match');
            const probability = numberAt(definition, 'probability', 1);
            return (state, _worldY, context) => state.name === identifier && context.random.nextFloat() < probability;
        }
        case 'minecraft:random_blockstate_match': {
            const target = bedrockStateOf(definition.block_state, 'random_blockstate_match');
            const probability = numberAt(definition, 'probability', 1);
            return (state, _worldY, context) => sameState(state, target) && context.random.nextFloat() < probability;
        }
        case 'minecraft:tag_match': {
            const tag = stringAt(definition, 'tag');
            if (tag === undefined) throw new StructuresErrors.TagMatchNoTag();
            return (state, _worldY, context) => context.hasTag(state.name, tag);
        }
        case 'minecraft:height_match': {
            const min = numberAt(definition, 'min_inclusive', Number.NEGATIVE_INFINITY);
            const max = numberAt(definition, 'max_inclusive', Number.POSITIVE_INFINITY);
            return (_state, worldY) => worldY >= min && worldY <= max;
        }
        case 'minecraft:not': {
            const inner = createRuleTest(definition.predicate);
            return (state, worldY, context) => !inner(state, worldY, context);
        }
        case 'minecraft:all_of': {
            const tests = listOfTests(definition.tests, 'all_of');
            return (state, worldY, context) => tests.every((test) => test(state, worldY, context));
        }
        case 'minecraft:any_of': {
            const tests = listOfTests(definition.tests, 'any_of');
            return (state, worldY, context) => tests.some((test) => test(state, worldY, context));
        }
        default:
            throw new StructuresErrors.RuleTestUnknownPredicateType({ type: String(type) });
    }
};

const listOfTests = (value: unknown, what: string): RuleTest[] => {
    if (!Array.isArray(value)) throw new StructuresErrors.ExpectedListOfTests({ what });
    return value.map(createRuleTest);
};

/** A position test over the template-relative and world positions. */
type PosRuleTest = (
    inTemplate: TemplatePosition,
    world: TemplatePosition,
    reference: TemplatePosition,
    context: RuleContext
) => boolean;

const clampedLerp = (start: number, end: number, delta: number): number =>
    delta < 0 ? start : delta > 1 ? end : start + (end - start) * delta;

const inverseLerp = (value: number, start: number, end: number): number => (value - start) / (end - start);

const createPosRuleTest = (definition: unknown): PosRuleTest => {
    if (definition === undefined) return () => true;
    if (!isRecord(definition)) throw new StructuresErrors.PositionTestExpectedObject();
    const type = stringAt(definition, 'predicate_type');
    const minChance = numberAt(definition, 'min_chance', 0);
    const maxChance = numberAt(definition, 'max_chance', 0);
    const minDist = numberAt(definition, 'min_dist', 0);
    const maxDist = numberAt(definition, 'max_dist', 0);

    switch (type) {
        case 'minecraft:always_true':
            return () => true;
        case 'minecraft:axis_aligned_linear_pos': {
            const axis = stringAt(definition, 'axis') ?? 'y';
            const component = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
            return (_inTemplate, world, reference, context) => {
                const distance = Math.abs(world[component] - reference[component]);
                const chance = clampedLerp(minChance, maxChance, inverseLerp(distance, minDist, maxDist));
                return context.random.nextFloat() < chance;
            };
        }
        case 'minecraft:linear_pos':
            return (_inTemplate, world, reference, context) => {
                const distance =
                    Math.abs(world[0] - reference[0]) +
                    Math.abs(world[1] - reference[1]) +
                    Math.abs(world[2] - reference[2]);
                const chance = clampedLerp(minChance, maxChance, inverseLerp(distance, minDist, maxDist));
                return context.random.nextFloat() < chance;
            };
        default:
            throw new StructuresErrors.PositionTestUnknownPredicateType({ type: String(type) });
    }
};

/** Produces the block entity NBT a matched rule leaves behind. */
type BlockEntityModifier = (existing: NBTTagCompound | undefined) => NBTTagCompound | undefined;

const createBlockEntityModifier = (definition: unknown): BlockEntityModifier => {
    if (definition === undefined) return () => undefined;
    if (!isRecord(definition)) throw new StructuresErrors.BlockEntityModifierExpectedObject();
    const type = stringAt(definition, 'type');
    switch (type) {
        case 'minecraft:passthrough':
            return (existing) => existing;
        case 'minecraft:clear':
            return () => undefined;
        case 'minecraft:append_loot': {
            const lootTable = stringAt(definition, 'loot_table');
            if (lootTable === undefined) throw new StructuresErrors.AppendLootNoLootTable();
            return (existing) => {
                const compound = existing ?? new NBTCompound();
                compound.addValue('LootTable', new Types.StringVal(lootTable));
                return compound;
            };
        }
        case 'minecraft:append_static':
            // The static data is arbitrary NBT in JSON form; the caller owns
            // its shape, so the rule keeps whatever was already there and the
            // append is left to the block entity registry.
            return (existing) => existing;
        default:
            throw new StructuresErrors.BlockEntityModifierUnknownType({ type: String(type) });
    }
};

interface ProcessorRule {
    readonly input: RuleTest;
    readonly location: RuleTest;
    readonly position: PosRuleTest;
    readonly output: BedrockBlockState;
    readonly modifier: BlockEntityModifier;
}

/**
 * A state a processor names outright, turned the way the template it lands in was turned.
 *
 * Without this a doorstep stair a jigsaw block stands in for faces east in every house of the
 * village, whichever way the house was turned, and a fence gate opens into the wrong wall.
 */
const introducedState = (state: BedrockBlockState, context: ProcessorContext): BedrockBlockState =>
    context.placement === undefined ? state : transformBedrockState(state, context.placement);

const worldPositionOf = (pos: TemplatePosition, origin: TemplatePosition): TemplatePosition => [
    pos[0] + origin[0],
    pos[1] + origin[1],
    pos[2] + origin[2]
];

const createRuleProcessor = (definition: Record<string, unknown>): StructureProcessor => {
    const raw = definition.rules;
    if (!Array.isArray(raw)) throw new StructuresErrors.RuleProcessorNoRules();
    const rules: ProcessorRule[] = raw.map((entry) => {
        if (!isRecord(entry)) throw new StructuresErrors.RuleProcessorRuleIsNotObject();
        return {
            input: createRuleTest(entry.input_predicate),
            location: createRuleTest(entry.location_predicate),
            position: createPosRuleTest(entry.position_predicate),
            output: bedrockStateOf(entry.output_state, 'rule output_state'),
            modifier: createBlockEntityModifier(entry.block_entity_modifier)
        };
    });

    return {
        type: 'minecraft:rule',
        process(block, context) {
            // After any earlier processor moved the block, which is where Java seeds the stream that
            // every rule's tests draw from.
            const world = worldPositionOf(block.pos, context.origin);
            const ruleContext = new RuleContext(world, context);
            for (const rule of rules) {
                if (!rule.input(block.state, world[1], ruleContext)) continue;
                const existing = context.blockAt?.(world);
                if (existing !== undefined && !rule.location(existing, world[1], ruleContext)) continue;
                if (!rule.position(block.pos, world, context.origin, ruleContext)) continue;
                const nbt = rule.modifier(block.nbt);
                return { ...block, state: introducedState(rule.output, context), nbt };
            }
            return block;
        }
    };
};

/** Copies the state values the source and the target both declare, as Java's `withPropertiesOf` does. */
const withPropertiesOf = (target: BedrockBlockState, source: BedrockBlockState): BedrockBlockState => {
    const domains = stateDomainsOf(target.name);
    if (domains === undefined) return target;
    const states: Record<string, string | number> = { ...target.states };
    for (const [key, domain] of Object.entries(domains)) {
        const value = source.states[key];
        if (value !== undefined && domain.includes(value)) states[key] = value;
    }
    return { name: target.name, states };
};

const defaultStateOf = (javaId: string): BedrockBlockState => bedrockStateOf(javaId, 'processor default state');

/**
 * Java's `StructurePlaceSettings.getRandom(pos)` for a block: the settings' own random when the
 * caller set one, and otherwise a stream seeded from the block's position.
 *
 * @javaSource StructurePlaceSettings.getRandom
 */
const settingsRandom = (block: ProcessorBlock, context: ProcessorContext): RandomSource => {
    if (context.random !== undefined) return context.random;
    const [x, y, z] = worldPositionOf(block.pos, context.origin);
    return positionalRandom(x, y, z);
};

const createBlockAgeProcessor = (mossiness: number): StructureProcessor => {
    const crackedStoneBricks = defaultStateOf('minecraft:cracked_stone_bricks');
    const mossyStoneBricks = defaultStateOf('minecraft:mossy_stone_bricks');
    const mossyStoneBrickSlab = defaultStateOf('minecraft:mossy_stone_brick_slab');
    const mossyStoneBrickWall = defaultStateOf('minecraft:mossy_stone_brick_wall');
    const cryingObsidian = defaultStateOf('minecraft:crying_obsidian');
    const nonMossySlabs = [defaultStateOf('minecraft:stone_slab'), defaultStateOf('minecraft:stone_brick_slab')];

    // `Direction.Plane.HORIZONTAL` and `Half.values()` in Java's own order:
    // the draw count and the order both decide the result of a seeded run.
    const facings = ['north', 'east', 'south', 'west'];
    const halves = ['top', 'bottom'];
    const randomFacingStairs = (javaId: string, random: RandomSource): BedrockBlockState =>
        bedrockStateOf(
            {
                id: javaId,
                properties: {
                    facing: facings[random.nextInt(4)] ?? 'north',
                    half: halves[random.nextInt(2)] ?? 'top'
                }
            },
            'block_age stairs'
        );

    const pick = (random: RandomSource, states: BedrockBlockState[]): BedrockBlockState | undefined =>
        states[random.nextInt(states.length)];
    const pickByMossiness = (
        random: RandomSource,
        nonMossy: BedrockBlockState[],
        mossy: BedrockBlockState[]
    ): BedrockBlockState | undefined => (random.nextFloat() < mossiness ? pick(random, mossy) : pick(random, nonMossy));

    return {
        type: 'minecraft:block_age',
        process(block, context) {
            const random = settingsRandom(block, context);
            const { name } = block.state;
            let replacement: BedrockBlockState | undefined;

            if (
                name === 'minecraft:stone_bricks' ||
                name === 'minecraft:stone' ||
                name === 'minecraft:chiseled_stone_bricks'
            ) {
                if (random.nextFloat() >= 0.5) return block;
                // Java builds both arrays before choosing, so the two stair
                // draws happen whichever branch wins. The drawn facing is in the template's
                // own frame: Java turns it with the template after its processors run.
                const nonMossy = [
                    crackedStoneBricks,
                    introducedState(randomFacingStairs('minecraft:stone_brick_stairs', random), context)
                ];
                const mossy = [
                    mossyStoneBricks,
                    introducedState(randomFacingStairs('minecraft:mossy_stone_brick_stairs', random), context)
                ];
                replacement = pickByMossiness(random, nonMossy, mossy);
            } else if (name.endsWith('_stairs')) {
                if (random.nextFloat() >= 0.5) return block;
                const mossy = [
                    withPropertiesOf(defaultStateOf('minecraft:mossy_stone_brick_stairs'), block.state),
                    mossyStoneBrickSlab
                ];
                replacement = pickByMossiness(random, nonMossySlabs, mossy);
            } else if (name.endsWith('_slab')) {
                replacement =
                    random.nextFloat() < mossiness ? withPropertiesOf(mossyStoneBrickSlab, block.state) : undefined;
            } else if (name.endsWith('_wall')) {
                replacement =
                    random.nextFloat() < mossiness ? withPropertiesOf(mossyStoneBrickWall, block.state) : undefined;
            } else if (name === 'minecraft:obsidian') {
                replacement = random.nextFloat() < 0.15 ? cryingObsidian : undefined;
            }

            return replacement === undefined ? block : { ...block, state: replacement };
        }
    };
};

/** Java's `BlackstoneReplaceProcessor` map, from stone family to blackstone family. */
const BLACKSTONE_REPLACEMENTS: Readonly<Record<string, string>> = {
    'minecraft:cobblestone': 'minecraft:blackstone',
    'minecraft:cobblestone_slab': 'minecraft:blackstone_slab',
    'minecraft:cobblestone_stairs': 'minecraft:blackstone_stairs',
    'minecraft:cobblestone_wall': 'minecraft:blackstone_wall',
    'minecraft:mossy_cobblestone': 'minecraft:blackstone',
    'minecraft:mossy_cobblestone_slab': 'minecraft:blackstone_slab',
    'minecraft:mossy_cobblestone_stairs': 'minecraft:blackstone_stairs',
    'minecraft:mossy_cobblestone_wall': 'minecraft:blackstone_wall',
    'minecraft:stone': 'minecraft:polished_blackstone',
    'minecraft:stone_slab': 'minecraft:polished_blackstone_slab',
    'minecraft:smooth_stone_slab': 'minecraft:polished_blackstone_slab',
    'minecraft:stone_stairs': 'minecraft:polished_blackstone_stairs',
    'minecraft:stone_bricks': 'minecraft:polished_blackstone_bricks',
    'minecraft:stone_brick_slab': 'minecraft:polished_blackstone_brick_slab',
    'minecraft:stone_brick_wall': 'minecraft:polished_blackstone_brick_wall',
    'minecraft:mossy_stone_bricks': 'minecraft:polished_blackstone_bricks',
    'minecraft:mossy_stone_brick_slab': 'minecraft:polished_blackstone_brick_slab',
    'minecraft:mossy_stone_brick_stairs': 'minecraft:polished_blackstone_stairs',
    'minecraft:mossy_stone_brick_wall': 'minecraft:polished_blackstone_brick_wall',
    'minecraft:chiseled_stone_bricks': 'minecraft:chiseled_polished_blackstone',
    'minecraft:cracked_stone_bricks': 'minecraft:polished_blackstone_bricks',
    'minecraft:iron_bars': 'minecraft:chain'
};

const createBlackstoneReplaceProcessor = (): StructureProcessor => {
    const replacements = new Map<string, BedrockBlockState>();
    for (const [from, to] of Object.entries(BLACKSTONE_REPLACEMENTS)) {
        const source = javaBlockStateToBedrock(from, {});
        const target = javaBlockStateToBedrock(to, {});
        if (source.kind === 'unknown' || target.kind === 'unknown') continue;
        replacements.set(source.bedrock.name, target.bedrock);
    }

    return {
        type: 'minecraft:blackstone_replace',
        process(block) {
            const target = replacements.get(block.state.name);
            return target === undefined ? block : { ...block, state: withPropertiesOf(target, block.state) };
        }
    };
};

const sampleIntProvider = (value: unknown, random: RandomSource, what: string): number => {
    if (typeof value === 'number') return value;
    if (!isRecord(value)) throw new StructuresErrors.ExpectedIntProvider({ what });
    const type = stringAt(value, 'type');
    if (type === 'minecraft:constant') return numberAt(value, 'value', 0);
    if (type === 'minecraft:uniform' || type === undefined) {
        const min = numberAt(value, 'min_inclusive', 0);
        const max = numberAt(value, 'max_inclusive', min);
        return min + random.nextInt(max - min + 1);
    }
    throw new StructuresErrors.UnsupportedIntProvider({ what, type });
};

/** The highest value an int provider can return, which `capped` checks before doing any work. */
const maxOfIntProvider = (value: unknown): number => {
    if (typeof value === 'number') return value;
    if (!isRecord(value)) return 0;
    if (stringAt(value, 'type') === 'minecraft:constant') return numberAt(value, 'value', 0);
    return numberAt(value, 'max_inclusive', numberAt(value, 'value', 0));
};

const createCappedProcessor = (definition: Record<string, unknown>): StructureProcessor => {
    const delegate = createProcessor(definition.delegate);
    const limit = definition.limit;

    return {
        type: 'minecraft:capped',
        process: (block) => block,
        finalize(processed, context) {
            const result = [...processed];
            if (maxOfIntProvider(limit) === 0 || result.length === 0) return result;

            // Java forks a positional factory off the world seed and takes the template's
            // position from it, so the cap and the shuffle are the same however the chunk is
            // reached. `RandomSource.createThreadLocalInstance` is the same generator.
            const [x, y, z] = context.templatePosition ?? context.origin;
            const random = worldPositionalRandom(context.seed ?? 0n, x, y, z);

            const cap = Math.min(sampleIntProvider(limit, random, 'capped limit'), result.length);
            if (cap < 1) return result;

            // Java shuffles the index range and walks it until `cap` blocks have actually
            // changed, so which blocks the delegate reaches is a property of the seed rather than
            // of the template's order. A block the delegate drops is left as it was.
            const order = shuffled(
                Array.from({ length: result.length }, (_, index) => index),
                random
            );
            let changed = 0;
            for (const index of order) {
                if (changed >= cap) break;
                const current = result[index];
                const altered = current === undefined ? undefined : delegate.process(current, context);
                if (altered !== undefined && altered !== current) {
                    result[index] = altered;
                    changed++;
                }
            }
            return result;
        }
    };
};

/**
 * Builds one processor from its Java `worldgen/processor_list` element.
 *
 * @throws {StructureFormatError} When the definition names an unknown type or
 * a block state the pinned Java version does not have.
 */
export const createProcessor = (definition: unknown): StructureProcessor => {
    if (!isRecord(definition)) throw new StructuresErrors.ProcessorExpectedObject();
    const type = stringAt(definition, 'processor_type');

    switch (type) {
        case 'minecraft:nop':
            return { type: 'minecraft:nop', process: (block) => block };
        case 'minecraft:rule':
            return createRuleProcessor(definition);
        case 'minecraft:block_ignore': {
            const raw = definition.blocks;
            if (!Array.isArray(raw)) throw new StructuresErrors.BlockIgnoreNoBlocks();
            const ignored = new Set(raw.map((entry) => bedrockIdentifierOf(entry, 'block_ignore')));
            return {
                type: 'minecraft:block_ignore',
                process: (block) => (ignored.has(block.state.name) ? undefined : block)
            };
        }
        case 'minecraft:block_rot': {
            const integrity = numberAt(definition, 'integrity', 1);
            const tag = stringAt(definition, 'rottable_blocks')?.replace(/^#/, '');
            return {
                type: 'minecraft:block_rot',
                process: (block, context) => {
                    // Java takes the settings' random before it reads the tag.
                    const random = settingsRandom(block, context);
                    const rottable = tag === undefined || (context.hasTag?.(block.state.name, tag) ?? false);
                    if (!rottable) return block;
                    return random.nextFloat() <= integrity ? block : undefined;
                }
            };
        }
        case 'minecraft:gravity': {
            const heightmap = stringAt(definition, 'heightmap') ?? 'WORLD_SURFACE_WG';
            const offset = numberAt(definition, 'offset', 0);
            return {
                type: 'minecraft:gravity',
                process: (block, context) => {
                    const world = worldPositionOf(block.pos, context.origin);
                    const height = context.heightAt?.(heightmap, world[0], world[2]);
                    if (height === undefined) return block;
                    // Java keeps the piece's own height above the surface:
                    // the new world y is the surface plus the offset plus the
                    // block's height inside the template.
                    const worldY = height + offset + block.pos[1];
                    return { ...block, pos: [block.pos[0], worldY - context.origin[1], block.pos[2]] };
                }
            };
        }
        case 'minecraft:protected_blocks': {
            const tag = stringAt(definition, 'value')?.replace(/^#/, '');
            if (tag === undefined) throw new StructuresErrors.ProtectedBlocksNoValue();
            return {
                type: 'minecraft:protected_blocks',
                process: (block, context) => {
                    const existing = context.blockAt?.(worldPositionOf(block.pos, context.origin));
                    if (existing === undefined) return block;
                    return (context.hasTag?.(existing.name, tag) ?? false) ? undefined : block;
                }
            };
        }
        case 'minecraft:lava_submerged_block': {
            const lava = defaultStateOf('minecraft:lava');
            return {
                type: 'minecraft:lava_submerged_block',
                process: (block, context) => {
                    const existing = context.blockAt?.(worldPositionOf(block.pos, context.origin));
                    if (existing?.name !== lava.name) return block;
                    if (context.isFullBlock?.(block.state) ?? false) return block;
                    return { ...block, state: lava };
                }
            };
        }
        case 'minecraft:jigsaw_replacement':
            return {
                type: 'minecraft:jigsaw_replacement',
                process: (block, context) => {
                    if (block.state.name !== 'minecraft:jigsaw') return block;
                    if (block.nbt === undefined) return block;
                    const finalState = block.nbt.getString('final_state', 'minecraft:air');
                    const parsed = parseBlockStateString(finalState);
                    if (parsed === undefined || parsed.name === 'minecraft:structure_void') return undefined;
                    return {
                        pos: block.pos,
                        state: introducedState(parsed, context),
                        ...(block.extraState === undefined ? {} : { extraState: block.extraState })
                    };
                }
            };
        case 'minecraft:blackstone_replace':
            return createBlackstoneReplaceProcessor();
        case 'minecraft:block_age':
            return createBlockAgeProcessor(numberAt(definition, 'mossiness', 0));
        case 'minecraft:capped':
            return createCappedProcessor(definition);
        default:
            throw new StructuresErrors.ProcessorUnknownProcessorType({ type: String(type) });
    }
};

/**
 * Parses the `minecraft:block[prop=value,...]` form a jigsaw block entity
 * stores in `final_state`, returning the Bedrock state it maps to.
 */
export const parseBlockStateString = (source: string): BedrockBlockState | undefined => {
    const match = /^([^[\]]+?)(?:\[(.*)\])?$/.exec(source.trim());
    const identifier = match?.[1];
    if (identifier === undefined) return undefined;

    const properties: Record<string, string> = {};
    for (const pair of (match?.[2] ?? '').split(',')) {
        const [key, value] = pair.split('=');
        if (key !== undefined && value !== undefined) properties[key.trim()] = value.trim();
    }

    const qualified = identifier.includes(':') ? identifier : `minecraft:${identifier}`;
    const result = javaBlockStateToBedrock(qualified, properties);
    return result.kind === 'unknown' ? undefined : result.bedrock;
};

/**
 * Builds a chain from a Java `worldgen/processor_list` file or from its
 * `processors` array.
 */
export const createProcessorList = (definition: unknown): StructureProcessor[] => {
    const processors = Array.isArray(definition)
        ? definition
        : isRecord(definition) && Array.isArray(definition.processors)
          ? definition.processors
          : undefined;
    if (processors === undefined) throw new StructuresErrors.ProcessorListNoProcessors();
    return processors.map(createProcessor);
};

/**
 * Runs a processor chain over a template, in Java's order: every processor
 * sees every block in turn, then the chain's `finalize` passes run.
 *
 * The result keeps the template's shape, with dropped blocks removed and the
 * palette rebuilt from the blocks that survived.
 */
export const applyProcessors = (
    template: BedrockStructureTemplate,
    processors: readonly StructureProcessor[],
    context: ProcessorContext
): BedrockStructureTemplate => {
    const blocksIn: ProcessorBlock[] = template.blocks
        .filter((block) => block.state !== NO_BLOCK)
        .map((block) => {
            const extraState = block.extraState === NO_BLOCK ? undefined : template.palette[block.extraState];
            return {
                pos: block.pos,
                state: template.palette[block.state] ?? { name: 'minecraft:air', states: {} },
                ...(extraState === undefined ? {} : { extraState }),
                ...(block.nbt === undefined ? {} : { nbt: block.nbt })
            };
        });

    // Java's `processBlockInfos`: each block runs the whole chain and is dropped at the first
    // processor that drops it, and only then does each processor's finalizing pass run, over the
    // blocks that survived.
    let current: ProcessorBlock[] = [];
    for (const block of blocksIn) {
        let processed: ProcessorBlock | undefined = block;
        for (const processor of processors) {
            processed = processor.process(processed, context);
            if (processed === undefined) break;
        }
        if (processed !== undefined) current.push(processed);
    }
    for (const processor of processors) {
        if (processor.finalize === undefined) continue;
        current = processor.finalize(current, context).filter((block) => block !== undefined);
    }

    const palette: BedrockBlockState[] = [];
    const indices = new Map<string, number>();
    const indexOf = (state: BedrockBlockState): number => {
        const key = `${state.name}|${Object.keys(state.states)
            .sort()
            .map((name) => `${name}=${state.states[name]}`)
            .join(',')}`;
        const existing = indices.get(key);
        if (existing !== undefined) return existing;
        indices.set(key, palette.length);
        palette.push(state);
        return palette.length - 1;
    };

    const blocks = current
        .filter((block): block is ProcessorBlock => block !== undefined)
        .map((block) => ({
            pos: block.pos,
            state: indexOf(block.state),
            extraState: block.extraState === undefined ? NO_BLOCK : indexOf(block.extraState),
            ...(block.nbt === undefined ? {} : { nbt: block.nbt })
        }));

    return { ...template, palette, blocks };
};
