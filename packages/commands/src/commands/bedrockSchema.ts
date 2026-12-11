/**
 * Rebuilds Bedrock's command tree from Mojang's published Bedrock command metadata.
 *
 * `tables/bedrockCommands.json` owns Bedrock's syntax, the way Java's report owns Java's. Each
 * overload becomes a route in the tree, and each place the overload may end runs the hand-written
 * executor it matches, through the same binding Java's routes use. A command's overloads are then
 * sent to a Bedrock client exactly as the metadata spells them, left out only where no
 * hand-written executor runs them, so the packet matches Mojang's by construction.
 *
 * An enum parameter whose values are the hand-written command's subcommand keywords, such as
 * `/scoreboard players`' `set|add|remove`, becomes one literal per value, so each value reaches
 * the executor of its own keyword. Every other enum, such as `Block` or `GameMode`, is one
 * argument.
 *
 * A command whose hand-written tree redirects or forks, which is `/execute`, keeps that tree:
 * matching an executor carries no redirect or fork across, and those are what such a command
 * does.
 */
import type { ArgumentType, SuggestionProvider } from '@jsprismarine/brigadier';
import {
    ArgumentCommandNode,
    CommandSyntaxException,
    LiteralCommandNode,
    argument,
    literal
} from '@jsprismarine/brigadier';

import type { BedrockDescribedType } from '../argumentTypes';
import {
    blockPositionArgument,
    blockStatesArgument,
    commandArgument,
    compareOperatorArgument,
    describesBedrock,
    entityArgument,
    enumArgument,
    filePathArgument,
    floatArgument,
    integerArgument,
    integerRangeArgument,
    jsonArgument,
    messageArgument,
    operationArgument,
    positionArgument,
    postfixIntegerArgument,
    rawTextArgument,
    relativeValueArgument,
    scoreHolderArgument,
    softEnumArgument,
    stringArgument,
    timeMarkerArgument,
    wildcardIntegerArgument
} from '../argumentTypes';
import type { BedrockCommandDefinition, BedrockCommandParameter } from '../bedrockTable';
import { bedrockCommand, bedrockCommandEnum, isBedrockSoftEnum } from '../bedrockTable';
import type { FlattenedOverload, FlattenedParameter } from '../flatten';
import type { CommandSource } from '../host';
import type { BedrockParameterShape } from '../parameterTypes';
import { PostfixParameterType, STRING_FALLBACK, hasParameterTypeId } from '../parameterTypes';
import type { CommandRegistry } from '../tree';
import type {
    ArgumentCompatibility,
    BoundRoute,
    CommandExecutor,
    CommandNode,
    LegacyExecutor,
    RoutePart
} from './legacyRoutes';
import { bindRoute, legacyArgumentShape, legacyParts } from './legacyRoutes';
import { fail } from './support';

/** One step of a route through Bedrock's metadata. */
interface BedrockRoutePart extends RoutePart {
    /** The metadata parameter an argument step reads. */
    readonly parameter?: BedrockCommandParameter;
}

/** The most values an enum may have and still be read as subcommand keywords. */
const KEYWORD_ENUM_LIMIT = 64;

/** The numeric basic types, which take one another's values. */
const NUMERIC = new Set(['INT', 'VAL', 'RVAL', 'WILDCARDINT']);
/** The coordinate types, which take one another's values. */
const POSITIONS = new Set(['POSITION', 'POSITION_FLOAT']);
/** The selector types, which take one another's values. */
const SELECTIONS = new Set(['SELECTION', 'WILDCARDSELECTION']);
/** The text types, which take one another's values. */
const TEXT = new Set(['ID', 'MESSAGE_ROOT', 'RAWTEXT', 'JSON_OBJECT', 'PATHCOMMAND']);

const sameFamily = (left: string, right: string): boolean =>
    left === right || [NUMERIC, POSITIONS, SELECTIONS, TEXT].some((set) => set.has(left) && set.has(right));

/** The wire shape the metadata gives a parameter. */
const metadataShape = (parameter: BedrockCommandParameter): BedrockParameterShape | undefined => {
    const { type } = parameter;
    if (isBedrockSoftEnum(type)) return { kind: 'softEnum', name: bedrockCommandEnum(type)?.name ?? type };
    const declared = bedrockCommandEnum(type);
    if (declared !== undefined) return { kind: 'enum', name: declared.name, values: declared.values };
    if (type in PostfixParameterType) {
        return { kind: 'postfix', postfix: PostfixParameterType[type as keyof typeof PostfixParameterType] };
    }
    return hasParameterTypeId(type) ? { kind: 'basic', type } : undefined;
};

