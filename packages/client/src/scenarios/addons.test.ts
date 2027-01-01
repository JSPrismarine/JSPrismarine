// @module-tag integration

/**
 * What a joined player sees of JSPrismarine's own addons: the client e2e scenarios `multiverse`,
 * `tab-list` and `tps-bar`, played over a loopback pipe against a server stepped by hand, what
 * a Java Edition server list ping shows of `motd`, on a server of its own with Java Edition on,
 * and the `hub`'s lobby, selector and `/hub`, on servers of their own.
 *
 * The server loads each addon from `addons/` as a world pack, as an installed addon is, with its
 * scripts compiled from the addon's TypeScript sources into a folder of the test's own. Where
 * cinnabar reads its log of the boss bars and player list entries it applied, these read the
 * `BossEvent` and `PlayerList` packets the client was sent.
 *
 * A machine without the script host library runs no scripts, so each test skips there unless
 * `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure instead, as CI does on Linux x64.
 */
import { Vector3 } from '@jsprismarine/math';
import { Gametype, PlayerRespawnState } from '@jsprismarine/minecraft';
import {
    BossEventPacket,
    BossEventUpdateType,
    emptyItemStackDescriptor,
    HandSlot,
    ItemUseActionType,
    ModalFormResponsePacket,
    PlayerActionPacket,
    PlayerActionType,
    RespawnPacket,
    TransactionType
} from '@jsprismarine/protocol';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import AddActorPacket from '@jsprismarine/protocol/bedrock/packet/AddActorPacket';
import PlayerListPacket from '@jsprismarine/protocol/bedrock/packet/PlayerListPacket';
import type { PlayerListAction } from '@jsprismarine/protocol/bedrock/packet/PlayerListPacket';
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { TestContext } from 'vitest';
import type Client from '../Client';
import type { DecodedPacket, PacketConstructor } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { isRecord, leaveAndWait, shownCount, shownText, wasShown } from './scenarioSupport.test-utils';

/** The addons the cinnabar scenarios install, the tab list's placeholders first. */
const ADDONS = ['standard-placeholders', 'tab-list', 'tps-bar', 'multiverse'] as const;

/** The repository's `addons/` folder. */
const ADDONS_ROOT = fileURLToPath(new URL('../../../../addons/', import.meta.url));

/** What a copy of an addon leaves out: the project that builds its scripts, and any scripts a build left there. */
const SKIPPED = ['package.json', 'tsconfig.json', 'turbo.json', 'src', 'node_modules', 'scripts'];

/**
 * Copies an addon into `into` and compiles its scripts there with the `tsc-ts` it builds with, as
 * `@jsprismarine/addon-tools`' `compileAddon` does, so a stale or missing `scripts/` in the
 * checkout cannot stand in for the sources.
 * @returns The copy's folder.
 */
const compiledAddon = async (name: string, into: string): Promise<string> => {
    const source = path.join(ADDONS_ROOT, name);
    const target = path.join(into, name);
    cpSync(source, target, {
        recursive: true,
        filter: (file) => !SKIPPED.some((entry) => file === path.join(source, entry))
    });
    const tscTs = path.join(
        path.dirname(createRequire(path.join(source, 'package.json')).resolve('tsc-ts/package.json')),
        'bin',
        'tsc-ts.js'
    );
    await promisify(execFile)(
        process.execPath,
        [
            tscTs,
            '-p',
            path.join(source, 'tsconfig.json'),
            '--pretty',
            'false',
            '--outDir',
            path.join(target, 'scripts')
        ],
        { cwd: source, env: { ...process.env, TSC_TS_CACHE: '0' } }
    );
    return target;
};

let jsp: LoopbackServer;
let packs: string;

// Booting the server builds its content, the slow part, so it happens once for the file.
beforeAll(async () => {
    packs = mkdtempSync(path.join(tmpdir(), 'jsprismarine-loopback-addons-'));
    const folders = await Promise.all(ADDONS.map((name) => compiledAddon(name, packs)));
    jsp = await startLoopbackServer({
        name: 'addon-scenarios',
        config: {
            'content-world-packs': folders
        }
    });
}, 1_200_000);

afterAll(async () => {
    await jsp?.close();
    if (packs !== undefined) rmSync(packs, { recursive: true, force: true });
}, 60_000);

/** Skips the test on a machine whose server runs no scripts, unless CI asks for a failure. */
const requireScripts = (context: TestContext, server: LoopbackServer = jsp): void => {
    const scripted = server.server.getScripts() !== undefined;
    if (!scripted && process.env.JSP_SCRIPT_HOST_REQUIRE !== '1') context.skip();
    expect(scripted, 'the server runs no scripts').toBe(true);
};

