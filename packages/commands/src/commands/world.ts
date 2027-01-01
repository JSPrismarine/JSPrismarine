/**
 * The world-side commands: `/setblock`, `/fill`, `/clone`, `/fillbiome`, `/time`,
 * `/weather`, `/gamerule`, `/difficulty`, `/setworldspawn`, `/spawnpoint`,
 * `/locate`, `/place`, `/particle`, `/playsound`, `/stopsound` and
 * `/spreadplayers`.
 *
 * `/gamerule` reads its rule names from {@link JAVA_GAME_RULES}, so a rule's
 * 1.21.11 id, its pre-1.21.11 camelCase name and Bedrock's lowercase name all
 * parse, and the Bedrock-only rules from Bedrock's own enums.
 */
import type { ArgumentCommandNode, ArgumentType } from '@jsprismarine/brigadier';
import { javaIdentifiersTable } from '@jsprismarine/mapping/tables';
import { CommandPermissionLevel } from '@jsprismarine/minecraft';

import {
    blockPositionArgument,
    blockStatesArgument,
    entityArgument,
    enumArgument,
    floatArgument,
    integerArgument,
    positionArgument,
    resourceArgument,
    stringArgument,
    timeArgument,
    timeMarkerArgument
} from '../argumentTypes';
import type { GameRule } from '../gamerules';
import { JAVA_GAME_RULES, bedrockGameRuleNames, bedrockOnlyGameRuleNames } from '../gamerules';
import type { BlockRef, CommandSource, EngineVersion } from '../host';
import { suggestFromData } from '../suggestions';
import type { CommandRegistry, ContentRegistryIds } from '../tree';
import type { Context } from './support';
import {
    answer,
    arg,
    command,
    dimensionArgument,
    fail,
    lit,
    report,
    resolvePosition,
    select,
    source,
    toBedrockDimensionName,
    unexpectedArgument,
    value
} from './support';

const CHEATS = {
    permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
    requiresCheats: true
} as const;

/** The names `/time set` accepts, in the order of Bedrock's `TimeSpec` enum. */
const TIME_SPECS = ['day', 'sunrise', 'noon', 'sunset', 'night', 'midnight'] as const;

type TimeSpec = (typeof TIME_SPECS)[number];

/**
 * The time of day each name stands for, in ticks. Java accepts `day`, `noon`,
 * `night` and `midnight`; Bedrock adds `sunrise` and `sunset`.
 */
const TIME_SPEC_TICKS: Record<TimeSpec, number> = {
    day: 1000,
    sunrise: 23_000,
    noon: 6000,
    sunset: 12_000,
    night: 13_000,
    midnight: 18_000
};

/** The first engine version whose `time set` reads a time marker rather than a `TimeSpec` name. */
const TIME_MARKER_ENGINE_VERSION: EngineVersion = [1, 26, 60];

/**
 * Whether a command source parses `time set`'s word as a time marker, which a source with no
 * pack's engine version always does. The scripting record `world-basics` holds BDS's answer for
 * a pack before the cutoff.
 */
const readsTimeMarkers = (engineVersion: EngineVersion | undefined): boolean => {
    if (engineVersion === undefined) return true;
    for (const [index, part] of engineVersion.entries()) {
        const since = TIME_MARKER_ENGINE_VERSION[index] ?? 0;
        if (part !== since) return part > since;
    }
    return true;
};

/**
 * Sets the time and names the source's dimension in the answer, as Bedrock 1.26.60 does since
 * it gave each dimension its own clock. The world keeps one clock, so every dimension moves.
 */
const setTime = (context: Context, ticks: number): number => {
    const current = source(context);
    if (ticks < 0) {
        fail('Cannot set time to before 0 ticks, the number must be at least 0');
    }
    current.host.world.setTime(ticks);
    current.sendFeedback(`Set the time of '${toBedrockDimensionName(current.dimension)}' to ${ticks}`);
    // A count of zero reads as a failure, and setting the time to zero succeeds.
    return Math.max(ticks, 1);
};

/** What `/locate` looks for, which is also the literal and the argument name of each form. */
type LocateKind = 'structure' | 'biome' | 'poi';

/** Mojang's published registry for each kind, the part of the suggestions the host does not add. */
const LOCATE_REGISTRIES = {
    structure: 'worldgen/structure',
    biome: 'worldgen/biome',
    poi: 'point_of_interest_type'
} as const satisfies Record<LocateKind, string>;

