import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { Logger } from '@jsprismarine/logger';
import BossEventPacket, {
    BossBarColor,
    BossEventUpdateType
} from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BuildPlatform } from '@jsprismarine/minecraft';
import { InetAddress } from '@jsprismarine/raknet';
import type { PlayerIdentity } from '../playerIdentity';
import { AccountLinks } from '../identity/AccountLinks';
import { UserCache } from '../identity/UserCache';
import { PlayerStore } from '../playerStore/PlayerStore';
import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';
import Device from '../utils/Device';
import type ClientConnection from '../network/ClientConnection';
import { ServerStatus } from '../network/ServerStatus';
import type PlayerSession from '../player/PlayerSession';
import { PermissionManager } from '../permission/PermissionManager';
import type Server from '../Server';
import type SessionManager from '../SessionManager';
import { testKernel } from '../testing/kernel.test.helper';
import { identityNamed } from '../testing/sessionIdentity.test.helper';
import { stub } from '../testing/stub.test.helper';
import type { Config } from '../config/Config';
import type { WorldData } from '../config/JsonConfigTypes';
import type { World } from '../world/World';
import type { Level } from '../world/Level';
import { DEFAULT_CREATED_PRESET } from '../world/LevelRegistry';
import type WorldManager from '../world/WorldManager';
import { BedrockPresenter } from '../editions/bedrock/presenter/BedrockPresenter';
import {
    ScriptBossBarScreens,
    scriptLevelMembers,
    scriptPermissionMembers,
    scriptPlayerMembers,
    scriptPlayerStoreMembers,
    scriptServerMembers
} from './serverMembers';

/** A joined player's session that records the boss events it is sent and the sends it was handed. */
const viewer = (runtimeId: bigint, roundTripTime?: number) => {
    const sent: BossEventPacket[] = [];
    /** The actor of every boss event the player was sent. */
    const actors = new Set<bigint>();
    const pending: Promise<void>[] = [];
    /** The name each `setPlayerListName` asked for, the login name as undefined. */
    const listNames: (string | undefined)[] = [];
    /** The event type whose next sends fail, as a send to a congested connection can, and how many. */
    let failing: { eventType: BossEventUpdateType; times: number } | undefined;
    const send = async (packet: unknown): Promise<void> => {
        if (!(packet instanceof BossEventPacket)) return;
        if (failing !== undefined && packet.eventType === failing.eventType) {
            if (--failing.times === 0) failing = undefined;
            throw new TypeError('the connection dropped the packet');
        }
        sent.push(packet);
        actors.add(packet.targetActorId);
    };
    const session = stub<PlayerSession>({
        runtimeId,
        getRuntimeId: () => runtimeId,
        isConnected: () => true,
        setPlayerListName: async (name) => {
            listNames.push(name);
        },
        send,
        presenter: new BedrockPresenter({ sendDataPacket: send }),
        released: (sends) => void pending.push(sends),
        getConnection: () => stub<ClientConnection>({ getRoundTripTime: () => roundTripTime })
    });
    /** The events sent once every send handed over has settled, as type, title, fill and color, which a test then forgets. */
    const take = async () => {
        // A failed send can hand the session another, which is waited for too.
        while (pending.length > 0) await Promise.allSettled(pending.splice(0));
        return sent.splice(0).map((event) => [event.eventType, event.name, event.healthPercent, event.color]);
    };
    const fail = (eventType: BossEventUpdateType, times = 1) => {
        failing = { eventType, times };
    };
    return { session, take, actors, fail, listNames };
};

