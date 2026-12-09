import type { BlockSchemaCatalog } from '@jsprismarine/minecraft/BlockSchemaCatalog';
import { blockSchemas as blockSchemas2193 } from '@jsprismarine/minecraft/generated/v2193/block-schemas';
import { blockSchemas as blockSchemas2259 } from '@jsprismarine/minecraft/generated/v2259/block-schemas';
import { blockRuntimeId } from '@jsprismarine/protocol';
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../../block/state/BlockStateSchema';
import { IDENTITY_BLOCK_TRANSLATION, MISSING_BLOCK_SUBSTITUTE, blockTranslationFor } from './blockTranslation';

/** Every runtime id a client of a release knows, hashed from that release's own catalog. */
const knownTo = (catalog: BlockSchemaCatalog): Set<number> => {
    const ids = new Set<number>();
    for (const [name, schema] of Object.entries(catalog.blocks)) {
        let states: Record<string, string | number | boolean>[] = [{}];
        for (const [property, { type, values }] of Object.entries(schema.properties)) {
            states = states.flatMap((state) =>
                values.map((value) => ({
                    ...state,
                    [property]: type === 'byte' ? value === true || value === 1 : value
                }))
            );
        }
        for (const state of states) ids.add(blockRuntimeId(name, state));
    }
    return ids;
};

describe('network/codec/blockTranslation', () => {
    const at2193 = blockTranslationFor(2193);

    it.each([
        ['1.26.51', 2193, blockSchemas2193],
        ['1.26.70', 2259, blockSchemas2259]
    ] as const)(
        'sends a %s session only ids its release knows, for every state the world can hold',
        (_release, protocol, catalog) => {
            const translation = blockTranslationFor(protocol);
            const known = knownTo(catalog);
            const unknown: string[] = [];
            for (const name of BlockStateSchemas.names()) {
                // A pack's own blocks are not vanilla, and pass through as they are.
                if (!name.startsWith('minecraft:')) continue;
                for (const state of BlockStateSchemas.get(name)!.getAllStates()) {
                    if (!known.has(translation.toClient(BlockRuntimeIds.get(state)))) unknown.push(state.toString());
                }
            }
            expect(unknown).toEqual([]);
        }
    );

    it('drops the connection states 1.26.60 gave fire, keeping its age', () => {
        const fire = BlockStateSchemas.get('minecraft:fire')!;
        const connected = fire.createState({ age: 7, 'minecraft:connection_up': true });

        expect(at2193.toClient(BlockRuntimeIds.get(connected))).toBe(blockRuntimeId('minecraft:fire', { age: 7 }));
    });

    it('sends info_update for a block 1.26.51 does not have', () => {
        expect(at2193.toClient(BlockRuntimeIds.getByName('minecraft:icicle'))).toBe(
            blockRuntimeId(MISSING_BLOCK_SUBSTITUTE)
        );
    });

    it('gives a 1.26.70 session the unlocked repeater and the scaffolding without a bottom', () => {
        const at2259 = blockTranslationFor(2259);
        const repeater = BlockStateSchemas.get('minecraft:unpowered_repeater')!.createState({
            'minecraft:cardinal_direction': 'west',
            repeater_delay: 2
        });
        const scaffolding = BlockStateSchemas.get('minecraft:scaffolding')!.createState({ stability: 3 });

        expect(at2259.toClient(BlockRuntimeIds.get(repeater))).toBe(
            blockRuntimeId('minecraft:unpowered_repeater', {
                locked: false,
                'minecraft:cardinal_direction': 'west',
                repeater_delay: 2
            })
        );
        expect(at2259.toClient(BlockRuntimeIds.get(scaffolding))).toBe(
            blockRuntimeId('minecraft:scaffolding', { bottom: false, stability: 3, stability_check: false })
        );
    });

    it('passes every block whose states did not change through unchanged', () => {
        const stone = BlockRuntimeIds.getByName('minecraft:stone');
        expect(at2193.toClient(stone)).toBe(stone);
    });

    it('translates nothing for the world release or a version with no capture', () => {
        expect(at2193.changes).toBe(true);
        expect(blockTranslationFor(2259).changes).toBe(true);
        expect(blockTranslationFor(2225)).toBe(IDENTITY_BLOCK_TRANSLATION);
        expect(blockTranslationFor(2300)).toBe(IDENTITY_BLOCK_TRANSLATION);
        expect(blockTranslationFor(2048)).toBe(IDENTITY_BLOCK_TRANSLATION);
    });
});