/** How well a hand-written argument takes a metadata parameter, as {@link ArgumentCompatibility} reads it. */
const FIT = {
    /** The same type, or one of its family. */
    same: 4,
    /** Two enums that share a value. */
    overlapping: 2,
    /** A string that takes anything the parameter does, unvalidated. */
    loose: 1,
    /** A type that cannot read the parameter's values. */
    conflicting: -8
} as const;

const compatible: ArgumentCompatibility<BedrockRoutePart> = (legacy, part) => {
    const shape = legacyArgumentShape(legacy);
    const wanted = part.parameter === undefined ? undefined : metadataShape(part.parameter);
    if (wanted === undefined) return 0;
    // A hand-written type that describes no Bedrock shape, such as Java's NBT, reads a string at
    // best, so it takes only a text parameter.
    if (shape === undefined) return wanted.kind === 'basic' && TEXT.has(wanted.type) ? FIT.loose : FIT.conflicting;

    if (wanted.kind === 'basic') {
        if (shape.kind !== 'basic') return FIT.conflicting;
        if (sameFamily(shape.type, wanted.type)) return FIT.same;
        return shape.type === 'ID' ? FIT.loose : FIT.conflicting;
    }
    if (wanted.kind === 'enum' || wanted.kind === 'softEnum') {
        if (
            (shape.kind === 'enum' || shape.kind === 'softEnum') &&
            shape.name.toLowerCase() === wanted.name.toLowerCase()
        )
            return FIT.same;
        if (shape.kind === 'enum' && wanted.kind === 'enum' && shape.values.some((v) => wanted.values.includes(v)))
            return FIT.overlapping;
        if (shape.kind === 'softEnum' || (shape.kind === 'basic' && TEXT.has(shape.type))) return FIT.loose;
        return FIT.conflicting;
    }
    if (wanted.kind === 'postfix') {
        return shape.kind === 'postfix' || (shape.kind === 'basic' && shape.type === 'INT')
            ? FIT.overlapping
            : FIT.conflicting;
    }
    return FIT.conflicting;
};

/**
 * The number types Bedrock reads with its own parser whatever hand-written argument takes them: a
 * hand-written one may read more, as Java's `timeArgument` reads `5s`, and both give a number.
 */
const STRICT_NUMBERS = new Set(['INT', 'VAL']);

/**
 * A hand-written argument that first has to read as Bedrock's own type: `/time add 5s` fails as
 * an integer before the hand-written `timeArgument` sees it, and `/camerashake`'s intensity keeps
 * the hand-written bound of 4.
 */
const strictly = <T>(bedrock: ArgumentType<unknown>, handWritten: ArgumentType<T>): ArgumentType<T> => ({
    ...handWritten,
    parse: (reader, context) => {
        const start = reader.getCursor();
        bedrock.parse(reader, context);
        // Brigadier's number readers stop at the first character that is not a digit, so the
        // whole word has to be read: `5s` is not an integer.
        if (reader.canRead() && reader.peek() !== ' ') {
            throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.dispatcherExpectedArgumentSeparator().createWithContext(
                reader
            );
        }
        reader.setCursor(start);
        return handWritten.parse(reader, context);
    }
});

/** The argument type a parameter parses with when no hand-written argument takes it. */
const defaultArgumentType = (parameter: BedrockCommandParameter): ArgumentType<unknown> | undefined => {
    const shape = metadataShape(parameter);
    if (shape === undefined) return undefined;
    switch (shape.kind) {
        case 'enum':
            return enumArgument(shape.name, shape.values);
        case 'softEnum':
            return softEnumArgument(shape.name);
        case 'postfix':
            return postfixIntegerArgument(shape.postfix);
        case 'chained':
            return undefined;
        case 'basic':
            break;
    }
    switch (shape.type) {
        case 'INT':
            return integerArgument();
        case 'VAL':
            return floatArgument();
        case 'RVAL':
            return relativeValueArgument();
        case 'WILDCARDINT':
            return wildcardIntegerArgument();
        case 'OPERATOR':
            return operationArgument();
        case 'COMPAREOPERATOR':
            return compareOperatorArgument();
        case 'SELECTION':
            return entityArgument({ dialect: 'bedrock' });
        case 'WILDCARDSELECTION':
            return scoreHolderArgument({ dialect: 'bedrock' });
        case 'POSITION':
            return blockPositionArgument();
        case 'POSITION_FLOAT':
            return positionArgument({ dialect: 'bedrock' });
        case 'MESSAGE_ROOT':
            return messageArgument();
        case 'RAWTEXT':
            return rawTextArgument();
        case 'JSON_OBJECT':
            return jsonArgument();
        case 'BLOCK_STATE_ARRAY':
            return blockStatesArgument();
        case 'CLOCK_TIMEMARKER_NAME':
            return timeMarkerArgument();
        case 'PATHCOMMAND':
            return filePathArgument();
        case 'FULLINTEGERRANGE':
            return integerRangeArgument();
        case 'CODEBUILDERARGS':
            return commandArgument();
        default:
            return stringArgument();
    }
};

