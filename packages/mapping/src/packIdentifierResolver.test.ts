import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { load, reportIdentifiers } from '@jsprismarine/packs';
import { DEFAULT_JAVA_DATA_TARGET } from '@jsprismarine/packs/javaDataTarget';
import { createPackIdentifierResolver } from './packIdentifierResolver';

const resolver = createPackIdentifierResolver();

describe('createPackIdentifierResolver', () => {
    it('resolves a mapped item as known', () => {
        expect(resolver.resolve('item', 'minecraft:stone')).toBe('known');
    });

    it('resolves a reviewed loss as loss', () => {
        expect(resolver.resolve('item', 'minecraft:spectral_arrow')).toBe('loss');
    });

    it('resolves an identifier the pinned Java version does not have as unknown', () => {
        expect(resolver.resolve('item', 'minecraft:not_an_item')).toBe('unknown');
    });

    it('resolves a non-minecraft namespace as known through passthrough', () => {
        expect(resolver.resolve('item', 'fixture:ruby')).toBe('known');
    });

    it('resolves a registry nothing covers as unknown', () => {
        expect(resolver.resolve('chat_type', 'minecraft:chat')).toBe('unknown');
    });

    it('routes each mapped registry to its lookup', () => {
        expect(resolver.resolve('block', 'minecraft:oak_log')).toBe('known');
        expect(resolver.resolve('entity_type', 'minecraft:zombified_piglin')).toBe('known');
        expect(resolver.resolve('entity_type', 'minecraft:spectral_arrow')).toBe('loss');
        expect(resolver.resolve('worldgen/biome', 'minecraft:plains')).toBe('known');
        expect(resolver.resolve('enchantment', 'minecraft:infinity')).toBe('known');
        expect(resolver.resolve('mob_effect', 'minecraft:hero_of_the_village')).toBe('known');
        expect(resolver.resolve('potion', 'minecraft:long_night_vision')).toBe('known');
    });

    it('resolves a server-side registry against the pinned Java census', () => {
        expect(resolver.resolve('fluid', 'minecraft:water')).toBe('known');
        expect(resolver.resolve('villager_trade', 'minecraft:armorer/1/emerald_iron_boots')).toBe('known');
        expect(resolver.resolve('point_of_interest_type', 'minecraft:librarian')).toBe('known');
        expect(resolver.resolve('fluid', 'minecraft:custard')).toBe('unknown');
    });

    it('resolves an allow-listed registry as a loss', () => {
        expect(resolver.resolve('banner_pattern', 'minecraft:globe')).toBe('loss');
        expect(resolver.resolve('instrument', 'minecraft:seek_goat_horn')).toBe('loss');
        expect(resolver.resolve('painting_variant', 'minecraft:donkey_kong')).toBe('loss');
        expect(resolver.resolve('painting_variant', 'minecraft:not_a_painting')).toBe('unknown');
    });

    it('leaves tag references to the report, which can see the loaded tags', () => {
        expect(resolver.resolve('item', '#minecraft:planks')).toBe('unknown');
    });
});

const temporaryDirs: string[] = [];
afterAll(() => {
    for (const dir of temporaryDirs) rmSync(dir, { recursive: true, force: true });
});

const writeDatapack = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(tmpdir(), 'jsp-mapping-resolver-'));
    temporaryDirs.push(root);
    for (const [path, text] of Object.entries(files)) {
        const absolute = join(root, ...path.split('/'));
        mkdirSync(dirname(absolute), { recursive: true });
        writeFileSync(absolute, text);
    }
    return root;
};

describe('reportIdentifiers with the mapping resolver', () => {
    it('reports each referenced identifier with the mapping tables verdict', () => {
        const pack = writeDatapack({
            'pack.mcmeta': JSON.stringify({
                pack: { min_format: DEFAULT_JAVA_DATA_TARGET.format[0], max_format: DEFAULT_JAVA_DATA_TARGET.format[0] }
            }),
            'data/fixture/loot_table/arrows.json': JSON.stringify({
                pools: [
                    {
                        entries: [
                            { type: 'minecraft:item', name: 'minecraft:stone' },
                            { type: 'minecraft:item', name: 'minecraft:spectral_arrow' },
                            { type: 'minecraft:item', name: 'minecraft:not_an_item' },
                            { type: 'minecraft:item', name: 'fixture:ruby' }
                        ]
                    }
                ]
            }),
            'data/fixture/predicate/in_water.json': JSON.stringify({
                type: 'minecraft:location_check',
                predicate: { fluid: 'minecraft:water' }
            })
        });

        const { definitions } = load([{ kind: 'datapack', path: pack }], { strict: true });
        const report = reportIdentifiers(definitions, createPackIdentifierResolver());

        const byResolution = new Map<string, number>();
        for (const entry of report) {
            byResolution.set(entry.resolution, (byResolution.get(entry.resolution) ?? 0) + 1);
        }
        // Known: minecraft:stone, fixture:ruby and the census entry
        // minecraft:water. Loss: minecraft:spectral_arrow. Unknown: the one
        // item Java 26.3 does not have.
        expect(byResolution.get('known')).toBe(3);
        expect(byResolution.get('loss')).toBe(1);
        expect(byResolution.get('unknown')).toBe(1);
    });
});
