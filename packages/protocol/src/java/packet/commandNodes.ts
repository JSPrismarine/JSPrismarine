/**
 * The nodes of Java Edition's `Commands` packet: the command tree, numbered, with each argument's
 * parser and the properties that parser writes.
 *
 * A parser's properties are kept in the words of the connection's release's commands report, so
 * a tree built from the report goes on the wire without a translation of its own. 26.3's report
 * names a parser and its `properties` (`min` and `max`, a string's `type`, an entity's `amount`
 * and `type`, a resource's `registry`). 26.4's names an argument type, which took the place of
 * the parser, and its fields: `min` and `max`, an entity's `single_result` and `players_only`, a
 * score holder's `multiple`, a position's `auto_center`, a resource's `registry` and a loot
 * argument's `context`. {@link javaCommandArgumentAt} turns 26.3's words into 26.4's.
 */
import type BinaryStream from '@jsprismarine/binaryutils';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import { bool, custom, list } from '../../wire/fieldTypes';
import type { WireType } from '../../wire/fieldTypes';
import { javaWireVersion } from '../versions/javaTables';
import { UNTIL_26_4 } from '../wire/javaGates';
import { double, float, int, javaString, long, varInt } from '../wire/javaTypes';
import { identifier } from './configuration';
import { registryEntry } from './registryCodecs';

/** An argument's parser and its properties, as the release's commands report names them. */
export interface JavaArgumentParser {
    /**
     * The parser's `minecraft:command_argument_type` entry: `brigadier:integer` in 26.3,
     * `minecraft:integer` from 26.4.
     */
    readonly parser: string;
    readonly properties: Readonly<Record<string, unknown>>;
}

/** The provider an argument completes with in place of its parser's own suggestions. */
export interface JavaCustomSuggestion {
    /**
     * The provider, such as `minecraft:ask_server`: an identifier in 26.3, an entry of
     * `minecraft:command_suggestion_type` from 26.4.
     */
    readonly type: string;
    /** The words `minecraft:literal`, which 26.4 added, suggests. */
    readonly values?: readonly string[];
}

/** One node of the tree. Children and a redirect name other nodes by their index in the list. */
export interface JavaCommandNode {
    readonly kind: 'root' | 'literal' | 'argument';
    /** The literal's text or the argument's name; empty for the root. */
    readonly name: string;
    readonly children: readonly number[];
    readonly redirect: number | null;
    /** Whether a command line may end here. */
    readonly executable: boolean;
    /** Whether running it from a clicked link asks the player first. */
    readonly restricted: boolean;
    /** The argument's parser; null for a root or a literal. */
    readonly argument: JavaArgumentParser | null;
    /** The suggestion provider an argument completes with, or null for its parser's own. */
    readonly suggestions: JavaCustomSuggestion | null;
}

/** The node types, the low two bits of a node's flags. */
const NODE_TYPES = ['root', 'literal', 'argument'] as const;
const MASK_TYPE = 0x03;
const FLAG_EXECUTABLE = 0x04;
const FLAG_REDIRECT = 0x08;
const FLAG_CUSTOM_SUGGESTIONS = 0x10;
const FLAG_RESTRICTED = 0x20;

/** A range's flags: which bounds follow. */
const HAS_MIN = 0x01;
const HAS_MAX = 0x02;

/** `brigadier:string`'s types, by their ordinal. */
const STRING_TYPES = ['word', 'phrase', 'greedy'] as const;
const STRING_TYPE_ORDINALS: ReadonlyMap<unknown, number> = new Map(
    STRING_TYPES.map((name, ordinal) => [name, ordinal])
);

/** An entity argument's flags, in 26.3 and in 26.4 alike. */
const ENTITY_SINGLE = 0x01;
const ENTITY_PLAYERS_ONLY = 0x02;

/** `minecraft:score_holder`'s flag for more than one holder in 26.3, which 26.4 writes as a boolean. */
const SCORE_HOLDER_MULTIPLE = 0x01;

/** The properties of one parser, both ways. */
interface PropertiesCodec {
    write(s: BinaryStream, properties: Readonly<Record<string, unknown>>): void;
    read(s: BinaryStream): Readonly<Record<string, unknown>>;
}

const numberOf = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

/**
 * A numeric range's flags, then each bound it has.
 * @javaSee MinMaxBounds$Bounds.createStreamCodec
 */