/** Has the client decode a packet `ClientWorld` does not read. */
const decode = (client: Client, packet: PacketConstructor): void => {
    if (!client.getRegistry().has(new packet().getId())) client.getRegistry().register(packet);
};

/** Joins a player and makes it an operator, as every addon command is for operators. */
const joinOperator = async (name: string): Promise<LoopbackPlayer> => {
    const player = await jsp.join(name);
    await jsp.command(`op ${name}`);
    await jsp.tick(10);
    return player;
};

/** Runs a player's command and ticks until the player is shown a line matching `expected`. */
const answers = async (
    player: LoopbackPlayer,
    line: string,
    expected: string | RegExp,
    server: LoopbackServer = jsp
): Promise<void> => {
    const from = shownCount(player);
    await player.runCommand(line);
    try {
        await server.until(() => wasShown(player, expected, from), `${line} never answered ${String(expected)}`);
    } catch (error) {
        // The lines it did answer with say more than the timeout does.
        expect(JSON.stringify(shownText(player, from)), `${line} never answered ${String(expected)}`).toMatch(expected);
        throw error;
    }
};

describe('multiverse', () => {
    /** The world the scenario creates. */
    const WORLD = 'e2e_sky';
    /** The alias `/mv modify` gives it. */
    const ALIAS = 'Skylands';
    /** The entry level, which the loopback server's `worlds` key names. */
    const ENTRY = 'world';

    it('creates a world with /mv create, moves a player there and back with /mv tp, and unloads it', async (context) => {
        requireScripts(context);
        const player = await jsp.join('Multiverser');
        let changes = 0;
        player.client.on('dimensionChange', () => changes++);

        // A console caller's `Created` and `Unloaded` lines go to the server log as script warnings,
        // so the waits read the level list those lines report.
        const attached = (): boolean => jsp.server.getWorldManager().getLevel(WORLD) !== undefined;

        // The player leaves and the world closes whatever happens, so a failure here leaves the
        // scenarios after it the server they expect (#4009).
        try {
            await jsp.command(`mv create ${WORLD} minecraft:flat 1`);
            await jsp.until(attached, `/mv create never created ${WORLD}`, 400);
            await jsp.command(`mv modify ${WORLD} alias ${ALIAS}`);
            await jsp.tick(5);

            /** Sends the player to a world with `/mv tp`, and waits until the client closed the loading screen. */
            const visit = async (world: string): Promise<void> => {
                const before = changes;
                await player.runCommand(`mv tp ${world}`);
                await jsp.until(
                    () =>
                        player.session()?.getWorld().getLevel().name === world &&
                        changes > before &&
                        player.client.getDimensionChange().getPending() === null,
                    `the player never arrived in ${world}`,
                    400
                );
                await jsp.tick(20);
            };

            await visit(WORLD);
            await answers(player, 'mv coords', `${WORLD} (${ALIAS}), minecraft:overworld`);

            await visit(ENTRY);
            await answers(player, 'mv coords', `${ENTRY}, minecraft:overworld`);

            await jsp.command(`mv unload ${WORLD}`);
            await jsp.until(() => !attached(), `/mv unload never closed ${WORLD}`, 400);
        } finally {
            player.leave();
            await jsp.until(() => player.session() === undefined, 'player left', 400);
            if (attached()) {
                await jsp.command(`mv unload ${WORLD}`);
                await jsp.until(() => !attached(), `/mv unload never closed ${WORLD}`, 400);
            }
            await jsp.tick();
        }
    });

    it("puts an operator in each world's game mode, and remembers a change per world and after a rejoin", async (context) => {
        requireScripts(context);
        const name = 'Moder';
        const world = 'e2e_modes';
        const attached = (): boolean => jsp.server.getWorldManager().getLevel(world) !== undefined;
        let player = await joinOperator(name);

        /** Waits until the player is in a world and a game mode there. */
        const isIn = async (level: string, mode: Gametype): Promise<void> => {
            await jsp.until(
                () => {
                    const session = player.session();
                    return (
                        session?.getWorld().getLevel().name === level &&
                        player.world.getGamemode() === mode &&
                        player.client.getDimensionChange().getPending() === null
                    );
                },
                `the player was never in ${level} in game mode ${mode}`,
                400
            );
        };

        try {
            await jsp.command(`mv create ${world} minecraft:flat 1`);
            // A level is listed before its Overworld has loaded, and a move there is refused until then.
            await jsp.until(
                () => jsp.server.getWorldManager().getLevel(world)?.loadedWorld('minecraft:overworld') !== undefined,
                `/mv create never opened ${world}`,
                400
            );
            // The spawn position must be known before a /mv tp can land: spawnTarget.prepare() waits
            // for it, and under load chunk generation can take many ticks. Wait for it here so the
            // transfer lands at once instead of racing the 400-tick isIn limit.
            await jsp.until(
                () => {
                    const overworld = jsp.server.getWorldManager().getLevel(world)?.loadedWorld('minecraft:overworld');
                    return overworld?.getKnownSpawnPosition() !== null;
                },
                `the spawn of ${world} was never found`,
                400
            );
            await jsp.command(`mv modify ${world} gamemode creative`);
            await jsp.command(`mv modify ${ENTRY} gamemode survival`);
            await jsp.tick(5);

            await player.runCommand(`mv tp ${world}`);
            await isIn(world, Gametype.CREATIVE);
            await jsp.tick(20);
            await player.runCommand('gamemode adventure');
            await isIn(world, Gametype.ADVENTURE);
            await jsp.tick(20);

            // The change belongs to the world it was made in.
            await player.runCommand(`mv tp ${ENTRY}`);
            await isIn(ENTRY, Gametype.SURVIVAL);
            await jsp.tick(20);
            await player.runCommand(`mv tp ${world}`);
            await jsp.until(() => player.session()?.getWorld().getLevel().name === world, 'never came back', 400);
            // Long enough for the scripts to have put the world's mode on the player, were it not remembered.
            await jsp.tick(20);
            await isIn(world, Gametype.ADVENTURE);

            await leaveAndWait(jsp, player);
            player = await jsp.join(name);
            await jsp.tick(20);
            await isIn(world, Gametype.ADVENTURE);
        } finally {
            player.leave();
            await jsp.command(`mv modify ${ENTRY} gamemode none`);
            if (attached()) {
                await jsp.command(`mv unload ${world}`);
                await jsp.until(() => !attached(), `/mv unload never closed ${world}`, 400);
            }
            await jsp.tick();
        }
    });

    it('does not change dimension when /mv spawn sends a player to the level they are already in', async (context) => {
        requireScripts(context);
        const player = await joinOperator('Spawnner');
        const world = 'e2e_spawn';
        const attached = (): boolean => jsp.server.getWorldManager().getLevel(world) !== undefined;
        let changes = 0;
        player.client.on('dimensionChange', () => changes++);

        try {
            await jsp.command(`mv create ${world} minecraft:flat 1`);
            // A level is listed before its Overworld has loaded, and a move there is refused until then.
            await jsp.until(
                () => jsp.server.getWorldManager().getLevel(world)?.loadedWorld('minecraft:overworld') !== undefined,
                `/mv create never opened ${world}`,
                400
            );

            const before = changes;
            await player.runCommand(`mv tp ${world}`);
            await jsp.until(
                () => player.session()?.getWorld().getLevel().name === world && changes > before,
                `the player never arrived in ${world}`,
                400
            );
            await jsp.tick(20);
            // The player changed dimension to get here; once settled, /mv spawn must not change
            // dimension again just because they are already in that level.
            const unchanged = changes;
            await answers(player, 'mv spawn', `Sending you to the spawn of ${world}.`);
            await jsp.tick(20);
            expect(changes, '/mv spawn changed dimension although the player was already in that level').toBe(
                unchanged
            );
            expect(player.session()?.getWorld().getLevel().name, 'the player left the level').toBe(world);
            await answers(player, 'mv coords', new RegExp(`${world}, minecraft:overworld:`));
        } finally {
            player.leave();
            await jsp.until(() => player.session() === undefined, 'player left', 400);
            if (attached()) {
                await jsp.command(`mv unload ${world}`);
                await jsp.until(() => !attached(), `/mv unload never closed ${world}`, 400);
            }
            await jsp.tick();
        }
    });
});