/** The argument type read in Bedrock's grammar, for its selectors and positions. */
const inBedrock = <T>(type: ArgumentType<T>): ArgumentType<T> => {
    const described: ArgumentType<T> & Partial<Pick<BedrockDescribedType<T>, 'inDialect'>> = type;
    return described.inDialect?.('bedrock') ?? type;
};

/** One node of the route trie an overload list becomes. */
interface RouteNode {
    readonly part?: BedrockRoutePart;
    readonly children: Map<string, RouteNode>;
    /** Whether an overload may end here. */
    executable: boolean;
    /** The hand-written executor the first overload ending here runs. */
    route?: BoundRoute;
    /** The hand-written argument type the first bound overload through here reads this argument with. */
    type?: ArgumentType<unknown>;
    /** That argument's own suggestion provider, such as the host's names `/locate` offers. */
    suggestions?: SuggestionProvider<CommandSource>;
}

/** One parameter of an overload, read as either subcommand keywords or one argument. */
type Slot =
    | { readonly kind: 'keyword'; readonly parameter: BedrockCommandParameter; readonly values: readonly string[] }
    | { readonly kind: 'value'; readonly parameter: BedrockCommandParameter; readonly name: string };

const slotsOf = (
    parameters: readonly BedrockCommandParameter[],
    keywords: ReadonlySet<string>,
    retyped: ReadonlySet<string>
): Slot[] => {
    const used = new Map<string, number>();
    return parameters.map((parameter) => {
        const declared = isBedrockSoftEnum(parameter.type) ? undefined : bedrockCommandEnum(parameter.type);
        if (
            declared !== undefined &&
            declared.values.length <= KEYWORD_ENUM_LIMIT &&
            declared.values.some((value) => keywords.has(value))
        ) {
            // Bedrock reads an enum value in any case, as `/gamerule doDaylightCycle` shows, and a
            // literal matches exactly, so a hand-written keyword that differs only in case stays too.
            const lower = new Set(declared.values.map((value) => value.toLowerCase()));
            const spellings = [...keywords].filter((keyword) => lower.has(keyword.toLowerCase()));
            return { kind: 'keyword', parameter, values: [...new Set([...declared.values, ...spellings])] };
        }
        // Brigadier keeps one value per argument name, so a name an overload repeats, as
        // `/scoreboard players operation` repeats `objective`, is numbered.
        // Brigadier merges sibling nodes of one name too, so a name the command gives arguments of
        // two types, as `/fill`'s `oldBlockHandling` is both `FillMode` and `Replace`, takes its type.
        const base = retyped.has(parameter.name)
            ? `${parameter.name} (${parameter.type.toLowerCase()})`
            : parameter.name;
        const seen = used.get(base) ?? 0;
        used.set(base, seen + 1);
        return { kind: 'value', parameter, name: seen === 0 ? base : `${base} ${seen + 1}` };
    });
};

/** Every route an overload's slots spell, one per choice of keyword values. */
const routesOf = (slots: readonly Slot[]): BedrockRoutePart[][] => {
    let routes: BedrockRoutePart[][] = [[]];
    for (const slot of slots) {
        routes =
            slot.kind === 'keyword'
                ? routes.flatMap((route) =>
                      slot.values.map((value) => [...route, { kind: 'literal' as const, name: value }])
                  )
                : routes.map((route) => [...route, { kind: 'argument', name: slot.name, parameter: slot.parameter }]);
    }
    return routes;
};

/**
 * How many leading parameters every use of an overload spells: up to its last required one. An
 * optional parameter before a required one, as `/summon`'s `spawnPos` before `facing`, is still
 * typed whenever the required one after it is.
 */