const range = <T>(bound: WireType<T>, to: (value: number) => T, from: (value: T) => number): PropertiesCodec => ({
    write: (s, { min, max }) => {
        const low = numberOf(min);
        const high = numberOf(max);
        s.writeByte((low === undefined ? 0 : HAS_MIN) | (high === undefined ? 0 : HAS_MAX));
        if (low !== undefined) bound.write(s, to(low));
        if (high !== undefined) bound.write(s, to(high));
    },
    read: (s) => {
        const flags = s.readByte();
        const min = (flags & HAS_MIN) === 0 ? {} : { min: from(bound.read(s)) };
        const max = (flags & HAS_MAX) === 0 ? {} : { max: from(bound.read(s)) };
        return { ...min, ...max };
    }
});

const same = (value: number): number => value;

/** A registry's identifier, which a resource argument completes entries of. */
const registry: PropertiesCodec = {
    write: (s, { registry: name }) => identifier.write(s, typeof name === 'string' ? name : ''),
    read: (s) => ({ registry: identifier.read(s) })
};

/** One boolean property, written as a byte of 0 or 1. */
const flag = (name: string): PropertiesCodec => ({
    write: (s, properties) => bool.write(s, properties[name] === true),
    read: (s) => ({ [name]: bool.read(s) })
});

const contextKeySet = registryEntry((tables) => tables.CONTEXT_KEY_SETS, 'minecraft:context_key_set');
const argumentType = registryEntry((tables) => tables.COMMAND_ARGUMENT_TYPES, 'minecraft:command_argument_type');
const suggestionType = registryEntry((tables) => tables.COMMAND_SUGGESTION_TYPES, 'minecraft:command_suggestion_type');

/**
 * A loot or provider argument's context: a `minecraft:context_key_set` entry by its id, as 26.4's
 * `ValidatableArgument.codecWithValidation` writes it.
 */
const context: PropertiesCodec = {
    write: (s, { context: name }) => contextKeySet.write(s, typeof name === 'string' ? name : ''),
    read: (s) => ({ context: contextKeySet.read(s) })
};

/**
 * 26.3's parsers that write properties; every other parser writes none.
 * @javaSee ArgumentTypeInfos.bootstrap
 */
const PROPERTIES: ReadonlyMap<string, PropertiesCodec> = new Map([
    ['brigadier:float', range(float, same, same)],
    ['brigadier:double', range(double, same, same)],
    ['brigadier:integer', range(int, same, same)],
    ['brigadier:long', range(long, BigInt, Number)],
    [
        'brigadier:string',
        {
            write: (s, { type }) => varInt.write(s, STRING_TYPE_ORDINALS.get(type) ?? 0),
            read: (s) => {
                const ordinal = varInt.read(s);
                const type = STRING_TYPES[ordinal];
                if (type === undefined)
                    throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
                        registry: 'brigadier:string type',
                        entry: `#${ordinal}`
                    });
                return { type };
            }
        }
    ],
    [
        'minecraft:entity',
        {
            write: (s, { amount, type }) =>
                s.writeByte((amount === 'single' ? ENTITY_SINGLE : 0) | (type === 'players' ? ENTITY_PLAYERS_ONLY : 0)),
            read: (s) => {
                const flags = s.readByte();
                return {
                    amount: (flags & ENTITY_SINGLE) === 0 ? 'multiple' : 'single',
                    type: (flags & ENTITY_PLAYERS_ONLY) === 0 ? 'entities' : 'players'
                };
            }
        }
    ],
    [
        'minecraft:score_holder',
        {
            write: (s, { amount }) => s.writeByte(amount === 'multiple' ? SCORE_HOLDER_MULTIPLE : 0),
            read: (s) => ({ amount: (s.readByte() & SCORE_HOLDER_MULTIPLE) === 0 ? 'single' : 'multiple' })
        }
    ],
    [
        'minecraft:time',
        {
            write: (s, { min }) => int.write(s, numberOf(min) ?? 0),
            read: (s) => ({ min: int.read(s) })
        }
    ],
    ['minecraft:resource_or_tag', registry],
    ['minecraft:resource_or_tag_key', registry],
    ['minecraft:resource', registry],
    ['minecraft:resource_key', registry],
    ['minecraft:resource_selector', registry]
]);

/**
 * 26.4's argument types that write fields; every other type is a singleton that writes none.
 * `minecraft:pattern`, a regular expression and an optional message, is left out: no vanilla
 * command uses it, and the server sends none. 26.4's `SerializableArgumentTypes.bootstrap`
 * registers them.
 */
