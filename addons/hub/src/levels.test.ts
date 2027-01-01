import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG, readConfig } from './config.ts';
import type { LevelCommandState, LevelSection } from './levelCommands.ts';
import { runLevelCommand } from './levelCommands.ts';
import type { InventorySettings } from './levels.ts';
import { clearsOnArrival, isInside, levelFile, settingsFor } from './levels.ts';

const LOBBY = { id: '11111111-1111-4111-8111-111111111111', name: 'Lobby' };
const ARENA = { id: '22222222-2222-4222-8222-222222222222', name: 'arena' };
const SWORD = { slot: 0, item: 'minecraft:iron_sword' };

describe("the config file's levels", () => {
    it('reads an inventory and bounds, with the defaults of what they leave out', () => {
        const { levels, problems } = readConfig({
            levels: { arena: { inventory: { items: [SWORD] }, bounds: { min: { y: 60.7 } } } }
        });

        expect(problems).toEqual([]);
        expect(levels.get('arena')).toEqual({
            inventory: { clearOnArrival: false, clearOnLeave: false, items: [{ ...SWORD, amount: 1 }] },
            bounds: { dimension: 'minecraft:overworld', min: { y: 60 }, max: {} }
        });
    });

    it('leaves out an item it cannot place or that shares a slot, and names it', () => {
        const { levels, problems } = readConfig({
            levels: {
                arena: {
                    inventory: { items: [SWORD, SWORD, { slot: 36, item: 'a:b' }, { slot: 'head', item: 'helmet' }] }
                }
            }
        });

        expect(levels.get('arena')?.inventory?.items).toHaveLength(1);
        expect(problems).toEqual([
            '`levels.arena.inventory.items[1].slot` has an item already',
            '`levels.arena.inventory.items[2].slot` is not 0 to 35 or one of head, chest, legs, feet, offhand',
            '`levels.arena.inventory.items[3].item` is not an item id such as `minecraft:compass`'
        ]);
    });

    it('keeps no bounds rather than wrong ones, and the last good ones of a level with a typo', () => {
        const wrong = { levels: { arena: { bounds: { min: { x: 10 }, max: { x: 0 } } } } };
        expect(readConfig(wrong).levels.get('arena')).toEqual({});

        const good = readConfig({ levels: { arena: { bounds: { max: { y: 100 } } } } });
        expect(readConfig(wrong, good).levels.get('arena')).toEqual(good.levels.get('arena'));
    });

    it('changes one setting of a level while the other has a typo', () => {
        const entry = { inventory: { clearOnArrival: true }, bounds: { max: { y: 100 } } };
        const good = readConfig({ levels: { arena: entry } });
        const typo = { clearOnArrival: 'yes' };

        expect(readConfig({ levels: { arena: { inventory: typo } } }, good).levels.get('arena')).toEqual({
            inventory: good.levels.get('arena')?.inventory
        });
    });

    it('finds a level by name in any case, UUID, or as the lobby', () => {
        const at = (key: string) => readConfig({ levels: { [key]: { bounds: {} } } }).levels;

        expect(settingsFor(at('LOBBY'), LOBBY, false)).toHaveProperty('bounds');
        expect(settingsFor(at(LOBBY.id), LOBBY, false)).toHaveProperty('bounds');
        expect(settingsFor(at('hub:lobby'), LOBBY, true)).toHaveProperty('bounds');
        expect(settingsFor(at('hub:lobby'), ARENA, false)).toEqual({});
    });
});

describe('isInside', () => {
    it('counts both edge blocks as inside, and never stops at an axis without a limit', () => {
        const bounds = { dimension: 'minecraft:overworld', min: { x: -5, y: 60 }, max: { x: 5 } };

        expect(isInside(bounds, { x: 5.9, y: 60, z: 9999 })).toBe(true);
        expect(isInside(bounds, { x: -5, y: 300, z: 0 })).toBe(true);
        expect(isInside(bounds, { x: 6, y: 64, z: 0 })).toBe(false);
        expect(isInside(bounds, { x: 0, y: 59.9, z: 0 })).toBe(false);
    });
});

describe('clearsOnArrival', () => {
    const keep: InventorySettings = { clearOnArrival: false, clearOnLeave: false, items: [] };
    const leaves: InventorySettings = { ...keep, clearOnLeave: true };

    it('empties on every arrival with clearOnArrival', () => {
        const here = { ...keep, clearOnArrival: true };
        expect(clearsOnArrival({ here, from: undefined, moved: false, shared: false })).toBe(true);
    });

    it('takes what a player brings from a level that clears on leaving, and only where they bring it', () => {
        expect(clearsOnArrival({ here: undefined, from: leaves, moved: true, shared: true })).toBe(true);
        // Their own inventory waits for them here, so nothing of the other level's came along.
        expect(clearsOnArrival({ here: undefined, from: leaves, moved: true, shared: false })).toBe(false);
    });

    it('takes what a player left behind here on their last visit, and not what they bring from elsewhere', () => {
        expect(clearsOnArrival({ here: leaves, from: keep, moved: true, shared: false })).toBe(true);
        expect(clearsOnArrival({ here: leaves, from: keep, moved: true, shared: true })).toBe(false);
        // A login comes back to where the player already was.
        expect(clearsOnArrival({ here: leaves, from: undefined, moved: false, shared: false })).toBe(false);
    });
});

