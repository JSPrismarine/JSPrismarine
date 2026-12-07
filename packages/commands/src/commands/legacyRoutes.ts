/**
 * Runs a route an edition's published command data declares with the hand-written executor it
 * matches.
 *
 * Java's report and Bedrock's metadata own each edition's syntax, and the hand-written commands own
 * what a command does. A data route is bound to the hand-written path whose literals and arguments
 * it covers, and its arguments are read back under the hand-written names, so one executor serves
 * every spelling of a command.
 */
import type { CommandContext, LiteralArgumentBuilder } from '@jsprismarine/brigadier';
import { ArgumentCommandNode, LiteralCommandNode } from '@jsprismarine/brigadier';

import { describesBedrock } from '../argumentTypes';
import type { CommandSource } from '../host';
import type { BedrockParameterShape } from '../parameterTypes';
import type { CommandRegistry } from '../tree';

/** A node of a registry's tree. */
export type CommandNode<S> = NonNullable<ReturnType<ReturnType<CommandRegistry<S>['getRoot']>['getChild']>>;

/** The function a node runs. */
export type CommandExecutor = Parameters<LiteralArgumentBuilder<CommandSource>['executes']>[0];

/** One step of a route an edition's data declares. */
export interface RoutePart {
    readonly kind: 'literal' | 'argument';
    readonly name: string;
}

/** One step of a hand-written path, with the argument node it parses through. */
export interface LegacyPathPart {
    readonly kind: 'literal' | 'argument';
    readonly name: string;
    readonly node?: ArgumentCommandNode<CommandSource, unknown>;
}

/** One executable hand-written path and the executor at its end. */
export interface LegacyExecutor {
    readonly parts: readonly LegacyPathPart[];
    readonly execute: CommandExecutor;
}

/** Where a hand-written argument's value comes from in a data route. */
type ArgumentBinding =
    { readonly kind: 'literal'; readonly value: string } | { readonly kind: 'argument'; readonly name: string };

/**
 * How well a hand-written argument takes a data route's argument: negative when it cannot, 0 when
 * nothing is known either way, positive when the types agree.
 */
export type ArgumentCompatibility<P extends RoutePart> = (legacy: LegacyPathPart, part: P) => number;

/** The exceptions one edition's data needs when binding. */
export interface BindOptions {
    /**
     * Count a literal that stood in for a hand-written enum argument as consumed for positional
     * matching, as `/title`'s Java spelling needs.
     */
    readonly shiftAfterLiteral?: boolean;
    /** Bind `/recipe`'s `*` literal to the hand-written `recipe` argument. */
    readonly bindRecipeWildcard?: boolean;
    /**
     * The lower-cased names of arguments the route's full form has after the place it ends. A
     * hand-written argument of one of these names belongs to that later argument, so a route
     * ending before it cannot run the hand-written path: `/clear <player> <itemName> <data>` does
     * not read `data` as the hand-written `maxCount`.
     */
    readonly reserved?: ReadonlySet<string>;
}

/**
 * Every executable path under a hand-written root.
 *
 * @param root - The command's root literal.
 */
export const legacyParts = (root: LiteralCommandNode<CommandSource>): LegacyExecutor[] => {
    const executors: LegacyExecutor[] = [];
    const visit = (node: CommandNode<CommandSource>, parts: readonly LegacyPathPart[]): void => {
        // A node built without `.executes()` carries `undefined` rather than `null`.
        const execute = node.getCommand() ?? null;
        if (execute !== null) executors.push({ parts, execute });

        for (const child of node.getChildren()) {
            if (child instanceof LiteralCommandNode) {
                visit(child, [...parts, { kind: 'literal', name: child.getLiteral() }]);
            } else if (child instanceof ArgumentCommandNode) {
                visit(child, [...parts, { kind: 'argument', name: child.getName(), node: child }]);
            }
        }
    };

    visit(root, []);
    return executors;
};

const legacyArgumentShapes = new WeakMap<
    ArgumentCommandNode<CommandSource, unknown>,
    { readonly type: unknown; readonly shape: BedrockParameterShape | undefined }
>();

/**
 * Describes a hand-written argument once for the lifetime of its current type.
 * Argument nodes can be retargeted while Java routes are merged, so remember
 * the type alongside the shape and refresh if a merge changes it.
 */
