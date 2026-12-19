import { CommandSyntaxException, FloatArgumentType, StringReader } from '@jsprismarine/brigadier';
import {
    CommandRegistry,
    createCommandSource,
    matchSelector,
    publishedPermissionLevel,
    registerVanillaCommands
} from '@jsprismarine/commands';
import type { BlockRef, CommandSource, EntityRef, Vector3 } from '@jsprismarine/commands/host';
import type { TestCommandHostOverrides } from '@jsprismarine/commands/testing';
import { testCommandHost, testEntity } from '@jsprismarine/commands/testing';
import { CommandPermissionLevel } from '@jsprismarine/minecraft';
import { compareBlockRegions } from '@jsprismarine/prismarine/command/host/world';
import { expect, it } from 'vitest';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { measureScenarios, scenarioGroup } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { describeFamily } from './measure.ts';

/**
 * How a Java command line runs, against what Java's command classes do.
 *
 * Each scenario states the Java rule it checks and the member it comes from, and runs the
 * server's command code on a small world in memory. Row ids are `<scenario>:<case>`.
 */

const STONE: BlockRef = { identifier: 'minecraft:stone', states: {} };
const DIRT: BlockRef = { identifier: 'minecraft:dirt', states: {} };
const AIR: BlockRef = { identifier: 'minecraft:air', states: {} };

/** A world of the blocks given, by `x,y,z`, and stone everywhere else. */
const worldOf =
    (blocks: Readonly<Record<string, BlockRef>>) =>
    (x: number, y: number, z: number): BlockRef =>
        blocks[`${x},${y},${z}`] ?? STONE;

/** One `execute if blocks` case: the two regions and what Java's comparison returns. */
interface RegionCase {
    readonly id: string;
    readonly blocks: Readonly<Record<string, BlockRef>>;
    readonly end: Vector3;
    readonly masked: boolean;
    /** Java's `OptionalInt`: the blocks compared, `mismatch` when one differs, or its error. */
    readonly java: number | 'mismatch' | 'too-big';
}

const BEGIN: Vector3 = { x: 0, y: 0, z: 0 };
const DESTINATION: Vector3 = { x: 100, y: 0, z: 0 };

const REGION_CASES: readonly RegionCase[] = [
    { id: 'identical', blocks: {}, end: { x: 1, y: 0, z: 1 }, masked: false, java: 4 },
    // Three of four blocks match, and Java still fails on the one that does not.
    { id: 'one-differs', blocks: { '101,0,1': DIRT }, end: { x: 1, y: 0, z: 1 }, masked: false, java: 'mismatch' },
    // Masked skips the air of the source, so its other blocks are all that is compared.
    {
        id: 'masked-air',
        blocks: { '0,0,0': AIR, '100,0,0': DIRT },
        end: { x: 1, y: 0, z: 1 },
        masked: true,
        java: 3
    },
    { id: 'unmasked-air', blocks: { '0,0,0': AIR }, end: { x: 1, y: 0, z: 1 }, masked: false, java: 'mismatch' },
    // 32,768 blocks is the most Java compares; one more fails before a block is read.
    { id: 'limit', blocks: {}, end: { x: 31, y: 31, z: 31 }, masked: false, java: 32_768 },
    { id: 'over-limit', blocks: {}, end: { x: 32, y: 31, z: 31 }, masked: false, java: 'too-big' }
];

/** One Java command line and what Java answers it with. */
interface LineCase {
    readonly id: string;
    readonly line: string;
    /** The entities the host has, which every selector is matched against. */
    readonly entities?: readonly EntityRef[];
    /** The dimension the line runs in, the Overworld when absent. */
    readonly dimension?: string;
    /** The results Java returns, `refused` for a line that does not parse, or the error it fails with. */
    readonly java: readonly number[] | 'refused' | { readonly error: string };
    /** The Java member the rule comes from. */
    readonly source: string;
}

/** One Java float argument and the value it reads or the error it reports. */
interface FloatCase {
    readonly id: string;
    readonly input: string;
    readonly minimum?: number;
    readonly maximum?: number;
    readonly java: number | { readonly error: string };
}

const FLOAT_MAX = FloatArgumentType.float().getMaximum();