describe('tab-list', () => {
    /** One `PlayerList` packet: whether it adds or removes, and the entries' UUIDs and names. */
    interface ListUpdate {
        readonly action: PlayerListAction;
        readonly uuids: readonly string[];
        readonly names: readonly (string | null)[];
    }

    it('keeps the Bedrock player list name unchanged when a template is set (Bedrock uses it for command autocomplete)', async (context) => {
        requireScripts(context);
        const player = await joinOperator('Listed');
        decode(player.client, PlayerListPacket);
        const updates: ListUpdate[] = [];
        // A field packet keeps its payload in its fields, so the decoded packet itself is read.
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (!(packet instanceof PlayerListPacket)) return;
            updates.push({
                action: packet.type,
                uuids: packet.entries.map((entry) => entry.getUUID().toString()),
                names: packet.entries.map((entry) => entry.getName())
            });
        });

        // Until a template is set, the list is untouched: no update arrives.
        await jsp.tick(45);
        expect(updates, 'the client was sent a list update before any template was set').toEqual([]);

        await answers(player, 'tablist format "&a{player:name} &7{player:ping}ms"', 'Global template set.');
        await answers(player, `tablist show ${player.name}`, `renders to: §a${player.name} §7{player:ping}ms`);
        await jsp.tick(45);
        expect(updates, 'Bedrock player list name must stay real for command autocomplete').toEqual([]);

        await answers(player, 'tablist reset', 'Global template cleared.');
        await answers(player, 'tablist format', 'No global template is set.');
        await jsp.tick(20);
        expect(updates, 'Bedrock player list name must stay real for command autocomplete').toEqual([]);
        player.leave();
        await jsp.tick();
    });
});

