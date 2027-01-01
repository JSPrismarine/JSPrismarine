/**
 * Brigadier argument types that also say what they are on the Bedrock wire.
 *
 * The flattener has to turn a Java-shaped tree into Bedrock overloads, and
 * Brigadier's `ArgumentType<T>` is opaque, so an argument type here answers
 * one extra question: which of the 26 Bedrock parameter types, enums or soft
 * enums expresses it. Answering `undefined` is the honest answer for the Java
 * parsers Bedrock has no type for, and the flattener turns that into a string
 * parameter plus a report entry rather than dropping the node.
 */
import type { ArgumentType, CommandContext, StringReader, SuggestionsBuilder } from '@jsprismarine/brigadier';
import { CommandSyntaxException } from '@jsprismarine/brigadier';

import { bedrockCommandEnum } from './bedrockTable';
import type { StatisticEntries } from './criteria';
import { criterionByName } from './criteria';
import type { BedrockParameterShape, BedrockParameterTypeName } from './parameterTypes';
import type { SelectorDialect, SelectorModel } from './selector';
import { parseSelector } from './selector';
import { suggestFromData } from './suggestions';

/** An argument type that can describe itself to a Bedrock client. */
export interface BedrockDescribedType<T> extends ArgumentType<T> {
    /**
     * The wire shape of this argument.
     *
     * @returns The shape, or undefined when none of Bedrock's 26 parameter
     *   types expresses it.
     */
    describeBedrock(): BedrockParameterShape | undefined;
    /** Why Bedrock cannot express it, set exactly when `describeBedrock` answers undefined. */
    readonly bedrockGap?: string;
    /** How many space-separated words the argument reads; unset is one. See {@link argumentWords}. */
    readonly words?: ArgumentWords;
    /**
     * The same argument read in another edition's grammar, set on the arguments the editions read
     * differently: selectors, and positions, which Java centers. A tree declares its arguments
     * without knowing its edition, so the edition's tree builder asks each argument for its own
     * copy.
     */
    readonly inDialect?: (dialect: SelectorDialect) => BedrockDescribedType<T>;
}

/** How many space-separated words an argument reads: a count, or `rest` for the rest of the line. */
export type ArgumentWords = number | 'rest';

/**
 * How many space-separated words an argument of `type` reads, so a console that only sees the
 * typed line can tell which argument a word belongs to: three for a position, `rest` for a
 * message. A type that does not say, such as Brigadier's own numbers, reads one.
 */
export const argumentWords = (type: unknown): ArgumentWords => {
    if (typeof type !== 'object' || type === null || !('words' in type)) return 1;
    const { words } = type;
    return words === 'rest' || (typeof words === 'number' && Number.isInteger(words) && words > 0) ? words : 1;
};

/**
 * Whether an argument type can describe itself to a Bedrock client.
 *
 * An argument type from outside this package cannot, which is the case the
 * flattener reports.
 */
export const describesBedrock = (type: unknown): type is BedrockDescribedType<unknown> =>
    typeof type === 'object' &&
    type !== null &&
    'describeBedrock' in type &&
    typeof type.describeBedrock === 'function';

// The annotation is on the constant, not just the arrow, so TypeScript treats
// a call as unreachable-after and narrows the value that preceded it.
const fail: (reader: StringReader, message: string) => never = (reader, message) => {
    throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherParseException().createWithContext(reader, message);
};

/**
 * A suggestion provider that offers each value whose spelling starts with the typed prefix,
 * case-insensitively and without duplicates. Used by every fixed-value argument, so Java
 * clients complete enums and script commands' `Enum` arguments by asking the server.
 */
export const suggestValues =
    (values: readonly string[]): NonNullable<ArgumentType<unknown>['listSuggestions']> =>
    <S>(context: CommandContext<S>, builder: SuggestionsBuilder) =>
        suggestFromData<S>(values).getSuggestions(context, builder);

const basic = <T>(
    type: BedrockParameterTypeName,
    parse: (reader: StringReader) => T,
    words?: ArgumentWords
): BedrockDescribedType<T> => ({
    parse: (reader) => parse(reader),
    describeBedrock: () => ({ kind: 'basic', type }),
    ...(words === undefined ? {} : { words })
});