const FLOAT_CASES: readonly FloatCase[] = [
    { id: 'rounds-to-single-precision', input: '1.23456789', java: 1.2345678806304932 },
    {
        id: 'default-bounds-refuse-overflow',
        input: '1e39',
        java: { error: 'Float must not be more than 3.4028235E38, found Infinity at position 0: <--[HERE]' }
    },
    {
        id: 'rejects-overflow',
        input: '1e39',
        minimum: -FLOAT_MAX,
        maximum: FLOAT_MAX,
        java: { error: 'Float must not be more than 3.4028235E38, found Infinity at position 0: <--[HERE]' }
    },
    {
        id: 'formats-smallest-subnormal-bound',
        input: '0',
        minimum: 1e-45,
        java: { error: 'Float must not be less than 1.4E-45, found 0.0 at position 0: <--[HERE]' }
    },
    {
        id: 'chooses-even-decimal-on-a-tie',
        input: '0',
        minimum: 0.000244140625,
        java: { error: 'Float must not be less than 2.4414062E-4, found 0.0 at position 0: <--[HERE]' }
    }
];

const pig = (id: string, dimension = 'minecraft:overworld'): EntityRef =>
    testEntity({ id, type: 'minecraft:pig', name: id, isPlayer: false, dimension, position: { x: 0, y: 0, z: 0 } });

/** 300 pigs, so `execute as @e as @e` asks for 90,000 contexts. */
const HERD = Array.from({ length: 300 }, (_, index) => pig(`pig${index}`));

const LINE_CASES: readonly LineCase[] = [
    { id: 'if-entity-holds', line: 'execute if entity @e', entities: [pig('a')], java: [1], source: 'ExecuteCommand' },
    {
        id: 'if-entity-fails',
        line: 'execute if entity @e',
        java: { error: 'Test failed' },
        source: 'ExecuteCommand.ERROR_CONDITIONAL_FAILED'
    },
    {
        id: 'unless-entity-fails',
        line: 'execute unless entity @e',
        entities: [pig('a')],
        java: { error: 'Test failed' },
        source: 'ExecuteCommand.ERROR_CONDITIONAL_FAILED'
    },
    {
        id: 'fork-limit',
        line: 'execute as @e as @e run say hi',
        entities: HERD,
        java: { error: 'Maximum number of contexts (65536) reached' },
        source: 'BuildContexts.ERROR_FORK_LIMIT_REACHED'
    },
    {
        id: 'distance-in-another-dimension',
        line: 'execute if entity @e[distance=..5]',
        dimension: 'minecraft:the_nether',
        entities: [pig('a')],
        java: { error: 'Test failed' },
        source: 'EntitySelectorParser.finalizePredicates'
    },
    {
        id: 'unknown-dimension',
        line: 'execute in minecraft:overword run say hi',
        java: { error: "Unknown dimension 'minecraft:overword'" },
        source: 'DimensionArgument.ERROR_INVALID_VALUE'
    },
    {
        id: 'int-exponent',
        line: 'scoreboard players set @s goals 1e3',
        java: 'refused',
        source: 'StringReader.readInt'
    },
    {
        id: 'int-beyond-32-bits',
        line: 'scoreboard players set @s goals 2147483648',
        java: 'refused',
        source: 'StringReader.readInt'
    },
    { id: 'range-bound', line: 'execute if score @s goals matches 1..abc', java: 'refused', source: 'MinMaxBounds' }
];

/** One Java line that names a place, and where Java puts what it moves. */
interface PlaceCase {
    readonly id: string;
    readonly line: string;
    /** Where Java lands: the x, y and z a teleport goes to, or the x and z of a border's center. */
    readonly java: readonly number[];
}

/**
 * Java moves an absolute whole-number x or z of a position or column to the middle of its block,
 * and reads y, a number with a point and a relative coordinate as written. The source stands at
 * the origin, and the border starts centered there.
 */
const PLACE_CASES: readonly PlaceCase[] = [
    { id: 'tp-whole', line: 'tp 10 64 -3', java: [10.5, 64, -2.5] },
    { id: 'tp-point', line: 'tp 10.0 64 -3.0', java: [10, 64, -3] },
    { id: 'tp-relative', line: 'tp ~1 ~ ~-2', java: [1, 0, -2] },
    { id: 'execute-positioned', line: 'execute positioned 3 4 5 run tp ~ ~ ~', java: [3.5, 4, 5.5] },
    { id: 'worldborder-center', line: 'worldborder center 0 0', java: [0.5, 0.5] }
];

/** The Java tree the place cases share, built once: building it is most of what a case costs. */
let placeTree: CommandRegistry<CommandSource> | undefined;

