/**
 * Which Java Edition argument parser each argument type of the tree is, as a Java client is told
 * it in the `Commands` packet.
 *
 * A Java client parses and completes what it types against the parser the server names for each
 * argument node, so every node needs one. A node built from Mojang's commands report carries the
 * report's own parser and properties, which {@link describeJavaParser} records when the node is
 * built. Brigadier's own types name theirs. Any other type, which only says what it is on the
 * Bedrock wire, gets the Java parser that reads the same text, and a string parser when none does.
 */
import type { ArgumentType } from '@jsprismarine/brigadier';
import {
    BoolArgumentType,
    FloatArgumentType,
    IntegerArgumentType,
    StringArgumentType,
    StringType
} from '@jsprismarine/brigadier';

import { argumentWords, describesBedrock } from './argumentTypes';

/**
 * A Java argument parser and its properties, in the words of Mojang's commands report: a range's
 * `min` and `max`, a string's `type` (`word`, `phrase` or `greedy`), an entity's `amount`
 * (`single` or `multiple`) and `type` (`players` or `entities`), a resource's `registry`.
 */
export interface JavaParserShape {
    /** The parser's id in the `minecraft:command_argument_type` registry, such as `brigadier:integer`. */
    readonly parser: string;
    readonly properties: Readonly<Record<string, unknown>>;
}

/** The parsers the report gave the types built from it. */
const described = new WeakMap<object, JavaParserShape>();

/**
 * Records the Java parser an argument type was built from, so the client is told the report's own.
 * @param type - The argument type.
 * @param shape - The parser and its properties, as the report names them.
 * @returns The type.
 */
export const describeJavaParser = <T extends ArgumentType<unknown>>(type: T, shape: JavaParserShape): T => {
    described.set(type, shape);
    return type;
};

/** A word a Java `brigadier:string` word reads: Brigadier's unquoted characters. */
const WORD = /^[0-9A-Za-z_\-.+]+$/;

/** A Java resource location: a namespace and path of lowercase characters. */
const RESOURCE_LOCATION = /^[a-z0-9_.-]+(:[a-z0-9_./-]+)?$/;

const word: JavaParserShape = { parser: 'brigadier:string', properties: { type: 'word' } };
const greedy: JavaParserShape = { parser: 'brigadier:string', properties: { type: 'greedy' } };
const plain = (parser: string): JavaParserShape => ({ parser, properties: {} });

/** A range's bounds, each left out when it is the type's own unbounded default. */
const bounds = (min: number, max: number): Readonly<Record<string, number>> => ({
    ...(Number.isFinite(min) ? { min } : {}),
    ...(Number.isFinite(max) ? { max } : {})
});

/** The parser for a fixed list of values: a word when every one is a word, else a resource location. */
const valuesParser = (values: readonly string[]): JavaParserShape =>
    values.every((value) => WORD.test(value))
        ? word
        : values.every((value) => RESOURCE_LOCATION.test(value))
          ? plain('minecraft:resource_location')
          : word;

/**
 * The Java parser an argument type reads as.
 * @param type - The argument node's type.
 * @returns The parser and its properties.
 */
export const javaParserOf = (type: ArgumentType<unknown>): JavaParserShape => {
    const recorded = described.get(type);
    if (recorded !== undefined) return recorded;
    if (type instanceof BoolArgumentType) return plain('brigadier:bool');
    if (type instanceof IntegerArgumentType)
        return { parser: 'brigadier:integer', properties: bounds(type.getMinimum(), type.getMaximum()) };
    if (type instanceof FloatArgumentType)
        return { parser: 'brigadier:float', properties: bounds(type.getMinimum(), type.getMaximum()) };
    if (type instanceof StringArgumentType) {
        const kind = type.getType();
        return {
            parser: 'brigadier:string',
            properties: {
                type:
                    kind === StringType.GREEDY_PHRASE
                        ? 'greedy'
                        : kind === StringType.QUOTABLE_PHRASE
                          ? 'phrase'
                          : 'word'
            }
        };
    }
    if (argumentWords(type) === 'rest') return greedy;
    const shape = describesBedrock(type) ? type.describeBedrock() : undefined;
    if (shape === undefined) return word;
    switch (shape.kind) {
        case 'enum':
            return valuesParser(shape.values);
        case 'basic':
            switch (shape.type) {
                case 'INT':
                    return { parser: 'brigadier:integer', properties: {} };
                case 'VAL':
                    return { parser: 'brigadier:float', properties: {} };
                case 'POSITION':
                    return plain('minecraft:block_pos');
                case 'POSITION_FLOAT':
                    return plain('minecraft:vec3');
                case 'SELECTION':
                    return { parser: 'minecraft:entity', properties: { amount: 'multiple', type: 'entities' } };
                case 'WILDCARDSELECTION':
                    return { parser: 'minecraft:score_holder', properties: { amount: 'multiple' } };
                case 'PATHCOMMAND':
                    return plain('minecraft:resource_location');
                case 'MESSAGE_ROOT':
                case 'RAWTEXT':
                    return greedy;
                default:
                    return word;
            }
        default:
            return word;
    }
};