// ---------------------------------------------------------------------------
// Value models
// ---------------------------------------------------------------------------

/** How a coordinate is measured. `~` is relative, `^` is local to the facing direction. */
export type CoordinateMode = 'absolute' | 'relative' | 'local';

/** One coordinate of a position argument. */
export interface Coordinate {
    readonly value: number;
    readonly mode: CoordinateMode;
}

/** The three coordinates of a `block_pos`, `vec3` or `rotation` argument. */
export type CoordinateTriple = readonly [Coordinate, Coordinate, Coordinate];

/** An inclusive integer range, as `minecraft:int_range` and `FULLINTEGERRANGE` spell it. */
export interface IntegerRange {
    readonly min?: number;
    readonly max?: number;
}

/** The scoreboard operations `/scoreboard players operation` accepts. */
export const SCOREBOARD_OPERATIONS = ['=', '+=', '-=', '*=', '/=', '%=', '<', '>', '><'] as const;

/** One scoreboard operation. */
export type ScoreboardOperation = (typeof SCOREBOARD_OPERATIONS)[number];

/** The comparisons `execute if score` accepts. */
export const COMPARE_OPERATORS = ['<', '<=', '=', '>=', '>'] as const;

/** One score comparison. */
export type CompareOperator = (typeof COMPARE_OPERATORS)[number];

// ---------------------------------------------------------------------------
// Readers
// ---------------------------------------------------------------------------

/**
 * Reads up to the next space, or a quoted run.
 *
 * The port's `readString` stops at any character outside its unquoted set,
 * which excludes `:`, so it cuts `minecraft:stone` in half. Minecraft's own
 * arguments are whitespace-delimited, so that is the rule here.
 */
const readToken = (reader: StringReader): string => {
    if (reader.canRead() && (reader.peek() === '"' || reader.peek() === "'")) return reader.readQuotedString();
    const start = reader.getCursor();
    while (reader.canRead() && reader.peek() !== ' ') reader.skip();
    return reader.getString().slice(start, reader.getCursor());
};

/**
 * Reads a target selector at the cursor. A selector is read from the rest of the input rather
 * than from a space-delimited token, because a quoted argument such as `name="Click to turn on"`
 * holds spaces of its own.
 */
const readSelector = (reader: StringReader, dialect: SelectorDialect): SelectorModel => {
    const start = reader.getCursor();
    if (reader.peek() !== '@') {
        const token = readToken(reader);
        reader.setCursor(start);
        const { selector } = parseSelector(token, dialect);
        reader.setCursor(start + token.length);
        return selector;
    }
    const { selector, length } = parseSelector(reader.getString().slice(start), dialect);
    reader.setCursor(start + length);
    return selector;
};

/**
 * Reads one coordinate: a number, or `~` or `^` with an optional offset.
 *
 * With `center` set, an absolute whole number moves to the middle of its block, so `10` reads as
 * `10.5`. A number written with a `.`, such as `10.0`, and a relative or local coordinate read as
 * written.
 *
 * @param reader - The reader, at the coordinate.
 * @param center - Whether to center an absolute whole number, as Java does for the x and z of a
 *   position.
 * @returns The coordinate.
 * @javaSource WorldCoordinate.parseDouble
 */
const readCoordinate = (reader: StringReader, center = false): Coordinate => {
    const token = readToken(reader);
    if (token.length === 0) fail(reader, 'Expected a coordinate');
    const prefix = token[0];
    if (prefix === '~' || prefix === '^') {
        const rest = token.slice(1);
        const value = rest.length === 0 ? 0 : Number(rest);
        if (!Number.isFinite(value)) fail(reader, `'${token}' is not a coordinate`);
        return { value, mode: prefix === '~' ? 'relative' : 'local' };
    }
    const value = Number(token);
    if (!Number.isFinite(value)) fail(reader, `'${token}' is not a coordinate`);
    return { value: center && !token.includes('.') ? value + 0.5 : value, mode: 'absolute' };
};

/** Reads three coordinates. `center` applies to x and z; y is always read as written. */
const readTriple = (reader: StringReader, center = false): CoordinateTriple => {
    const x = readCoordinate(reader, center);
    reader.skipWhitespace();
    const y = readCoordinate(reader);
    reader.skipWhitespace();
    const z = readCoordinate(reader, center);
    return [x, y, z];
};

