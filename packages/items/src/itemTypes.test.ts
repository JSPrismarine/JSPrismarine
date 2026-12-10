import type { Definition } from '@jsprismarine/content';
import { reportProgress } from '../../../.test/reportProgress';
import { describe, expect, it } from 'vitest';

import { EXCEPTED_JAVA_ITEMS, ITEM_TABLE_EXCEPTIONS } from './exceptions';
import { cookingFuel, food, maxDamage, tool } from './components/defaults';
import { itemName, maxStackSize } from './components/universal';
import { loadItemTypes, vanillaItemDefinitions } from './itemTypes';
import { itemTypesTable } from './tables';
import itemTypesJson from './tables/26.4/itemTypes.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The pins the table was generated from. */
const sources = JSON.parse(readFileSync(join(import.meta.dirname, '../../bedrock-data/sources.json'), 'utf8')) as {
    javaServer: { defaultVersion: string; versions: Record<string, { bedrockProtocol?: number }> };
    bds: { defaultProtocolVersion: number; versions: Record<string, { serverVersion: string }> };
};

const { registry, types, diagnostics } = loadItemTypes({ strict: true });

const bedrockItem = (identifier: string, components: Record<string, unknown>): Definition => ({
    identifier,
    registry: 'items',
    pack: 'bedrock-test',
    path: `items/${identifier.replace(':', '_')}.json`,
    data: {
        format_version: '1.26.30',
        'minecraft:item': { description: { identifier }, components }
    }
});

describe('the generated item type table', () => {
    it('matches the generated JSON asset', () => {
        expect(itemTypesTable).toEqual(itemTypesJson);
    });

    it('is pinned to the versions the sources name', () => {
        // A pinned release, and the Bedrock release it pairs with: its own protocol when its entry
        // names one, else the default. The package exports the release paired with the Bedrock
        // default, which trails the Java default while the Bedrock default has not reached its drop.
        const release = sources.javaServer.versions[itemTypesTable.javaVersion];
        expect(release).toBeDefined();
        const paired = release?.bedrockProtocol ?? sources.bds.defaultProtocolVersion;
        expect(itemTypesTable.bedrockVersion).toBe(sources.bds.versions[String(paired)]?.serverVersion);
        reportProgress(
            `Item type table covers ${Object.keys(itemTypesTable.items).length} Bedrock identifiers and ${itemTypesTable.javaItemCount} Java items.`
        );
    });

    it('does not assign the unknown fallback identifier to a vanilla item', () => {
        expect(itemTypesTable.items['minecraft:unknown']).toBeUndefined();
    });

    it('accounts for every Java item exactly once, as a row or as an exception', () => {
        const carried = new Set<string>();
        for (const row of Object.values(itemTypesTable.items)) {
            carried.add(row.java);
            for (const merged of row.merged ?? []) carried.add(merged.java);
        }
        for (const javaId of itemTypesTable.exceptedJavaItems) carried.add(javaId);
        expect(carried.size).toBe(itemTypesTable.javaItemCount);
    });

    it('matches the reviewed exception list without duplicating Java item identifiers', () => {
        expect(new Set(EXCEPTED_JAVA_ITEMS).size).toBe(EXCEPTED_JAVA_ITEMS.length);
        expect([...EXCEPTED_JAVA_ITEMS].sort()).toEqual([...itemTypesTable.exceptedJavaItems].sort());
        reportProgress(
            `Reviewed item exceptions: ${ITEM_TABLE_EXCEPTIONS.filter((exception) => exception.kind === 'loss').length} losses, ${ITEM_TABLE_EXCEPTIONS.filter((exception) => exception.kind === 'merge').length} merges.`
        );
    });

    it('gives every exception a reason and a reference', () => {
        for (const exception of ITEM_TABLE_EXCEPTIONS) {
            expect(exception.reason.length).toBeGreaterThan(20);
            expect(exception.reference).toContain('docs/research/');
            expect(exception.javaIds.length).toBeGreaterThan(0);
        }
    });

    it('names a superseding item for every merge, and that item owns the row', () => {
        for (const exception of ITEM_TABLE_EXCEPTIONS) {
            if (exception.kind !== 'merge') continue;
            expect(itemTypesTable.items[exception.bedrockId]?.java).toBe(exception.supersededBy);
        }
    });
});