/** Java's `commands.locate.<kind>.not_found` lines. A structure is "nearby"; the other two are "within a reasonable distance". */
const LOCATE_NOT_FOUND = {
    structure: (name: string) => `Could not find a structure of type "${name}" nearby`,
    biome: (name: string) => `Could not find a biome of type "${name}" within a reasonable distance`,
    poi: (name: string) => `Could not find a point of interest of type "${name}" within a reasonable distance`
} as const satisfies Record<LocateKind, (name: string) => string>;

/**
 * Mojang's list for the kind plus whatever the host's generator knows, tags included.
 *
 * Mojang publishes no biome enum, so a biome's suggestions are the host's alone.
 */
const locateNameSuggestions = (kind: LocateKind) =>
    suggestFromData<CommandSource>((context) => [
        ...(javaIdentifiersTable.registries[LOCATE_REGISTRIES[kind]] ?? []),
        ...source(context).host.world.locateNames(kind, source(context).dimension)
    ]);

/**
 * Runs one `/locate` form and reports the answer the way Java's `showLocateResult` does.
 *
 * A structure has no height of its own: Java prints its y as `~` and measures the distance flat,
 * which is also what Bedrock does with its `(y?)`. A biome or a point of interest is a cell with
 * a height, printed and measured through all three axes. The distance is the command's result,
 * so `execute store result` captures it.
 */
const locate = (context: Context, kind: LocateKind): number => {
    const current = source(context);
    const name = value<string>(context, kind);
    const found = current.host.world.locate(kind, name, current.position, current.dimension);
    if (found === undefined) return report(current, 0, LOCATE_NOT_FOUND[kind](name));

    // Java measures from `BlockPos.containing(source.getPosition())`, the block the source is in.
    const dx = found.x - Math.floor(current.position.x);
    const dy = found.y - Math.floor(current.position.y);
    const dz = found.z - Math.floor(current.position.z);
    const flat = kind === 'structure';
    const distance = Math.floor(flat ? Math.hypot(dx, dz) : Math.hypot(dx, dy, dz));

    const y = flat ? '~' : found.y;
    const tp = `/tp @s ${found.x} ${flat ? Math.floor(current.position.y) : found.y} ${found.z}`;
    current.sendRichFeedback({
        text: `The nearest ${name} is at `,
        extra: [
            {
                text: `[${found.x}, ${y}, ${found.z}]`,
                color: 'green',
                click_event: { action: 'suggest_command', command: tp },
                hover_event: { action: 'show_text', value: { text: `Click to suggest: ${tp}` } }
            },
            { text: ` (${distance} blocks away)` }
        ]
    });
    return distance;
};

/** One `/locate <kind> <name>` branch, named the way Java's and Bedrock's trees name it. */
const locateForm = (kind: LocateKind) =>
    lit(kind).then(
        arg(kind, stringArgument())
            .suggests(locateNameSuggestions(kind))
            .executes(command((context) => locate(context, kind)))
    );

/**
 * One parsed state value. A bare literal keeps the type Bedrock's grammar
 * gives it - `=7` is an integer and `=true` a boolean - because the block
 * catalog hashes a state with its types, so a `"7"` where an `int` property
 * stands never names a block and a `/setblock` with it placed nothing.
 */
const blockStateValueOf = (literal: string, quoted: boolean): string | number | boolean => {
    if (quoted) return literal;
    if (literal === 'true') return true;
    if (literal === 'false') return false;
    return /^-?\d+$/.test(literal) ? Number(literal) : literal;
};

/** Reads Bedrock's `["facing"="north","age"=7]` block state list into a typed record. */
export const parseBlockStates = (text: string): Record<string, string | number | boolean> => {
    const states: Record<string, string | number | boolean> = {};
    let offset = 0;

    while (offset < text.length) {
        const keyStart = text[offset] === '"' ? offset + 1 : offset;
        let keyEnd = keyStart;
        while (isBlockStateKeyCharacter(text[keyEnd])) keyEnd++;

        if (keyEnd === keyStart) {
            offset++;
            continue;
        }

        let separator = text[keyEnd] === '"' ? keyEnd + 1 : keyEnd;
        while (isWhitespace(text[separator])) separator++;

        if (text[separator] !== '=') {
            offset = keyEnd;
            continue;
        }

        let stateStart = separator + 1;
        while (isWhitespace(text[stateStart])) stateStart++;
        const quoted = text[stateStart] === '"';
        if (quoted) stateStart++;

        let stateEnd = stateStart;
        while (isBlockStateValueCharacter(text[stateEnd])) stateEnd++;

        if (stateEnd === stateStart) {
            offset = stateStart;
            continue;
        }

        states[text.slice(keyStart, keyEnd)] = blockStateValueOf(text.slice(stateStart, stateEnd), quoted);
        offset = stateEnd + Number(text[stateEnd] === '"');
    }

    return states;
};