// ---------------------------------------------------------------------------
// Basic parameter types
// ---------------------------------------------------------------------------

/**
 * A target selector.
 *
 * @param options - `wildcard` picks `WILDCARDSELECTION`, the type Bedrock uses
 *   where `*` is allowed; `dialect` picks the grammar the string is read in.
 */
export const entityArgument = (
    options: { wildcard?: boolean; dialect?: SelectorDialect } = {}
): BedrockDescribedType<SelectorModel> => ({
    parse: (reader) => {
        if (!reader.canRead() || reader.peek() === ' ') fail(reader, 'Expected a target selector');
        return readSelector(reader, options.dialect ?? 'java');
    },
    describeBedrock: () => ({ kind: 'basic', type: options.wildcard === true ? 'WILDCARDSELECTION' : 'SELECTION' }),
    inDialect: (dialect) => entityArgument({ ...options, dialect })
});

/**
 * Who a score belongs to, which is Java's `ScoreHolderArgument`.
 *
 * Not an entity. A scoreboard scores a *name*, and a name no entity has - a
 * "fake player" - is the normal way a datapack keeps a counter that is not
 * about anybody. So the three forms are a selector, a bare name, and `*`,
 * which means every holder the scoreboard already tracks.
 */
export type ScoreHolderModel =
    | { readonly kind: 'selector'; readonly selector: SelectorModel }
    | { readonly kind: 'name'; readonly name: string }
    | { readonly kind: 'all' };

/**
 * One score holder.
 *
 * @param options - `dialect` picks the grammar a selector is read in.
 */
export const scoreHolderArgument = (
    options: { dialect?: SelectorDialect } = {}
): BedrockDescribedType<ScoreHolderModel> => ({
    parse: (reader) => {
        if (reader.canRead() && reader.peek() === '@') {
            return { kind: 'selector', selector: readSelector(reader, options.dialect ?? 'java') };
        }
        const token = readToken(reader);
        if (token.length === 0) fail(reader, 'Expected a score holder');
        if (token === '*') return { kind: 'all' };
        return { kind: 'name', name: token };
    },
    // Bedrock's own `/scoreboard players` parameter is the wildcard selection,
    // which is the type that lets `*` through.
    describeBedrock: () => ({ kind: 'basic', type: 'WILDCARDSELECTION' }),
    inDialect: (dialect) => scoreHolderArgument({ ...options, dialect })
});

/** A block position, three integer-or-relative coordinates. */
export const blockPositionArgument = (): BedrockDescribedType<CoordinateTriple> => basic('POSITION', readTriple, 3);

/** How a decimal position argument reads its coordinates. */
export interface PositionOptions {
    /**
     * The edition whose grammar reads it; Java's unless set. Java moves an absolute whole-number x
     * or z to the middle of its block, so `10 64 10` reads as `10.5 64 10.5`. Bedrock's reads each
     * coordinate as written: no capture of a pinned Bedrock Dedicated Server shows it centering.
     */
    readonly dialect?: SelectorDialect;
    /**
     * Whether Java's grammar centers it; true unless set false. `/particle`'s `delta` is a spread,
     * not a place, and Java reads it as written.
     */
    readonly center?: boolean;
}

/** Whether a position argument with these options centers a whole-number x and z. */
const centers = (options: PositionOptions): boolean => options.dialect !== 'bedrock' && options.center !== false;

/**
 * A decimal position, three decimal-or-relative coordinates: Java's `minecraft:vec3` and Bedrock's
 * `POSITION_FLOAT`.
 *
 * @param options - The grammar it is read in, and whether Java's centers it.
 * @javaSource Vec3Argument.parse
 * @javaSee Vec3Argument.vec3(Z)Lcom/mojang/brigadier/arguments/ArgumentType;
 */
export const positionArgument = (options: PositionOptions = {}): BedrockDescribedType<CoordinateTriple> => ({
    parse: (reader) => readTriple(reader, centers(options)),
    describeBedrock: () => ({ kind: 'basic', type: 'POSITION_FLOAT' }),
    words: 3,
    inDialect: (dialect) => positionArgument({ ...options, dialect })
});