const PROPERTIES_26_4: ReadonlyMap<string, PropertiesCodec> = new Map([
    ['minecraft:float', range(float, same, same)],
    ['minecraft:double', range(double, same, same)],
    ['minecraft:integer', range(int, same, same)],
    ['minecraft:long', range(long, BigInt, Number)],
    ['minecraft:time', range(int, same, same)],
    [
        'minecraft:entity',
        {
            write: (s, { single_result: single, players_only: players }) =>
                s.writeByte((single === true ? ENTITY_SINGLE : 0) | (players === true ? ENTITY_PLAYERS_ONLY : 0)),
            read: (s) => {
                const flags = s.readByte();
                return {
                    single_result: (flags & ENTITY_SINGLE) !== 0,
                    players_only: (flags & ENTITY_PLAYERS_ONLY) !== 0
                };
            }
        }
    ],
    ['minecraft:score_holder', flag('multiple')],
    ['minecraft:vec2', flag('auto_center')],
    ['minecraft:vec3', flag('auto_center')],
    ['minecraft:resource', registry],
    ['minecraft:resource_or_tag', registry],
    ['minecraft:resource_selector', registry],
    ['minecraft:context_float_provider', context],
    ['minecraft:context_int_provider', context],
    ['minecraft:loot_modifier', context],
    ['minecraft:loot_predicate', context],
    ['minecraft:loot_table', context],
    ['minecraft:slot_source', context]
]);

const NO_PROPERTIES: PropertiesCodec = { write: () => undefined, read: () => ({}) };

/** 26.4's suggestion provider that suggests a fixed list of words. */
const LITERAL_SUGGESTION = 'minecraft:literal';
const suggestedWords = list(javaString(32_767));

/** 26.4's argument types whose wire this package does not write. */
const UNWRITTEN_26_4: ReadonlySet<string> = new Set(['minecraft:pattern']);

/** The properties codec of a parser at the release being encoded or decoded. */
const propertiesOf = (parser: string): PropertiesCodec => {
    if (UNTIL_26_4.includedAt(javaWireVersion())) return PROPERTIES.get(parser) ?? NO_PROPERTIES;
    if (UNWRITTEN_26_4.has(parser))
        throw new ProtocolWireErrors.JavaLayoutNotImplemented({
            name: `${parser} argument`,
            release: String(javaWireVersion())
        });
    return PROPERTIES_26_4.get(parser) ?? NO_PROPERTIES;
};

const nodeName = javaString(32_767);

/**
 * A custom suggestion: the provider's identifier in 26.3, and from 26.4 its id in
 * `minecraft:command_suggestion_type` followed by its fields, which only `minecraft:literal` has,
 * as 26.4's `SerializableSuggestionTypes.STREAM_CODEC` writes it. The tags here resolve in the
 * default release's jar, which lacks these 26.4 classes, so they are named in prose.
 */
const customSuggestion: WireType<JavaCustomSuggestion> = custom<JavaCustomSuggestion>(
    'Custom Suggestion',
    (s, { type, values }) => {
        if (UNTIL_26_4.includedAt(javaWireVersion())) return identifier.write(s, type);
        suggestionType.write(s, type);
        if (type === LITERAL_SUGGESTION) suggestedWords.write(s, [...(values ?? [])]);
    },
    (s) => {
        if (UNTIL_26_4.includedAt(javaWireVersion())) return { type: identifier.read(s) };
        const type = suggestionType.read(s);
        return type === LITERAL_SUGGESTION ? { type, values: suggestedWords.read(s) } : { type };
    }
);

/**
 * `Node`: the flags, the children's indices, the redirect's index when the flags say so, then the
 * literal's text, or the argument's name, parser, properties and suggestion provider. 26.4 keeps
 * the order and writes the parser, its properties and the provider by its own registries.
 * @javaSource ClientboundCommandsPacket.readNode
 */
export const commandNode: WireType<JavaCommandNode> = custom<JavaCommandNode>(
    'Node',
    (s, node) => {
        const type = NODE_TYPES.indexOf(node.kind);
        const suggests = node.kind === 'argument' && node.suggestions !== null;
        s.writeByte(
            type |
                (node.executable ? FLAG_EXECUTABLE : 0) |
                (node.redirect === null ? 0 : FLAG_REDIRECT) |
                (suggests ? FLAG_CUSTOM_SUGGESTIONS : 0) |
                (node.restricted ? FLAG_RESTRICTED : 0)
        );
        varInt.write(s, node.children.length);
        for (const child of node.children) varInt.write(s, child);
        if (node.redirect !== null) varInt.write(s, node.redirect);
        if (node.kind === 'root') return;
        nodeName.write(s, node.name);
        if (node.kind !== 'argument') return;
        const argument = node.argument ?? javaCommandArgumentAt(WORD, javaWireVersion());
        argumentType.write(s, argument.parser);
        propertiesOf(argument.parser).write(s, argument.properties);
        if (suggests && node.suggestions !== null) customSuggestion.write(s, node.suggestions);
    },
    (s) => {
        const flags = s.readByte();
        const kind = NODE_TYPES[flags & MASK_TYPE];
        if (kind === undefined)
            throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
                registry: 'command node type',
                entry: `#${flags & MASK_TYPE}`
            });
        const count = varInt.read(s);
        const children: number[] = [];
        for (let i = 0; i < count; i++) children.push(varInt.read(s));
        const redirect = (flags & FLAG_REDIRECT) === 0 ? null : varInt.read(s);
        const executable = (flags & FLAG_EXECUTABLE) !== 0;
        const restricted = (flags & FLAG_RESTRICTED) !== 0;
        const common = { kind, children, redirect, executable, restricted };
        if (kind === 'root') return { ...common, name: '', argument: null, suggestions: null };
        const name = nodeName.read(s);
        if (kind === 'literal') return { ...common, name, argument: null, suggestions: null };
        const parser = argumentType.read(s);
        const properties = propertiesOf(parser).read(s);
        const suggestions = (flags & FLAG_CUSTOM_SUGGESTIONS) === 0 ? null : customSuggestion.read(s);
        return { ...common, name, argument: { parser, properties }, suggestions };
    }
);