const isWordCharacter = (character: string | undefined): boolean => {
    if (character === undefined) return false;
    const code = character.charCodeAt(0);
    return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || character === '_';
};

const isBlockStateKeyCharacter = (character: string | undefined): boolean =>
    isWordCharacter(character) || character === ':';

const isBlockStateValueCharacter = (character: string | undefined): boolean =>
    isBlockStateKeyCharacter(character) || character === '.' || character === '-';

const isWhitespace = (character: string | undefined): boolean => character !== undefined && /\s/.test(character);

const blockAt = (context: Context, nameKey: string, statesKey?: string): BlockRef => ({
    identifier: value<string>(context, nameKey),
    states: statesKey === undefined ? {} : parseBlockStates(value<string>(context, statesKey))
});

/** `/fill`'s handling of what already stands in the region, other than `replace`. */
const fillModeArgument = () => enumArgument('FillMode', ['destroy', 'hollow', 'keep', 'outline'] as const);

/** How `/clone` treats the source region: `force` allows overlap, `move` empties the source. */
const cloneModeArgument = () => enumArgument('CloneMode', ['force', 'move', 'normal'] as const);

/**
 * `/clone … filtered <cloneMode> <tileName> [blockStates]`, Bedrock's `MaskModeFiltered` overload.
 *
 * It copies only the blocks matching a filter and so needs one: a bare `filtered`, or one with a
 * mode and no block, is a syntax error instead of a clone that matches nothing. Java's
 * `filtered <filter> [mode]` is added from its command data, whose executor calls {@link clone}.
 *
 * `filtered` is a literal, as Java's tree has it, so this branch and Java's merge into one node.
 */
const cloneFilteredBranch = (content: ContentRegistryIds) =>
    lit('filtered').then(
        arg('cloneMode', cloneModeArgument()).then(
            arg('tileName', resourceArgument('minecraft:block', content.blocks))
                .executes(
                    command((context) =>
                        clone(context, 'filtered', value(context, 'cloneMode'), blockAt(context, 'tileName'))
                    )
                )
                .then(
                    arg('blockStates', blockStatesArgument()).executes(
                        command((context) =>
                            clone(
                                context,
                                'filtered',
                                value(context, 'cloneMode'),
                                blockAt(context, 'tileName', 'blockStates')
                            )
                        )
                    )
                )
        )
    );

/**
 * `/fill … replace [replaceTileName] [replaceBlockStates]`, Bedrock's `Replace` overloads: `replace`
 * on its own replaces every block, and a block after it replaces only the blocks that match it.
 *
 * `replace` is an enum of its own beside {@link fillModeArgument}, as in Bedrock's table, because
 * only it takes a filter. A filter under the shared mode node would also have parsed after `keep`.
 *
 * @param statesKey - The argument holding the block's states, when this overload has one.
 */
const fillReplaceBranch = (content: ContentRegistryIds, statesKey: string | undefined) =>
    arg('replace', enumArgument('Replace', ['replace'] as const))
        .executes(command((context) => fill(context, statesKey, 'replace')))
        .then(
            arg('replaceTileName', resourceArgument('minecraft:block', content.blocks))
                .executes(command((context) => fill(context, statesKey, 'replace', 'replaceTileName')))
                .then(
                    arg('replaceBlockStates', blockStatesArgument()).executes(
                        command((context) =>
                            fill(context, statesKey, 'replace', 'replaceTileName', 'replaceBlockStates')
                        )
                    )
                )
        );

/**
 * The rule names Bedrock's `/gamerule` takes `true` or `false` for, in lowercase.
 *
 * Java's type is not always Bedrock's: 1.21.11 folded the boolean `doFireTick` into the integer
 * `minecraft:fire_spread_radius_around_player`, and Bedrock's `BoolGameRule` enum still lists
 * `dofiretick`. A spelling found here takes a boolean whatever the Java rule holds.
 */
const BEDROCK_BOOLEAN_RULES: ReadonlySet<string> = new Set(bedrockGameRuleNames().boolean);

