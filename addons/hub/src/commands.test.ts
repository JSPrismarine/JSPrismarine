import { describe, expect, it } from 'vitest';

import type { CommandState, DestinationAction, Outcome } from './commands.ts';
import { ORDER_STEP, runDestinationCommand } from './commands.ts';
import { LOBBY_ID, readConfig } from './config.ts';
import type { AddonDestination } from './destinations.ts';
import { resolveDestinations } from './destinations.ts';

const TOWN: AddonDestination = { id: 'rpg:town', name: 'Town', target: { level: 'town', toSpawn: false } };

/** The state a command sees with this file and the town registered. */
const stateOf = (raw: unknown): CommandState => {
    const config = readConfig(raw);
    return { config, raw, destinations: resolveDestinations(config, 'lobby', [TOWN]) };
};

const run = (raw: unknown, action: DestinationAction, ...args: (string | undefined)[]): Outcome =>
    runDestinationCommand(stateOf(raw), action, args[0], args[1], args[2]);

/** The file a command wrote, read back the way the hub reads it. */
const written = (outcome: Outcome) => {
    if (!outcome.ok || outcome.file === undefined) throw new TypeError(`nothing was written: ${outcome.message}`);
    return readConfig(outcome.file);
};

describe('/hub destination', () => {
    it("adds a destination of the file's own, named by its id unless given a name", () => {
        const config = written(run({ lobby: 'lobby' }, 'add', 'arena', 'arena_level'));
        expect(config.lobby).toBe('lobby');
        expect(config.destinations.get('arena')).toEqual({ kind: 'destination', name: 'arena', level: 'arena_level' });
        expect(written(run({}, 'add', 'arena', 'a', 'The Arena')).destinations.get('arena')).toMatchObject({
            name: 'The Arena'
        });
    });

    it('refuses to add a destination without a level or with a blank name, which the file could not read back', () => {
        expect(run({}, 'add', 'arena', '').ok).toBe(false);
        expect(run({}, 'add', 'arena', 'a', ' ').ok).toBe(false);
    });

    it('refuses an empty icon, which none clears', () => {
        const raw = { destinations: { arena: { name: 'A', level: 'a', icon: 'textures/x' } } };
        expect(run(raw, 'edit', 'arena', 'icon', '').ok).toBe(false);
        expect(written(run(raw, 'edit', 'arena', 'icon', 'none')).destinations.get('arena')).not.toHaveProperty('icon');
    });

    it("refuses to add an id that is taken or that names an addon's destination", () => {
        expect(run({ destinations: { arena: { name: 'A', level: 'a' } } }, 'add', 'arena', 'b').ok).toBe(false);
        expect(run({}, 'add', 'rpg:town', 'b').ok).toBe(false);
    });

    it("removes the file's own destination, and hides an addon's with an override", () => {
        const raw = { destinations: { arena: { name: 'A', level: 'a' } } };
        expect(written(run(raw, 'remove', 'arena')).destinations.has('arena')).toBe(false);
        expect(written(run(raw, 'remove', 'rpg:town')).destinations.get('rpg:town')).toEqual({
            kind: 'override',
            hidden: true
        });
    });

    it("drops an addon destination's override on reset", () => {
        const raw = { destinations: { 'rpg:town': { hidden: true } } };
        expect(written(run(raw, 'reset', 'rpg:town')).destinations.size).toBe(0);
        expect(run({}, 'reset', 'rpg:town').ok).toBe(false);
    });

    it("edits the file's own destination in place, and an addon's through an override", () => {
        const raw = { destinations: { arena: { name: 'A', level: 'a' } } };
        expect(written(run(raw, 'edit', 'arena', 'tospawn', 'true')).destinations.get('arena')).toMatchObject({
            toSpawn: true
        });
        expect(written(run(raw, 'edit', 'arena', 'level', 'b')).destinations.get('arena')).toMatchObject({
            level: 'b'
        });
        expect(written(run(raw, 'edit', 'rpg:town', 'name', 'Old Town')).destinations.get('rpg:town')).toEqual({
            kind: 'override',
            name: 'Old Town'
        });
        expect(written(run(raw, 'edit', LOBBY_ID, 'permission', 'hub.lobby')).destinations.get(LOBBY_ID)).toEqual({
            kind: 'override',
            permission: 'hub.lobby'
        });
    });

    it("clears a field with none, and refuses to change where an addon's destination leads", () => {
        const raw = { destinations: { arena: { name: 'A', level: 'a', description: 'Fight' } } };
        expect(written(run(raw, 'edit', 'arena', 'description', 'none')).destinations.get('arena')).not.toHaveProperty(
            'description'
        );
        expect(run(raw, 'edit', 'rpg:town', 'level', 'elsewhere').ok).toBe(false);
        expect(run(raw, 'edit', 'arena', 'order', 'soon').ok).toBe(false);
        expect(run(raw, 'edit', 'arena', 'colour', 'red').ok).toBe(false);
    });

    it('moves a destination to a position, renumbering the orders that change and overriding addons', () => {
        const raw = { destinations: { arena: { name: 'A', level: 'a' } } };
        // Before: the lobby, arena, the town. After: the town, the lobby, arena.
        const config = written(run(raw, 'move', 'rpg:town', '1'));
        const all = resolveDestinations(config, 'lobby', [TOWN]);
        expect(all.map(({ id }) => id)).toEqual(['rpg:town', LOBBY_ID, 'arena']);
        expect(config.destinations.get('rpg:town')).toEqual({ kind: 'override', order: ORDER_STEP });
        expect(run(raw, 'move', 'rpg:town', '4').ok).toBe(false);
    });

    it("writes an order the file holds wrongly, even when the hub kept the entry's last good order", () => {
        const good = readConfig({ destinations: { arena: { name: 'A', level: 'a', order: 20 } } });
        const raw = { destinations: { arena: { name: 'A', level: 'a', order: 'first' } } };
        const config = readConfig(raw, good);
        const state: CommandState = { config, raw, destinations: resolveDestinations(config, 'lobby', []) };
        // The lobby at 0 then the arena at 20; moving the arena second keeps it there, but the file
        // must say so, since after a restart nothing remembers the 20.
        const outcome = runDestinationCommand(state, 'move', 'arena', '2', undefined);
        expect(written(outcome).destinations.get('arena')).toMatchObject({ order: 2 * ORDER_STEP });
        expect(readConfig(outcome.ok ? outcome.file : undefined).problems).toEqual([]);
    });

    it('lists every destination with its source, and overrides that apply to nothing', () => {
        const outcome = run(
            {
                destinations: {
                    arena: { name: 'Arena', level: 'a' },
                    'rpg:town': { name: 'Old Town' },
                    'gone:x': { hidden: true }
                }
            },
            'list'
        );
        expect(outcome.ok).toBe(true);
        const lines = outcome.message.split('\n');
        expect(lines).toHaveLength(4);
        expect(lines[0]).toContain(`(${LOBBY_ID}, to lobby spawn) [hub]`);
        expect(lines[1]).toContain('(arena, to a) [config]');
        expect(lines[2]).toContain('(rpg:town, to town) [addon, overridden]');
        expect(lines[3]).toContain('gone:x');
    });
});
