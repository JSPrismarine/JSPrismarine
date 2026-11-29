import { commandGraph } from '@jsprismarine/commands/commandGraph';
import { decodeJavaPacket, encodeJavaPacket, readJavaPacketId } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { Commands } from '@jsprismarine/protocol/java/packet/play';
import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { describe, expect, it } from 'vitest';

import { buildVanillaCommands } from '../../command/vanillaCommands';
import { javaCommandNodesOf } from './javaCommands';

describe('javaCommandNodesOf', () => {
    const registry = buildVanillaCommands('java');
    const names = registry.getNames();
    const graph = commandGraph(registry.getRoot(), new Set(names));

    it("writes the server's whole tree as a Java client reads it back", () => {
        const payload = javaCommandNodesOf(graph, NEWEST_JAVA_RELEASE.protocolVersion);
        const frame = encodeJavaPacket(NEWEST_JAVA_RELEASE, Commands, payload);
        const read = decodeJavaPacket(NEWEST_JAVA_RELEASE, Commands, readJavaPacketId(frame).body);

        expect(read.rootIndex).toBe(payload.rootIndex);
        expect(read.nodes).toHaveLength(payload.nodes.length);
        expect(read.nodes.map(({ kind, name }) => `${kind}:${name}`)).toEqual(
            payload.nodes.map(({ kind, name }) => `${kind}:${name}`)
        );
    });

    it.runIf(JAVA_PREVIEW_RELEASE !== undefined)(
        "writes the whole tree in the preview's words, which a preview client reads back",
        () => {
            const preview = JAVA_PREVIEW_RELEASE ?? NEWEST_JAVA_RELEASE;
            const payload = javaCommandNodesOf(graph, preview.protocolVersion);
            const frame = encodeJavaPacket(preview, Commands, payload);
            const read = decodeJavaPacket(preview, Commands, readJavaPacketId(frame).body);

            // A float bound comes back as the float it was written as, so compare what both write.
            expect(encodeJavaPacket(preview, Commands, read)).toEqual(frame);
            expect(read.nodes.map(({ kind, name, argument }) => [kind, name, argument?.parser])).toEqual(
                payload.nodes.map(({ kind, name, argument }) => [kind, name, argument?.parser])
            );
            const known = new Set(preview.tables.COMMAND_ARGUMENT_TYPES.entries);
            expect(payload.nodes.filter(({ argument }) => argument !== null && !known.has(argument.parser))).toEqual(
                []
            );
        }
    );

    it('names every node it points at, as a client that builds the tree checks', () => {
        const { nodes, rootIndex } = javaCommandNodesOf(graph, NEWEST_JAVA_RELEASE.protocolVersion);
        const targets = nodes.flatMap(({ children, redirect }) =>
            redirect === null ? children : [...children, redirect]
        );

        expect(nodes[rootIndex]?.kind).toBe('root');
        expect(targets.every((index) => index >= 0 && index < nodes.length)).toBe(true);
        // Every command the server registers is a child of the root.
        const rootChildren = new Set(nodes[rootIndex]!.children.map((index) => nodes[index]!.name));
        expect(names.filter((name) => !rootChildren.has(name))).toEqual([]);
    });

    it("gives Java's own commands the report's parsers", () => {
        const { nodes } = javaCommandNodesOf(graph, NEWEST_JAVA_RELEASE.protocolVersion);
        const parsers = new Set(nodes.flatMap(({ argument }) => (argument === null ? [] : [argument.parser])));

        expect(parsers).toContain('minecraft:entity');
        expect(parsers).toContain('minecraft:block_pos');
        expect(parsers).toContain('minecraft:message');
    });
});