describe('/hub bounds and /hub inventory', () => {
    const run = (section: LevelSection, action: string, value?: string, more: Partial<LevelCommandState> = {}) =>
        runLevelCommand(
            section,
            {
                config: DEFAULT_CONFIG,
                raw: { lobby: 'Lobby' },
                level: LOBBY,
                isLobby: true,
                settings: {},
                selection: () => ({
                    dimension: 'minecraft:overworld',
                    min: { x: -9, y: 60, z: -9 },
                    max: { x: 9, y: 90, z: 9 }
                }),
                layout: () => [{ ...SWORD, amount: 1 }],
                ...more
            },
            action,
            value
        );

    it('limits the axes asked for to the selected box, under the lobby', () => {
        expect(run('bounds', 'set', 'xz')).toEqual({
            ok: true,
            message: 'Lobby keeps players from -9 any -9 to 9 any 9.',
            file: {
                lobby: 'Lobby',
                levels: { 'hub:lobby': { bounds: { min: { x: -9, z: -9 }, max: { x: 9, z: 9 } } } }
            }
        });
        expect(run('bounds', 'set', 'up').ok).toBe(false);
        expect(run('bounds', 'set', undefined, { selection: () => ({ problem: 'Select first.' }) })).toEqual({
            ok: false,
            message: 'Select first.'
        });
    });

    it('saves what a player holds and keeps the settings beside it', () => {
        const raw = { levels: { arena: { inventory: { clearOnArrival: true, items: [] } } } };
        const saved = run('inventory', 'save', undefined, { raw, level: ARENA, isLobby: false });

        expect(saved).toMatchObject({
            ok: true,
            file: { levels: { arena: { inventory: { clearOnArrival: true, items: [SWORD] } } } }
        });
        expect(run('inventory', 'save', undefined, { layout: () => undefined }).ok).toBe(false);
        expect(run('inventory', 'clearonleave', 'yes').ok).toBe(false);
    });
});

describe('a hand-written inventory with a typo in it', () => {
    it('keeps every item when a command changes one of its flags', () => {
        const items = [SWORD, { slot: 1, item: 'not an id' }];
        const raw = { levels: { arena: { inventory: { items } } } };
        const settings = readConfig(raw).levels.get('arena') ?? {};
        expect(settings.inventory?.items).toHaveLength(1);

        const state = { config: DEFAULT_CONFIG, raw, level: ARENA, isLobby: false, settings };
        const changed = runLevelCommand(
            'inventory',
            { ...state, selection: () => ({ problem: 'none' }), layout: () => undefined },
            'clearonleave',
            'true'
        );
        expect(changed).toMatchObject({ file: { levels: { arena: { inventory: { clearOnLeave: true, items } } } } });
    });

    it('takes the fixed items though another field is still wrong, when it never read whole', () => {
        const broken = readConfig({ levels: { arena: { inventory: { items: 'none', clearOnArrival: 'yes' } } } });
        const fixed = { levels: { arena: { inventory: { items: [SWORD], clearOnArrival: 'yes' } } } };

        expect(readConfig(fixed, broken).levels.get('arena')?.inventory?.items).toHaveLength(1);
    });

    it('falls back on what it was when the case of the name changed too', () => {
        const good = readConfig({ levels: { arena: { inventory: { clearOnArrival: true } } } });
        const typo = { levels: { Arena: { inventory: { clearOnArrival: 'yes' } } } };

        expect(readConfig(typo, good).levels.get('Arena')?.inventory?.clearOnArrival).toBe(true);
    });
});

describe('levelFile', () => {
    it("writes under the key that names the level already, and keeps the owner's other keys", () => {
        const raw = { note: 'mine', levels: { [ARENA.id]: { note: 'theirs', bounds: { min: {} } } } };

        expect(levelFile(raw, ARENA, false, 'bounds', undefined)).toEqual({
            note: 'mine',
            levels: { [ARENA.id]: { note: 'theirs' } }
        });
        expect(levelFile(raw, ARENA, false, 'inventory', { items: [] })).toMatchObject({
            levels: { [ARENA.id]: { note: 'theirs', bounds: { min: {} }, inventory: { items: [] } } }
        });
    });

    it('removes a setting from every key that names the level', () => {
        const bounds = { max: { y: 9 } };
        const raw = { levels: { Lobby: { bounds, note: 'mine' }, 'hub:lobby': { bounds }, arena: { bounds } } };

        expect(levelFile(raw, LOBBY, true, 'bounds', undefined)).toEqual({
            levels: { Lobby: { note: 'mine' }, 'hub:lobby': {}, arena: { bounds } }
        });
    });
});