/**
 * One `/gamerule` branch: the bare name reads the rule, and a value after it writes it.
 *
 * @param spelling - The literal the player types, one of the rule's names.
 * @param rule - The rule it reads and writes, reported by its name: a Java rule's 1.21.11 id, or a
 *   Bedrock-only rule's Bedrock name.
 */
const gameRuleNode = (spelling: string, rule: Pick<GameRule, 'name' | 'type' | 'min'>) => {
    const takesBoolean = rule.type === 'boolean' || BEDROCK_BOOLEAN_RULES.has(spelling.toLowerCase());
    const valueType: ArgumentType<string | number> = takesBoolean
        ? enumArgument('BoolGameRuleValue', ['true', 'false'] as const)
        : integerArgument(rule.min === undefined ? {} : { min: rule.min });
    return lit(spelling)
        .executes(
            command((context) => {
                const current = source(context);
                const found = current.host.world.getGameRule(rule.name);
                current.sendFeedback(`${rule.name} = ${String(found)}`);
                return typeof found === 'number' ? found : found === true ? 1 : 0;
            })
        )
        .then(
            arg('value', valueType).executes(
                command((context) => {
                    const current = source(context);
                    const raw = value<string | number>(context, 'value');
                    const set = current.host.world.setGameRule(rule.name, takesBoolean ? raw === 'true' : raw);
                    // BDS's `commands.gamerule.norule`, for a rule this server does not keep.
                    if (!set) fail(`No game rule called '${rule.name}' is available`);
                    return report(current, 1, `${rule.name} = ${String(raw)}`);
                })
            )
        );
};

/**
 * The catch-all read and write branch for a custom addon gamerule, such as `inventorylock:locked`,
 * whose name is not enumerated by Java's registry or Bedrock's enums.
 *
 * A custom rule's value is read and written through the host. When written, the value reported
 * back is read from the store again, so an integer store's clamping (its registered bounds) is
 * reflected rather than the requested value. A boolean write accepts only `true` or `false`, so a
 * mistyped token leaves the rule unchanged instead of coercing it.
 */
export const customGameruleArgument = (): ArgumentCommandNode<CommandSource, string> =>
    arg('name', stringArgument())
        .executes(
            command((context) => {
                const current = source(context);
                const name = value<string>(context, 'name');
                const found = current.host.world.getGameRule(name);
                if (found === undefined) fail(`No game rule called '${name}' is available`);
                current.sendFeedback(`${name} = ${String(found)}`);
                return typeof found === 'number' ? found : found === true ? 1 : 0;
            })
        )
        .then(
            arg('value', stringArgument()).executes(
                command((context) => {
                    const current = source(context);
                    const name = value<string>(context, 'name');
                    const raw = value<string>(context, 'value');
                    const found = current.host.world.getGameRule(name);
                    if (found === undefined) fail(`No game rule called '${name}' is available`);
                    const takesBoolean = typeof found === 'boolean';
                    let parsed: boolean | number;
                    if (takesBoolean) {
                        if (raw !== 'true' && raw !== 'false') {
                            fail(`'${raw}' is not a boolean value`);
                        }
                        parsed = raw === 'true';
                    } else {
                        parsed = Number(raw);
                        if (typeof parsed !== 'number' || !Number.isInteger(parsed)) {
                            fail(`'${raw}' is not a whole number`);
                        }
                    }
                    const set = current.host.world.setGameRule(name, parsed);
                    if (!set) fail(`No game rule called '${name}' is available`);
                    // Report the value the store actually holds, which may clamp an integer to its
                    // registered bounds.
                    const stored = current.host.world.getGameRule(name);
                    return report(current, 1, `${name} = ${String(stored ?? raw)}`);
                })
            )
        )
        .build();

