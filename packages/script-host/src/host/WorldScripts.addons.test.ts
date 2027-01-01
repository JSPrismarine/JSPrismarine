/**
 * JSPrismarine's own addons under `addons/`, run as a server runs them: each pack's real files in a
 * runtime over a memory world, with a server whose figures the test sets tick by tick.
 */
import { rmSync } from 'node:fs';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ScriptHostLibrary } from '../ScriptEngine';
import { addonDirectory, addonPackOnBds, readAddonPack } from '../testing/addonPack.test-utils';
import { loadLibrary, scriptHostAvailable, TEST_SERVER } from '../testing/library.test-utils';
import { ManualServer } from '../testing/manualServer.test-utils';
import { MemoryWorld } from '../testing/memoryWorld.test-utils';
import { memoryWorldSystem } from './worldsystem/memoryWorldSystem';
import type { ScriptPack } from './pack';
import { readScriptConfig } from './pack';
import type { ScriptCommandOutcome } from './world';
import { WorldScripts } from './WorldScripts';
// The addon's source, which its pack's `placeholders.js` is compiled from. Importing the source
// lets `--since-last-run` record it, where the compiled copy lives in a temporary folder.
import {
    clockOf,
    PLACEHOLDERS as PLACEHOLDER_TABLE,
    uptimeOf
} from '../../../../addons/standard-placeholders/src/placeholders';

const TPS_BAR = await addonDirectory('tps-bar');
const PLACEHOLDERS = await addonDirectory('standard-placeholders');