export const legacyArgumentShape = (part: LegacyPathPart): BedrockParameterShape | undefined => {
    if (part.kind !== 'argument' || part.node === undefined) return undefined;
    const type = part.node.getType();
    if (!describesBedrock(type)) return undefined;
    const cached = legacyArgumentShapes.get(part.node);
    if (cached?.type === type) return cached.shape;

    const shape = type.describeBedrock();
    legacyArgumentShapes.set(part.node, { type, shape });
    return shape;
};

/** The values a hand-written enum argument takes, empty for any other argument. */
export const literalValues = (part: LegacyPathPart): readonly string[] => {
    const shape = legacyArgumentShape(part);
    return shape?.kind === 'enum' ? shape.values : [];
};

const bindLegacyArguments = <P extends RoutePart>(
    legacy: LegacyExecutor,
    path: readonly P[],
    compatible: ArgumentCompatibility<P>,
    { shiftAfterLiteral = false, bindRecipeWildcard = false, reserved }: BindOptions
): Map<string, ArgumentBinding> | undefined => {
    const legacyArgs = legacy.parts.filter((part) => part.kind === 'argument');
    const routeArgs = path.filter((part) => part.kind === 'argument');
    const bindings = new Map<string, ArgumentBinding>();
    // Each route argument feeds one hand-written argument: `/teleport <destination>` must not
    // read its one entity as both the hand-written `targets` and `destination`.
    const taken = new Set<string>();
    let literalBindings = 0;

    for (let index = 0; index < legacyArgs.length; index += 1) {
        const legacyArgument = legacyArgs[index];
        if (legacyArgument === undefined) continue;

        const exact = routeArgs.find((part) => part.name.toLowerCase() === legacyArgument.name.toLowerCase());
        if (exact !== undefined) {
            if (taken.has(exact.name) || compatible(legacyArgument, exact) < 0) return undefined;
            bindings.set(legacyArgument.name, { kind: 'argument', name: exact.name });
            taken.add(exact.name);
            continue;
        }
        if (reserved?.has(legacyArgument.name.toLowerCase()) === true) return undefined;

        const enumLiteral = path.find(
            (part) =>
                part.kind === 'literal' &&
                (literalValues(legacyArgument).includes(part.name) ||
                    (bindRecipeWildcard && legacyArgument.name === 'recipe' && part.name === '*'))
        );
        if (enumLiteral !== undefined) {
            bindings.set(legacyArgument.name, { kind: 'literal', value: enumLiteral.name });
            if (shiftAfterLiteral) literalBindings += 1;
            continue;
        }

        const positional = routeArgs[index - literalBindings];
        if (positional !== undefined && !taken.has(positional.name) && compatible(legacyArgument, positional) >= 0) {
            bindings.set(legacyArgument.name, { kind: 'argument', name: positional.name });
            taken.add(positional.name);
            continue;
        }

        return undefined;
    }

    const boundRouteArguments = new Set(
        [...bindings.values()].flatMap((binding) => (binding.kind === 'argument' ? [binding.name] : []))
    );
    if (routeArgs.some((part) => !boundRouteArguments.has(part.name))) return undefined;

    const boundLiterals = new Set(
        [...bindings.values()].flatMap((binding) => (binding.kind === 'literal' ? [binding.value] : []))
    );
    if (
        path.some(
            (part) =>
                part.kind === 'literal' &&
                !legacy.parts.some((legacyPart) => legacyPart.kind === 'literal' && legacyPart.name === part.name) &&
                !boundLiterals.has(part.name)
        )
    )
        return undefined;

    return bindings;
};

/** What a route scores against a hand-written path, and the least score that binds it. */
const SCORE = {
    /** A route and a path that are both the bare command. */
    bareCommand: 10,
    /** Each hand-written argument the route binds. */
    boundArgument: 4,
    /** Each hand-written literal the route spells too. */
    sharedLiteral: 10,
    /** Each hand-written literal the route lacks. */
    missingLiteral: -8,
    /** Each hand-written argument the route names exactly. */
    sameArgumentName: 6,
    /** The least score that binds. */
    threshold: 3
} as const;

const scoreLegacyExecutor = <P extends RoutePart>(
    legacy: LegacyExecutor,
    path: readonly P[],
    compatible: ArgumentCompatibility<P>,
    options: BindOptions
): number => {
    const bindings = bindLegacyArguments(legacy, path, compatible, options);
    if (bindings === undefined) return Number.NEGATIVE_INFINITY;
    if (legacy.parts.length === 0 && path.length === 0) return SCORE.bareCommand;
    let score = bindings.size * SCORE.boundArgument - Math.abs(legacy.parts.length - path.length);

    for (const part of legacy.parts) {
        if (part.kind === 'literal') {
            score += path.some((candidate) => candidate.kind === 'literal' && candidate.name === part.name)
                ? SCORE.sharedLiteral
                : SCORE.missingLiteral;
        } else if (path.some((candidate) => candidate.kind === 'argument' && candidate.name === part.name)) {
            score += SCORE.sameArgumentName;
        }
    }

    return score;
};