/** One signed decimal that may be written relative, the `RVAL` type. */
export const relativeValueArgument = (): BedrockDescribedType<Coordinate> => basic('RVAL', readCoordinate);

/**
 * A column, two decimal-or-relative coordinates: Java's `minecraft:vec2`, which no Bedrock
 * parameter type expresses. Java's grammar centers a whole-number x and z as a position's.
 *
 * @param options - The grammar it is read in, and whether Java's centers it.
 * @javaSource Vec2Argument.parse
 */
export const columnArgument = (
    options: PositionOptions = {}
): BedrockDescribedType<readonly [Coordinate, Coordinate]> => ({
    parse: (reader) => {
        const x = readCoordinate(reader, centers(options));
        reader.skipWhitespace();
        const z = readCoordinate(reader, centers(options));
        return [x, z] as const;
    },
    describeBedrock: () => undefined,
    bedrockGap: 'Java two-dimensional positions are not a Bedrock parameter type',
    words: 2,
    inDialect: (dialect) => columnArgument({ ...options, dialect })
});

/** A decimal, the `VAL` type. */
export const floatArgument = (bounds: { min?: number; max?: number } = {}): BedrockDescribedType<number> =>
    basic('VAL', (reader) => {
        const value = reader.readFloat();
        if (bounds.min !== undefined && value < bounds.min) fail(reader, `${value} is below ${bounds.min}`);
        if (bounds.max !== undefined && value > bounds.max) fail(reader, `${value} is above ${bounds.max}`);
        return value;
    });

/** An integer, the `INT` type. */
export const integerArgument = (bounds: { min?: number; max?: number } = {}): BedrockDescribedType<number> =>
    basic('INT', (reader) => {
        const value = reader.readInt();
        if (bounds.min !== undefined && value < bounds.min) fail(reader, `${value} is below ${bounds.min}`);
        if (bounds.max !== undefined && value > bounds.max) fail(reader, `${value} is above ${bounds.max}`);
        return value;
    });

/**
 * How many ticks each unit Java's `minecraft:time` accepts is worth.
 *
 * `l` is missing on purpose: Bedrock's fourth postfix spells experience
 * levels, not a duration.
 */
export const TIME_UNIT_TICKS = { t: 1, s: 20, d: 24_000 } as const;

/** A unit suffix a time argument accepts. */
export type TimeUnit = keyof typeof TIME_UNIT_TICKS;

/** Whether a suffix is one of the three units a time argument scales by. */
export const isTimeUnit = (unit: string): unit is TimeUnit => Object.hasOwn(TIME_UNIT_TICKS, unit);

/**
 * A duration in ticks, Java's `minecraft:time`.
 *
 * A bare number is ticks, and the suffixes in {@link TIME_UNIT_TICKS} scale
 * it, so `5s` is 100 and `2d` is 48000. The amount may be fractional, as
 * Java's `TimeArgument` allows, and the product is rounded to a whole tick.
 *
 * Bedrock has no type for "a number with an optional unit": its four
 * `POSTFIX_*` types each require their own suffix, and the bare form is the
 * one Bedrock operators type. So the client is told `INT` and the suffixes
 * are read here.
 *
 * @param bounds - Compared against the tick count, after the unit scales it.
 */
export const timeArgument = (bounds: { min?: number; max?: number } = {}): BedrockDescribedType<number> =>
    basic('INT', (reader) => {
        const amount = reader.readFloat();
        const unit = reader.readUnquotedString();
        if (unit.length > 0 && !isTimeUnit(unit)) fail(reader, `'${unit}' is not a time unit; use t, s or d`);

        const ticks = Math.round(amount * (isTimeUnit(unit) ? TIME_UNIT_TICKS[unit] : 1));
        if (bounds.min !== undefined && ticks < bounds.min) fail(reader, `${ticks} ticks is below ${bounds.min}`);
        if (bounds.max !== undefined && ticks > bounds.max) fail(reader, `${ticks} ticks is above ${bounds.max}`);
        return ticks;
    });