/** Registers the 15 world commands. */
export const registerWorldCommands = (registry: CommandRegistry<CommandSource>): void => {
    const content = registry.getContent();

    registry.register(
        lit('setblock').then(
            arg('position', blockPositionArgument()).then(
                arg('block', resourceArgument('minecraft:block', content.blocks))
                    .executes(command((context) => setBlock(context, undefined, 'replace')))
                    .then(
                        arg('blockStates', blockStatesArgument())
                            .executes(command((context) => setBlock(context, 'blockStates', 'replace')))
                            .then(
                                arg(
                                    'mode',
                                    enumArgument('OldBlockMode', ['destroy', 'keep', 'replace'] as const)
                                ).executes(
                                    command((context) => setBlock(context, 'blockStates', value(context, 'mode')))
                                )
                            )
                    )
                    .then(
                        arg('mode', enumArgument('OldBlockMode', ['destroy', 'keep', 'replace'] as const)).executes(
                            command((context) => setBlock(context, undefined, value(context, 'mode')))
                        )
                    )
            )
        ),
        { description: 'Places one block.', ...CHEATS }
    );

    registry.register(
        lit('fill').then(
            arg('from', blockPositionArgument()).then(
                arg('to', blockPositionArgument()).then(
                    arg('block', resourceArgument('minecraft:block', content.blocks))
                        .executes(command((context) => fill(context, undefined, 'replace')))
                        .then(
                            arg('blockStates', blockStatesArgument())
                                .executes(command((context) => fill(context, 'blockStates', 'replace')))
                                .then(
                                    arg('mode', fillModeArgument()).executes(
                                        command((context) => fill(context, 'blockStates', value(context, 'mode')))
                                    )
                                )
                                .then(fillReplaceBranch(content, 'blockStates'))
                        )
                        .then(
                            arg('mode', fillModeArgument()).executes(
                                command((context) => fill(context, undefined, value(context, 'mode')))
                            )
                        )
                        .then(fillReplaceBranch(content, undefined))
                )
            )
        ),
        { description: 'Fills a region with a block.', ...CHEATS }
    );

    registry.register(
        lit('clone').then(
            arg('begin', blockPositionArgument()).then(
                arg('end', blockPositionArgument()).then(
                    arg('destination', blockPositionArgument())
                        .executes(command((context) => clone(context, 'replace', 'normal')))
                        .then(
                            arg('maskMode', enumArgument('CloneMaskMode', ['masked', 'replace'] as const))
                                .executes(command((context) => clone(context, value(context, 'maskMode'), 'normal')))
                                .then(
                                    arg('cloneMode', cloneModeArgument()).executes(
                                        command((context) =>
                                            clone(context, value(context, 'maskMode'), value(context, 'cloneMode'))
                                        )
                                    )
                                )
                        )
                        .then(cloneFilteredBranch(content))
                )
            )
        ),
        { description: 'Copies a region of blocks.', ...CHEATS }
    );

    // Java's alone, so only Java's tree has it. Java's report gives the biome and the filter its
    // resource parsers when the tree merges.
    registry.register(
        lit('fillbiome').then(
            arg('from', blockPositionArgument()).then(
                arg('to', blockPositionArgument()).then(
                    arg('biome', resourceArgument('minecraft:worldgen/biome'))
                        .executes(command((context) => fillBiome(context, undefined)))
                        .then(
                            lit('replace').then(
                                arg('filter', stringArgument()).executes(
                                    command((context) => fillBiome(context, value(context, 'filter')))
                                )
                            )
                        )
                )
            )
        ),
        { description: 'Sets the biome of a region.', ...CHEATS }
    );

    registry.register(
        lit('time')
            .then(
                lit('query').then(
                    arg('unit', enumArgument('TimeQuery', ['daytime', 'gametime', 'day'] as const)).executes(
                        command((context) => {
                            const current = source(context);
                            const ticks = current.host.world.getTime();
                            const unit = value<string>(context, 'unit');
                            const measured =
                                unit === 'day'
                                    ? Math.floor(ticks / 24_000)
                                    : unit === 'daytime'
                                      ? ticks % 24_000
                                      : current.host.world.getGameTime();
                            current.sendFeedback(`The time is ${measured}`);
                            return measured;
                        })
                    )
                )
            )
            .then(
                lit('set')
                    .then(
                        // Bedrock's `time set` takes a plain integer and refuses a fraction or a
                        // unit, so this is not Java's `time` argument. A negative one parses and
                        // is refused by `setTime`, with Bedrock's answer rather than a syntax error.
                        arg('amount', integerArgument()).executes(
                            command((context) => setTime(context, value<number>(context, 'amount')))
                        )
                    )
                    .then(
                        // Named after Java's `timemarker` argument, so the Java 26.3 route
                        // that merges over this one binds here and not to `amount`. Any word
                        // parses, `minecraft:noon` included, and is looked up as a marker of the
                        // source's dimension; one the dimension lacks is refused by name. A word
                        // that starts like a number, such as `1.5`, is neither a tick count nor a
                        // marker name, and is refused as a syntax error. A pack older than
                        // 1.26.60 parses `time set` in the grammar before time markers, which
                        // takes only a bare `TimeSpec` name, so any other word is a syntax error.
                        arg('timemarker', timeMarkerArgument()).executes(
                            command((context) => {
                                const word = value<string>(context, 'timemarker');
                                const markers = readsTimeMarkers(source(context).engineVersion);
                                const marker = markers ? word.replace(/^minecraft:/, '') : word;
                                const spec = TIME_SPECS.find((name) => name === marker);
                                if (spec !== undefined) return setTime(context, TIME_SPEC_TICKS[spec]);
                                if (!markers || /^[-+.\d]/.test(word)) return unexpectedArgument(context, 'timemarker');
                                return fail(
                                    `Cannot find time marker '${word}' on '${toBedrockDimensionName(source(context).dimension)}'`
                                );
                            })
                        )
                    )
            )
            .then(
                lit('add').then(
                    arg('amount', timeArgument()).executes(
                        command((context) => {
                            const current = source(context);
                            const ticks = current.host.world.addTime(value(context, 'amount'));
                            return answer(current, ticks, `The time is now ${ticks}`);
                        })
                    )
                )
            ),
        { description: 'Changes or queries the world time.', ...CHEATS }
    );

    registry.register(
        lit('weather').then(
            arg('weather', enumArgument('Weather', ['clear', 'rain', 'thunder'] as const))
                .executes(command((context) => setWeather(context, undefined)))
                .then(
                    arg('duration', timeArgument({ min: 0 })).executes(
                        command((context) => setWeather(context, value<number>(context, 'duration')))
                    )
                )
        ),
        { description: 'Changes the weather.', ...CHEATS }
    );

    // Each rule answers to its 1.21.11 id, the camelCase name it had before, and Bedrock's
    // lowercase name: an older datapack or script, a Java operator's habit and a Bedrock player
    // all spell `spawn_mobs` differently.
    const gamerule = lit('gamerule');
    for (const rule of JAVA_GAME_RULES) {
        const spellings = new Set([
            rule.name.slice('minecraft:'.length),
            ...rule.legacyNames,
            ...(rule.bedrockName === undefined ? [] : [rule.bedrockName])
        ]);
        for (const spelling of spellings) gamerule.then(gameRuleNode(spelling, rule));
    }
    // A Bedrock-only rule, such as `showtags`, has its Bedrock name alone, which the world stores
    // it by. Behavior pack functions set these at load.
    for (const name of bedrockOnlyGameRuleNames()) {
        gamerule.then(gameRuleNode(name, { name, type: BEDROCK_BOOLEAN_RULES.has(name) ? 'boolean' : 'integer' }));
    }
    // A custom gamerule an addon registered, such as `inventorylock:locked`, has no literal
    // branch: its name is not in Java's registry or Bedrock's enums. Take any word as the rule's
    // name and read or write it through the host. Literals are tried before arguments, so known
    // rules keep their dedicated branches and only an unmatched name reaches this one.
    gamerule.then(customGameruleArgument());
    registry.register(gamerule, { description: 'Reads and writes gamerules.', ...CHEATS });

    registry.register(
        lit('difficulty')
            .executes(
                command((context) => {
                    const current = source(context);
                    current.sendFeedback(`The difficulty is ${current.host.world.getDifficulty()}`);
                    return 1;
                })
            )
            .then(
                arg('difficulty', enumArgument('Difficulty', ['peaceful', 'easy', 'normal', 'hard'] as const)).executes(
                    command((context) => {
                        const current = source(context);
                        const set = current.host.world.setDifficulty(value(context, 'difficulty'));
                        return report(current, set ? 1 : 0, 'Set the difficulty');
                    })
                )
            ),
        { description: 'Changes the difficulty.', ...CHEATS }
    );

    registry.register(
        lit('setworldspawn')
            .executes(command((context) => setWorldSpawn(context, false)))
            .then(
                arg('position', blockPositionArgument()).executes(command((context) => setWorldSpawn(context, true)))
            ),
        { description: 'Moves the world spawn.', ...CHEATS }
    );

    registry.register(
        lit('spawnpoint').then(
            arg('targets', entityArgument()).then(
                arg('position', blockPositionArgument()).executes(
                    command((context) => {
                        const current = source(context);
                        const position = resolvePosition(value(context, 'position'), current);
                        const set = select(current, value(context, 'targets')).filter((entity) =>
                            current.host.world.setSpawnPoint(entity, current.dimension, position, 0)
                        ).length;
                        return report(current, set, `Set the spawn point of ${set} players`);
                    })
                )
            )
        ),
        { description: 'Moves a player spawn point.', ...CHEATS }
    );

    registry.register(lit('locate').then(locateForm('structure')).then(locateForm('biome')).then(locateForm('poi')), {
        description: 'Finds the nearest structure, biome or point of interest.',
        ...CHEATS
    });

    registry.register(
        lit('place').then(
            arg('kind', enumArgument('PlaceKind', ['feature', 'jigsaw', 'structure', 'template'] as const)).then(
                arg('name', stringArgument())
                    .executes(command((context) => place(context, false)))
                    .then(arg('position', blockPositionArgument()).executes(command((context) => place(context, true))))
            )
        ),
        { description: 'Places a feature, jigsaw, structure or template.', ...CHEATS }
    );

    registry.register(
        lit('particle').then(
            arg('name', resourceArgument('minecraft:particle_type'))
                .executes(command((context) => particle(context, false)))
                .then(arg('position', positionArgument()).executes(command((context) => particle(context, true))))
        ),
        { description: 'Spawns particles.', ...CHEATS }
    );

    registry.register(
        lit('playsound').then(
            arg('sound', stringArgument()).then(
                arg('targets', entityArgument())
                    .executes(command((context) => playSound(context, 1, 1)))
                    .then(
                        arg('position', positionArgument())
                            .executes(command((context) => playSound(context, 1, 1)))
                            .then(
                                arg('volume', floatArgument({ min: 0 }))
                                    .executes(command((context) => playSound(context, value(context, 'volume'), 1)))
                                    .then(
                                        arg('pitch', floatArgument({ min: 0 })).executes(
                                            command((context) =>
                                                playSound(context, value(context, 'volume'), value(context, 'pitch'))
                                            )
                                        )
                                    )
                            )
                    )
            )
        ),
        { description: 'Plays a sound.', ...CHEATS }
    );

    registry.register(
        lit('stopsound').then(
            arg('targets', entityArgument())
                .executes(command((context) => stopSound(context, undefined)))
                .then(
                    arg('sound', stringArgument()).executes(
                        command((context) => stopSound(context, value<string>(context, 'sound')))
                    )
                )
        ),
        { description: 'Stops a sound.', ...CHEATS }
    );

    registry.register(
        lit('spreadplayers').then(
            arg('x', floatArgument()).then(
                arg('z', floatArgument()).then(
                    arg('spreadDistance', floatArgument({ min: 0 })).then(
                        arg('maxRange', floatArgument({ min: 1 })).then(
                            arg('respectTeams', enumArgument('Boolean', ['true', 'false'] as const)).then(
                                arg('targets', entityArgument()).executes(
                                    command((context) => {
                                        const current = source(context);
                                        const moved = current.host.world.spreadPlayers(
                                            current.dimension,
                                            { x: value(context, 'x'), z: value(context, 'z') },
                                            value(context, 'spreadDistance'),
                                            value(context, 'maxRange'),
                                            value<string>(context, 'respectTeams') === 'true',
                                            select(current, value(context, 'targets'))
                                        );
                                        return report(current, moved, `Spread ${moved} players`);
                                    })
                                )
                            )
                        )
                    )
                )
            )
        ),
        { description: 'Spreads players around a point.', ...CHEATS }
    );

    // `/execute in` names the dimensions; the enum is shared so a server with
    // extra dimensions only has to extend it in one place.
    void dimensionArgument;
};