describe('resolving the vanilla item types', () => {
    it('resolves every row with no diagnostics', () => {
        expect(diagnostics).toEqual([]);
        const itemIds = Object.keys(itemTypesTable.items).sort();
        expect([...types.keys()].sort()).toEqual(itemIds);
        expect([...registry.keys()].sort()).toEqual(itemIds);
        expect(
            vanillaItemDefinitions()
                .map((definition) => definition.identifier)
                .sort()
        ).toEqual(itemIds);
    });

    it('binds every component of every item, so no value went unparsed', () => {
        let bound = 0;
        let declared = 0;
        for (const [identifier, type] of types) {
            bound += type.components.length;
            declared += Object.keys(itemTypesTable.items[identifier]!.components).length;
        }
        expect(bound).toBe(declared);
        reportProgress(`Resolved ${bound} item component values from ${types.size} item definitions.`);
    });

    it('gives every type its universal components', () => {
        for (const type of types.values()) {
            expect(type.params(maxStackSize)).toBeGreaterThan(0);
            expect(type.params(itemName)).toBeDefined();
        }
    });

    it('reads Java properties off a Bedrock identity', () => {
        const pickaxe = types.get('minecraft:diamond_pickaxe')!;
        expect(pickaxe.params(maxDamage)).toBe(1561);
        expect(pickaxe.params(maxStackSize)).toBe(1);
        expect(pickaxe.params(tool)?.rules.length).toBe(2);
        expect(pickaxe.flags).toEqual({
            isFood: false,
            isTool: true,
            isWeapon: true,
            isDamageable: true,
            isEquippable: false,
            isFuel: false
        });

        const apple = types.get('minecraft:apple')!;
        expect(apple.params(food)).toEqual({ nutrition: 4, saturation: 2.4 });
        expect(apple.flags.isFood).toBe(true);
    });

    it('keeps the Bedrock identity when Java item variants share one row', () => {
        const bed = types.get('minecraft:bed')!;
        expect(itemTypesTable.items['minecraft:bed']!.java).toBe('minecraft:white_bed');
        expect(bed.params(maxStackSize)).toBe(1);
        expect(itemTypesTable.items['minecraft:bed']!.merged?.map((item) => item.java)).toContain('minecraft:blue_bed');
    });

    it('uses provider references for the Java fuel components', () => {
        const fuels = [...types.values()].filter((type) => type.params(cookingFuel) !== undefined);
        expect(fuels.every((type) => type.params(cookingFuel)?.burn_time?.kind === 'reference')).toBe(true);
        reportProgress(`${fuels.length} item types use provider-backed cooking fuel values.`);
    });

    it('builds dense ids a flattened table can index by', () => {
        expect(registry.idOf('minecraft:unknown')).toBeUndefined();
        const apple = registry.holder('minecraft:apple');
        expect(apple.bound).toBe(true);
        expect(apple.id).toBeGreaterThanOrEqual(0);
    });
});

describe('Bedrock item definitions and tags', () => {
    it('keeps raw Bedrock components and tags separate from Java defaults', () => {
        const loaded = loadItemTypes({
            definitions: vanillaItemDefinitions().filter((definition) =>
                ['minecraft:apple', 'minecraft:book'].includes(definition.identifier)
            ),
            bedrockDefinitions: [
                bedrockItem('minecraft:apple', {
                    'minecraft:food': { nutrition: 99 },
                    'minecraft:tags': ['test:special_food']
                }),
                bedrockItem('test:gem', {
                    'minecraft:icon': { texture: 'gem' },
                    'minecraft:tags': { tags: ['test:gems'] }
                })
            ],
            bedrockTags: {
                'minecraft:is_food': ['minecraft:apple'],
                'minecraft:bookshelf_books': ['minecraft:book']
            },
            strict: true
        });
        const apple = loaded.types.get('minecraft:apple')!;
        const book = loaded.types.get('minecraft:book')!;
        const gem = loaded.types.get('test:gem')!;

        expect(apple.params(food)).toEqual({ nutrition: 4, saturation: 2.4 });
        expect(apple.bedrockComponents.get('minecraft:food')).toEqual({ nutrition: 99 });
        expect(apple.tags).toEqual(['test:special_food']);
        expect(apple.hasTag('test:special_food')).toBe(true);
        expect(apple.hasTag('minecraft:is_food')).toBe(false);
        expect(book.hasTag('minecraft:bookshelf_books')).toBe(true);
        expect(gem.bedrockDefinition).toEqual(expect.objectContaining({ identifier: 'test:gem' }));
        expect(gem.bedrockComponents.get('minecraft:icon')).toEqual({ texture: 'gem' });
        expect(gem.tags).toEqual(['test:gems']);
        expect(loaded.bedrockTags.includes('test:gems', 'test:gem')).toBe(true);
    });
});
