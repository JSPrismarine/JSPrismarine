import type { SharedStat } from '@jsprismarine/entities';
import { JAVA_STAT_EXCEPTIONS, SHARED_STATS, statRuling } from '@jsprismarine/entities';
import { BLOCK_LOSSES, BLOCK_MERGES } from '@jsprismarine/mapping';
import { ENTITY_LOSSES } from '@jsprismarine/mapping/lossList';
import { describe, expect, it } from 'vitest';

import { FAMILIES } from './families.ts';
import { allowList, checkAllowList, checkGapKinds } from './allowlist.ts';

// These tests pin the two failure modes the mechanism promises: a gap with no entry is
// unexpected, and an entry whose gap closed is stale. The first two read the real allow list
// through families it carries no entries for; the rest feed fixture entries.
describe('allow list', () => {
    it('reports a gap with no entry as unexpected', () => {
        const verdict = checkAllowList(FAMILIES.registryBlocks, ['minecraft:made_up_block']);

        expect(verdict.unexpected).toEqual(['minecraft:made_up_block']);
        expect(verdict.stale).toEqual([]);
    });

    it('reports nothing when the comparison reports nothing and the family has no entries', () => {
        expect(checkAllowList(FAMILIES.registryBlocks, [])).toEqual({ unexpected: [], stale: [] });
    });

    it('carries the reviewed mapping losses as rows, derived from the loss list itself', () => {
        const blockLosses = allowList.filter((entry) => entry.family === FAMILIES.mappingBlocks);

        expect(blockLosses.length).toBe(BLOCK_LOSSES.length + BLOCK_MERGES.length);
        for (const loss of BLOCK_LOSSES) {
            expect(blockLosses).toContainEqual({
                family: FAMILIES.mappingBlocks,
                id: `loss:${loss.javaId}`,
                kind: 'intentional',
                reason: loss.reason,
                reference: loss.reference
            });
        }
    });

    it('gives every entry a distinct intentional, deferred, or defect classification', () => {
        for (const entry of allowList) expect(['intentional', 'deferred', 'defect']).toContain(entry.kind);
        // The behavior scenario baseline records its own deferred rows, each with a reason; the
        // hand-written ones are the three registries no mapping covers yet and the climate tie
        // cells 26.4's exclusive parameter maximum moves (#4255).
        expect(
            allowList
                .filter((entry) => entry.kind === 'deferred' && entry.trackedByCheck !== true)
                .map((entry) => entry.id)
        ).toEqual([
            'untranslated:banner_pattern',
            'untranslated:instrument',
            'untranslated:painting_variant',
            'tie:65,0,-186',
            'tie:65,16,-186',
            'tie:65,40,-186'
        ]);
        for (const entry of allowList.filter((candidate) => candidate.trackedByCheck === true)) {
            expect(entry.reason, entry.id).not.toBe('');
            expect(entry.reference, entry.id).not.toBe('');
        }
    });

    it('takes every entity stat verdict from the decision rather than restating it', () => {
        // The id is `<stat>:<identifier>`, and the stat has to be one the decision knows, or
        // `statRuling` would read an authority that is not there.
        const isSharedStat = (value: string): value is SharedStat => value in SHARED_STATS;
        const stats = allowList.filter(
            (entry) => entry.family === FAMILIES.entitiesStats && !entry.id.startsWith('loss:')
        );

        expect(stats.length).toBeGreaterThan(0);
        for (const entry of stats) {
            const divider = entry.id.indexOf(':');
            const stat = entry.id.slice(0, divider);
            expect(isSharedStat(stat), entry.id).toBe(true);
            if (!isSharedStat(stat)) continue;

            const ruling = statRuling(entry.id.slice(divider + 1), stat);
            expect(entry.kind, entry.id).toBe(ruling.kind === 'java' ? 'defect' : 'intentional');
            expect(entry.reason, entry.id).toBe(ruling.reason);
        }
    });

    it('takes each entity stat loss row from the mapping loss list', () => {
        const losses = allowList.filter(
            (entry) => entry.family === FAMILIES.entitiesStats && entry.id.startsWith('loss:')
        );

        expect(losses.length).toBeGreaterThan(0);
        for (const entry of losses) {
            const loss = ENTITY_LOSSES.find(({ javaId }) => `loss:${javaId}` === entry.id);
            expect(loss, entry.id).toBeDefined();
            expect(entry.kind, entry.id).toBe('intentional');
            expect(entry.reason, entry.id).toContain(loss?.reason);
            expect(entry.reference, entry.id).toBe(loss?.reference);
        }
    });

    it('carries every reviewed stat exception as its own row', () => {
        const ids = new Set(
            allowList.filter((entry) => entry.family === FAMILIES.entitiesStats).map((entry) => entry.id)
        );

        for (const row of JAVA_STAT_EXCEPTIONS) expect(ids).toContain(`${row.stat}:${row.identifier}`);
    });

    it('reports an entry whose gap closed as stale', () => {
        const entries = [
            {
                family: FAMILIES.registryItems,
                id: 'minecraft:closed_gap',
                kind: 'intentional' as const,
                reason: 'fixture',
                reference: 'this test'
            }
        ];

        const verdict = checkAllowList(FAMILIES.registryItems, [], entries);

        expect(verdict.stale).toEqual(['minecraft:closed_gap']);
        expect(verdict.unexpected).toEqual([]);
    });

    it('allows a gap its entry covers without marking it stale', () => {
        const entries = [
            {
                family: FAMILIES.registryItems,
                id: 'minecraft:open_gap',
                kind: 'intentional' as const,
                reason: 'fixture',
                reference: 'this test'
            }
        ];

        expect(checkAllowList(FAMILIES.registryItems, ['minecraft:open_gap'], entries)).toEqual({
            unexpected: [],
            stale: []
        });
    });

    it('reports a gap whose observed kind differs from the recorded one', () => {
        const entries = [
            {
                family: FAMILIES.registryItems,
                id: 'minecraft:open_gap',
                kind: 'intentional' as const,
                reason: 'fixture',
                reference: 'this test'
            }
        ];

        expect(checkGapKinds(FAMILIES.registryItems, [{ id: 'minecraft:open_gap', kind: 'defect' }], entries)).toEqual([
            { id: 'minecraft:open_gap', recorded: 'intentional', observed: 'defect' }
        ]);
        expect(
            checkGapKinds(FAMILIES.registryItems, [{ id: 'minecraft:open_gap', kind: 'intentional' }], entries)
        ).toEqual([]);
    });
});