const setBlock = (context: Context, statesKey: string | undefined, mode: string): number => {
    const current = source(context);
    const placed = current.host.world.setBlock(
        current.dimension,
        resolvePosition(value(context, 'position'), current),
        blockAt(context, 'block', statesKey),
        mode === 'destroy' ? 'destroy' : mode === 'keep' ? 'keep' : 'replace'
    );
    // Java's `commands.setblock.failed` and BDS's `commands.setblock.noChange`, for a block that
    // is already there or that `keep` leaves alone.
    if (!placed) fail(current.dialect === 'bedrock' ? "The block couldn't be placed" : 'Could not set the block');
    return report(current, 1, 'Placed the block');
};

/**
 * @param filterKey - The argument naming the block `replace` replaces, when the command gave one.
 * @param filterStatesKey - The argument holding the filter's states, when it has any.
 */
const fill = (
    context: Context,
    statesKey: string | undefined,
    mode: string,
    filterKey?: string,
    filterStatesKey?: string
): number => {
    const current = source(context);
    const filled = current.host.world.fill(
        current.dimension,
        resolvePosition(value(context, 'from'), current),
        resolvePosition(value(context, 'to'), current),
        blockAt(context, 'block', statesKey),
        mode === 'destroy'
            ? 'destroy'
            : mode === 'hollow'
              ? 'hollow'
              : mode === 'keep'
                ? 'keep'
                : mode === 'outline'
                  ? 'outline'
                  : 'replace',
        filterKey === undefined ? undefined : blockAt(context, filterKey, filterStatesKey)
    );
    return report(current, filled, `Filled ${filled} blocks`);
};

