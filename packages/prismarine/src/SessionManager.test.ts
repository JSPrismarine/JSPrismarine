import { describe, expect, it } from 'vitest';

import type { SessionPlayer } from './player/sessionPlayers';
import SessionManager from './SessionManager';
import type ClientConnection from './network/ClientConnection';
import type PlayerSession from './player/PlayerSession';
import type { PlayerIdentity } from './playerIdentity';
import { STEVE, identityNamed } from './testing/sessionIdentity.test.helper';
import { stub } from './testing/stub.test.helper';

/** Who a test's player logged in as, unless it names someone else. */
const ALEX = identityNamed('Alex');

/** A connection whose session holds runtime id `id` and `identity`, for a player online or not. */
const connectionFor = (id: bigint, identity = ALEX, online = true) => {
    const player = stub<SessionPlayer>({});
    const session = stub<PlayerSession>({
        runtimeId: id,
        identity,
        isConnected: () => online,
        getPlayer: () => player
    });
    const connection = stub<ClientConnection>({ getPlayerSession: () => session });

    return { connection, player, session };
};

/** A connection whose session holds `identity`, with no login reservation. */
const joinedAs = (identity: PlayerIdentity) =>
    stub<ClientConnection>({ getPlayerSession: () => stub<PlayerSession>({ identity }) });

describe('SessionManager', () => {
    describe('announceEmotes', () => {
        it('returns each piece no player equipped before once, in order, for as long as the server runs', () => {
            const sessions = new SessionManager();

            expect(sessions.announceEmotes(['a', 'b'])).toEqual(['a', 'b']);
            expect(sessions.announceEmotes(['b', 'c', 'c', 'a', 'd'])).toEqual(['c', 'd']);
            expect(sessions.announceEmotes(['a'])).toEqual([]);
            expect(sessions.announceEmotes([])).toEqual([]);
        });
    });

    describe('getPlayerById', () => {
        it('finds the online player with that runtime id', () => {
            const manager = new SessionManager();
            const { connection, player } = connectionFor(7n);
            manager.add(1, connection);

            expect(manager.getPlayerById(7n)).toBe(player);
        });

        it('returns null for an id nobody has, rather than throwing', () => {
            // It asserted, so asking after a player who had just left took the caller down.
            const manager = new SessionManager();
            manager.add(1, connectionFor(7n).connection);

            expect(manager.getPlayerById(8n)).toBeNull();
        });

        it('finds the session by the id it holds, and nobody who is not online', () => {
            const manager = new SessionManager();
            const online = connectionFor(7n);
            manager.add(1, online.connection);
            manager.add(2, connectionFor(8n, ALEX, false).connection);

            expect(manager.sessionOf(7n)).toBe(online.session);
            expect(manager.sessionOf(8n)).toBeNull();
            expect(manager.getPlayerById(8n)).toBeNull();
        });
    });

    describe('findPlayer', () => {
        it("matches the name or XUID its session's identity holds", () => {
            const manager = new SessionManager();
            const alex = connectionFor(7n);
            const steve = connectionFor(8n, { ...identityNamed('Steve', 'b'), xuid: '2535400000000001' });
            manager.add(1, alex.connection);
            manager.add(2, steve.connection);

            expect(manager.findPlayer({ name: 'Alex' })).toBe(alex.player);
            expect(manager.findPlayer({ xuid: '2535400000000001' })).toBe(steve.player);
            expect(manager.getPlayerByExactName('Steve')).toBe(steve.player);
            expect(manager.findSession({ name: 'Steve' })).toBe(steve.session);
        });

        it('matches nobody by an empty XUID', () => {
            // A player with no XUID holds an empty one, which names no account.
            const manager = new SessionManager();
            manager.add(1, connectionFor(7n).connection);

            expect(manager.findPlayer({ xuid: '' })).toBeNull();
        });
    });

    describe('claimIdentity', () => {
        const steve: PlayerIdentity = {
            name: 'Steve',
            xuid: '2535400000000001',
            uuid: 'a',
            subject: { kind: 'xbox', xuid: '2535400000000001' }
        };

        it('replaces a joined player of the same account by the identity its session holds', () => {
            const manager = new SessionManager();
            const joined = joinedAs({ ...steve, uuid: 'b' });
            const stranger = joinedAs({
                name: 'Alex',
                xuid: '2535400000000002',
                uuid: 'c',
                subject: { kind: 'xbox', xuid: '2535400000000002' }
            });
            const login = stub<ClientConnection>({ getPlayerSession: () => null });
            manager.add(1, joined);
            manager.add(2, stranger);
            manager.add(3, login);

            const replaced = manager.claimIdentity(login, steve, Promise.resolve());

            expect(replaced).toEqual([{ connection: joined, joined: null }]);
        });

        it('hands a later login the join of a connection an earlier login replaced', () => {
            const manager = new SessionManager();
            const first = joinedAs(steve);
            const second = stub<ClientConnection>({ getPlayerSession: () => null });
            const third = stub<ClientConnection>({ getPlayerSession: () => null });
            manager.add(1, first);
            manager.add(2, second);
            manager.add(3, third);
            const firstJoin = new Promise<void>(() => {});
            manager.reserveIdentity(first, steve);
            manager.claimIdentity(first, steve, firstJoin);

            // The second login shares only the name, the third only the XUID.
            expect(manager.claimIdentity(second, identityNamed(steve.name, 'b'), Promise.resolve())).toEqual([
                { connection: first, joined: firstJoin }
            ]);
            expect(manager.claimIdentity(third, { ...steve, name: 'Other', uuid: 'c' }, Promise.resolve())).toEqual([
                { connection: first, joined: firstJoin }
            ]);

            manager.remove(1);
            manager.add(1, first);
            expect(manager.claimIdentity(third, { ...steve, name: 'Other', uuid: 'c' }, Promise.resolve())).toEqual([
                { connection: first, joined: null }
            ]);
        });

        it('replaces a player whose saved record key another login would share', () => {
            const manager = new SessionManager();
            const joined = joinedAs(steve);
            const login = stub<ClientConnection>({ getPlayerSession: () => null });
            manager.add(1, joined);
            manager.add(2, login);

            // An offline login named after Steve's XUID, with none of its own, files its record
            // under Steve's key.
            expect(manager.claimIdentity(login, identityNamed(steve.xuid, 'b'), Promise.resolve())).toEqual([
                { connection: joined, joined: null }
            ]);
        });

        it('replaces nobody for a connection that has no session yet', () => {
            const manager = new SessionManager();
            const other = stub<ClientConnection>({ getPlayerSession: () => null });
            const login = stub<ClientConnection>({ getPlayerSession: () => null });
            manager.add(1, other);
            manager.add(2, login);

            expect(manager.claimIdentity(login, steve, Promise.resolve())).toEqual([]);
        });
    });
});