/** An integer or `*`, the `WILDCARDINT` type. */
export const wildcardIntegerArgument = (): BedrockDescribedType<number | '*'> =>
    basic('WILDCARDINT', (reader) => {
        if (reader.canRead() && reader.peek() === '*') {
            reader.skip();
            return '*';
        }
        return reader.readInt();
    });

/** A single word, the `ID` type. This is the fallback everything else degrades to. */
export const stringArgument = (): BedrockDescribedType<string> => basic('ID', readToken);

/**
 * A time marker's name, Bedrock's `CLOCK_TIMEMARKER_NAME` type: any word, which `/time set` looks up
 * among the markers of the source's dimension.
 */
export const timeMarkerArgument = (): BedrockDescribedType<string> => basic('CLOCK_TIMEMARKER_NAME', readToken);

/** The rest of the line as one string, the `MESSAGE_ROOT` type. */
export const messageArgument = (): BedrockDescribedType<string> =>
    basic(
        'MESSAGE_ROOT',
        (reader) => {
            const text = reader.getRemaining();
            reader.setCursor(reader.getTotalLength());
            return text;
        },
        'rest'
    );

/** A `rawtext` JSON object, the `RAWTEXT` type. */
export const rawTextArgument = (): BedrockDescribedType<string> =>
    basic(
        'RAWTEXT',
        (reader) => {
            const text = reader.getRemaining();
            reader.setCursor(reader.getTotalLength());
            return text;
        },
        'rest'
    );

/** A JSON object, the `JSON_OBJECT` type. */
export const jsonArgument = (): BedrockDescribedType<string> =>
    basic(
        'JSON_OBJECT',
        (reader) => {
            const text = reader.getRemaining();
            reader.setCursor(reader.getTotalLength());
            return text;
        },
        'rest'
    );

/**
 * A `["name"="value"]` block state list, the `BLOCK_STATE_ARRAY` type.
 *
 * The leading bracket is required, and that is what keeps `/setblock` and
 * `/fill` unambiguous. Mojang's own grammar gives each of them two overloads,
 * `<block> <states> [mode]` and `<block> [mode]`, which only tell apart
 * because a state list cannot be spelled as a bare word: reading any token
 * here made `/setblock 1 2 3 dirt keep` parse `keep` as an empty state list
 * and place the block in replace mode.
 */
export const blockStatesArgument = (): BedrockDescribedType<string> =>
    basic('BLOCK_STATE_ARRAY', (reader) => {
        if (!reader.canRead() || reader.peek() !== '[') fail(reader, 'Expected a ["name"="value"] block state list');
        return readToken(reader);
    });

/** A function path, the `PATHCOMMAND` type. */
export const filePathArgument = (): BedrockDescribedType<string> => basic('PATHCOMMAND', readToken);

/** An `a..b`, `a..`, `..b` or `a` integer range, the `FULLINTEGERRANGE` type. */
export const integerRangeArgument = (): BedrockDescribedType<IntegerRange> =>
    basic('FULLINTEGERRANGE', (reader) => {
        const token = readToken(reader);
        const separator = token.indexOf('..');
        if (separator < 0) {
            const value = Number(token);
            if (!Number.isInteger(value)) fail(reader, `'${token}' is not an integer range`);
            return { min: value, max: value };
        }
        const low = token.slice(0, separator);
        const high = token.slice(separator + 2);
        if (low.length === 0 && high.length === 0) fail(reader, 'A range needs at least one bound');
        // A bound that is not a whole number, such as the `abc` of `1..abc`, would compare as NaN.
        for (const bound of [low, high]) {
            if (bound.length > 0 && !Number.isInteger(Number(bound)))
                fail(reader, `'${token}' is not an integer range`);
        }
        return {
            ...(low.length > 0 ? { min: Number(low) } : {}),
            ...(high.length > 0 ? { max: Number(high) } : {})
        };
    });

/** A scoreboard operation, the `OPERATOR` type. */
export const operationArgument = (): BedrockDescribedType<ScoreboardOperation> =>
    basic('OPERATOR', (reader) => {
        const token = readToken(reader);
        const operation = SCOREBOARD_OPERATIONS.find((candidate) => candidate === token);
        if (operation === undefined) fail(reader, `'${token}' is not a scoreboard operation`);
        return operation;
    });