describe('tps-bar', () => {
    it('shows the boss bar on /tpsbar, keeps it through its redraws, and takes it down on a second /tpsbar', async (context) => {
        requireScripts(context);
        const player = await joinOperator('Barred');
        decode(player.client, BossEventPacket);
        /** Each boss bar the client was told to show or take down, in order. */
        const lifecycle: BossEventUpdateType[] = [];
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (!(packet instanceof BossEventPacket)) return;
            if (packet.eventType === BossEventUpdateType.Add || packet.eventType === BossEventUpdateType.Remove)
                lifecycle.push(packet.eventType);
        });

        await answers(player, 'tpsbar', 'TPS bar on.');
        await jsp.until(() => lifecycle.includes(BossEventUpdateType.Add), 'the client was never shown a boss bar');

        // Two redraws, so the bar has been updated in place. A redraw that changes the bar's color
        // takes it down and shows it again, so the bar is kept when the last event shows it.
        await jsp.tick(45);
        expect(lifecycle.at(-1), 'the client was told to drop the bar after showing it').toBe(BossEventUpdateType.Add);

        const shown = lifecycle.length;
        await answers(player, 'tpsbar', 'TPS bar off.');
        await jsp.until(
            () => lifecycle.slice(shown).includes(BossEventUpdateType.Remove),
            'the client was never told to take the boss bar down'
        );
        player.leave();
        await jsp.tick();
    });
    it('takes the bar of the world a player leaves off their screen when they move to another', async (context) => {
        requireScripts(context);
        const world = 'e2e_bars';
        const attached = (): boolean => jsp.server.getWorldManager().getLevel(world) !== undefined;
        const player = await joinOperator('BarMover');
        decode(player.client, BossEventPacket);
        /** The actor of each bar the client was told to show and still has. */
        const bars = new Set<bigint>();
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (!(packet instanceof BossEventPacket)) return;
            if (packet.eventType === BossEventUpdateType.Add) bars.add(packet.targetActorId);
            if (packet.eventType === BossEventUpdateType.Remove) bars.delete(packet.targetActorId);
        });
        /** Sends the player to a world and waits until its scripts have had time to redraw the bars. */
        const visit = async (name: string): Promise<void> => {
            await player.runCommand(`mv tp ${name}`);
            await jsp.until(
                () =>
                    player.session()?.getWorld().getLevel().name === name &&
                    player.client.getDimensionChange().getPending() === null,
                `the player never arrived in ${name}`,
                400
            );
            await jsp.tick(45);
        };

        try {
            await jsp.command(`mv create ${world} minecraft:flat 1`);
            // A level is listed before its Overworld has loaded, and a move there is refused until then.
            await jsp.until(
                () => jsp.server.getWorldManager().getLevel(world)?.loadedWorld('minecraft:overworld') !== undefined,
                `/mv create never opened ${world}`,
                400
            );
            await answers(player, 'tpsbar', 'TPS bar on.');
            await jsp.until(() => bars.size === 1, 'the client was never shown a boss bar');

            await visit(world);
            expect(bars.size, 'the bar of the world the player left is still on screen').toBe(0);

            // The choice belongs to the world it was made in, so the bar is back there, once.
            await visit('world');
            expect(bars.size).toBe(1);
        } finally {
            player.leave();
            await jsp.until(() => player.session() === undefined, 'player left', 400);
            if (attached()) {
                await jsp.command(`mv unload ${world}`);
                await jsp.until(() => !attached(), `/mv unload never closed ${world}`, 400);
            }
            await jsp.tick();
        }
    });
    it('shows the TPS bar and the compass at once, each bound to an actor of its own', async (context) => {
        requireScripts(context);
        const player = await joinOperator('TwoBars');
        decode(player.client, BossEventPacket);
        decode(player.client, AddActorPacket);
        /** The actors the client was told to add, by id. */
        const added = new Set<bigint>();
        /** The actor of each bar the client was told to show and still has, by its title's start. */
        const bars = new Map<bigint, string>();
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof AddActorPacket) added.add(packet.runtimeEntityId);
            if (!(packet instanceof BossEventPacket)) return;
            if (packet.eventType === BossEventUpdateType.Add) bars.set(packet.targetActorId, packet.name);
            if (packet.eventType === BossEventUpdateType.Remove) bars.delete(packet.targetActorId);
        });

        await answers(player, 'tpsbar', 'TPS bar on.');
        await answers(player, 'compass', 'Compass on.');
        await jsp.until(() => bars.size === 2, 'the client was not left with two boss bars');
        await jsp.tick(25);

        expect(bars.size, 'a bar replaced the other on screen').toBe(2);
        for (const actor of bars.keys()) {
            expect(added.has(actor), 'a bar was bound to an actor the client was never shown').toBe(true);
            expect(actor, "a bar was bound to the player's own entity").not.toBe(
                player.client.getStartGame()?.runtimeEntityId
            );
        }
        player.leave();
        await jsp.tick();
    });
});