/**
 * Sets the biome of a region, and reports Java's `commands.fillbiome.success.count` with the
 * region's corners, lowest first.
 * @param filter - With `replace`, the biome or `#tag` to replace.
 * @javaSee FillBiomeCommand.fill(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Holder;Ljava/util/function/Predicate;Ljava/util/function/Consumer;)Lcom/mojang/datafixers/util/Either;
 */
const fillBiome = (context: Context, filter: string | undefined): number => {
    const current = source(context);
    const from = resolvePosition(value(context, 'from'), current);
    const to = resolvePosition(value(context, 'to'), current);
    const changed = current.host.world.fillBiome(current.dimension, from, to, value(context, 'biome'), filter);
    const corner = (pick: (a: number, b: number) => number) =>
        [pick(from.x, to.x), pick(from.y, to.y), pick(from.z, to.z)].map(Math.floor).join(', ');
    return answer(
        current,
        changed,
        `${changed} biome entry/entries set between ${corner(Math.min)} and ${corner(Math.max)}`
    );
};

/**
 * Copies a region of blocks.
 *
 * @param filter - The block `filtered` copies, which it requires: the other mask modes ignore it.
 */
export const clone = (context: Context, maskMode: string, cloneMode: string, filter?: BlockRef): number => {
    const current = source(context);
    const copied = current.host.world.clone(
        current.dimension,
        resolvePosition(value(context, 'begin'), current),
        resolvePosition(value(context, 'end'), current),
        resolvePosition(value(context, 'destination'), current),
        maskMode === 'masked' ? 'masked' : maskMode === 'filtered' ? 'filtered' : 'replace',
        cloneMode === 'force' ? 'force' : cloneMode === 'move' ? 'move' : 'normal',
        filter
    );
    return report(current, copied, `Cloned ${copied} blocks`);
};