/** A score comparison, the `COMPAREOPERATOR` type. */
export const compareOperatorArgument = (): BedrockDescribedType<CompareOperator> =>
    basic('COMPAREOPERATOR', (reader) => {
        const token = readToken(reader);
        const operator = COMPARE_OPERATORS.find((candidate) => candidate === token);
        if (operator === undefined) fail(reader, `'${token}' is not a comparison`);
        return operator;
    });

/**
 * The trailing command of `execute run`, the `CODEBUILDERARGS` type.
 *
 * Bedrock's own metadata spells `/execute run <command: CODEBUILDERARGS>`, so
 * this is the one place the client is told "the rest is another command".
 */
export const commandArgument = (): BedrockDescribedType<string> =>
    basic(
        'CODEBUILDERARGS',
        (reader) => {
            const text = reader.getRemaining();
            reader.setCursor(reader.getTotalLength());
            return text;
        },
        'rest'
    );

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/**
 * A fixed value list, which the packet sends as a hard enum.
 *
 * Every Bedrock subcommand keyword is one of these, usually with a single
 * value: Mojang's own metadata spells `/execute` with `OPTION_AS = ['as']`.
 *
 * @param name - The enum name the packet writes, Mojang's spelling where one exists.
 */
export const enumArgument = <const T extends string>(name: string, values: readonly T[]): BedrockDescribedType<T> => ({
    parse: (reader) => {
        const token = readToken(reader);
        const value = values.find((candidate) => candidate === token);
        if (value === undefined) fail(reader, `'${token}' is not one of ${values.join(', ')}`);
        return value;
    },
    listSuggestions: suggestValues(values),
    describeBedrock: () => ({ kind: 'enum', name, values })
});

/**
 * `minecraft:objective_criteria`, a scoreboard criterion such as `dummy` or
 * `minecraft.custom:minecraft.play_time`, read up to the next space as Java reads it.
 *
 * The value is the criterion's full name, so `custom:play_time` reaches a host as Java stores
 * it. Bedrock lists no criterion but `dummy`, so the client is told it is a plain id.
 *
 * @param statistics - The entries each statistic type counts. Left out, any well-formed
 *   statistic parses.
 * @javaSee ObjectiveCriteriaArgument.ERROR_INVALID_VALUE
 */
export const objectiveCriteriaArgument = (statistics?: StatisticEntries): BedrockDescribedType<string> =>
    basic('ID', (reader) => {
        const start = reader.getCursor();
        while (reader.canRead() && reader.peek() !== ' ') reader.skip();
        const name = reader.getString().slice(start, reader.getCursor());
        const criterion = criterionByName(name, statistics);
        if (criterion === undefined) {
            reader.setCursor(start);
            fail(reader, `Unknown criterion '${name}'`);
        }
        return criterion.name;
    });

/**
 * The display slots this server draws, by every name a command spells them with: Java's
 * `below_name` and Bedrock's `belowname` are the one slot, which the value always names the
 * Bedrock way.
 */
const DISPLAY_SLOT_NAMES: Readonly<Record<string, 'list' | 'sidebar' | 'belowname'>> = {
    list: 'list',
    sidebar: 'sidebar',
    below_name: 'belowname',
    belowname: 'belowname'
};

/**
 * `minecraft:scoreboard_slot`, a display slot, under the name Bedrock gives it.
 *
 * Java also has a `sidebar.team.<color>` slot for each team color, which needs teams this
 * server does not have, so those are unknown here.
 *
 * @javaSee ScoreboardSlotArgument.ERROR_INVALID_VALUE
 */
export const scoreboardSlotArgument = (): BedrockDescribedType<'list' | 'sidebar' | 'belowname'> =>
    basic('ID', (reader) => {
        const start = reader.getCursor();
        const name = reader.readUnquotedString();
        const slot = DISPLAY_SLOT_NAMES[name];
        if (slot === undefined) {
            reader.setCursor(start);
            fail(reader, `Unknown display slot '${name}'`);
        }
        return slot;
    });

/**
 * A value list the server fills at runtime over `UpdateSoftEnumPacket`.
 *
 * Vanilla Bedrock has exactly four: `ScoreboardObjectives`, `TagValues`,
 * `GameTestName` and `GameTestTag`.
 */