describe('motd', () => {
    let listed: LoopbackServer;
    let folder: string;

    // A server of its own: the server list ping is Java Edition's, which the other scenarios'
    // server leaves off.
    beforeAll(async () => {
        folder = mkdtempSync(path.join(tmpdir(), 'jsprismarine-loopback-motd-'));
        const folders = await Promise.all(
            (['standard-placeholders', 'motd'] as const).map((name) => compiledAddon(name, folder))
        );
        listed = await startLoopbackServer({
            name: 'motd-scenario',
            config: { 'content-world-packs': folders, 'java-enabled': true, 'java-port': 0 }
        });
    }, 1_200_000);

    afterAll(async () => {
        await listed?.close();
        if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
    }, 60_000);

    it("shows the MOTD the console sets in the server list, rendered, and the server's own again once disabled", async (context) => {
        requireScripts(context, listed);
        const status = listed.server.getServerStatus();
        const own = status.getMotd();
        const slots = listed.server.getConfig().getMaxPlayers();

        await listed.command('motd set "&aWelcome &7{server:max} slots"');
        await listed.until(() => status.getMotd() !== own, 'the addon never changed the server list');
        expect(await listed.javaStatus()).toMatchObject({ description: { text: `§aWelcome §7${slots} slots` } });

        await listed.command('motd disable');
        await listed.until(() => status.getMotd() === own, 'disabling the addon never gave the MOTD back');
        expect(await listed.javaStatus()).toMatchObject({ description: { text: own } });

        await listed.command('motd temp set "&cDown for maintenance"');
        await listed.until(() => status.getMotd() !== own, 'the temporary MOTD never showed');
        expect(await listed.javaStatus()).toMatchObject({ description: { text: '§cDown for maintenance' } });

        await listed.command('motd temp clear');
        await listed.until(() => status.getMotd() === own, 'the temporary MOTD never went');
    });

    it('shows a Java client the next MOTD at each refresh of its server list', async (context) => {
        requireScripts(context, listed);
        const owner = {};
        listed.server.getServerStatus().override(owner, { motd: { motds: ['One', 'Two'], order: 'in-order' } });
        try {
            for (const text of ['One', 'Two', 'One']) {
                expect(await listed.javaStatus()).toMatchObject({ description: { text } });
            }
        } finally {
            listed.server.getServerStatus().clear(owner);
        }
    });
});