const directories: string[] = [];
afterAll(() => {
    for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

/** An addon as Bedrock Dedicated Server runs it, in a folder removed after the file's tests. */
const addonOnBds = (addon: string): ScriptPack => {
    const { pack, directory } = addonPackOnBds(addon);
    directories.push(directory);
    return pack;
};

describe.skipIf(!scriptHostAvailable())('the TPS bar addon', () => {
    let library: ScriptHostLibrary;
    beforeAll(() => {
        library = loadLibrary();
    });
    const runtimes: WorldScripts[] = [];
    afterEach(() => {
        for (const runtime of runtimes.splice(0)) runtime.shutdown();
    });

    /** Starts the pack over `world`, on a server that gives the live members when `server` is set. */
    const start = (world: MemoryWorld, server?: ManualServer, pack = readAddonPack(TPS_BAR)) => {
        const errors: string[] = [];
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world,
            packs: [pack],
            config: readScriptConfig(undefined),
            log: { info: () => {}, warn: () => {}, verbose: () => {}, error: (line) => errors.push(line) },
            randomSeed: () => 1n,
            ...(server === undefined ? {} : { members: server })
        });
        runtimes.push(scripts);
        scripts.startEarly();
        scripts.startWorld();
        scripts.flush();
        /** Runs the server for `count` ticks. */
        const tick = (count: number) => {
            for (let index = 0; index < count; index++) scripts.flush();
        };
        return { scripts, errors, tick };
    };

    /** A player runs one of the addon's commands. */
    const run = (world: MemoryWorld, command: string, player: string): ScriptCommandOutcome | undefined =>
        world.commandSet?.run(
            `jsp:${command}`,
            { sourceType: 'Entity', sourceEntity: { id: player, typeId: 'minecraft:player' } },
            []
        );
    /** A player runs `/tpsbar`. */
    const tpsbar = (world: MemoryWorld, player: string) => run(world, 'tpsbar', player);

    /** A world with Steve in it and his bar on, on a server at full speed. */
    const withBar = () => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        const running = start(world, server);
        tpsbar(world, steve);
        running.tick(1);
        return { world, server, steve, ...running };
    };

    it('registers /tpsbar for operators', () => {
        const world = new MemoryWorld();
        start(world, new ManualServer());

        expect(world.commandSet?.commands.map(({ name, permissionLevel }) => ({ name, permissionLevel }))).toEqual([
            // CommandPermissionLevel.GameDirectors, which an operator has.
            { name: 'jsp:tpsbar', permissionLevel: 1 },
            { name: 'jsp:rambar', permissionLevel: 1 },
            { name: 'jsp:compass', permissionLevel: 1 }
        ]);
    });

    it.each([
        {
            load: 'idle',
            tps: 20,
            mspt: 2.62,
            text: '§7TPS: §a20.00 §7MSPT: §a2.62 §7Ping: §a0§7ms',
            progress: 0.0524,
            color: 'green'
        },
        {
            load: 'busy',
            tps: 20,
            mspt: 29.28,
            text: '§7TPS: §a20.00 §7MSPT: §629.28 §7Ping: §a0§7ms',
            progress: 0.5856,
            color: 'yellow'
        },
        {
            load: 'overloaded',
            tps: 17.42,
            mspt: 57.8,
            text: '§7TPS: §617.42 §7MSPT: §c57.80 §7Ping: §a0§7ms',
            progress: 1,
            color: 'red'
        },
        {
            load: 'at the green thresholds',
            tps: 19.5,
            mspt: 24.99,
            text: '§7TPS: §a19.50 §7MSPT: §a24.99 §7Ping: §a0§7ms',
            progress: 0.4998,
            color: 'green'
        },
        {
            load: 'just under 19.5 TPS',
            tps: 19.49,
            mspt: 20,
            text: '§7TPS: §619.49 §7MSPT: §a20.00 §7Ping: §a0§7ms',
            progress: 0.4,
            color: 'yellow'
        },
        {
            load: 'at the gold thresholds',
            tps: 15,
            mspt: 25,
            text: '§7TPS: §615.00 §7MSPT: §625.00 §7Ping: §a0§7ms',
            progress: 0.5,
            color: 'yellow'
        },
        {
            load: 'past the gold thresholds',
            tps: 14.99,
            mspt: 50,
            text: '§7TPS: §c14.99 §7MSPT: §c50.00 §7Ping: §a0§7ms',
            progress: 1,
            color: 'red'
        },
        {
            load: 'slow on TPS alone',
            tps: 12,
            mspt: 10,
            text: '§7TPS: §c12.00 §7MSPT: §a10.00 §7Ping: §a0§7ms',
            progress: 0.2,
            color: 'red'
        }
    ])('shows the $load server in the colors of its thresholds', ({ tps, mspt, text, progress, color }) => {
        const { server, steve, tick } = withBar();
        server.pings.set(steve, 0);
        // The last tick took far longer than the average; the bar shows the average.
        server.current = {
            ...server.current,
            tps,
            tpsAverages: [tps, tps, tps],
            lastTickMs: mspt * 4,
            averageTickMs: mspt
        };
        tick(20);

        const shown = server.screens.get(steve);
        expect(shown?.text).toBe(text);
        expect(shown?.progress).toBeCloseTo(progress, 10);
        expect(shown?.color).toBe(color);
    });

    it('shows the ping rounded, and a question mark while the player has none', () => {
        const { server, steve, tick } = withBar();
        tick(20);
        expect(server.screens.get(steve)?.text).toBe('§7TPS: §a20.00 §7MSPT: §a0.00 §7Ping: §7?§7ms');

        server.pings.set(steve, 41.6);
        tick(20);
        expect(server.screens.get(steve)?.text).toBe('§7TPS: §a20.00 §7MSPT: §a0.00 §7Ping: §a42§7ms');
    });

    it.each([
        { ping: 99.4, text: '§a99' },
        { ping: 100, text: '§6100' },
        { ping: 199, text: '§6199' },
        { ping: 200, text: '§c200' }
    ])('colors a ping of $ping ms by its own thresholds, leaving the bar green', ({ ping, text }) => {
        const { server, steve, tick } = withBar();
        server.pings.set(steve, ping);
        tick(20);

        expect(server.screens.get(steve)?.text).toBe(`§7TPS: §a20.00 §7MSPT: §a0.00 §7Ping: ${text}§7ms`);
        expect(server.screens.get(steve)?.color).toBe('green');
    });

    it('redraws the bar once every 20 ticks', () => {
        const { server, steve, tick } = withBar();
        server.calls.length = 0;
        tick(60);

        expect(server.calls).toEqual([`update ${steve}`, `update ${steve}`, `update ${steve}`]);
    });

    it('turns the bar on and off for the player who runs /tpsbar, and no one else', () => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        const alex = world.join('Alex');
        const { tick } = start(world, server);

        expect(tpsbar(world, steve)).toEqual({ status: 'success', message: 'TPS bar on.' });
        tick(20);
        expect(server.calls).toEqual([`show ${steve}`, `update ${steve}`]);
        expect(server.screens.has(alex)).toBe(false);

        expect(tpsbar(world, steve)).toEqual({ status: 'success', message: 'TPS bar off.' });
        tick(20);
        expect(server.calls).toEqual([`show ${steve}`, `update ${steve}`, `hide ${steve}`]);
        expect(server.screens.size).toBe(0);
    });

    it('counts two /tpsbar in one tick as two toggles, leaving the bar as it was', () => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        const { tick } = start(world, server);

        expect(tpsbar(world, steve)).toEqual({ status: 'success', message: 'TPS bar on.' });
        expect(tpsbar(world, steve)).toEqual({ status: 'success', message: 'TPS bar off.' });
        tick(20);

        expect(server.screens.has(steve)).toBe(false);
        expect(tpsbar(world, steve)).toEqual({ status: 'success', message: 'TPS bar on.' });
    });

    it('keeps the bar on across a restart, until the player turns it off', () => {
        const { world, server, steve, scripts } = withBar();
        scripts.shutdown();
        expect(server.screens.has(steve)).toBe(false);

        const restarted = new ManualServer();
        const { tick } = start(world, restarted);
        tick(20);
        expect(restarted.calls).toEqual([`show ${steve}`]);

        expect(tpsbar(world, steve)).toEqual({ status: 'success', message: 'TPS bar off.' });
        tick(1);
        const again = new ManualServer();
        start(world, again).tick(20);
        expect(again.calls).toEqual([]);
    });

    it('takes down the bar of a player who leaves, and draws none for them after', () => {
        const { world, server, steve, tick } = withBar();
        world.leave(steve);
        tick(40);

        expect(server.calls).toEqual([`show ${steve}`, `hide ${steve}`]);
    });

    it('tells the player /tpsbar needs JSPrismarine on Bedrock Dedicated Server, and on a server without the members', () => {
        const needsJsprismarine = {
            status: 'failure',
            message: 'The TPS bar needs JSPrismarine 0.23.0 or newer, and this server is not one.'
        };
        const bds = new MemoryWorld();
        const onBds = start(bds, undefined, addonOnBds(TPS_BAR));
        expect(tpsbar(bds, bds.join('Steve'))).toEqual(needsJsprismarine);

        const older = new MemoryWorld();
        const onOlder = start(older);
        expect(tpsbar(older, older.join('Steve'))).toEqual(needsJsprismarine);

        onBds.tick(20);
        onOlder.tick(20);
        expect([...bds.properties.keys(), ...older.properties.keys()]).toEqual([]);
        expect([...onBds.errors, ...onOlder.errors]).toEqual([]);
    });

    const GIB = 1024 ** 3;

    it.each([
        {
            load: 'a light heap',
            used: 512 * 1024 ** 2,
            text: '§7RAM: §a512M§7/§a4.0G §7(12%)',
            progress: 0.125,
            color: 'green'
        },
        {
            load: 'a heap at the gold text threshold',
            used: 0.6 * 4 * GIB,
            text: '§7RAM: §62.4G§7/§64.0G §7(60%)',
            progress: 0.6,
            color: 'yellow'
        },
        {
            load: 'a heap near its limit',
            used: 0.9 * 4 * GIB,
            text: '§7RAM: §c3.6G§7/§c4.0G §7(90%)',
            progress: 0.9,
            color: 'red'
        }
    ])('shows $load on /rambar, filled with the share of the limit in use', ({ used, text, progress, color }) => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        const { tick } = start(world, server);
        server.current = { ...server.current, heapUsedBytes: used, heapAllocatedBytes: used, heapLimitBytes: 4 * GIB };

        expect(run(world, 'rambar', steve)).toEqual({ status: 'success', message: 'RAM bar on.' });
        tick(1);

        const shown = server.screens.get(steve);
        expect(shown?.text).toBe(text);
        expect(shown?.progress).toBeCloseTo(progress, 10);
        expect(shown?.color).toBe(color);
        expect(run(world, 'rambar', steve)).toEqual({ status: 'success', message: 'RAM bar off.' });
        tick(1);
        expect(server.screens.has(steve)).toBe(false);
    });

    it.each([
        { facing: 'south', yaw: 0, letter: 'S' },
        { facing: 'west', yaw: 90, letter: 'W' },
        { facing: 'north', yaw: 180, letter: 'N' },
        { facing: 'north, turned the other way', yaw: -180, letter: 'N' },
        { facing: 'east', yaw: -90, letter: 'E' },
        { facing: 'east, after a full turn', yaw: 270, letter: 'E' }
    ])('centers the compass on $facing', ({ yaw, letter }) => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        const { tick } = start(world, server);
        world.rotate(steve, { x: 0, y: yaw });

        expect(run(world, 'compass', steve)).toEqual({ status: 'success', message: 'Compass on.' });
        tick(1);

        const shown = server.screens.get(steve);
        expect(shown?.text).toHaveLength(50);
        expect(shown?.text[25]).toBe(letter);
        expect(shown?.progress).toBe(1);
        expect(shown?.color).toBe('blue');
    });

    it('turns the compass with the player, four times a second', () => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        const { tick } = start(world, server);
        run(world, 'compass', steve);
        tick(1);
        server.calls.length = 0;

        world.rotate(steve, { x: 0, y: 90 });
        tick(20);

        expect(server.calls).toEqual([`update ${steve}`, `update ${steve}`, `update ${steve}`, `update ${steve}`]);
        expect(server.screens.get(steve)?.text[25]).toBe('W');
    });

    it('tells the player /rambar and /compass need JSPrismarine on Bedrock Dedicated Server', () => {
        const bds = new MemoryWorld();
        start(bds, undefined, addonOnBds(TPS_BAR));
        const steve = bds.join('Steve');

        expect([run(bds, 'rambar', steve), run(bds, 'compass', steve)]).toEqual([
            {
                status: 'failure',
                message: "The RAM bar needs a JSPrismarine that reports its heap's memory, and this server is not one."
            },
            {
                status: 'failure',
                message: 'The compass needs JSPrismarine 0.23.0 or newer, and this server is not one.'
            }
        ]);
    });

    it('refuses /tpsbar from the console, which has no screen', () => {
        const world = new MemoryWorld();
        start(world, new ManualServer());

        expect(world.commandSet?.run('jsp:tpsbar', { sourceType: 'Server' }, [])).toEqual({
            status: 'failure',
            message: 'Only a player can turn on the TPS bar.'
        });
    });
});

