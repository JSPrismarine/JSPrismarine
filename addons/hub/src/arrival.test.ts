import { describe, expect, it } from 'vitest';

import type { Arrival } from './arrival.ts';
import { sendsToLobby } from './arrival.ts';

/** A returning player's login in a level that is neither the lobby nor the entry level. */
const LOGIN: Arrival = {
    inLobby: false,
    inEntry: false,
    firstTimeInEntry: false,
    cause: 'join',
    alwaysStartInLobby: false
};

describe('sendsToLobby', () => {
    it('never moves a player who is in the lobby', () => {
        expect(
            sendsToLobby({ ...LOGIN, inLobby: true, inEntry: true, firstTimeInEntry: true, alwaysStartInLobby: true })
        ).toBe(false);
    });

    it('sends a new player from the entry level to a lobby elsewhere', () => {
        expect(sendsToLobby({ ...LOGIN, inEntry: true, firstTimeInEntry: true })).toBe(true);
        expect(sendsToLobby({ ...LOGIN, inEntry: true })).toBe(false);
    });

    it('leaves a returning player where they logged out, unless every login starts in the lobby', () => {
        expect(sendsToLobby(LOGIN)).toBe(false);
        expect(sendsToLobby({ ...LOGIN, alwaysStartInLobby: true })).toBe(true);
    });

    it('leaves a player a move brought, even to the entry level for the first time', () => {
        const moved: Arrival = { ...LOGIN, cause: 'transfer', alwaysStartInLobby: true };
        expect(sendsToLobby(moved)).toBe(false);
        expect(sendsToLobby({ ...moved, inEntry: true, firstTimeInEntry: true })).toBe(false);
    });
});