export const softEnumArgument = (name: string): BedrockDescribedType<string> => ({
    parse: (reader) => readToken(reader),
    describeBedrock: () => ({ kind: 'softEnum', name })
});

/**
 * An integer with a unit suffix, which indexes the packet's postfix table.
 *
 * A postfixed parameter is the one kind with no `Valid` bit in its type word.
 *
 * @param postfix - The suffix, one of `t`, `s`, `d` or `l`.
 */
export const postfixIntegerArgument = (postfix: string): BedrockDescribedType<number> => ({
    parse: (reader) => {
        const token = readToken(reader);
        const digits = token.endsWith(postfix) ? token.slice(0, -postfix.length) : token;
        const value = Number(digits);
        if (!Number.isFinite(value)) fail(reader, `'${token}' is not a number of ${postfix}`);
        return value;
    },
    describeBedrock: () => ({ kind: 'postfix', postfix })
});

// ---------------------------------------------------------------------------
// The Java parsers Bedrock has no type for
// ---------------------------------------------------------------------------

const unrepresentable = <T>(
    gap: string,
    parse: (reader: StringReader) => T,
    words?: ArgumentWords
): BedrockDescribedType<T> => ({
    parse: (reader) => parse(reader),
    describeBedrock: () => undefined,
    bedrockGap: gap,
    ...(words === undefined ? {} : { words })
});

const readGreedy = (reader: StringReader): string => {
    const text = reader.getRemaining();
    reader.setCursor(reader.getTotalLength());
    return text;
};

/**
 * Reads an NBT path as written, up to the first space outside a quoted key
 * and outside a `{…}` or `[…]` pattern.
 *
 * {@link readToken} stops at any space and drops the quotes of a token that
 * starts with one, which breaks `a."b c"`, `"a b".c` and
 * `Items[{id: "minecraft:stone"}]`. The text keeps its quotes, since the host
 * parses it as a path.
 */
const readNbtPath = (reader: StringReader): string => {
    const start = reader.getCursor();
    let quote: string | undefined;
    let depth = 0;
    while (reader.canRead()) {
        const character = reader.peek();
        if (quote !== undefined) {
            if (character === '\\') reader.skip();
            else if (character === quote) quote = undefined;
        } else if (character === '"' || character === "'") {
            quote = character;
        } else if (character === '{' || character === '[') {
            depth += 1;
        } else if (character === '}' || character === ']') {
            depth -= 1;
        } else if (character === ' ' && depth <= 0) {
            break;
        }
        if (reader.canRead()) reader.skip();
    }
    return reader.getString().slice(start, reader.getCursor());
};

/** `minecraft:nbt_path`, the second most used parser in Java's tree. Bedrock has no NBT type. */
export const nbtPathArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no nbt_path parameter type', readNbtPath);

/** `minecraft:nbt_tag`, a single SNBT value. */
export const nbtTagArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no nbt_tag parameter type', readGreedy, 'rest');

/**
 * `minecraft:nbt_compound_tag`, an SNBT compound. It has to open with `{`, so a sibling argument,
 * such as the yaw of Bedrock's `/summon` overload, still parses where the compound does not.
 */
export const nbtCompoundArgument = (): BedrockDescribedType<string> =>
    unrepresentable(
        'Bedrock has no nbt_compound_tag parameter type',
        (reader) => {
            if (reader.peek() !== '{') fail(reader, "Expected '{'");
            return readGreedy(reader);
        },
        'rest'
    );

/** `minecraft:loot_modifier`, a standalone item modifier file id. */
export const itemModifierArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no loot_modifier parameter type', readToken);

/** `minecraft:loot_predicate`, the argument of `execute if predicate`. */
export const lootPredicateArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no loot_predicate parameter type', readToken);

/**
 * `minecraft:item_predicate`, an item id, a `#tag` or `*` with optional component tests in
 * brackets, which may hold spaces inside quotes and brackets as an NBT path may.
 */
export const itemPredicateArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no item_predicate parameter type', readNbtPath);

/**
 * `minecraft:slot_source`, a slot name, the id or `#tag` of a datapack's slot source, or one
 * written as SNBT, which may hold spaces inside its quotes and brackets.
 */
