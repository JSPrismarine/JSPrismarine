import { describe, expect, it } from 'vitest';

import { JAVA_PREVIEW_RELEASE, JAVA_RELEASES } from '../versions/javaReleases';
import { SINCE_26_4, UNTIL_26_4 } from '../wire/javaGates';
import { javaCommandArgumentAt } from './commandNodes';

describe('javaCommandArgumentAt', () => {
    const pinned = [...JAVA_RELEASES, ...(JAVA_PREVIEW_RELEASE === undefined ? [] : [JAVA_PREVIEW_RELEASE])];
    /** The newest pinned release in 26.3's words, and the newest in 26.4's. */
    const older = pinned.find((release) => UNTIL_26_4.includedAt(release.protocolVersion));
    const later = pinned.find((release) => SINCE_26_4.includedAt(release.protocolVersion));

    it.runIf(older !== undefined)("leaves an argument in 26.3's words at 26.3", () => {
        const argument = { parser: 'brigadier:string', properties: { type: 'greedy' } };

        expect(javaCommandArgumentAt(argument, older!.protocolVersion)).toBe(argument);
    });

    it.runIf(later !== undefined && older !== undefined)(
        "names every 26.3 parser by an argument type 26.4's registry has",
        () => {
            const at = later!.protocolVersion;
            const known = new Set(later!.tables.COMMAND_ARGUMENT_TYPES.entries);
            const missing = older!.tables.COMMAND_ARGUMENT_TYPES.entries
                .map((parser) => javaCommandArgumentAt({ parser, properties: {} }, at).parser)
                .filter((parser) => !known.has(parser));

            expect(missing).toEqual([]);
        }
    );

    it.runIf(later !== undefined)("turns 26.3's properties into 26.4's fields", () => {
        const at = later!.protocolVersion;

        expect(javaCommandArgumentAt({ parser: 'brigadier:string', properties: { type: 'phrase' } }, at)).toEqual({
            parser: 'minecraft:quoted_string',
            properties: {}
        });
        expect(javaCommandArgumentAt({ parser: 'brigadier:integer', properties: { min: 1, max: 64 } }, at)).toEqual({
            parser: 'minecraft:integer',
            properties: { min: 1, max: 64 }
        });
        expect(
            javaCommandArgumentAt({ parser: 'minecraft:entity', properties: { amount: 'single', type: 'players' } }, at)
        ).toEqual({ parser: 'minecraft:entity', properties: { single_result: true, players_only: true } });
        expect(
            javaCommandArgumentAt({ parser: 'minecraft:score_holder', properties: { amount: 'multiple' } }, at)
        ).toEqual({ parser: 'minecraft:score_holder', properties: { multiple: true } });
        expect(javaCommandArgumentAt({ parser: 'minecraft:vec3', properties: {} }, at)).toEqual({
            parser: 'minecraft:vec3',
            properties: { auto_center: true }
        });
        expect(
            javaCommandArgumentAt(
                { parser: 'minecraft:resource_key', properties: { registry: 'minecraft:recipe' } },
                at
            )
        ).toEqual({ parser: 'minecraft:resource', properties: { registry: 'minecraft:recipe' } });
    });

    it.runIf(later !== undefined)("gives a loot argument a context 26.4's registry has", () => {
        const at = later!.protocolVersion;
        const contexts = new Set(later!.tables.CONTEXT_KEY_SETS.entries);
        const given = ['loot_table', 'loot_modifier', 'loot_predicate', 'slot_source', 'context_int_provider'].map(
            (name) => javaCommandArgumentAt({ parser: `minecraft:${name}`, properties: {} }, at).properties.context
        );

        expect(given.filter((context) => typeof context !== 'string' || !contexts.has(context))).toEqual([]);
    });

    it.runIf(later !== undefined)("leaves an argument already in 26.4's words as it is", () => {
        const argument = { parser: 'minecraft:entity', properties: { single_result: false, players_only: false } };

        expect(javaCommandArgumentAt(argument, later!.protocolVersion)).toBe(argument);
    });
});
