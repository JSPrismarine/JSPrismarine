import { describe, expect, it } from 'vitest';

import { LOBBY_ID, readConfig } from './config.ts';
import type { AddonDestination, Visitor } from './destinations.ts';
import { LOBBY_NAME, readRegistration, resolveDestinations, sameTarget, visibleTo } from './destinations.ts';

const LOBBY = 'lobby-uuid';

/** A destination a pack registered, leading to a level. */
const addon = (id: string, fields: Partial<AddonDestination> = {}): AddonDestination => ({
    id,
    name: id,
    target: { level: id.split(':')[1] ?? id, toSpawn: false },
    ...fields
});

/** A visitor in `here` who holds the nodes given. */
const visitor = (here: string, nodes: readonly string[] = []): Visitor => ({
    id: '-1',
    has: (node) => nodes.includes(node),
    isHere: (level) => level === here
});

describe('resolveDestinations', () => {
    it('lists the lobby, then the config file, then the addons, when nothing sets an order', () => {
        const config = readConfig({ destinations: { survival: { name: 'Survival', level: 'survival' } } });
        const all = resolveDestinations(config, LOBBY, [addon('rpg:town')]);
        expect(all.map(({ id, source }) => [id, source])).toEqual([
            [LOBBY_ID, 'hub'],
            ['survival', 'config'],
            ['rpg:town', 'addon']
        ]);
        expect(all[0]).toMatchObject({ name: LOBBY_NAME, target: { level: LOBBY, toSpawn: true } });
    });

    it('sorts by order, lowest first', () => {
        const config = readConfig({ destinations: { last: { name: 'Last', level: 'x', order: 50 } } });
        const all = resolveDestinations(config, LOBBY, [addon('rpg:first', { order: -1 })]);
        expect(all.map(({ id }) => id)).toEqual(['rpg:first', LOBBY_ID, 'last']);
    });

    it("applies a config override over an addon's destination, adding its permission to the addon's", () => {
        const config = readConfig({
            destinations: { 'rpg:town': { name: 'Town', order: -5, hidden: true, permission: 'hub.town' } }
        });
        const [town] = resolveDestinations(config, LOBBY, [addon('rpg:town', { permission: 'rpg.play' })]);
        expect(town).toMatchObject({
            id: 'rpg:town',
            name: 'Town',
            order: -5,
            hidden: true,
            permissions: ['rpg.play', 'hub.town'],
            overridden: true
        });
    });

    it('overrides the lobby like an addon destination', () => {
        const config = readConfig({ destinations: { [LOBBY_ID]: { name: 'Spawn' } } });
        expect(resolveDestinations(config, LOBBY, [])[0]).toMatchObject({
            id: LOBBY_ID,
            name: 'Spawn',
            overridden: true
        });
    });

    it("does not let a config destination's id collide with an addon's", () => {
        const config = readConfig({ destinations: { town: { name: 'Config town', level: 'a' } } });
        const ids = resolveDestinations(config, LOBBY, [addon('rpg:town')]).map(({ id }) => id);
        expect(ids).toEqual([LOBBY_ID, 'town', 'rpg:town']);
    });
});

describe('visibleTo', () => {
    it('leaves out hidden destinations, ones whose nodes the player lacks, and the level the player is in', () => {
        const config = readConfig({
            destinations: {
                open: { name: 'Open', level: 'open' },
                staff: { name: 'Staff', level: 'staff', permission: 'hub.staff' },
                secret: { name: 'Secret', level: 'secret', hidden: true }
            }
        });
        const all = resolveDestinations(config, LOBBY, []);
        expect(visibleTo(all, visitor(LOBBY)).map(({ id }) => id)).toEqual(['open']);
        expect(visibleTo(all, visitor('open', ['hub.staff'])).map(({ id }) => id)).toEqual([LOBBY_ID, 'staff']);
    });

    it("asks a pack's check with the player's id, and leaves the destination out when the check throws", () => {
        const asked: string[] = [];
        const all = resolveDestinations(readConfig(undefined), LOBBY, [
            addon('rpg:yes', { canVisit: (id) => (asked.push(id), true) }),
            addon('rpg:no', { canVisit: () => false }),
            addon('rpg:gone', {
                canVisit: () => {
                    throw new TypeError('the pack stopped');
                }
            })
        ]);
        expect(visibleTo(all, visitor(LOBBY)).map(({ id }) => id)).toEqual(['rpg:yes']);
        expect(asked).toEqual(['-1']);
    });
});

describe('readRegistration', () => {
    it('takes a level destination as plain data', () => {
        const read = readRegistration({ id: 'rpg:town', name: 'Town', level: 'town', toSpawn: true }, undefined, null);
        expect(read).toEqual({
            ok: true,
            destination: { id: 'rpg:town', name: 'Town', target: { level: 'town', toSpawn: true } }
        });
    });

    it("takes a travel callback in place of a level, and calls it with the player's id", () => {
        const travelled: string[] = [];
        const read = readRegistration(
            { id: 'worlds:mine', name: 'My world' },
            (id: string) => travelled.push(id),
            undefined
        );
        if (!('ok' in read)) throw new TypeError(read.problem);
        const { target } = read.destination;
        if (!('travel' in target)) throw new TypeError('the destination has a level');
        target.travel('-7');
        expect(travelled).toEqual(['-7']);
    });

    it.each([
        [{ id: 'nonamespace', name: 'x', level: 'x' }, 'namespace:name'],
        [{ id: 'hub:lobby', name: 'x', level: 'x' }, "hub's own"],
        [{ id: 'rpg:x', level: 'x' }, 'needs a name'],
        [{ id: 'rpg:x', name: 'x' }, 'needs a level or a travel callback'],
        [{ id: 'rpg:x', name: 'x', level: 'x', permission: 'not a node' }, 'permission']
    ])('refuses %j', (definition, problem) => {
        const read = readRegistration(definition, undefined, undefined);
        expect('problem' in read && read.problem).toContain(problem);
    });
});

describe('sameTarget', () => {
    it('matches a level reached the same way, and only the same callback', () => {
        const travel = (): void => {};
        expect(sameTarget({ level: 'a', toSpawn: false }, { level: 'a', toSpawn: false })).toBe(true);
        expect(sameTarget({ level: 'a', toSpawn: false }, { level: 'b', toSpawn: false })).toBe(false);
        expect(sameTarget({ level: 'a', toSpawn: false }, { level: 'a', toSpawn: true })).toBe(false);
        expect(sameTarget({ travel }, { travel })).toBe(true);
        expect(sameTarget({ travel }, { travel: () => {} })).toBe(false);
        expect(sameTarget({ travel }, { level: 'a', toSpawn: false })).toBe(false);
    });
});