export const slotSourceArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no slot_source parameter type', readNbtPath);

/** `minecraft:loot_table`, the argument of `/loot`. */
export const lootTableArgument = (): BedrockDescribedType<string> =>
    unrepresentable('Bedrock has no loot_table parameter type', readToken);

/**
 * The Bedrock hard enum Mojang's own command set completes each Java registry
 * from.
 *
 * `/summon <entityType: EntityType>` and `/give <itemName: Item>` are enums in
 * `mojang-commands.json`, with their contents published in the same file, so a
 * Java registry argument that has a Bedrock counterpart sends Mojang's own
 * list rather than degrading to an unvalidated string. Only the registries the
 * table names are here; the rest have no Bedrock parameter type at all.
 */
const BEDROCK_RESOURCE_ENUMS: Readonly<Record<string, string>> = {
    'minecraft:biome': 'Biome',
    'minecraft:block': 'Block',
    'minecraft:damage_type': 'DamageCause',
    'minecraft:enchantment': 'Enchant',
    'minecraft:entity_type': 'EntityType',
    'minecraft:item': 'Item',
    'minecraft:mob_effect': 'Effect'
};

/** Drops the `minecraft:` namespace, which is how Mojang's own enums spell a vanilla id. */
const bareId = (id: string): string => (id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id);

/**
 * A registry id, `minecraft:resource` and its tag-accepting variants.
 *
 * Geyser's rule is the one to copy: the registries Bedrock publishes an enum
 * for become enums of their contents and everything else degrades to a string.
 *
 * Mojang's published list is frozen at the version the table was generated
 * from, so it is the wrong thing to validate against on its own once content
 * packs are loaded: `/summon mypack:dragon` would be refused at parse for an
 * entity the server can spawn. Pass `values` and the two are accepted
 * together. Added rather than substituted, because a server whose build omits
 * a vanilla id should not make that id unspellable, and because Mojang's list
 * is what a Bedrock client completes from.
 *
 * Bedrock command enum values must be lowercase. Values are lowercased when
 * advertised, then resolved back to the registry's identifier when parsed.
 *
 * @param registry - The registry id, used in the report and in the enum name
 *   when Bedrock publishes no enum for it.
 * @param values - The ids the server's own registry holds, namespaced.
 */
export const resourceArgument = (registry: string, values?: readonly string[]): BedrockDescribedType<string> => {
    const published = BEDROCK_RESOURCE_ENUMS[registry];
    const table = published === undefined ? undefined : bedrockCommandEnum(published);
    const loaded = values ?? [];

    if (table === undefined && loaded.length === 0) {
        return unrepresentable(`Bedrock has no parameter type for the ${registry} registry`, readToken);
    }

    // Mojang's lists carry both spellings of a vanilla id, `speed` and
    // `minecraft:speed`, and Java's commands take the full one. Both parse,
    // and the value handed to a command body is always an id, so a host never
    // has to guess which edition wrote the line.
    const vanilla = new Set((table?.values ?? []).map((value) => bareId(value.toLowerCase())));
    const custom = new Map(loaded.map((id) => [id.toLowerCase(), id]));
    const enumValues = new Set((table?.values ?? []).map((value) => value.toLowerCase()));
    for (const id of loaded) {
        if (!vanilla.has(bareId(id.toLowerCase()))) enumValues.add(id.toLowerCase());
    }

    return {
        parse: (reader) => {
            const token = readToken(reader);
            const normalized = token.toLowerCase();
            // A pack id first, verbatim: it carries its own namespace and
            // nothing may rewrite it to `minecraft:`.
            const registered = custom.get(normalized);
            if (registered !== undefined) return registered;

            const bare = bareId(normalized);
            const namespaced = custom.get(`minecraft:${bare}`);
            if (vanilla.has(bare) || namespaced !== undefined) return namespaced ?? `minecraft:${bare}`;

            fail(reader, `'${token}' is not in the ${registry} registry`);
        },
        listSuggestions: suggestValues([...enumValues]),
        describeBedrock: () => ({
            kind: 'enum',
            name: table?.name ?? registry.replace(/[^\w]/g, '_'),
            values: [...enumValues]
        })
    };
};