describe('ScriptBossBarScreens', () => {
    it('shows a player every bar the scripts give them at once, each bound to an actor of its own', async () => {
        // The bars draw their actors from a pool the other test files in this worker draw from too, so
        // the player's own id is one it never reaches.
        const own = 9_000_000_000n;
        const steve = viewer(own);
        const screens = new ScriptBossBarScreens((player) => (player === '9' ? steve.session : undefined));

        screens.show('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'green' });
        screens.show('9', 2, { text: 'Compass', progress: 1, color: 'yellow' });
        expect(await steve.take()).toEqual([
            [BossEventUpdateType.Add, 'TPS: 20', 0.25, BossBarColor.Green],
            [BossEventUpdateType.Add, 'Compass', 1, BossBarColor.Yellow]
        ]);
        // Neither bar is bound to the player's own entity, and they share no actor, so the client
        // keeps both on screen.
        expect(steve.actors.size).toBe(2);
        expect(steve.actors.has(own)).toBe(false);

        // A bar changes only itself.
        screens.update('9', 1, { text: 'TPS: 12', progress: 0.5, color: 'green' });
        expect(await steve.take()).toEqual([
            [BossEventUpdateType.UpdateName, 'TPS: 12', 0.25, BossBarColor.Green],
            [BossEventUpdateType.UpdatePercent, 'TPS: 12', 0.5, BossBarColor.Green]
        ]);

        screens.hide('9', 2);
        expect(await steve.take()).toEqual([[BossEventUpdateType.Remove, 'Compass', 1, BossBarColor.Yellow]]);
        screens.hide('9', 1);
        expect(await steve.take()).toEqual([[BossEventUpdateType.Remove, 'TPS: 12', 0.5, BossBarColor.Green]]);
    });

    it('sends the whole bar again after a send failed, though the next update asks for nothing new', async () => {
        const steve = viewer(9n);
        const screens = new ScriptBossBarScreens((player) => (player === '9' ? steve.session : undefined));
        screens.show('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'green' });
        await steve.take();

        steve.fail(BossEventUpdateType.Add);
        screens.update('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'red' });
        expect(await steve.take()).toEqual([[BossEventUpdateType.Remove, 'TPS: 20', 0.25, BossBarColor.Green]]);

        screens.update('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'red' });
        expect(await steve.take()).toEqual([
            [BossEventUpdateType.Remove, 'TPS: 20', 0.25, BossBarColor.Red],
            [BossEventUpdateType.Add, 'TPS: 20', 0.25, BossBarColor.Red]
        ]);
    });

    it('sends the last Remove again when it failed, so the bar leaves the screen', async () => {
        const steve = viewer(9n);
        const screens = new ScriptBossBarScreens((player) => (player === '9' ? steve.session : undefined));
        screens.show('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'green' });
        await steve.take();

        steve.fail(BossEventUpdateType.Remove);
        screens.hide('9', 1);

        expect(await steve.take()).toEqual([
            [BossEventUpdateType.Add, 'TPS: 20', 0.25, BossBarColor.Green],
            [BossEventUpdateType.Remove, 'TPS: 20', 0.25, BossBarColor.Green]
        ]);
        await steve.take();
        screens.hide('9', 1);
        expect(await steve.take()).toEqual([]);
    });

    it('sends the last Remove again on the next hide once every attempt failed', async () => {
        const steve = viewer(9n);
        const screens = new ScriptBossBarScreens((player) => (player === '9' ? steve.session : undefined));
        screens.show('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'green' });
        await steve.take();

        steve.fail(BossEventUpdateType.Remove, 3);
        screens.hide('9', 1);
        await steve.take();
        screens.hide('9', 1);

        expect((await steve.take()).at(-1)?.[0]).toBe(BossEventUpdateType.Remove);
    });

    it('does not let a failed Remove of one bar touch another', async () => {
        const steve = viewer(9n);
        const screens = new ScriptBossBarScreens((player) => (player === '9' ? steve.session : undefined));
        screens.show('9', 1, { text: 'TPS: 20', progress: 0.25, color: 'green' });
        screens.show('9', 2, { text: 'Arena', progress: 1, color: 'red' });
        await steve.take();

        steve.fail(BossEventUpdateType.Remove);
        screens.hide('9', 1);
        screens.update('9', 2, { text: 'Arena', progress: 0.5, color: 'red' });

        expect(await steve.take()).toEqual([
            [BossEventUpdateType.UpdatePercent, 'Arena', 0.5, BossBarColor.Red],
            [BossEventUpdateType.Add, 'TPS: 20', 0.25, BossBarColor.Green],
            [BossEventUpdateType.Remove, 'TPS: 20', 0.25, BossBarColor.Green]
        ]);
    });

    it('leaves alone a player without a session and a bar it does not have', async () => {
        const steve = viewer(9n);
        const screens = new ScriptBossBarScreens((player) => (player === '9' ? steve.session : undefined));

        screens.show('10', 1, { text: 'nobody', progress: 1, color: 'pink' });
        screens.update('9', 1, { text: 'nobody', progress: 1, color: 'pink' });
        screens.hide('9', 1);

        expect(await steve.take()).toEqual([]);
    });
});

describe('scriptServerMembers', () => {
    const server = (sessions: readonly PlayerSession[]) =>
        stub<Server>({
            getTPS: () => 18.75,
            getTPSAverages: () => [19.9, 19.5, 19],
            getLastTickMs: () => 61,
            getTickMs: () => 44.5,
            getSessionManager: () => stub<SessionManager>({ getSessions: () => [...sessions] }),
            getPermissionManager: () => stub<PermissionManager>(),
            getServerStatus: () => status
        });
    const status = new ServerStatus({
        motd: 'A JSPrismarine server',
        levelName: 'JSPrismarine',
        onlinePlayers: 1,
        maxPlayers: 20,
        protocol: 2193,
        version: '1.26.51',
        gamemode: 'survival'
    });

    it("reads the ticker's figures each time", () => {
        expect(scriptServerMembers(server([]), stub<Level>()).performance()).toMatchObject({
            tps: 18.75,
            tpsAverages: [19.9, 19.5, 19],
            lastTickMs: 61,
            averageTickMs: 44.5
        });
    });

    it("reads the heap's figures, used within allocated within the limit", () => {
        const { heapUsedBytes, heapAllocatedBytes, heapLimitBytes } = scriptServerMembers(
            server([]),
            stub<Level>()
        ).performance();

        expect(heapUsedBytes).toBeGreaterThan(0);
        expect(heapUsedBytes).toBeLessThanOrEqual(heapAllocatedBytes);
        expect(heapAllocatedBytes).toBeLessThanOrEqual(heapLimitBytes);
    });

    it("gives a player's round trip time from their connection, and undefined without one", () => {
        const members = scriptServerMembers(server([viewer(9n, 23.5).session, viewer(10n).session]), stub<Level>());

        expect([members.ping('9'), members.ping('10'), members.ping('11')]).toEqual([23.5, undefined, undefined]);
    });

    it('renames the player list entry of the player it names, and gives it back, through their session', () => {
        const steve = viewer(9n);
        const members = scriptServerMembers(server([steve.session]), stub<Level>());

        members.setPlayerListName('9', '§aSteve');
        members.resetPlayerListName('9');
        members.setPlayerListName('10', 'nobody');
        members.resetPlayerListName('10');

        expect(steve.listNames).toEqual(['§aSteve', undefined]);
    });

    it('changes the server status for each owner, reads its list fields, and takes an owner back', () => {
        const { serverList } = scriptServerMembers(server([]), stub<Level>());
        if (serverList === undefined) throw new TypeError('No serverList');
        const lobby = {};
        const ranks = {};

        serverList.update(lobby, { motd: '§aLobby', maxPlayers: 100 });
        serverList.update(ranks, { onlinePlayers: 64 });
        expect(serverList.current()).toStrictEqual({
            motd: '§aLobby',
            levelName: 'JSPrismarine',
            onlinePlayers: 64,
            maxPlayers: 100
        });
        expect(status.current()).toMatchObject({ motd: '§aLobby', onlinePlayers: 64, maxPlayers: 100 });

        // An icon is a PNG or drawn pixels; one that is neither is refused and changes nothing.
        serverList.update(ranks, { icon: { pixels: new Uint8Array(64 * 64 * 4) } });
        expect(serverList.current().icon).toMatch(/^data:image\/png;base64,/);
        expect(() => serverList.update(ranks, { icon: { png: Buffer.from('GIF') } })).toThrow('it is not a PNG');
        serverList.update(ranks, { icon: null });
        expect(serverList.current().icon).toBeUndefined();

        serverList.reset(lobby);
        serverList.reset(ranks);
        expect(serverList.current()).toStrictEqual({
            motd: 'A JSPrismarine server',
            levelName: 'JSPrismarine',
            onlinePlayers: 1,
            maxPlayers: 20
        });
    });

    it("puts a script's bar on the screen of the player it names", async () => {
        const steve = viewer(9n);
        const members = scriptServerMembers(server([steve.session]), stub<Level>());

        members.showBossBar('9', 1, { text: 'TPS: 20', progress: 1, color: 'yellow' });
        members.updateBossBar('9', 1, { text: 'TPS: 20', progress: 0.5, color: 'yellow' });
        members.hideBossBar('9', 1);

        expect((await steve.take()).map(([type]) => type)).toEqual([
            BossEventUpdateType.Add,
            BossEventUpdateType.UpdatePercent,
            BossEventUpdateType.Remove
        ]);
    });
});

describe('scriptPermissionMembers', () => {
    let directory: string;
    let permissions: PermissionManager;
    const steve = identityNamed('Steve', '00000000-0000-0000-0000-000000000007');
    const steveSession = stub<PlayerSession>({ identity: steve, getRuntimeId: () => 7n });
    const sessionOf = (player: string) => (player === '7' ? steveSession : undefined);

    beforeEach(async () => {
        directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-script-permissions-'));
        vi.stubEnv('JSP_DIR', directory);
        const logger = new Logger('error');
        permissions = new PermissionManager(
            {
                getLogger: () => logger,
                getSessionManager: () => stub<SessionManager>({ getSessions: () => [steveSession] }),
                getKernel: () => testKernel()
            },
            { watch: false }
        );
        await permissions.enable();
    });

    afterEach(async () => {
        await permissions.disable();
        vi.unstubAllEnvs();
        rmSync(directory, { recursive: true, force: true });
    });

    const members = () => scriptPermissionMembers(permissions, sessionOf, () => [steveSession]);

    it('reads a player through the manager and writes on its queue', async () => {
        const scripts = members();
        await permissions.createGroup('vip');
        await permissions.setGroupMeta('vip', 'prefix', '[VIP] ');
        await permissions.setGroupWeight('vip', 10);

        expect(scripts.has('7', 'minecraft.command.ban')).toBe(false);
        scripts.addToGroup('7', 'vip', '2030-01-01T00:00:00Z');
        scripts.grant('7', 'minecraft.command.kick');
        scripts.grantToGroup('vip', 'minecraft.command.ban');
        // A reload drains the queued writes and reads the file again, so what follows survived persistence.
        await permissions.reload();

        expect(scripts.has('7', 'minecraft.command.ban')).toBe(true);
        expect(scripts.has('7', 'minecraft.command.kick')).toBe(true);
        expect(scripts.groupsOf('7')).toEqual(['vip', 'default']);
        expect(scripts.primaryGroupOf('7')).toBe('vip');
        expect(scripts.metaOf('7', 'prefix')).toBe('[VIP] ');
        expect(scripts.weightOf('7')).toBe(10);
        expect(permissions.userOf(steve.subject)?.groups).toEqual([
            { group: 'vip', expires: '2030-01-01T00:00:00.000Z' }
        ]);

        scripts.revokeFromGroup('vip', 'minecraft.command.ban');
        scripts.revoke('7', 'minecraft.command.kick');
        scripts.removeFromGroup('7', 'vip');
        // A reload drains the queued writes and reads the file again, so what follows survived persistence.
        await permissions.reload();
        expect(scripts.has('7', 'minecraft.command.ban')).toBe(false);
        expect(scripts.groupsOf('7')).toEqual(['default']);
        expect(scripts.weightOf('7')).toBe(0);
    });

    it('throws at the call for a bad node, a bad expiry, a missing group or a player who left', () => {
        const scripts = members();

        expect(() => scripts.grant('7', 'bad node')).toThrow('not spelled');
        expect(() => scripts.grant('7', 'a.b', 'yesterday')).toThrow('ISO 8601');
        expect(() => scripts.grantToGroup('nobody', 'a.b')).toThrow('No permission group named "nobody"');
        expect(() => scripts.addToGroup('7', 'nobody')).toThrow('No permission group named "nobody"');
        expect(() => scripts.has('8', 'a.b')).toThrow('not found');
        expect(() => scripts.grant('8', 'a.b')).toThrow('not found');
        expect(permissions.userOf(steve.subject)).toBeUndefined();
    });

    it('names the user a change touched with their player while online, or the group, and nothing after a reload', async () => {
        const scripts = members();
        const changes: unknown[] = [];
        const stop = scripts.onChange((change) => void changes.push(change));

        await permissions.grantUser(steve, 'a.b');
        await permissions.grantUser(identityNamed('Alex', '00000000-0000-0000-0000-000000000008'), 'a.b');
        await permissions.createGroup('vip');
        await permissions.reload();
        stop();
        await permissions.createGroup('other');

        expect(changes).toEqual([
            { target: { name: 'Steve', player: '7' } },
            { target: { name: 'Alex' } },
            { target: { group: 'vip' } },
            {}
        ]);
    });
});

describe('scriptLevelMembers', () => {
    const lobby = stub<Level>({ id: '11111111-1111-4111-8111-111111111111', name: 'lobby' });
    const arena = stub<Level>({ id: '22222222-2222-4222-8222-222222222222', name: 'arena' });
    const archive = {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'archive',
        folder: 'archive',
        state: 'detached' as const,
        world: { seed: 1 }
    };
    const steve = stub<PlayerSession>({
        identity: identityNamed('Steve', '00000000-0000-0000-0000-000000000007'),
        getWorld: () => stub<World>({ getLevel: () => arena })
    });

    const members = (created: Array<{ name: string; world: WorldData }> = []) =>
        scriptLevelMembers(
            stub<Server>({
                getConfig: () =>
                    stub<Config>({
                        getPlayerDataGroups: () => [
                            {
                                name: 'games',
                                levels: ['Lobby', 'arena'],
                                share: new Set(['inventory', 'armor'] as const)
                            }
                        ]
                    }),
                getSessionManager: () => stub<SessionManager>({ getSessions: () => [steve] }),
                getWorldManager: () =>
                    stub<WorldManager>({
                        getEntryLevel: () => lobby,
                        arrivalOf: (session: PlayerSession) => (session === steve ? 'transfer' : 'join'),
                        getLevels: () => [lobby, arena],
                        getLevel: (name: string) => [lobby, arena].find((level) => level.name === name),
                        getLevelById: (id: string) => [lobby, arena].find((level) => level.id === id),
                        getRegisteredLevels: () => [
                            { ...arena, folder: 'arena', state: 'attached', world: { seed: 1 } },
                            archive
                        ],
                        createLevel: async (name: string, world: WorldData) => {
                            created.push({ name, world });
                            return stub<Level>({ id: '44444444-4444-4444-8444-444444444444', name });
                        },
                        deleteLevel: async (name: string) => {
                            if (name === 'lobby') throw new RangeError('Level lobby cannot be deleted');
                            return archive;
                        }
                    })
            }),
            arena,
            (player) => (player === '7' ? steve : undefined)
        );

    it('lists the attached levels with their players, then the detached ones the registry keeps, once each', () => {
        expect(members().list()).toEqual([
            { id: lobby.id, name: 'lobby', attached: true, entry: true, players: [] },
            { id: arena.id, name: 'arena', attached: true, entry: false, players: ['Steve'] },
            { id: archive.id, name: 'archive', attached: false, entry: false, players: [] }
        ]);
    });

    it("answers the runtime's level and the level a player is in", () => {
        expect(members().current().name).toBe('arena');
        expect(members().levelOf('7')?.name).toBe('arena');
        expect(members().levelOf('8')).toBeUndefined();
    });

    it('answers how a player came into their level, from the world manager, and nothing for one who left', () => {
        expect(members().arrivalOf('7')).toBe('transfer');
        expect(members().arrivalOf('8')).toBeUndefined();
    });

    it('refuses to move a player to a level that is not attached, by name or UUID', async () => {
        await expect(members().transfer('7', 'archive', false)).rejects.toThrow('archive');
        await expect(members().transfer('7', archive.id, false)).rejects.toThrow(archive.id);
    });

    it('answers the parts two levels share, by name or UUID, and refuses a level it does not know', () => {
        expect(members().sharedParts('lobby', arena.id)).toEqual(['inventory', 'armor']);
        expect(members().sharedParts('LOBBY', arena.id.toUpperCase())).toEqual(['inventory', 'armor']);
        expect(members().sharedParts('lobby', 'archive')).toEqual([]);
        expect(() => members().sharedParts('lobby', 'nowhere')).toThrow('No level is named nowhere');
    });

    it("deletes a level through the server, answering nothing and passing on the server's refusal", async () => {
        await expect(members().delete('archive')).resolves.toBeUndefined();
        await expect(members().delete('lobby')).rejects.toThrow('cannot be deleted');
    });

    it('creates a level with the default preset and a seed of its own when the pack names neither', async () => {
        const created: Array<{ name: string; world: WorldData }> = [];
        const made = await members(created).create('skyblock', undefined, undefined);

        expect(made).toMatchObject({ name: 'skyblock', attached: true, entry: false });
        expect(created[0]?.world.preset).toBe(DEFAULT_CREATED_PRESET);
        expect(String(created[0]?.world.seed)).toMatch(/^-?\d+$/);
    });
});

describe('scriptPlayerMembers', () => {
    const XUID = '2535400000000001';
    const xboxSteve: PlayerIdentity = {
        name: 'Steve',
        xuid: XUID,
        uuid: 'uuid-xbox-steve',
        subject: { kind: 'xbox', xuid: XUID }
    };
    const javaAlex: PlayerIdentity = {
        name: 'Alex',
        xuid: '',
        uuid: 'uuid-java-alex',
        subject: { kind: 'java', uuid: 'uuid-java-alex' }
    };
    /** A joined player's session on an edition, with the device its login named. */
    const joined = (
        identity: PlayerIdentity,
        edition: 'bedrock' | 'java',
        protocolVersion: number,
        device: Device | null,
        simulated = false
    ) =>
        stub<PlayerSession>({
            identity,
            presenter: stub<PlayerSession['presenter']>({ edition }),
            isSimulated: () => simulated,
            getPlayer: () => stub<ReturnType<PlayerSession['getPlayer']>>({ device }),
            getConnection: () =>
                stub<ClientConnection>({
                    getAddress: () => new InetAddress('203.0.113.7', 50_123),
                    getProtocolVersion: () => protocolVersion
                })
        });
    const phone = new Device({
        id: 'device',
        model: 'Pixel',
        os: BuildPlatform.GOOGLE,
        inputMode: 2,
        guiScale: 0,
        gameVersion: '1.26.50'
    });
    const lobby = stub<Level>({ name: 'lobby' });
    /** Members over a user cache, with the linked account the test names playing as Steve. */
    const setUp = (linked?: PlayerIdentity) => {
        let now = Date.parse('2026-12-02T12:00:00Z');
        const cache = new UserCache({ load: async () => [], save: async () => {} }, { now: () => now });
        const sessions = new Map<string, PlayerSession>();
        const members = scriptPlayerMembers(
            (player) => sessions.get(player),
            () => cache,
            () => ({
                resolve: (identity) =>
                    linked !== undefined && identity.uuid === linked.uuid
                        ? { ...identity, name: xboxSteve.name, xuid: XUID, subject: xboxSteve.subject }
                        : identity
            }),
            lobby
        );
        return { members, cache, sessions, later: () => (now += 1000) };
    };

    it("locks the inventory of a player in the packs' own level, and leaves one who moved on alone", () => {
        const { members, sessions } = setUp();
        const inLevel = (level: Level) =>
            stub<PlayerSession>({ inventoryLocked: false, getWorld: () => stub<World>({ getLevel: () => level }) });
        const here = inLevel(lobby);
        const gone = inLevel(stub<Level>({ name: 'arena' }));
        sessions.set('1', here).set('2', gone);

        members.setInventoryLocked('1', true);
        members.setInventoryLocked('2', true);
        expect([here.inventoryLocked, gone.inventoryLocked]).toEqual([true, false]);
    });

    it("gives a Bedrock player's account, client and connection, keyed as /perms names the account", () => {
        const { members, sessions } = setUp();
        sessions.set('7', joined(xboxSteve, 'bedrock', 2225, phone));

        expect(members.identity('7')).toEqual({
            key: `xbox:${XUID}`,
            name: 'Steve',
            xuid: XUID,
            uuid: 'uuid-xbox-steve',
            edition: 'bedrock',
            protocolVersion: 2225,
            clientVersion: '1.26.50',
            deviceOs: 'GOOGLE',
            address: '203.0.113.7',
            port: 50_123
        });
        expect(members.identity('8')).toBeUndefined();
    });

    it('leaves out what the server does not know of a Java player, a simulated one and an unknown device', () => {
        const { members, sessions } = setUp();
        sessions.set('1', joined(javaAlex, 'java', 775, null));
        sessions.set('2', joined(xboxSteve, 'bedrock', 2225, phone, true));
        const unknown = new Device({ id: '', model: '', os: BuildPlatform.UNKNOWN, inputMode: 1, guiScale: 0 });
        sessions.set('3', joined(xboxSteve, 'bedrock', 2225, unknown));

        const alex = members.identity('1');
        expect(alex).toMatchObject({ key: 'java:uuid-java-alex', edition: 'java', protocolVersion: 775 });
        expect(alex).not.toHaveProperty('xuid');
        expect(alex).not.toHaveProperty('deviceOs');
        expect(alex).not.toHaveProperty('clientVersion');
        expect(members.identity('2')).not.toHaveProperty('deviceOs');
        expect(members.identity('3')).not.toHaveProperty('deviceOs');
        expect(members.identity('3')).not.toHaveProperty('clientVersion');
    });

    it('finds a player who joined by key, name in any case, XUID or UUID, and nobody else', () => {
        const { members, cache } = setUp();
        cache.remember(xboxSteve);
        cache.remember(javaAlex);
        const steve = { key: `xbox:${XUID}`, name: 'Steve', xuid: XUID, uuid: 'uuid-xbox-steve', edition: 'bedrock' };

        for (const query of [`xbox:${XUID}`, 'sTEVE', XUID, 'uuid-xbox-steve'])
            expect(members.find(query)).toEqual(steve);
        expect(members.find('java:uuid-java-alex')).toEqual({
            key: 'java:uuid-java-alex',
            name: 'Alex',
            uuid: 'uuid-java-alex',
            edition: 'java'
        });
        expect(members.find('Herobrine')).toBeUndefined();
        expect(members.find('xbox:0')).toBeUndefined();
    });

    it('answers the account that joined last under a name several accounts share', () => {
        const { members, cache, later } = setUp();
        const javaSteve: PlayerIdentity = { ...javaAlex, name: 'Steve' };
        cache.remember(javaSteve);
        later();
        cache.remember(xboxSteve);

        expect(members.find('Steve')?.key).toBe(`xbox:${XUID}`);
        later();
        cache.remember(javaSteve);
        expect(members.find('Steve')?.key).toBe('java:uuid-java-alex');
    });

    it('answers a linked account as the account it plays as, keeping the edition it joined with', () => {
        const linked: PlayerIdentity = {
            name: 'Notch',
            xuid: '',
            uuid: 'uuid-java-notch',
            subject: { kind: 'java', uuid: 'uuid-java-notch' }
        };
        const { members, cache } = setUp(linked);
        cache.remember(linked);

        expect(members.find('Notch')).toEqual({
            key: `xbox:${XUID}`,
            name: 'Steve',
            xuid: XUID,
            uuid: 'uuid-java-notch',
            edition: 'java'
        });
    });
});

describe('scriptPlayerStoreMembers', () => {
    const pack = { uuid: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Shop' };
    const XUID = '2535400000000001';
    const bedrockSteve: PlayerIdentity = {
        name: 'Steve',
        xuid: XUID,
        uuid: 'uuid-xbox-steve',
        subject: { kind: 'xbox', xuid: XUID }
    };
    const javaSteve: PlayerIdentity = {
        name: 'SteveJava',
        xuid: '',
        uuid: 'uuid-java-steve',
        subject: { kind: 'java', uuid: 'uuid-java-steve' }
    };
    /** Members over a real store and real links, with each session holding the identity its login resolved to. */
    const setUp = () => {
        const store = new PlayerStore({ load: async () => [], save: async () => {} });
        const links = new AccountLinks({ load: async () => [], save: async () => {} }, () => true);
        const sessions = new Map<string, PlayerSession>();
        const login = (id: string, identity: PlayerIdentity) =>
            sessions.set(id, stub<PlayerSession>({ identity: links.resolve(identity) }));
        const members = scriptPlayerStoreMembers(
            (player) => sessions.get(player),
            () => store
        );
        return { members, links, login, sessions, store };
    };

    it("files a player's entries under their saved record's key", () => {
        const { members, login, store } = setUp();
        login('7', bedrockSteve);
        login('8', javaSteve);

        members.set(pack, '7', 'coins', '12');
        members.set(pack, '8', 'coins', '3');

        expect(store.get(pack, XUID, 'coins')).toBe('12');
        expect(store.get(pack, 'java:uuid-java-steve', 'coins')).toBe('3');
        expect(members.keys(pack, '7')).toEqual(['coins']);
        expect(members.delete(pack, '8', 'coins')).toBe(true);
        expect(members.get(pack, '8', 'coins')).toBeUndefined();
    });

    it('gives a linked account the entries of the account it plays as, and its own back after an unlink', async () => {
        const { members, links, login } = setUp();
        login('7', javaSteve);
        members.set(pack, '7', 'coins', '3');

        const issued = links.issueCode(bedrockSteve);
        if (!('code' in issued)) throw new TypeError(`refused: ${issued.refused}`);
        await links.redeem(issued.code, javaSteve);
        login('7', bedrockSteve);
        members.set(pack, '7', 'coins', '12');
        login('8', javaSteve);
        expect(members.get(pack, '8', 'coins')).toBe('12');
        members.set(pack, '8', 'gems', '1');

        await links.unlink(javaSteve);
        login('8', javaSteve);
        expect(members.get(pack, '8', 'coins')).toBe('3');
        expect(members.get(pack, '8', 'gems')).toBeUndefined();
        expect(members.get(pack, '7', 'gems')).toBe('1');
    });

    it('throws for a player who is not online', () => {
        const { members } = setUp();

        expect(() => members.get(pack, '9', 'coins')).toThrow(PrismarineServerErrors.PlayerNotFound);
    });
});
