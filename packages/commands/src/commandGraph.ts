/**
 * The command tree as plain data: every node a client may use, numbered, with its children and
 * redirect by number, which is the shape Java Edition's `Commands` packet sends.
 *
 * The tree is the Brigadier port's own, so the graph is the tree itself rather than a translation:
 * literals, arguments, redirects and forks keep their meaning, and a Java client completes and
 * checks a command line against it as it is typed. Only what a source may use is in it, as
 * vanilla's `Commands.sendCommands` leaves out the nodes whose requirement the player fails.
 */
import type { ArgumentType, CommandNode, RootCommandNode } from '@jsprismarine/brigadier';
import { ArgumentCommandNode, LiteralCommandNode } from '@jsprismarine/brigadier';

import type { JavaParserShape } from './javaParsers';
import { javaParserOf } from './javaParsers';

/**
 * The suggestion provider that has the client ask the server, which is how a Java client completes
 * an argument whose values only the server knows. 26.3 named it in `SuggestionProviders.ASK_SERVER`,
 * and 26.4 registers it in `minecraft:command_suggestion_type`.
 * @javaSee AskServer.TYPE
 */
export const ASK_SERVER = 'minecraft:ask_server';

/** One node of a {@link CommandGraph}. */
export type CommandGraphNode =
    | { readonly kind: 'root'; readonly children: readonly number[] }
    | {
          readonly kind: 'literal';
          readonly name: string;
          readonly children: readonly number[];
          /** The node this one continues as, by number, or undefined. */
          readonly redirect: number | undefined;
          /** Whether the command line may end here. */
          readonly executable: boolean;
          /** Whether a source with no permissions could not use it, so running it from a clicked link asks first. */
          readonly restricted: boolean;
      }
    | {
          readonly kind: 'argument';
          readonly name: string;
          readonly children: readonly number[];
          readonly redirect: number | undefined;
          readonly executable: boolean;
          readonly restricted: boolean;
          readonly parser: JavaParserShape;
          /** The suggestion provider the client completes the argument with, or undefined for the parser's own. */
          readonly suggestions: string | undefined;
      };

/** The command tree as plain data. */
export interface CommandGraph {
    /** Every node, in the order vanilla numbers them: breadth first from the root. */
    readonly nodes: readonly CommandGraphNode[];
    /** The root's number. */
    readonly root: number;
}

/** The parsers a Java client has no values of its own for, which it completes by asking the server. */
const SERVER_COMPLETED: ReadonlySet<string> = new Set(['brigadier:string', 'minecraft:resource_location']);

/**
 * Whether an argument's values come from the server: its parser is one the client has no values
 * for, and the server suggests some. Any other parser the client completes itself, as it does a
 * selector, a position or a registry entry.
 */
const asksServer = (node: ArgumentCommandNode<unknown, unknown>, parser: JavaParserShape): boolean => {
    if (!SERVER_COMPLETED.has(parser.parser)) return false;
    const type: ArgumentType<unknown> = node.getType();
    return node.getCustomSuggestions() !== null || typeof type.listSuggestions === 'function';
};

/**
 * The graph of what a source may use.
 * @param root - The tree's root.
 * @param commands - The commands at the root to keep, by name or alias. A redirect into a command
 *   left out still reaches it, as `/execute run` reaches every command.
 * @param usable - Whether the source may use a node, the check the dispatcher makes before it
 *   runs one. A node it may not use is left out with everything under it.
 * @param restricted - Whether a source with no permissions could not use a node.
 * @returns The graph.
 * @javaSee ClientboundCommandsPacket.enumerateNodes
 */
export const commandGraph = <S>(
    root: RootCommandNode<S>,
    commands: ReadonlySet<string>,
    usable: (node: CommandNode<S>) => boolean = () => true,
    restricted: (node: CommandNode<S>) => boolean = () => false
): CommandGraph => {
    const childrenOf = (node: CommandNode<S>): CommandNode<S>[] =>
        [...node.getChildren()].filter((child) => usable(child) && (node !== root || commands.has(child.getName())));

    // Numbered breadth first, each node once, and a redirect's target with them.
    const numbers = new Map<CommandNode<S>, number>();
    const order: CommandNode<S>[] = [];
    const queue: CommandNode<S>[] = [root];
    for (let node = queue.shift(); node !== undefined; node = queue.shift()) {
        if (numbers.has(node)) continue;
        numbers.set(node, order.length);
        order.push(node);
        queue.push(...childrenOf(node));
        const redirect = node.getRedirect();
        if (redirect !== null && redirect !== undefined) queue.push(redirect);
    }

    const numberOf = (node: CommandNode<S>): number => numbers.get(node)!;
    const nodes = order.map((node): CommandGraphNode => {
        const children = childrenOf(node).map(numberOf);
        if (node === root) return { kind: 'root', children };
        const target = node.getRedirect();
        const redirect = target === null || target === undefined ? undefined : numberOf(target);
        const executable = node.getCommand() !== null && node.getCommand() !== undefined;
        const common = { children, redirect, executable, restricted: restricted(node) };
        if (node instanceof LiteralCommandNode) return { kind: 'literal', name: node.getLiteral(), ...common };
        if (node instanceof ArgumentCommandNode) {
            const parser = javaParserOf(node.getType());
            return {
                kind: 'argument',
                name: node.getName(),
                ...common,
                parser,
                suggestions: asksServer(node, parser) ? ASK_SERVER : undefined
            };
        }
        // A node of another kind is a root the tree redirects into, which reads as a literal-less root.
        return { kind: 'root', children };
    });
    return { nodes, root: numberOf(root) };
};
