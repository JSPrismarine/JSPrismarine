/**
 * The nodes of Java Edition's `Commands` packet: the command tree, numbered, with each argument's
 * parser and the properties that parser writes.
 *
 * A parser's properties are kept in the words of Mojang's commands report (`min` and `max`,
 * a string's `type`, an entity's `amount` and `type`, a resource's `registry`), so a tree built
 * from the report goes on the wire without a translation of its own.
 */
import type BinaryStream from '@jsprismarine/binaryutils';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import { custom } from '../../wire/fieldTypes';
import type { WireType } from '../../wire/fieldTypes';
import { javaTables, javaWireVersion } from '../versions/javaTables';
import { UNTIL_26_4 } from '../wire/javaGates';
import { double, float, int, javaString, long, varInt } from '../wire/javaTypes';
import { identifier } from './configuration';

/** An argument's parser and its properties, as Mojang's commands report names them. */
export interface JavaArgumentParser {
    /** The parser's `minecraft:command_argument_type` entry, such as `brigadier:integer`. */
    readonly parser: string;
    readonly properties: Readonly<Record<string, unknown>>;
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
    readonly suggestions: string | null;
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

/** `minecraft:entity`'s flags. */
const ENTITY_SINGLE = 0x01;
const ENTITY_PLAYERS_ONLY = 0x02;

/** `minecraft:score_holder`'s flag for more than one holder. */
const SCORE_HOLDER_MULTIPLE = 0x01;

/** The properties of one parser, both ways. */
interface PropertiesCodec {
    write(s: BinaryStream, properties: Readonly<Record<string, unknown>>): void;
    read(s: BinaryStream): Readonly<Record<string, unknown>>;
}

const numberOf = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

/** A numeric range's flags, then each bound it has. */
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

/**
 * The parsers that write properties; every other parser writes none.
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

const NO_PROPERTIES: PropertiesCodec = { write: () => undefined, read: () => ({}) };

/** A parser's id in the release's registry. */
const parserId = (parser: string): number => {
    const id = javaTables().COMMAND_ARGUMENT_TYPES.idOf(parser);
    if (id === undefined)
        throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
            registry: 'minecraft:command_argument_type',
            entry: parser
        });
    return id;
};

/** The parser a registry id names. */
const parserNamed = (id: number): string => {
    const parser = javaTables().COMMAND_ARGUMENT_TYPES.nameOf(id);
    if (parser === undefined)
        throw new ProtocolWireErrors.JavaRegistryEntryUnknown({
            registry: 'minecraft:command_argument_type',
            entry: `#${id}`
        });
    return parser;
};

const nodeName = javaString(32_767);

/**
 * Whether this package writes a release's command tree. 26.4 rewrote it: an argument names its
 * type by a new `minecraft:command_argument_type` id with a codec of its own, and a suggestion
 * provider is an entry of a registry of its own rather than an identifier. Only the layout before
 * it is written, so a 26.4 connection is sent no command tree.
 * @param protocolVersion - The connection's protocol number.
 * @returns True for a release before 26.4.
 */
export const writesJavaCommandTree = (protocolVersion: number): boolean => UNTIL_26_4.includedAt(protocolVersion);

/** Refuses a command tree at a release whose layout of it this package does not implement. */
const checkLayout = (): void => {
    const version = javaWireVersion();
    if (!writesJavaCommandTree(version))
        throw new ProtocolWireErrors.JavaLayoutNotImplemented({ name: 'Commands', release: String(version) });
};

/**
 * `Node`: the flags, the children's indices, the redirect's index when the flags say so, then the
 * literal's text, or the argument's name, parser, properties and suggestion provider.
 * @javaSource ClientboundCommandsPacket.readNode
 */
export const commandNode: WireType<JavaCommandNode> = custom<JavaCommandNode>(
    'Node',
    (s, node) => {
        checkLayout();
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
        const argument = node.argument ?? { parser: 'brigadier:string', properties: { type: 'word' } };
        varInt.write(s, parserId(argument.parser));
        (PROPERTIES.get(argument.parser) ?? NO_PROPERTIES).write(s, argument.properties);
        if (suggests && node.suggestions !== null) identifier.write(s, node.suggestions);
    },
    (s) => {
        checkLayout();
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
        const parser = parserNamed(varInt.read(s));
        const properties = (PROPERTIES.get(parser) ?? NO_PROPERTIES).read(s);
        const suggestions = (flags & FLAG_CUSTOM_SUGGESTIONS) === 0 ? null : identifier.read(s);
        return { ...common, name, argument: { parser, properties }, suggestions };
    }
);