/** Runs a {@link PlaceCase} through the Java tree, and says where it landed or why it failed. */
const placeOf = ({ line }: PlaceCase): readonly number[] | string => {
    placeTree ??= registerVanillaCommands('java');
    const landed: number[][] = [];
    const host = testCommandHost();
    const overrides = {
        entities: {
            teleport: (_entity, position) => {
                landed.push([position.x, position.y, position.z]);
                return true;
            }
        },
        world: {
            worldBorder: (dimension) => ({
                ...host.world.worldBorder(dimension),
                setCenter: (x, z) => {
                    landed.push([x, z]);
                }
            })
        }
    } satisfies TestCommandHostOverrides;
    const origin = { x: 0, y: 0, z: 0 };
    const source = createCommandSource({
        host: testCommandHost(overrides),
        entity: testEntity({ position: origin }),
        permissionLevel: 4,
        position: origin
    });
    try {
        placeTree.getDispatcher().execute(line, source);
    } catch (error) {
        if (!(error instanceof CommandSyntaxException)) throw error;
        return error.getMessage();
    }
    return landed.length === 1 ? (landed[0] ?? []) : `${landed.length} moves`;
};

/** One line a Java command block types, and whether Java's command block, at `gamemasters`, may run it. */
interface CommandBlockCase {
    readonly line: string;
    readonly java: 'runs' | 'refused';
}

/**
 * The lines, with the level Java's commands report gives each: `gamemasters` runs from a command
 * block, and `admins` and `owners` do not.
 */
const COMMAND_BLOCK_CASES: readonly CommandBlockCase[] = [
    { line: 'reload', java: 'runs' },
    { line: 'say hi', java: 'runs' },
    { line: 'kick Steve', java: 'refused' },
    { line: 'op Steve', java: 'refused' },
    { line: 'transfer example.com 25565', java: 'refused' },
    { line: 'stop', java: 'refused' }
];

/**
 * Whether a source at this server's command block level may run a Java line: the Java tree, with
 * each command gated by the level the server gives it, as the server's own gate does for a
 * source nobody typed for.
 */
const commandBlockOutcome = ({ line }: CommandBlockCase): CommandBlockCase['java'] => {
    const registry: CommandRegistry<CommandSource> = new CommandRegistry<CommandSource>({
        permissionLevelOf: (name) => publishedPermissionLevel('java', name),
        canUse: (name, source) =>
            (registry.getMetadata(name)?.permissionLevel ?? CommandPermissionLevel.ANY) <= source.permissionLevel
    });
    registerVanillaCommands('java', registry);
    const source = createCommandSource({
        host: testCommandHost(),
        permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
        position: { x: 0, y: 0, z: 0 }
    });
    const parsed = registry.getDispatcher().parse(line, source);
    return parsed.getReader().canRead() || parsed.getContext().getCommand() === undefined ? 'refused' : 'runs';
};

/** Runs one line through the Java tree and says what came of it, in the shape {@link LineCase.java} has. */
const outcomeOf = ({ line, entities = [], dimension }: LineCase): LineCase['java'] => {
    const overrides = {
        entities: { select: (selector, source) => matchSelector(selector, source, { candidates: entities }) },
        server: { listPlayers: () => [], sendMessage: () => undefined }
    } satisfies TestCommandHostOverrides;
    const source = createCommandSource({
        host: testCommandHost(overrides),
        permissionLevel: 4,
        position: { x: 0, y: 0, z: 0 },
        ...(dimension === undefined ? {} : { dimension })
    });
    try {
        const results: unknown = registerVanillaCommands('java').getDispatcher().execute(line, source);
        return Array.isArray(results) ? results.filter((value) => typeof value === 'number') : [];
    } catch (error) {
        if (!(error instanceof CommandSyntaxException)) throw error;
        // A line that does not parse points into it; a command that failed does not.
        return error.getInput() === null ? { error: error.getMessage() } : 'refused';
    }
};

/** Reads one float argument and returns its value or its parse error. */
const floatOutcomeOf = ({ input, minimum, maximum }: FloatCase): FloatCase['java'] => {
    try {
        return FloatArgumentType.float(minimum, maximum).parse(new StringReader(input));
    } catch (error) {
        if (!(error instanceof CommandSyntaxException)) throw error;
        return { error: error.getMessage() };
    }
};

