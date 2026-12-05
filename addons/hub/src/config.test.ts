import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG, DEFAULT_SELECTOR, configFile, isPermissionNode, readConfig } from './config.ts';

describe('readConfig', () => {
    it('gives a file-less server the entry level as lobby, the default selector and no destinations', () => {
        const config = readConfig(undefined);
        expect(config.lobby).toBeUndefined();
        expect(config.alwaysStartInLobby).toBe(false);
        expect(config.selector).toEqual(DEFAULT_SELECTOR);
        expect(config.destinations.size).toBe(0);
    });

    it('reads a destination of its own and an override of an addon, in file order', () => {
        const config = readConfig({
            lobby: 'lobby',
            alwaysStartInLobby: true,
            selector: { item: 'minecraft:clock', slot: 0 },
            destinations: {
                survival: { name: 'Survival', level: 'survival', permission: 'hub.survival', order: 5 },
                'hearthlands:main': { name: 'Hearthlands', hidden: true }
            }
        });
        expect(config.lobby).toBe('lobby');
        expect(config.alwaysStartInLobby).toBe(true);
        expect(config.selector).toEqual({ ...DEFAULT_SELECTOR, item: 'minecraft:clock', slot: 0 });
        expect([...config.destinations]).toEqual([
            [
                'survival',
                { kind: 'destination', name: 'Survival', level: 'survival', permission: 'hub.survival', order: 5 }
            ],
            ['hearthlands:main', { kind: 'override', name: 'Hearthlands', hidden: true }]
        ]);
        expect(config.problems).toEqual([]);
    });

    it('turns the selector item off with false', () => {
        expect(readConfig({ selector: false }).selector).toBeUndefined();
    });

    it('leaves out a destination without a level or a name, and an override that changes the target', () => {
        const config = readConfig({
            destinations: {
                nowhere: { name: 'Nowhere' },
                nameless: { level: 'world' },
                'pack:dest': { level: 'elsewhere', name: 'Kept' },
                'Bad Id': { name: 'x', level: 'y' }
            }
        });
        expect([...config.destinations.keys()]).toEqual(['pack:dest']);
        expect(config.destinations.get('pack:dest')).toEqual({ kind: 'override', name: 'Kept' });
        expect(config.problems).toHaveLength(4);
    });

    it('keeps the last good value of an entry that has a problem now', () => {
        const good = readConfig({ destinations: { arena: { name: 'Arena', level: 'arena' } } });
        const typo = readConfig({ destinations: { arena: { name: 'Arena', level: 'arena', order: 'first' } } }, good);
        expect(typo.destinations.get('arena')).toEqual(good.destinations.get('arena'));
        expect(typo.problems).toEqual(['`destinations.arena.order` is not a number']);
    });

    it('keeps the last config when the file is not an object', () => {
        const good = readConfig({ lobby: 'lobby' });
        const broken = readConfig([1, 2], good);
        expect(broken.lobby).toBe('lobby');
        expect(broken.problems).toHaveLength(1);
    });

    it('keeps the last lobby, login setting and selector when the file breaks them', () => {
        const good = readConfig({ lobby: 'lobby', alwaysStartInLobby: true, selector: { slot: 0 } });
        const typo = readConfig({ lobby: 42, alwaysStartInLobby: 'yes', selector: { slot: 9 } }, good);
        expect(typo.lobby).toBe('lobby');
        expect(typo.alwaysStartInLobby).toBe(true);
        expect(typo.selector).toEqual(good.selector);
        expect(typo.problems).toHaveLength(3);
    });

    it('never opens a destination to everyone because its permission cannot be read', () => {
        const config = readConfig({
            destinations: {
                staff: { name: 'Staff', level: 'staff', permission: 42 },
                'rpg:town': { name: 'Town', permission: 'not a node' }
            }
        });
        expect(config.destinations.has('staff')).toBe(false);
        expect(config.destinations.get('rpg:town')).toEqual({ kind: 'override', name: 'Town', hidden: true });
    });

    it('keeps an unreadable permission closed on reload rather than the last open entry', () => {
        const open = readConfig({
            destinations: { staff: { name: 'Staff', level: 'staff' }, 'rpg:town': { name: 'Town' } }
        });
        const broken = readConfig(
            {
                destinations: {
                    staff: { name: 'Staff', level: 'staff', permission: null },
                    'rpg:town': { permission: 7 }
                }
            },
            open
        );
        expect(broken.destinations.has('staff')).toBe(false);
        expect(broken.destinations.get('rpg:town')).toEqual({ kind: 'override', hidden: true });
    });

    it('gives the defaults back when the file goes away', () => {
        expect(readConfig(undefined, readConfig({ lobby: 'lobby' }))).toBe(DEFAULT_CONFIG);
    });
});

describe('configFile', () => {
    it('keeps the keys of a written entry the hub does not read, and drops a field the entry cleared', () => {
        const raw = { destinations: { arena: { name: 'A', level: 'a', icon: 'textures/x', note: 'for events' } } };
        const file = configFile(raw, new Map([['arena', { kind: 'destination', name: 'B', level: 'a' } as const]]));
        expect(file.destinations).toEqual({ arena: { note: 'for events', name: 'B', level: 'a' } });
    });

    it("writes and removes entries and keeps the owner's other keys and unread entries in order", () => {
        const raw = {
            lobby: 'lobby',
            destinations: { first: { name: 'First', level: 'a' }, broken: 42, last: { name: 'Last', level: 'b' } }
        };
        const file = configFile(
            raw,
            new Map([
                ['first', { kind: 'destination', name: 'First!', level: 'a' } as const],
                ['last', undefined]
            ])
        );
        // The JSON text shows the key order, which `toEqual` ignores.
        expect(JSON.stringify(file)).toBe(
            JSON.stringify({ lobby: 'lobby', destinations: { first: { name: 'First!', level: 'a' }, broken: 42 } })
        );
    });
});

describe('isPermissionNode', () => {
    it("accepts the nodes the server's permission files accept, negations aside", () => {
        for (const node of ['hub.staff', 'rpg.*', '*', 'rpg:play', 'a.b_c-d'])
            expect(isPermissionNode(node), node).toBe(true);
        for (const node of ['', 'a..b', '*.a', 'a b', '-hub.staff', '.a'])
            expect(isPermissionNode(node), node).toBe(false);
    });
});