/**
 * The context a hand-written executor reads, with each of its argument names answered from the
 * data route's own argument or literal.
 */
const mappedContext = (
    context: CommandContext<CommandSource>,
    legacy: LegacyExecutor,
    bindings: ReadonlyMap<string, ArgumentBinding>
): CommandContext<CommandSource> =>
    new Proxy(context, {
        get(target, property) {
            if (property === 'getArgument') {
                return (name: string, clazz?: Function) => {
                    const binding = bindings.get(name);
                    if (binding === undefined) return target.getArgument(name, clazz);
                    let result: unknown =
                        binding.kind === 'literal' ? binding.value : target.getArgument(binding.name, clazz);
                    if (
                        typeof result === 'boolean' &&
                        legacy.parts.some(
                            (part) =>
                                part.kind === 'argument' &&
                                part.name === name &&
                                literalValues(part).includes(String(result))
                        )
                    ) {
                        result = String(result);
                    }
                    return binding.kind === 'literal' && clazz !== undefined ? clazz(result) : result;
                };
            }
            if (property === 'getNodes') {
                // A parsed node answers to the hand-written name it is read through too, so an
                // executor that points an error at its argument, as `unexpectedArgument` does,
                // finds where the route's argument was typed.
                const legacyNames = new Map(
                    [...bindings].flatMap(([legacyName, binding]) =>
                        binding.kind === 'argument' ? [[binding.name, legacyName] as const] : []
                    )
                );
                return () =>
                    target.getNodes().map((parsed) => {
                        const legacyName = legacyNames.get(parsed.getNode().getName());
                        if (legacyName === undefined) return parsed;
                        const node = new Proxy(parsed.getNode(), {
                            get: (inner, key) => (key === 'getName' ? () => legacyName : Reflect.get(inner, key, inner))
                        });
                        return new Proxy(parsed, {
                            get: (inner, key) => (key === 'getNode' ? () => node : Reflect.get(inner, key, inner))
                        });
                    });
            }
            const member = Reflect.get(target, property, target);
            return typeof member === 'function' ? member.bind(target) : member;
        }
    });

/** A data route bound to the hand-written path it runs. */
export interface BoundRoute {
    /** The hand-written path the route runs. */
    readonly legacy: LegacyExecutor;
    /** The route's executor, which reads its arguments under the hand-written names. */
    readonly execute: CommandExecutor;
    /** The hand-written argument each of the route's arguments is read through, by the route's name. */
    readonly arguments: ReadonlyMap<string, LegacyPathPart>;
}

/**
 * Binds a data route to the hand-written executor that covers it best.
 *
 * @param path - The route's literals and arguments, root excluded.
 * @param executors - Every executable path of the command's hand-written root.
 * @param compatible - How well a hand-written argument takes one of the route's arguments.
 * @returns The binding, or undefined when no hand-written path covers the route.
 */
export const bindRoute = <P extends RoutePart>(
    path: readonly P[],
    executors: readonly LegacyExecutor[],
    compatible: ArgumentCompatibility<P>,
    options: BindOptions = {}
): BoundRoute | undefined => {
    const ranked = executors
        .map((executor) => ({ executor, score: scoreLegacyExecutor(executor, path, compatible, options) }))
        .filter((entry) => Number.isFinite(entry.score))
        .sort((left, right) => right.score - left.score);
    const best = ranked[0];
    if (best === undefined || best.score < SCORE.threshold) return undefined;

    const bindings =
        bindLegacyArguments(best.executor, path, compatible, options) ?? new Map<string, ArgumentBinding>();
    const legacyArguments = new Map<string, LegacyPathPart>();
    for (const [legacyName, binding] of bindings) {
        const part = best.executor.parts.find(
            (candidate) => candidate.kind === 'argument' && candidate.name === legacyName
        );
        if (binding.kind === 'argument' && part !== undefined) legacyArguments.set(binding.name, part);
    }
    return {
        legacy: best.executor,
        execute: (context) => best.executor.execute(mappedContext(context, best.executor, bindings)),
        arguments: legacyArguments
    };
};