const setWeather = (context: Context, duration: number | undefined): number => {
    const current = source(context);
    const weather = value<'clear' | 'rain' | 'thunder'>(context, 'weather');
    current.host.world.setWeather(weather, duration);
    return report(current, 1, `Set the weather to ${weather}`);
};

const setWorldSpawn = (context: Context, hasPosition: boolean): number => {
    const current = source(context);
    const position = hasPosition ? resolvePosition(value(context, 'position'), current) : current.position;
    const set = current.host.world.setWorldSpawn(current.dimension, position, 0);
    return report(current, set ? 1 : 0, 'Moved the world spawn');
};

const place = (context: Context, hasPosition: boolean): number => {
    const current = source(context);
    const position = hasPosition ? resolvePosition(value(context, 'position'), current) : current.position;
    const placed = current.host.world.place(
        value(context, 'kind'),
        value(context, 'name'),
        position,
        current.dimension
    );
    return report(current, placed ? 1 : 0, 'Placed it');
};

const particle = (context: Context, hasPosition: boolean): number => {
    const current = source(context);
    const position = hasPosition ? resolvePosition(value(context, 'position'), current) : current.position;
    const shown = current.host.world.particle(value(context, 'name'), position, current.dimension);
    return report(current, shown ? 1 : 0, 'Spawned the particle');
};

const playSound = (context: Context, volume: number, pitch: number): number => {
    const current = source(context);
    const listeners = select(current, value(context, 'targets'));
    const position = context.getNodes().some((node) => node.getNode().getName() === 'position')
        ? resolvePosition(value(context, 'position'), current)
        : current.position;
    const heard = current.host.world.playSound(value(context, 'sound'), listeners, position, volume, pitch);
    return report(current, heard, `Played the sound to ${heard} players`);
};

const stopSound = (context: Context, sound: string | undefined): number => {
    const current = source(context);
    const stopped = current.host.world.stopSound(select(current, value(context, 'targets')), sound);
    return report(current, stopped, `Stopped the sound for ${stopped} players`);
};
