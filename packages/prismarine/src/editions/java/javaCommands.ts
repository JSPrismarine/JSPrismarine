/**
 * The command tree and its completions as a Java client is sent them: the session's graph as the
 * `Commands` packet's numbered nodes, and the command manager's suggestions as the answer to a
 * `Command Suggestion` request.
 */
import type { CommandGraph } from '@jsprismarine/commands/commandGraph';
import type { JavaCommandNode } from '@jsprismarine/protocol/java/packet/commandNodes';

/**
 * The graph's nodes, in its own numbering, as the `Commands` packet carries them.
 * @param graph - The commands the player may run.
 * @returns The nodes and the root's number.
 * @javaSee ClientboundCommandsPacket.createEntry
 */
export const javaCommandNodesOf = (
    graph: CommandGraph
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
            : { ...common, kind: 'argument', argument: node.parser, suggestions: node.suggestions ?? null };
    }),
    rootIndex: graph.root
});