describe('SessionManager split screen players', () => {
    /** A split screen player's connection on `primary`, whose session holds runtime id `id`. */
    const subClientOn = (primary: ClientConnection, id: bigint, identity: PlayerIdentity) => {
        const { session } = connectionFor(id, identity);
        const connection = stub<ClientConnection>({ getPlayerSession: () => session, getPrimary: () => primary });
        return { connection, session };
    };

    it("counts a split screen player's session as an online player until it is released", () => {
        const manager = new SessionManager();
        const primary = connectionFor(1n);
        manager.add(1, primary.connection);
        const sub = subClientOn(primary.connection, 2n, STEVE);
        manager.addSubClient(sub.connection);

        expect(manager.getSessions()).toEqual([primary.session, sub.session]);
        expect(manager.sessionOf(2n)).toBe(sub.session);

        manager.release(sub.connection);

        expect(manager.getSessions()).toEqual([primary.session]);
    });

    it("lets a login replace a split screen player of the same account, and forgets its claim with its primary's connection", () => {
        const manager = new SessionManager();
        const primary = connectionFor(1n);
        manager.add(1, primary.connection);
        const sub = subClientOn(primary.connection, 2n, STEVE);
        manager.addSubClient(sub.connection);
        manager.reserveIdentity(sub.connection, STEVE);

        const elsewhere = stub<ClientConnection>({ getPlayerSession: () => null });
        expect(manager.claimIdentity(elsewhere, STEVE, Promise.resolve()).map(({ connection }) => connection)).toEqual([
            sub.connection
        ]);

        manager.reserveIdentity(sub.connection, STEVE);
        manager.remove(1);
        expect(manager.holdsIdentity(sub.connection)).toBe(false);
    });
});