describe('hub', () => {
    /** The level the operator adds as a destination. */
    const ARENA = 'hub_arena';
    /** The entry level, which is the lobby while the config names no other. */
    const LOBBY = 'world';

    /** The destination {@link registeringPack} registers. */
    const PACK_DESTINATION = 'e2e:arena';

    let hubbed: LoopbackServer;
    let folder: string;

    /**
     * Writes a pack that registers {@link PACK_DESTINATION} with the hub through
     * `@jsprismarine/services`, as another addon would.
     * @returns The pack's folder.
     */
    const registeringPack = (into: string): string => {
        const pack = path.join(into, 'e2e-destinations');
        mkdirSync(path.join(pack, 'scripts'), { recursive: true });
        writeFileSync(
            path.join(pack, 'manifest.json'),
            JSON.stringify({
                format_version: 2,
                header: {
                    name: 'e2e destinations',
                    description: 'Registers a destination with the hub',
                    uuid: '3f1a1d8e-6b0e-4d55-9a57-0e3c3d1f2a01',
                    version: [1, 0, 0],
                    min_engine_version: [1, 26, 60]
                },
                modules: [
                    {
                        type: 'script',
                        language: 'javascript',
                        uuid: '3f1a1d8e-6b0e-4d55-9a57-0e3c3d1f2a02',
                        version: [1, 0, 0],
                        entry: 'scripts/main.js'
                    }
                ],
                dependencies: [{ module_name: '@minecraft/server', version: '2.11.0' }]
            })
        );
        writeFileSync(
            path.join(pack, 'scripts', 'main.js'),
            `import { world } from '@minecraft/server';
world.afterEvents.worldLoad.subscribe(async () => {
    const services = await import('@jsprismarine/services');
    services.get('hub:destinations', '^1.0.0').call('register', { id: '${PACK_DESTINATION}', name: 'From the pack', level: '${ARENA}' });
});
`
        );
        return pack;
    };

    // A server of its own, so the selector item and the lobby moves stay out of the other scenarios.
    beforeAll(async () => {
        folder = mkdtempSync(path.join(tmpdir(), 'jsprismarine-loopback-hub-'));
        const hub = await compiledAddon('hub', folder);
        const registering = registeringPack(folder);
        writeFileSync(
            path.join(folder, 'hub.config.json'),
            JSON.stringify({
                // The selector goes in the slot a fresh player holds, so a click with the hand uses it.
                selector: { slot: 0 },
                // An override of the pack's destination, which the config file wins.
                destinations: { [PACK_DESTINATION]: { name: 'Overridden' } }
            })
        );
        hubbed = await startLoopbackServer({
            name: 'hub-scenario',
            config: { 'content-world-packs': [hub, registering] }
        });
        // The level both scenarios travel to, made here so either runs alone.
        await hubbed.command(`world create ${ARENA} minecraft:flat 1`);
        await hubbed.until(
            () => hubbed.server.getWorldManager().getLevel(ARENA) !== undefined,
            `${ARENA} was never created`,
            400
        );
    }, 1_200_000);

    afterAll(async () => {
        await hubbed?.close();
        if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
    }, 60_000);

    /** The name of the level a player is in, as the server has it. */
    const levelOf = (player: LoopbackPlayer): string | undefined => player.session()?.getWorld().getLevel().name;

    /** Clicks the air with the item in hand, as using the selector item does. */
    const useHeldItem = async (player: LoopbackPlayer): Promise<void> => {
        const position = player.world.getPosition();
        if (position === undefined) throw new Error(`${player.name} has no position to click from`);
        const packet = new InventoryTransactionPacket({
            legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
            transactionType: TransactionType.USE_ITEM,
            inventoryActions: [],
            hand: HandSlot.MAINHAND,
            transactionData: {
                kind: 'useItem',
                actionType: ItemUseActionType.USE,
                triggerType: 1,
                blockPosition: new Vector3(0, 0, 0),
                blockFace: -1,
                hotbarSlot: 0,
                hand: HandSlot.MAINHAND,
                itemInHand: emptyItemStackDescriptor(),
                playerPosition: new Vector3(position.x, position.y, position.z),
                clickPosition: new Vector3(0, 0, 0),
                blockRuntimeId: 0,
                clientInteractPrediction: 0,
                clientCooldownState: 0
            }
        });
        await player.client.getSession().send(packet);
        await hubbed.tick();
    };

    /**
     * Waits for the next selector a player is shown, picks the button whose text starts with
     * `name`, and waits until the move it starts has landed in `level`.
     * @param open - What opens the selector.
     * @returns The buttons' texts.
     */
    const pick = async (
        player: LoopbackPlayer,
        open: () => Promise<void>,
        name: string,
        level: string
    ): Promise<readonly string[]> => {
        const shown = player.world.forms().length;
        await open();
        await hubbed.until(() => player.world.forms().length > shown, `${player.name} was never shown the selector`);
        const form = player.world.forms()[shown]!;
        const parsed: unknown = JSON.parse(form.json);
        const elements = isRecord(parsed) && Array.isArray(parsed.elements) ? parsed.elements : [];
        const buttons = elements.flatMap((element: unknown) =>
            isRecord(element) && element.type === 'button' && typeof element.text === 'string' ? [element.text] : []
        );
        const index = buttons.findIndex((text) => text.startsWith(name));
        expect(index, `the selector has no ${name}: ${JSON.stringify(buttons)}`).toBeGreaterThanOrEqual(0);
        const answer = Object.assign(new ModalFormResponsePacket(), { formId: form.id, jsonResponse: String(index) });
        await player.client.getSession().send(answer);
        await hubbed.until(
            () => levelOf(player) === level && player.client.getDimensionChange().getPending() === null,
            `${player.name} never arrived in ${level}`,
            400
        );
        await hubbed.tick(20);
        return buttons;
    };

    it('lands a player in the lobby, moves them through the selector and /hub, and brings them back where they left', async (context) => {
        requireScripts(context, hubbed);

        // An operator adds the destination by command, which writes the config file.
        const owner = await hubbed.join('Owner');
        await hubbed.command('op Owner');
        await hubbed.tick(10);
        await answers(
            owner,
            `hub destination add arena ${ARENA} Arena`,
            `Added arena, which leads to ${ARENA}.`,
            hubbed
        );
        // The command answers once the file is written, keeping the pack's override beside it.
        const file: unknown = JSON.parse(readFileSync(path.join(folder, 'hub.config.json'), 'utf8'));
        expect(file).toMatchObject({
            destinations: { arena: { name: 'Arena', level: ARENA }, [PACK_DESTINATION]: { name: 'Overridden' } }
        });

        const traveler = await hubbed.join('Traveler');
        expect(levelOf(traveler)).toBe(LOBBY);
        // A player who is not an operator cannot change the destinations.
        await answers(traveler, 'hub destination remove arena', 'needs hub.command.destination', hubbed);

        // The client is sent one item in the hotbar slot the config names. Which item it is comes
        // from the server's copy, since the client knows items by network id alone.
        await hubbed.until(
            () => traveler.world.inventory(0)[0]?.stackSize === 1,
            'the client was never sent the selector item'
        );
        expect(traveler.session()?.getInventory().container('inventory').items()[0]?.getName()).toBe(
            'minecraft:compass'
        );

        // The selector item opens the selector, which lists what the operator added.
        const buttons = await pick(traveler, () => useHeldItem(traveler), 'Arena', ARENA);
        // The lobby is left out of the selector while the player is in it.
        expect(buttons.some((text) => text.startsWith('Hub'))).toBe(false);
        // The pack's destination is listed under the name the config file's override gives it.
        expect(buttons).toContain('Overridden');
        expect(buttons).not.toContain('From the pack');

        // Somewhere the player walks to in the arena, for the rejoin to bring them back to.
        const start = traveler.world.getPosition();
        if (start === undefined) throw new Error('the traveler has no position');
        const spot = { x: start.x + 2, y: start.y, z: start.z + 1 };
        await traveler.input({ position: spot });
        await hubbed.tick(5);

        // `/hub` opens the selector from any level, and its lobby button goes back.
        await pick(traveler, () => traveler.runCommand('hub'), 'Hub', LOBBY);
        await pick(traveler, () => traveler.runCommand('hub'), 'Arena', ARENA);

        // A returning player comes back to the level they logged out in, where they were.
        await leaveAndWait(hubbed, traveler);
        const back = await hubbed.join('Traveler');
        expect(levelOf(back)).toBe(ARENA);
        // Where the client was told it stands, not only where the server has the player.
        const position = back.world.getPosition();
        expect(position?.x).toBeCloseTo(spot.x, 0);
        expect(position?.z).toBeCloseTo(spot.z, 0);

        back.leave();
        owner.leave();
        await hubbed.tick();
    });

    /**
     * Presses the death screen's respawn button, as a retail client does: `ClientReadyToSpawn`
     * first, and the `Respawn` player action once the server said where the player comes back.
     */
    const respawn = async (player: LoopbackPlayer): Promise<void> => {
        const runtimeEntityId = player.client.getStartGame()!.runtimeEntityId;
        await player.client.getSession().send(
            new RespawnPacket({
                position: { x: 0, y: 0, z: 0 },
                state: PlayerRespawnState.CLIENT_READY_TO_SPAWN,
                runtimeEntityId
            })
        );
        await hubbed.until(
            () => player.world.getRespawnState() === PlayerRespawnState.READY_TO_SPAWN,
            'the server never said where the player respawns'
        );
        const noBlock = { x: 0, y: 0, z: 0 };
        await player.client.getSession().send(
            new PlayerActionPacket({
                runtimeEntityId,
                action: PlayerActionType.Respawn,
                blockPosition: noBlock,
                resultPosition: noBlock,
                blockFace: 0
            })
        );
        await hubbed.settle();
    };

    it('gives the selector to a player whose inventory was full once a slot frees, moving none of their items', async (context) => {
        requireScripts(context, hubbed);
        const first = await hubbed.join('Packer');
        await hubbed.until(
            () => first.world.inventory(0)[0]?.stackSize === 1,
            'the client was never sent the selector'
        );
        // Fill every slot but the selector's with dirt, then take the selector away.
        for (let stack = 0; stack < 35; stack++) await hubbed.command('give Packer dirt 64');
        await hubbed.command('clear Packer compass');
        await hubbed.command('give Packer dirt 64');
        await hubbed.tick(5);
        const filled = (): number => first.world.inventory(0).filter((item) => item.stackSize === 64).length;
        await hubbed.until(() => filled() === 36, 'the inventory never filled with dirt');
        await leaveAndWait(hubbed, first);

        // Back in the lobby with no room: the hub asks for some, and gives nothing yet.
        // The new client has been shown nothing else, so the whole of what it was shown counts.
        const packer = await hubbed.join('Packer');
        await hubbed.until(() => wasShown(packer, 'Make room in your inventory'), 'the hub never asked for room');
        await hubbed.tick(45);
        const ones = (): number => packer.world.inventory(0).filter((item) => item.stackSize === 1).length;
        expect(ones(), 'a selector arrived in a full inventory').toBe(0);

        await hubbed.command('clear Packer dirt 64');
        await hubbed.until(() => ones() === 1, 'the selector never arrived once a slot was free', 200);
        expect(packer.world.inventory(0).filter((item) => item.stackSize === 64)).toHaveLength(35);
        packer.leave();
        await hubbed.tick();
    });

    it('respawns a player in the level they died in, and keeps their arrival cause', async (context) => {
        requireScripts(context, hubbed);
        const manager = hubbed.server.getWorldManager();
        const first = await hubbed.join('Faller');
        await hubbed.command(`world tp ${ARENA} Faller`);
        await hubbed.until(() => levelOf(first) === ARENA, `Faller never arrived in ${ARENA}`, 400);
        await hubbed.tick(20);
        await leaveAndWait(hubbed, first);

        const faller = await hubbed.join('Faller');
        expect(levelOf(faller)).toBe(ARENA);
        expect(manager.arrivalOf(faller.session()!)).toBe('join');

        // Without a spawn point of their own, a player respawns in the level they died in.
        await hubbed.command('kill Faller');
        await hubbed.until(
            () => faller.world.getRespawnState() === PlayerRespawnState.SEARCHING_FOR_SPAWN,
            'the client was never shown the death screen'
        );
        // The death screen ignores clicks for a moment after it opens.
        await hubbed.tick(30);
        await respawn(faller);
        await hubbed.until(() => levelOf(faller) === ARENA, `Faller never respawned in ${ARENA}`, 400);
        expect(manager.arrivalOf(faller.session()!)).toBe('join');
        faller.leave();
        await hubbed.tick();
    });

    describe('with alwaysStartInLobby', () => {
        /** The level the player logs out in. */
        const FAR = 'hub_far';

        let strict: LoopbackServer;
        let strictFolder: string;

        beforeAll(async () => {
            strictFolder = mkdtempSync(path.join(tmpdir(), 'jsprismarine-loopback-hub-strict-'));
            const hub = await compiledAddon('hub', strictFolder);
            writeFileSync(path.join(strictFolder, 'hub.config.json'), JSON.stringify({ alwaysStartInLobby: true }));
            strict = await startLoopbackServer({ name: 'hub-strict', config: { 'content-world-packs': [hub] } });
        }, 1_200_000);

        afterAll(async () => {
            await strict?.close();
            if (strictFolder !== undefined) rmSync(strictFolder, { recursive: true, force: true });
        }, 60_000);

        it('leaves a player a move brought, and sends their next login to the lobby', async (context) => {
            requireScripts(context, strict);
            await strict.command(`world create ${FAR} minecraft:flat 1`);
            await strict.until(
                () => strict.server.getWorldManager().getLevel(FAR) !== undefined,
                `${FAR} was never created`,
                400
            );

            const player = await strict.join('Wanderer');
            expect(levelOf(player)).toBe(LOBBY);
            await strict.command(`world tp ${FAR} Wanderer`);
            await strict.until(() => levelOf(player) === FAR, `Wanderer never arrived in ${FAR}`, 400);
            // A move is not a login, so the hub leaves the player where the move put them.
            await strict.tick(40);
            expect(levelOf(player)).toBe(FAR);

            // The server brings the login back to the level it left from, and the hub sends it on.
            await leaveAndWait(strict, player);
            const back = await strict.join('Wanderer');
            await strict.until(() => levelOf(back) === LOBBY, 'the login never reached the lobby', 400);
            back.leave();
            await strict.tick();
        });
    });
});