describeFamily(FAMILIES.commandsJava, [], () => {
    const regions: BehaviorScenario<RegionCase> = {
        name: 'execute-if-blocks',
        java:
            'execute if blocks compares the regions block by block, fails at the first block that differs, ' +
            'and refuses more than 32,768 blocks before reading one.',
        reference: 'ExecuteCommand.checkRegions',
        subjects: () => REGION_CASES,
        idOf: (subject) => subject.id,
        covers: () => undefined,
        run: ({ blocks, end, masked, java }) => {
            let actual: number | 'mismatch' | 'too-big';
            let reads = 0;
            const read = worldOf(blocks);
            try {
                actual =
                    compareBlockRegions(
                        (x, y, z) => {
                            reads += 1;
                            return read(x, y, z);
                        },
                        BEGIN,
                        end,
                        DESTINATION,
                        masked
                    ) ?? 'mismatch';
            } catch (error) {
                if (!(error instanceof CommandSyntaxException)) throw error;
                actual = 'too-big';
            }
            if (actual === 'too-big' && reads > 0) return `read ${reads} blocks before refusing the region`;
            return actual === java ? undefined : `${String(actual)} where Java returns ${String(java)}`;
        }
    };

    const lines: BehaviorScenario<LineCase> = {
        name: 'command-line',
        java:
            'A condition that does not hold, a fork past 65,536 contexts and an unknown dimension fail the command, ' +
            'a selector with a distance stays in its dimension, and an integer is digits within 32 bits.',
        reference: 'ExecuteCommand, BuildContexts, EntitySelectorParser, DimensionArgument and StringReader',
        subjects: () => LINE_CASES,
        idOf: (subject) => subject.id,
        covers: () => undefined,
        run: (subject) => {
            const actual = outcomeOf(subject);
            return JSON.stringify(actual) === JSON.stringify(subject.java)
                ? undefined
                : `${JSON.stringify(actual)} where Java's ${subject.source} gives ${JSON.stringify(subject.java)}`;
        }
    };

    const floatArguments: BehaviorScenario<FloatCase> = {
        name: 'float-arguments',
        java: 'Float arguments round to single precision and refuse values above Float.MAX_VALUE.',
        reference: 'FloatArgumentType.parse',
        subjects: () => FLOAT_CASES,
        idOf: (subject) => subject.id,
        covers: () => undefined,
        run: (subject) => {
            const actual = floatOutcomeOf(subject);
            return JSON.stringify(actual) === JSON.stringify(subject.java)
                ? undefined
                : `${JSON.stringify(actual)} where Java returns ${JSON.stringify(subject.java)}`;
        }
    };

    const commandBlock: BehaviorScenario<CommandBlockCase> = {
        name: 'command-block-level',
        java:
            "A command block runs at `gamemasters`, so it runs the commands Java's report gives that level, " +
            'such as /reload, and none of the ones it keeps for admins and owners, such as /kick, /op and /stop.',
        reference: 'BaseCommandBlock.createCommandSourceStack and the commands report',
        subjects: () => COMMAND_BLOCK_CASES,
        idOf: (subject) => subject.line.split(' ', 1)[0] ?? subject.line,
        covers: () => undefined,
        run: (subject) => {
            const actual = commandBlockOutcome(subject);
            return actual === subject.java ? undefined : `${actual} where Java's command block ${subject.java}`;
        }
    };

    const places: BehaviorScenario<PlaceCase> = {
        name: 'position-centering',
        java:
            'An absolute whole-number x or z of a vec3 or vec2 argument reads as the middle of its block; ' +
            'y, a number with a point and a relative coordinate read as written.',
        reference: 'WorldCoordinate.parseDouble, Vec3Argument.parse and Vec2Argument.parse',
        subjects: () => PLACE_CASES,
        idOf: (subject) => subject.id,
        covers: () => undefined,
        run: (subject) => {
            const actual = placeOf(subject);
            return JSON.stringify(actual) === JSON.stringify(subject.java)
                ? undefined
                : `${JSON.stringify(actual)} where Java lands at ${JSON.stringify(subject.java)}`;
        }
    };

    it('runs Java command lines as Java does, or records the difference', () => {
        const rows = measureScenarios(
            FAMILIES.commandsJava,
            import.meta.filename,
            scenarioGroup([regions]),
            scenarioGroup([lines]),
            scenarioGroup([floatArguments]),
            scenarioGroup([commandBlock]),
            scenarioGroup([places])
        );
        expect(rows.length).toBe(
            REGION_CASES.length +
                LINE_CASES.length +
                FLOAT_CASES.length +
                COMMAND_BLOCK_CASES.length +
                PLACE_CASES.length
        );
    });
});