/** A single word, the parser an argument with none is sent as. */
const WORD: JavaArgumentParser = { parser: 'brigadier:string', properties: { type: 'word' } };

/** 26.4's names of 26.3's parsers that only changed their name. */
const RENAMED_26_4: ReadonlyMap<string, string> = new Map([
    ['brigadier:bool', 'minecraft:bool'],
    ['brigadier:float', 'minecraft:float'],
    ['brigadier:double', 'minecraft:double'],
    ['brigadier:integer', 'minecraft:integer'],
    ['brigadier:long', 'minecraft:long'],
    // 26.4 dropped the key-only resource parsers; its commands name a resource or tag instead.
    ['minecraft:resource_key', 'minecraft:resource'],
    ['minecraft:resource_or_tag_key', 'minecraft:resource_or_tag']
]);

/** 26.4's string argument types, by 26.3's `brigadier:string` type. */
const STRING_TYPES_26_4: ReadonlyMap<unknown, string> = new Map([
    ['word', 'minecraft:word'],
    ['phrase', 'minecraft:quoted_string'],
    ['greedy', 'minecraft:greedy_string']
]);

/**
 * The context 26.4 gives an argument 26.3 wrote none for: what the vanilla commands built from
 * the argument use, and for a loot table, which `/loot` builds with more than one, its chest's.
 * The client only checks an inline definition typed into the argument against it.
 */
const CONTEXTS_26_4: ReadonlyMap<string, string> = new Map([
    ['minecraft:context_float_provider', 'minecraft:command_compute_default'],
    ['minecraft:context_int_provider', 'minecraft:command_compute_default'],
    ['minecraft:loot_modifier', 'minecraft:command_modifier'],
    ['minecraft:loot_predicate', 'minecraft:command_predicate'],
    ['minecraft:loot_table', 'minecraft:chest'],
    ['minecraft:slot_source', 'minecraft:command_slot_source']
]);

/**
 * An argument's parser in the words of a release's commands report, from 26.3's. A parser 26.4
 * kept, or one already in 26.4's words, comes back as it is.
 *
 * 26.4 named Brigadier's parsers in its own namespace, split `brigadier:string` into a type per
 * kind of string, and gave arguments fields 26.3 left to the client: a position centers a whole
 * number, as every 26.3 position did, and a loot or provider argument names its context.
 * @param argument - The parser in 26.3's words.
 * @param protocolVersion - The connection's protocol number.
 * @returns The parser in the release's words.
 */
export const javaCommandArgumentAt = (argument: JavaArgumentParser, protocolVersion: number): JavaArgumentParser => {
    if (UNTIL_26_4.includedAt(protocolVersion)) return argument;
    const { parser, properties } = argument;
    const renamed = RENAMED_26_4.get(parser);
    if (renamed !== undefined) return { parser: renamed, properties };
    switch (parser) {
        case 'brigadier:string':
            return { parser: STRING_TYPES_26_4.get(properties.type) ?? 'minecraft:word', properties: {} };
        case 'minecraft:entity':
            if (!('amount' in properties)) return argument;
            return {
                parser,
                properties: {
                    single_result: properties.amount === 'single',
                    players_only: properties.type === 'players'
                }
            };
        case 'minecraft:score_holder':
            if (!('amount' in properties)) return argument;
            return { parser, properties: { multiple: properties.amount === 'multiple' } };
        case 'minecraft:vec2':
        case 'minecraft:vec3':
            return 'auto_center' in properties ? argument : { parser, properties: { auto_center: true } };
        default: {
            const assumed = CONTEXTS_26_4.get(parser);
            if (assumed === undefined || 'context' in properties) return argument;
            return { parser, properties: { context: assumed } };
        }
    }
};