const requiredCount = (parameters: readonly BedrockCommandParameter[]): number =>
    parameters.findLastIndex((parameter) => !parameter.optional) + 1;

/** Whether a hand-written tree redirects or forks anywhere, which no matched route carries. */
const redirectsOrForks = (root: CommandNode<CommandSource>): boolean => {
    const seen = new Set<CommandNode<CommandSource>>();
    const visit = (node: CommandNode<CommandSource>): boolean => {
        if (seen.has(node)) return false;
        seen.add(node);
        if (node.getRedirect() !== null || node.isFork()) return true;
        return [...node.getChildren()].some(visit);
    };
    return visit(root);
};

/** What one command's overloads became. */
interface RebuiltCommand {
    readonly children: CommandNode<CommandSource>[];
    readonly overloads: FlattenedOverload[];
}

/** The names a command gives arguments of more than one type, across its overloads. */
const retypedNames = (definition: BedrockCommandDefinition): Set<string> => {
    const types = new Map<string, Set<string>>();
    for (const parameter of definition.overloads.flatMap((overload) => overload.parameters)) {
        const seen = types.get(parameter.name) ?? new Set<string>();
        seen.add(parameter.type);
        types.set(parameter.name, seen);
    }
    return new Set([...types].filter(([, seen]) => seen.size > 1).map(([parameterName]) => parameterName));
};

/** The lower-cased names of the arguments a route has from `from` on. */
const namesFrom = (route: readonly BedrockRoutePart[], from: number): Set<string> =>
    new Set(route.slice(from).flatMap((part) => (part.kind === 'argument' ? [part.name.toLowerCase()] : [])));

const rebuildCommand = (name: string, executors: readonly LegacyExecutor[]): RebuiltCommand | undefined => {
    const definition = bedrockCommand(name);
    if (definition === undefined) return undefined;

    const keywords = new Set(
        executors.flatMap((executor) =>
            executor.parts.filter((part) => part.kind === 'literal').map((part) => part.name)
        )
    );
    const retyped = retypedNames(definition);
    const trie: RouteNode = { children: new Map(), executable: false };
    const overloads: FlattenedOverload[] = [];

    for (const overload of definition.overloads) {
        const { parameters } = overload;
        if (parameters.some((parameter) => metadataShape(parameter) === undefined)) continue;
        const slots = slotsOf(parameters, keywords, retyped);
        const required = requiredCount(parameters);

        // Each place each route may end, bound to the hand-written executor that runs it. An
        // argument the route only has later is reserved for that later place.
        const ends = routesOf(slots).flatMap((route) =>
            Array.from({ length: route.length - required + 1 }, (_, index) => {
                const length = required + index;
                return {
                    route,
                    length,
                    bound: bindRoute(route.slice(0, length), executors, compatible, {
                        shiftAfterLiteral: true,
                        reserved: namesFrom(route, length)
                    })
                };
            })
        );

        // The overload is sent, and parsed, as far as a hand-written executor runs it: an
        // optional tail no executor reads is left off, so the client is never offered it.
        const reach = Math.max(-1, ...ends.flatMap((end) => (end.bound === undefined ? [] : [end.length])));
        if (reach < 0) continue;

        for (const end of ends) {
            if (end.length > reach) continue;
            let node = trie;
            end.route.slice(0, end.length).forEach((part) => {
                const key = part.kind === 'literal' ? `literal:${part.name}` : `argument:${part.name}`;
                let child = node.children.get(key);
                if (child === undefined) {
                    child = { part, children: new Map(), executable: false };
                    node.children.set(key, child);
                }
                const legacy = part.kind === 'argument' ? end.bound?.arguments.get(part.name)?.node : undefined;
                child.type ??= legacy?.getType();
                child.suggestions ??= legacy?.getCustomSuggestions() ?? undefined;
                node = child;
            });
            if (end.length === 0) continue;
            node.executable = true;
            node.route ??= end.bound;
        }

        overloads.push({
            parameters: slots.slice(0, reach).map((slot, index): FlattenedParameter => {
                const fromTable = metadataShape(slot.parameter) ?? STRING_FALLBACK;
                // A content enum, such as `Block`, offers what the server has loaded rather than
                // Mojang's frozen list, through the hand-written argument that reads it.
                const live = ends
                    .flatMap(({ route, bound }) => {
                        const part = route[index];
                        const legacy = part?.kind === 'argument' ? bound?.arguments.get(part.name) : undefined;
                        return legacy === undefined ? [] : [legacyArgumentShape(legacy)];
                    })
                    .find((shape) => shape !== undefined);
                const shape =
                    fromTable.kind === 'enum' &&
                    live?.kind === 'enum' &&
                    live.name.toLowerCase() === fromTable.name.toLowerCase()
                        ? live
                        : fromTable;
                return { name: slot.parameter.name, shape, optional: slot.parameter.optional };
            }),
            chaining: false
        });
    }

    if (overloads.length === 0) return undefined;

    const build = (node: RouteNode, path: readonly BedrockRoutePart[]): CommandNode<CommandSource>[] =>
        // Brigadier keeps the first of two siblings that read the same words, so a child the
        // line may end on comes first: `/teleport @p` is the one-entity form, not the start of
        // `<victim> <destination>`.
        [...node.children.values()]
            .sort((left, right) => Number(right.executable) - Number(left.executable))
            .flatMap((child): CommandNode<CommandSource>[] => {
                const part = child.part;
                if (part === undefined) return [];
                const childPath = [...path, part];
                // A form no executor runs fails rather than returning 0, which a command block
                // would count as a success.
                const run: CommandExecutor | undefined = child.executable
                    ? (child.route?.execute ??
                      (() => fail(`The Bedrock form '/${name} ${routeText(childPath)}' has no host implementation.`)))
                    : undefined;
                const children = build(child, childPath);

                if (part.kind === 'literal') {
                    const builder = literal<CommandSource>(part.name);
                    for (const grandchild of children) builder.then(grandchild);
                    if (run !== undefined) builder.executes(run);
                    return [builder.build()];
                }

                const own = part.parameter === undefined ? undefined : defaultArgumentType(part.parameter);
                const type =
                    child.type === undefined
                        ? own
                        : own !== undefined && part.parameter !== undefined && STRICT_NUMBERS.has(part.parameter.type)
                          ? strictly(own, child.type)
                          : inBedrock(child.type);
                if (type === undefined) return [];
                const builder = argument<CommandSource, unknown>(part.name, type);
                if (child.suggestions !== undefined) builder.suggests(child.suggestions);
                for (const grandchild of children) builder.then(grandchild);
                if (run !== undefined) builder.executes(run);
                return [builder.build()];
            });

    return { children: build(trie, []), overloads };
};