describe.skipIf(!scriptHostAvailable())('the standard placeholders addon', () => {
    let library: ScriptHostLibrary;
    beforeAll(() => {
        library = loadLibrary();
    });
    const runtimes: WorldScripts[] = [];
    afterEach(() => {
        for (const runtime of runtimes.splice(0)) runtime.shutdown();
    });

    /** A world whose clock the test sets, through the world system the scripts' `world.getTimeOfDay` reads. */
    class TimedWorld extends MemoryWorld {
        public readonly worldSystem = memoryWorldSystem('0', this);
    }

    /** Starts the pack over `world`, on a server that gives the live members when `server` is set. */
    const start = (world: MemoryWorld, server?: ManualServer, pack = readAddonPack(PLACEHOLDERS)) => {
        const errors: string[] = [];
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world,
            packs: [pack],
            config: readScriptConfig(undefined),
            log: { info: () => {}, warn: () => {}, verbose: () => {}, error: (line) => errors.push(line) },
            randomSeed: () => 1n,
            ...(server === undefined ? {} : { members: server })
        });
        runtimes.push(scripts);
        scripts.startEarly();
        scripts.startWorld();
        scripts.flush();
        const tick = (count: number) => {
            for (let index = 0; index < count; index++) scripts.flush();
        };
        return { scripts, errors, tick };
    };

    /** A player, or the console when `player` is undefined, runs `/placeholders <action> [text]`. */
    const placeholders = (
        world: MemoryWorld,
        player: string | undefined,
        action: string,
        text?: string
    ): ScriptCommandOutcome | undefined =>
        world.commandSet?.run(
            'jsp:placeholders',
            player === undefined
                ? { sourceType: 'Server' }
                : { sourceType: 'Entity', sourceEntity: { id: player, typeId: 'minecraft:player' } },
            text === undefined ? [action] : [action, text]
        );

    /** Every token of the table, in a text, with each namespace's tokens in table order. */
    const everyToken = Object.entries(PLACEHOLDER_TABLE)
        .flatMap(([namespace, keys]) => Object.keys(keys).map((key) => `{${namespace}:${key}}`))
        .join(' ');

    it('registers /placeholders for operators, with list and parse as its first word and an optional text', () => {
        const world = new MemoryWorld();
        start(world, new ManualServer());

        expect(world.commandSet?.commands).toEqual([
            expect.objectContaining({
                name: 'jsp:placeholders',
                permissionLevel: 1,
                mandatoryParameters: [{ name: 'jsp:placeholders_action', type: 'Enum' }],
                optionalParameters: [{ name: 'text', type: 'String' }]
            })
        ]);
        expect(world.commandSet?.enums).toEqual([{ name: 'jsp:placeholders_action', values: ['list', 'parse'] }]);
    });

    it('lists the player, server and world namespaces with the keys the README documents', () => {
        const world = new MemoryWorld();
        start(world, new ManualServer());

        expect(placeholders(world, world.join('Steve'), 'list')).toEqual({
            status: 'success',
            message: Object.entries(PLACEHOLDER_TABLE)
                .map(([namespace, keys]) => `${namespace}: ${Object.keys(keys).join(', ')}`)
                .join('\n')
        });
        expect(Object.keys(PLACEHOLDER_TABLE)).toEqual(['player', 'server', 'world']);
    });

    it('renders every token for the player who runs parse', () => {
        const world = new TimedWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        world.setAttribute(steve, 'minecraft:health', 15.4);
        world.setGameMode(steve, 'Creative');
        world.teleport(steve, 'minecraft:the_nether', { x: 10.9, y: -3.2, z: 0.5 });
        world.setWeather('minecraft:the_nether', 'Thunder', 100);
        world.worldSystem.setAbsoluteTime(2 * 24_000 + 13_500);
        server.pings.set(steve, 41.6);
        server.current = {
            ...server.current,
            tps: 19.26,
            tpsAverages: [19, 19, 19],
            lastTickMs: 60,
            averageTickMs: 12.345
        };
        world.join('Alex');
        const { tick } = start(world, server);
        tick(2 * 1200);

        expect(placeholders(world, steve, 'parse', everyToken)).toEqual({
            status: 'success',
            message:
                'Steve 42 15 20 Creative the_nether 10 -4 0 0 ' +
                `19.3 12.3 2 ${TEST_SERVER.maxPlayers} ${TEST_SERVER.version} 2m ` +
                '19:30 2 Thunder'
        });
    });

    it('renders for no player from the console, leaving the player tokens and any other unknown token', () => {
        const world = new MemoryWorld();
        world.join('Steve');
        const { errors } = start(world, new ManualServer());

        expect(
            placeholders(world, undefined, 'parse', '{player:name} has {server:online} {other:thing} {world:moon}')
        ).toEqual({ status: 'success', message: '{player:name} has 1 {other:thing} {world:moon}' });
        expect(errors).toEqual([]);
    });

    it('knows the weather once it has changed, per dimension', () => {
        const world = new MemoryWorld();
        const steve = world.join('Steve');
        const { tick } = start(world, new ManualServer());
        expect(placeholders(world, undefined, 'parse', '{world:weather}')?.message).toBe('{world:weather}');

        world.setWeather('minecraft:overworld', 'Rain', 100);
        tick(1);
        expect(placeholders(world, undefined, 'parse', '{world:weather}')?.message).toBe('Rain');
        expect(placeholders(world, steve, 'parse', '{world:weather}')?.message).toBe('Rain');
        world.teleport(steve, 'minecraft:the_end', { x: 0, y: 64, z: 0 });
        expect(placeholders(world, steve, 'parse', '{world:weather}')?.message).toBe('{world:weather}');
    });

    it('leaves {player:ping} until the connection has a sample', () => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const steve = world.join('Steve');
        start(world, server);

        expect(placeholders(world, steve, 'parse', '{player:ping}ms')?.message).toBe('{player:ping}ms');
        server.pings.set(steve, 7);
        expect(placeholders(world, steve, 'parse', '{player:ping}ms')?.message).toBe('7ms');
    });

    it('asks for a text when parse has none', () => {
        const world = new MemoryWorld();
        start(world, new ManualServer());

        expect(placeholders(world, world.join('Steve'), 'parse')).toEqual({
            status: 'failure',
            message: 'Usage: /placeholders parse <text>'
        });
    });

    it('says the placeholders need JSPrismarine on Bedrock Dedicated Server, and on a server without the registry', () => {
        const needsJsprismarine = {
            status: 'failure',
            message: 'Standard placeholders need JSPrismarine 0.23.0 or newer, and this server is not one.'
        };
        const bds = new MemoryWorld();
        const onBds = start(bds, undefined, addonOnBds(PLACEHOLDERS));
        expect(placeholders(bds, bds.join('Steve'), 'list')).toEqual(needsJsprismarine);

        const older = new MemoryWorld();
        const onOlder = start(older);
        expect(placeholders(older, undefined, 'parse', '{server:tps}')).toEqual(needsJsprismarine);

        onBds.tick(20);
        onOlder.tick(20);
        expect([...onBds.errors, ...onOlder.errors]).toEqual([]);
    });

    it.each([
        [0, '06:00'],
        [500, '06:30'],
        [6000, '12:00'],
        [13_500, '19:30'],
        [18_000, '00:00'],
        [23_999, '05:59'],
        [24_000 + 1000, '07:00']
    ])('reads tick %i of the day as %s on the clock', (ticks, clock) => {
        expect(clockOf(ticks)).toBe(clock);
    });

    it.each([
        [0, '0m'],
        [1199, '0m'],
        [1200, '1m'],
        [60 * 1200, '1h 0m'],
        [(60 + 3) * 1200, '1h 3m'],
        [(24 * 60 + 3) * 1200, '1d 0h 3m'],
        [(26 * 60 + 3) * 1200, '1d 2h 3m']
    ])('renders %i ticks of uptime as %s', (ticks, uptime) => {
        expect(uptimeOf(ticks)).toBe(uptime);
    });
});
