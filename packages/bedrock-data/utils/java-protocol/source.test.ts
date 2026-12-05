import { describe, expect, it } from 'vitest';

import {
    configurationModuleSource,
    isSnapshotProtocol,
    javaReleasesSource,
    langSource,
    newestSource,
    packetTableSource,
    registriesModuleSource,
    releaseSource,
    staticRegistriesSource,
    tablesModuleSource
} from './source.ts';

describe('dump:java-protocol sources', () => {
    it('writes a registry a release has not added yet empty, and refuses any other it lacks', () => {
        const report = {
            'minecraft:item': {
                entries: { 'minecraft:stone': { protocol_id: 1 }, 'minecraft:air': { protocol_id: 0 } }
            }
        };

        expect(
            JSON.parse(staticRegistriesSource(report, ['minecraft:item', 'minecraft:command_suggestion_type']))
        ).toEqual({
            item: ['minecraft:air', 'minecraft:stone'],
            command_suggestion_type: []
        });
        expect(() => staticRegistriesSource(report, ['minecraft:block'])).toThrow('no minecraft:block');
    });

    it('writes each phase, direction and packet in name order, without the namespace', () => {
        const source = packetTableSource('26.3', {
            status: { serverbound: { 'minecraft:status_request': 0, 'minecraft:ping_request': 1 } },
            handshake: { serverbound: { 'minecraft:intention': 0 } }
        });

        expect(source.split('\n').slice(4, -1)).toEqual([
            '    handshake: {',
            '        serverbound: {',
            '            intention: 0',
            '        }',
            '    },',
            '    status: {',
            '        serverbound: {',
            '            ping_request: 1,',
            '            status_request: 0',
            '        }',
            '    }',
            '} as const;'
        ]);
    });

    it('quotes a name that is no identifier', () => {
        expect(packetTableSource('26.3', { play: { clientbound: { 'minecraft:debug/event': 29 } } })).toContain(
            "            'debug/event': 29"
        );
    });

    it('refuses a packet outside the minecraft namespace', () => {
        expect(() => packetTableSource('26.3', { play: { clientbound: { 'mod:thing': 0 } } })).toThrow(
            'packet mod:thing is outside the minecraft namespace'
        );
    });

    it('records the release, its protocol number and its resource pack format', () => {
        expect(releaseSource('26.3', 777, [97, 1])).toContain(
            "minecraftVersion: '26.3',\n    protocolVersion: 777,\n    resourcePackFormat: [97, 1]"
        );
    });

    it('keeps the English of the keys under the prefixes, in key order', () => {
        const lang = {
            'death.attack.lava': '%1$s tried to swim in lava',
            'block.minecraft.stone': 'Stone',
            'death.attack.drown': '%1$s drowned'
        };

        expect(JSON.parse(langSource(lang, ['death.']))).toEqual({
            'death.attack.drown': '%1$s drowned',
            'death.attack.lava': '%1$s tried to swim in lava'
        });
        expect(Object.keys(JSON.parse(langSource(lang, ['death.'])))).toEqual([
            'death.attack.drown',
            'death.attack.lava'
        ]);
    });

    it('registers every dumped release but snapshots, newest first', () => {
        const source = javaReleasesSource([
            { version: '26.3', protocolVersion: 777 },
            { version: '26.4-pre-1', protocolVersion: 0x4000_0000 | 300 },
            { version: '26.4', protocolVersion: 780 }
        ]);

        expect(source).toContain("import { PACKETS as PACKETS_26_4 } from './26.4/packets';");
        expect(source).toContain(
            'export const NEWEST_JAVA_RELEASE: JavaProtocol = { ...RELEASE_26_4, packets: PACKETS_26_4, tables: TABLES_26_4 };'
        );
        expect(source).toContain(
            'export const JAVA_RELEASES: readonly JavaProtocol[] = [NEWEST_JAVA_RELEASE, JAVA_26_3];'
        );
        expect(source).toContain('export const JAVA_PREVIEW_RELEASE: JavaProtocol | undefined = undefined;');
        expect(source).not.toContain('26.4-pre-1');
    });

    it('registers the pinned preview apart from the releases', () => {
        const source = javaReleasesSource(
            [
                { version: '26.3', protocolVersion: 777 },
                { version: '26.4-pre-1', protocolVersion: 0x4000_0000 | 300 }
            ],
            '26.4-pre-1'
        );

        expect(source).toContain('export const JAVA_RELEASES: readonly JavaProtocol[] = [NEWEST_JAVA_RELEASE];');
        expect(source).toContain(
            'export const JAVA_PREVIEW_RELEASE: JavaProtocol | undefined = { ...RELEASE_26_4_PRE_1, packets: PACKETS_26_4_PRE_1, tables: TABLES_26_4_PRE_1 };'
        );
        expect(source).toContain('export type JavaPacketTables = typeof PACKETS_26_3 | typeof PACKETS_26_4_PRE_1;');
    });

    it('names a preview that is already a release by its constant', () => {
        const source = javaReleasesSource(
            [
                { version: '26.3', protocolVersion: 777 },
                { version: '26.4', protocolVersion: 780 }
            ],
            '26.4'
        );

        expect(source).toContain('export const JAVA_PREVIEW_RELEASE: JavaProtocol | undefined = NEWEST_JAVA_RELEASE;');
    });

    it('refuses to register when every release is a snapshot', () => {
        expect(isSnapshotProtocol(0x4000_0000 | 300)).toBe(true);
        expect(isSnapshotProtocol(777)).toBe(false);
        expect(() => javaReleasesSource([{ version: '26.4-pre-1', protocolVersion: 0x4000_0000 | 300 }])).toThrow(
            'every dumped release is a snapshot'
        );
    });

    it("names the newest release's data under each release module's own names", () => {
        const source = newestSource([
            { version: '26.3', protocolVersion: 777 },
            { version: '26.4', protocolVersion: 780 }
        ]);

        expect(source).toContain("import { BLOCK_STATES as RELEASE_BLOCK_STATES } from './26.4/blockStates';");
        expect(source).toContain('export const BLOCK_STATES = RELEASE_BLOCK_STATES;');
        expect(source).toContain('export const ENTITY_TYPES = RELEASE_ENTITY_TYPES;');
        expect(source).not.toContain("'./26.3/");
    });

    it('writes one constant for each static registry, and the configuration capture module', () => {
        expect(registriesModuleSource('26.4')).toContain(
            'export const ENTITY_TYPES = new JavaRegistry(registries.entity_type);'
        );
        expect(registriesModuleSource('26.4')).toContain('export const ITEMS = new JavaRegistry(registries.item);');
        expect(configurationModuleSource('26.4')).toContain('export const CONFIGURATION: JavaConfiguration = capture;');
    });

    it("gathers a release's tables under the names newest.ts gives them", () => {
        const source = tablesModuleSource('26.4');

        expect(source).toContain("import { BLOCK_STATES } from './blockStates';");
        expect(source).toContain('export const TABLES: JavaTables = {');
        expect(source).toContain('    ENTITY_TYPES,');
    });
});