const routeText = (path: readonly BedrockRoutePart[]): string =>
    path.map((part) => (part.kind === 'literal' ? part.name : `<${part.name}>`)).join(' ');

/** Gives every selector and position argument left in the tree Bedrock's grammar. */
const readArgumentsInBedrock = (registry: CommandRegistry<CommandSource>): void => {
    const seen = new Set<CommandNode<CommandSource>>();
    const visit = (node: CommandNode<CommandSource>): void => {
        if (seen.has(node)) return;
        seen.add(node);
        if (node instanceof ArgumentCommandNode) {
            const type = node.getType();
            if (describesBedrock(type) && type.inDialect !== undefined) node.setType(type.inDialect('bedrock'));
        }
        for (const child of node.getChildren()) visit(child);
    };
    for (const child of registry.getRoot().getChildren()) visit(child);
};

/**
 * Rebuilds each named command's tree from Bedrock's metadata, and has every selector and position
 * in the registry read Bedrock's grammar.
 *
 * @param registry - Bedrock's registry, with the hand-written commands registered.
 * @param names - The commands to rebuild. A command keeps its hand-written tree when Mojang's
 *   metadata lacks it, when that tree redirects or forks, or when none of its Bedrock overloads binds
 *   to a hand-written executor, as for `/xp`, `/ride`, `/spreadplayers` and `/transfer`, whose
 *   hand-written forms are Java's. Those stay runnable in their hand-written form until a
 *   Bedrock-shaped executor exists (#4072), and `commands.tree`'s `bedrock-overload` rows count
 *   each of their Bedrock overloads as not sent.
 */
export const rebuildFromBedrockCommandData = (
    registry: CommandRegistry<CommandSource>,
    names: readonly string[]
): void => {
    for (const name of names) {
        const root = registry.getRoot().getChild(name);
        if (!(root instanceof LiteralCommandNode) || redirectsOrForks(root)) continue;
        const rebuilt = rebuildCommand(name, legacyParts(root));
        if (rebuilt === undefined) continue;

        for (const child of [...root.getChildren()]) root.removeChild(child.getName());
        for (const child of rebuilt.children) root.addChild(child);
        registry.publishOverloads(name, rebuilt.overloads);
    }
    readArgumentsInBedrock(registry);
};
