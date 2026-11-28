import { IntegerArgumentType, argument, literal } from '@jsprismarine/brigadier';
import { describe, expect, it } from 'vitest';

import { blockPositionArgument, entityArgument, enumArgument, messageArgument } from './argumentTypes';
import { ASK_SERVER, commandGraph } from './commandGraph';
import type { CommandGraph, CommandGraphNode } from './commandGraph';
import { suggestFromData } from './suggestions';
import { CommandRegistry } from './tree';

const ran = () => 1;

/** The registry the cases share: `/give`, aliased `/g`, `/execute run` back to the root, and `/op`. */
const registry = (): CommandRegistry<void> => {
    const commands = new CommandRegistry<void>();
    commands.register(
        literal<void>('give').then(
            argument<void, unknown>('targets', entityArgument()).then(
                argument<void, unknown>('count', IntegerArgumentType.integer(1, 64)).executes(ran)
            )
        ),
        { aliases: ['g'] }
    );
    const execute = commands.register(literal<void>('execute'));
    execute.addChild(literal<void>('run').redirect(commands.getRoot()).build());
    commands.register(
        literal<void>('op').then(
            argument<void, unknown>('player', messageArgument())
                .suggests(suggestFromData(['Steve']))
                .executes(ran)
        )
    );
    commands.register(
        literal<void>('setblock').then(
            argument<void, unknown>('position', blockPositionArgument()).then(
                argument<void, unknown>('mode', enumArgument('Mode', ['replace', 'keep'])).executes(ran)
            )
        )
    );
    return commands;
};

/** The node a path of names reaches from the root. */
const at = (graph: CommandGraph, ...names: string[]): CommandGraphNode => {
    let node = graph.nodes[graph.root]!;
    for (const name of names) {
        const next = node.children
            .map((index) => graph.nodes[index]!)
            .find((child) => 'name' in child && child.name === name);
        if (next === undefined) throw new Error(`no ${name}`);
        node = next;
    }
    return node;
};

describe('commandGraph', () => {
    it('keeps only the commands named, aliases included', () => {
        const commands = registry();
        const graph = commandGraph(commands.getRoot(), new Set(['give', 'g', 'execute']));

        const names = at(graph)
            .children.map((index) => graph.nodes[index])
            .map((node) => node && 'name' in node && node.name);
        expect(names.sort()).toEqual(['execute', 'g', 'give']);
        expect(graph.nodes[graph.root]).toMatchObject({ kind: 'root' });
    });

    it('numbers redirects, so an alias and `/execute run` point where the dispatcher goes', () => {
        const commands = registry();
        const graph = commandGraph(commands.getRoot(), new Set(['give', 'g', 'execute']));

        const alias = at(graph, 'g');
        expect(alias.kind === 'literal' && graph.nodes[alias.redirect!]).toBe(at(graph, 'give'));
        const run = at(graph, 'execute', 'run');
        expect(run.kind === 'literal' && run.redirect).toBe(graph.root);
    });

    it('names each argument a Java parser, with the bounds and amounts it reads', () => {
        const commands = registry();
        const graph = commandGraph(commands.getRoot(), new Set(['give', 'setblock']));

        expect(at(graph, 'give', 'targets')).toMatchObject({
            parser: { parser: 'minecraft:entity', properties: { amount: 'multiple', type: 'entities' } },
            executable: false
        });
        expect(at(graph, 'give', 'targets', 'count')).toMatchObject({
            parser: { parser: 'brigadier:integer', properties: { min: 1, max: 64 } },
            executable: true
        });
        expect(at(graph, 'setblock', 'position')).toMatchObject({ parser: { parser: 'minecraft:block_pos' } });
        expect(at(graph, 'setblock', 'position', 'mode')).toMatchObject({
            parser: { parser: 'brigadier:string', properties: { type: 'word' } }
        });
    });

    it('has the client ask the server for values only the server knows', () => {
        const commands = registry();
        const graph = commandGraph(commands.getRoot(), new Set(['op', 'give']));

        expect(at(graph, 'op', 'player')).toMatchObject({
            parser: { parser: 'brigadier:string', properties: { type: 'greedy' } },
            suggestions: ASK_SERVER
        });
        expect(at(graph, 'give', 'targets')).toMatchObject({ suggestions: undefined });
    });

    it('leaves out a node the source may not use, with what is under it', () => {
        const commands = registry();
        const graph = commandGraph(commands.getRoot(), new Set(['give']), (node) => node.getName() !== 'count');

        expect(at(graph, 'give', 'targets').children).toEqual([]);
        expect(graph.nodes.some((node) => 'name' in node && node.name === 'count')).toBe(false);
    });
});