describe('allow list on the Java preview', () => {
    const entries = [
        {
            family: FAMILIES.itemsBehavior,
            id: 'shared',
            kind: 'defect' as const,
            reason: 'both',
            reference: 'issue #1'
        },
        {
            family: FAMILIES.itemsBehavior,
            id: 'fixed-on-preview',
            kind: 'defect' as const,
            reason: 'default',
            reference: 'issue #2'
        },
        {
            family: FAMILIES.itemsBehavior,
            id: 'preview-only',
            kind: 'deferred' as const,
            reason: 'preview',
            reference: 'Java 26.4-rc-1',
            release: 'preview' as const
        }
    ];

    it("leaves the preview's rows out of a default run", () => {
        expect(
            checkAllowList(FAMILIES.itemsBehavior, ['shared', 'fixed-on-preview', 'preview-only'], entries, true)
        ).toEqual({
            unexpected: ['preview-only'],
            stale: []
        });
    });

    it("allows the default's rows and its own on a preview run, and holds only its own to closing", () => {
        expect(checkAllowList(FAMILIES.itemsBehavior, ['shared', 'preview-only'], entries, false)).toEqual({
            unexpected: [],
            stale: []
        });
        expect(checkAllowList(FAMILIES.itemsBehavior, ['shared'], entries, false).stale).toEqual(['preview-only']);
    });

    it('takes a preview row as deferred whatever the scenario calls the difference', () => {
        const overridden = [...entries, { ...entries[2]!, id: 'shared' }];
        expect(
            checkGapKinds(FAMILIES.itemsBehavior, [{ id: 'shared', kind: 'intentional' }], overridden, false)
        ).toEqual([]);
        expect(
            checkGapKinds(FAMILIES.itemsBehavior, [{ id: 'shared', kind: 'intentional' }], overridden, true)
        ).toEqual([{ id: 'shared', recorded: 'defect', observed: 'intentional' }]);
    });
});
