/**
 * The command tree and its completions as a Java client is sent them: the session's graph as the
 * `Commands` packet's numbered nodes, and the command manager's suggestions as the answer to a
 * `Command Suggestion` request.
 */
import type { CommandGraph } from '@jsprismarine/commands/commandGraph';
import type { JavaCommandNode } from '@jsprismarine/protocol/java/packet/commandNodes';
import { javaCommandArgumentAt } from '@jsprismarine/protocol/java/packet/commandNodes';

/**
 * The graph's nodes, in its own numbering, as the `Commands` packet carries them. The graph names
 * each parser in 26.3's words, which a later release's are made from.
 * @param graph - The commands the player may run.
 * @param protocolVersion - The connection's protocol number.
 * @returns The nodes and the root's number.
 * @javaSee ClientboundCommandsPacket.createEntry
 */
export const javaCommandNodesOf = (
    graph: CommandGraph,
    protocolVersion: number
): { readonly nodes: JavaCommandNode[]; readonly rootIndex: number } => ({
    nodes: graph.nodes.map((node): JavaCommandNode => {
        if (node.kind === 'root') {
            return {
                kind: 'root',
                name: '',
                children: [...node.children],
                redirect: null,
                executable: false,
                restricted: false,
                argument: null,
                suggestions: null
            };
        }
        const common = {
            name: node.name,
            children: [...node.children],
            redirect: node.redirect ?? null,
            executable: node.executable,
            restricted: node.restricted
        };
        return node.kind === 'literal'
            ? { ...common, kind: 'literal', argument: null, suggestions: null }
            : {
                  ...common,
                  kind: 'argument',
                  argument: javaCommandArgumentAt(node.parser, protocolVersion),
                  suggestions: node.suggestions === undefined ? null : { type: node.suggestions }
              };
    }),
    rootIndex: graph.root
});
