import { AdvancementEngine, parseAdvancement } from '@jsprismarine/advancements';
import type { ParsedAdvancement } from '@jsprismarine/advancements';
import { describe, expect, it } from 'vitest';

import type { KeyedPlayer } from '../keyedPlayer';
import type Server from '../Server';
import type { ServerContent } from '../content/ServerContent';
import { stub } from '../testing/stub.test.helper';
import { advancementsOf, forgetAdvancements } from './progress';
import { advancementChanges, forgetShownAdvancements, selectAdvancementsTab } from './shown';

const parse = (id: string, parent?: string, display = true): ParsedAdvancement => {
    const { value } = parseAdvancement(id, {
        parent,
        ...(display
            ? { display: { icon: { id: 'minecraft:stone' }, title: { translate: `${id}.title` }, description: id } }
            : {}),
        criteria: { done: { trigger: 'minecraft:tick' } }
    });
    if (!value) throw new Error(`the fixture ${id} did not parse`);
    return value;
};

/** A player of a server whose content has a story tab, root → mine → iron, and a recipe with no display. */
const playerNamed = (key: string): KeyedPlayer => {
    const engine = new AdvancementEngine();
    engine.load([
        parse('minecraft:story/root'),
        parse('minecraft:story/mine', 'minecraft:story/root'),
        parse('minecraft:story/iron', 'minecraft:story/mine'),
        parse('minecraft:recipes/stick', undefined, false)
    ]);
    forgetAdvancements(key);
    forgetShownAdvancements(key);
    return { key, server: stub<Server>({ getContent: () => stub<ServerContent>({ advancements: engine }) }) };
};

describe('advancementChanges', () => {
    it('replaces what the client had on the first flush, and sends nothing more until progress changes', () => {
        const player = playerNamed('shown-first');

        expect(advancementChanges(player)).toBeUndefined();
        expect(advancementChanges(player)).toBeUndefined();
        advancementsOf(player).grant('minecraft:story/root', 'done', '2026-11-28T12:00:00.000Z');

        const change = advancementChanges(player);
        expect(change?.reset).toBe(false);
        expect(change?.added.map(({ id }) => id).sort()).toEqual([
            'minecraft:story/iron',
            'minecraft:story/mine',
            'minecraft:story/root'
        ]);
        expect(change?.progress).toContainEqual({
            id: 'minecraft:story/root',
            criteria: [{ name: 'done', obtained: Date.parse('2026-11-28T12:00:00.000Z') }]
        });
        expect(advancementChanges(player)).toBeUndefined();
    });

    it('shows a returning player everything it may see at once, placed in its tab', () => {
        const player = playerNamed('shown-returning');
        advancementsOf(player).grant('minecraft:story/root', 'done');

        const change = advancementChanges(player);

        expect(change?.reset).toBe(true);
        const root = change?.added.find(({ id }) => id === 'minecraft:story/root');
        expect(root?.display).toMatchObject({ x: 0, y: 0, title: { translate: 'minecraft:story/root.title' } });
        expect(change?.added.find(({ id }) => id === 'minecraft:story/mine')?.display).toMatchObject({ x: 1, y: 0 });
        expect(change?.added.some(({ id }) => id === 'minecraft:recipes/stick')).toBe(false);
    });

    it('takes an advancement away once a revoke hides it', () => {
        const player = playerNamed('shown-revoked');
        advancementsOf(player).grant('minecraft:story/root', 'done');
        advancementChanges(player);

        advancementsOf(player).revoke('minecraft:story/root');

        expect([...(advancementChanges(player)?.removed ?? [])].sort()).toEqual([
            'minecraft:story/iron',
            'minecraft:story/mine',
            'minecraft:story/root'
        ]);
    });
});

describe('selectAdvancementsTab', () => {
    it('keeps a root that has a display, and tells only of a change', () => {
        const player = playerNamed('shown-tab');

        expect(selectAdvancementsTab(player, 'minecraft:story/root')).toEqual({ tab: 'minecraft:story/root' });
        expect(selectAdvancementsTab(player, 'minecraft:story/root')).toBeUndefined();
        expect(selectAdvancementsTab(player, 'minecraft:story/mine')).toEqual({ tab: null });
        expect(selectAdvancementsTab(player, 'minecraft:recipes/stick')).toBeUndefined();
    });
});
