import { describe, expect, it } from 'vitest';

import { EXCHANGE_LEFTOVERS, EXCHANGE_SCENARIOS } from './scenarios';

const leftover = (what: string) => {
    const found = EXCHANGE_LEFTOVERS.find((each) => each.what === what);
    if (found === undefined) throw new Error(`no leftover ${what}`);
    return found;
};

const OWN = 7n;

describe('the state no exchange scenario may start recording from', () => {
    it("holds a ride's seat on the player until it is back to a seat that never rode", () => {
        const seat = leftover('a seat from an earlier ride');
        const own = { runtimeEntityId: OWN };
        expect(seat.leaves({ 'metadata.58': 181 }, own, OWN)).toBe(true);
        expect(seat.leaves({ 'metadata.56': { x: 0, y: 2.32, z: -0.2 } }, own, OWN)).toBe(true);
        expect(seat.leaves({ 'metadata.56': { x: 0, y: 0, z: 0 }, 'metadata.58': 0 }, own, OWN)).toBe(false);
        // Another actor's seat, and a packet about something else, say nothing of the player's.
        expect(seat.leaves({ 'metadata.58': 181 }, { runtimeEntityId: 9n }, OWN)).toBeUndefined();
        expect(seat.leaves({}, own, OWN)).toBeUndefined();
    });

    it("holds a spawn point of the player's own until the player is told the world spawn", () => {
        const spawn = leftover('a spawn point of its own');
        const at = (key: string, x: number, y: number, z: number) => ({
            [`${key}.x`]: x,
            [`${key}.y`]: y,
            [`${key}.z`]: z
        });
        const worldSpawn = at('position', 0, -60, 0);
        const none = -(2 ** 31);
        // Bedrock Dedicated Server keeps the old position and names the bed as the block.
        expect(spawn.leaves({ type: 0, ...worldSpawn, ...at('blockPosition', 0, -59, 2) }, {}, OWN)).toBe(true);
        // JSPrismarine names the bed as both.
        expect(
            spawn.leaves({ type: 0, ...at('position', 0, -59, 2), ...at('blockPosition', 0, -59, 2) }, {}, OWN)
        ).toBe(true);
        // `spawnpoint` at the world spawn, as each server words it.
        expect(spawn.leaves({ type: 0, ...worldSpawn, ...at('blockPosition', none, none, none) }, {}, OWN)).toBe(false);
        expect(spawn.leaves({ type: 0, ...worldSpawn, ...at('blockPosition', 0, -60, 0) }, {}, OWN)).toBe(false);
        expect(spawn.leaves({ type: 1, ...worldSpawn, ...at('blockPosition', 0, -59, 2) }, {}, OWN)).toBeUndefined();
    });

    it('starts every ride from a player that joined again, since a ride leaves its seat', () => {
        const rides = EXCHANGE_SCENARIOS.filter(({ subjects }) =>
            Object.values(subjects).some((fields) => fields.includes('link.type'))
        );
        expect(rides.length).toBeGreaterThan(0);
        expect(rides.filter(({ rejoins }) => rejoins !== true).map(({ id }) => id)).toEqual([]);
    });
});
