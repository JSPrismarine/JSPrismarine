/**
 * The MOTD addon, run as a server runs it: the pack's real files in a runtime over a memory world,
 * with a server double that keeps what the server list shows. The addon's own decisions, in
 * `motd.js`, are tested first, loaded straight from the pack.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ScriptHostLibrary } from '../ScriptEngine';
import { addonDirectory, addonPackOnBds, readAddonPack } from '../testing/addonPack.test-utils';
import { writeInlinePack } from '../testing/inlinePack.test-utils';
import { loadLibrary, scriptHostAvailable, TEST_SERVER } from '../testing/library.test-utils';
import { ManualServer, ManualServerList } from '../testing/manualServer.test-utils';
import { MemoryConfigStore } from '../testing/memoryConfigStore.test-utils';
import { MemoryWorld } from '../testing/memoryWorld.test-utils';
import type { ScriptLevelInfo, ScriptLevelMembers } from './jsprismarineMembers';
import type { ScriptPack } from './pack';
import { readScriptConfig } from './pack';
import type { ScriptCommandArgument, ScriptCommandOutcome } from './world';
import { WorldScripts } from './WorldScripts';

const MOTD = await addonDirectory('motd');

/** The functions `motd.js` exports, typed as the tests call them. */
interface MotdModule {
    readonly DEFAULT_INTERVAL: number;
    readonly DEFAULT_FRAME_INTERVAL: number;
    readonly ACTIONS: readonly string[];
    readConfig(value: unknown): Record<string, unknown> & { problems: string[] };
    withChanges(raw: unknown, changes: Record<string, unknown>): unknown;
    readonly FramePicker: new (random?: () => number) => {
        pick(
            count: number,
            tick: number,
            frameInterval: number,
            order: string
        ): { index: number; nextChangeTick?: number };
    };
    countOf(text: string): number | undefined;
    lineOf(text: string): string;
}

// The pack's module is plain JavaScript, so the import is the one untyped boundary of these tests.
const motd: MotdModule = await import(pathToFileURL(join(MOTD, 'scripts', 'motd.js')).href);

describe('the MOTD module', () => {
    const { readConfig, withChanges, FramePicker, countOf, lineOf, DEFAULT_INTERVAL, DEFAULT_FRAME_INTERVAL } = motd;

    it('reads an absent or empty file as the defaults, changing nothing', () => {
        for (const value of [undefined, {}]) {
            expect(readConfig(value)).toEqual({
                enabled: true,
                interval: DEFAULT_INTERVAL,
                frameInterval: DEFAULT_FRAME_INTERVAL,
                rotation: 'interval',
                order: 'in-order',
                motd: undefined,
                levelName: undefined,
                onlinePlayers: undefined,
                maxPlayers: undefined,
                problems: []
            });
        }
    });

    it('reads every field: lines as a template or frames, counts as a number or a template', () => {
        const tree = { rawtext: [{ gradient: { colors: ['#ff0000', '#0000ff'], rawtext: ['Lobby'] } }] };
        expect(
            readConfig({
                interval: 10,
                frameInterval: 40,
                enabled: false,
                rotation: 'refresh',
                order: 'random',
                motd: ['&aOne', tree],
                levelName: 'Hub',
                onlinePlayers: '{server:online}',
                maxPlayers: -5
            })
        ).toMatchObject({
            interval: 10,
            frameInterval: 40,
            enabled: false,
            rotation: 'refresh',
            order: 'random',
            motd: ['&aOne', tree],
            levelName: 'Hub',
            onlinePlayers: '{server:online}',
            maxPlayers: -5,
            problems: []
        });
    });

    it('leaves out each field of the wrong shape and names it, keeping the rest', () => {
        const config = readConfig({
            enabled: 'yes',
            interval: 0,
            rotation: 'hourly',
            order: 'backwards',
            motd: [],
            levelName: 7,
            onlinePlayers: -2_147_483_649,
            maxPlayers: 1.5
        });

        expect(config).toMatchObject({
            enabled: true,
            interval: DEFAULT_INTERVAL,
            rotation: 'interval',
            order: 'in-order',
            motd: undefined,
            maxPlayers: undefined
        });
        expect(config.problems).toEqual([
            '`enabled` is not true or false',
            '`interval` is not a whole number of ticks, 1 or more',
            '`rotation` is not one of interval, refresh',
            '`order` is not one of in-order, random',
            '`motd` is not a template or a list of templates',
            '`levelName` is not a template or a list of templates',
            '`onlinePlayers` is not a whole number from -2147483648 to 2147483647 or a template',
            '`maxPlayers` is not a whole number from -2147483648 to 2147483647 or a template'
        ]);
        expect(readConfig([]).problems).toEqual(['the file is not a JSON object']);
    });

    it('gives each frame its turn in order, and never changes a list of one', () => {
        const picker = new FramePicker();

        expect([0, 9, 10, 20, 30].map((tick) => picker.pick(3, tick, 10, 'in-order'))).toEqual([
            { index: 0, nextChangeTick: 10 },
            { index: 0, nextChangeTick: 10 },
            { index: 1, nextChangeTick: 20 },
            { index: 2, nextChangeTick: 30 },
            { index: 0, nextChangeTick: 40 }
        ]);
        expect(picker.pick(1, 50, 10, 'random')).toEqual({ index: 0, nextChangeTick: undefined });
    });

    it('keeps a random frame for its whole turn, and never gives it the next one', () => {
        const rolls = [0.5, 0.5, 0, 0.99];
        const picker = new FramePicker(() => rolls.shift() ?? 0);

        // Of the frames 0, 1 and 2: the roll picks 1, then among 0 and 2, then 0 and 1, then 1 and 2.
        expect([0, 5, 10, 20, 30].map((tick) => picker.pick(3, tick, 10, 'random').index)).toEqual([1, 1, 2, 0, 2]);
        // A list that got shorter since picks among what is left.
        expect(picker.pick(2, 31, 10, 'random').index).toBe(0);
    });

    it('reads a rendered count, refusing what is not a whole number in range', () => {
        expect([countOf('12'), countOf(' 7 '), countOf('0'), countOf('-1')]).toEqual([12, 7, 0, -1]);
        expect([
            countOf('{server:online}'),
            countOf('--1'),
            countOf('1.5'),
            countOf(''),
            countOf('2147483648')
        ]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    });

    it('writes a change into the file, keeping what else the owner put in it', () => {
        expect(withChanges({ interval: 5, motd: 'old', note: 'mine' }, { motd: '&anew' })).toEqual({
            interval: 5,
            note: 'mine',
            motd: '&anew'
        });
        expect(withChanges(undefined, { enabled: false })).toEqual({ enabled: false });
    });

    it('swaps a semicolon the Bedrock ping cannot carry for a colon', () => {
        expect(lineOf('Lobby; 3 online')).toBe('Lobby: 3 online');
    });
});

const directories: string[] = [];
afterAll(() => {
    for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

/** The addon as Bedrock Dedicated Server runs it. */
const motdOnBds = (): ScriptPack => {
    const { pack, directory } = addonPackOnBds(MOTD);
    directories.push(directory);
    return pack;
};

/** A pack that provides what the placeholders addon would: `server` with `online` and `max`. */
const providerPack = (): ScriptPack => {
    const { pack, directory } = writeInlinePack(
        `import('@jsprismarine/placeholders').then((placeholders) => {
            placeholders.register('server', {
                keys: ['online', 'max', 'word'],
                resolve: (key) => (key === 'online' ? 3 : key === 'max' ? 50 : 'many')
            });
        });`,
        { name: 'provider', moduleUuid: '5f3b0f3e-6f1e-4c1c-9d4a-0b7c0a1a0002' }
    );
    directories.push(directory);
    return pack;
};

/** The members of a level, whether or not it is the one players join in. */
const levelMembers = (entry: boolean): ScriptLevelMembers => {
    const level: ScriptLevelInfo = { id: 'level', name: 'world', attached: true, entry, players: [] };
    const unused = () => Promise.reject(new TypeError('The MOTD addon changes no level.'));
    return {
        current: () => level,
        list: () => [level],
        levelOf: () => level,
        arrivalOf: () => undefined,
        sharedParts: () => [],
        transfer: unused,
        create: unused,
        attach: unused,
        detach: unused,
        delete: unused
    };
};

describe.skipIf(!scriptHostAvailable())('the MOTD addon', () => {
    let library: ScriptHostLibrary;
    beforeAll(() => {
        library = loadLibrary();
    });
    const runtimes: WorldScripts[] = [];
    afterEach(() => {
        for (const runtime of runtimes.splice(0)) runtime.shutdown();
    });

    /** Starts the addon beside the provider, with the config file holding `configured` when given. */
    const start = (configured?: unknown, pack = readAddonPack(MOTD), entry = true) => {
        const world = new MemoryWorld();
        const server = new ManualServer();
        const list = new ManualServerList();
        server.serverList = list;
        server.levels = levelMembers(entry);
        const store = new MemoryConfigStore();
        if (configured !== undefined) store.values.set(pack.directory, configured);
        const warnings: string[] = [];
        const scripts = new WorldScripts({
            server: TEST_SERVER,
            library,
            world,
            packs: [providerPack(), pack],
            config: readScriptConfig(undefined),
            log: { info: () => {}, warn: (line) => warnings.push(line), verbose: () => {}, error: () => {} },
            randomSeed: () => 1n,
            members: server,
            addonConfig: store
        });
        runtimes.push(scripts);
        scripts.startEarly();
        scripts.startWorld();
        scripts.flush();
        const tick = (count: number) => {
            for (let index = 0; index < count; index++) scripts.flush();
        };
        /** What the scripts printed with `console.warn`, without the prefix. */
        const printed = () =>
            warnings.filter((line) => line.startsWith('[Scripting] ')).map((line) => line.slice('[Scripting] '.length));
        /** Someone at the console runs `/motd`. */
        const command = (args: readonly ScriptCommandArgument[]): ScriptCommandOutcome | undefined =>
            world.commandSet?.run('jsp:motd', { sourceType: 'Server' }, args);
        return { scripts, world, list, store, pack, tick, printed, command };
    };

    it('registers /motd for operators, with its actions as an enum', () => {
        const { world } = start();

        expect(world.commandSet?.commands).toEqual([
            {
                name: 'jsp:motd',
                description: 'Shows, sets, enables or disables the MOTD the server list renders from a template.',
                // CommandPermissionLevel.GameDirectors, which an operator has.
                permissionLevel: 1,
                cheatsRequired: false,
                mandatoryParameters: [{ name: 'jsp:motd_action', type: 'Enum' }],
                optionalParameters: [
                    { name: 'value', type: 'String' },
                    { name: 'text', type: 'String' }
                ]
            }
        ]);
        expect(world.commandSet?.enums).toEqual([{ name: 'jsp:motd_action', values: [...motd.ACTIONS] }]);
    });

    it('leaves the server list alone until the config sets something', () => {
        const { list, tick } = start();
        tick(40);

        expect(list.calls).toEqual([]);
    });

    it('renders the lines with placeholders and colors and the counts, sending only what changed', () => {
        const { list, tick } = start({
            motd: '&aWelcome! &7{server:online} online',
            levelName: 'Lobby',
            onlinePlayers: '{server:online}',
            maxPlayers: 100
        });
        tick(60);

        expect(list.calls).toEqual([
            'update {"motd":"§aWelcome! §73 online","levelName":"Lobby","onlinePlayers":3,"maxPlayers":100}'
        ]);
        expect(list.current()).toEqual({
            motd: '§aWelcome! §73 online',
            levelName: 'Lobby',
            onlinePlayers: 3,
            maxPlayers: 100
        });
    });

    it('shows each frame of a list in turn, rendering again when the frame changes', () => {
        const { list, tick } = start({ interval: 1000, frameInterval: 10, motd: ['&aOne', '&bTwo'] });
        tick(25);

        expect(list.calls).toEqual(['update {"motd":"§aOne"}', 'update {"motd":"§bTwo"}', 'update {"motd":"§aOne"}']);
    });

    it('gives the server every template of a list to rotate per refresh, once while none changes', () => {
        const { list, tick } = start({
            rotation: 'refresh',
            order: 'random',
            motd: ['&aOne', '{server:online} online'],
            levelName: 'Hub'
        });
        tick(60);

        expect(list.calls).toEqual([
            'update {"motd":{"motds":["§aOne","3 online"],"order":"random"},"levelName":"Hub"}'
        ]);
    });

    it('shows a negative count, fixed or rendered', () => {
        const { list, tick } = start({ onlinePlayers: '-{server:online}', maxPlayers: -1 });
        tick(2);

        expect(list.current()).toMatchObject({ onlinePlayers: -3, maxPlayers: -1 });
    });

    it('sets the MOTD with /motd set, and keeps it in the config', () => {
        const { list, store, pack, tick, command } = start({ maxPlayers: 10 });
        tick(2);

        expect(command(['set', '&e{server:max} slots'])).toEqual({ status: 'success', message: 'MOTD template set.' });
        tick(2);
        expect(store.values.get(pack.directory)).toEqual({ maxPlayers: 10, motd: '&e{server:max} slots' });
        expect(list.current().motd).toBe('§e50 slots');
        expect(command(['show'])).toEqual({
            status: 'success',
            message:
                'The server list shows: §e50 slots (JSPrismarine), 2/10 players.\nThe MOTD template is &e{server:max} slots'
        });
        expect(command(['set'])).toEqual({ status: 'failure', message: 'Usage: /motd set <template>' });
        expect(command(['reset'])).toEqual({
            status: 'failure',
            message: 'Usage: /motd <show|set|temp|enable|disable> ...'
        });
    });

    it("gives the list back to the server with /motd disable, and the config's values again with /motd enable", () => {
        const { list, store, pack, tick, command } = start({ motd: 'Hi', levelName: 'Hub', maxPlayers: 10 });
        tick(2);

        expect(command(['disable'])).toMatchObject({ status: 'success' });
        tick(2);
        expect(store.values.get(pack.directory)).toEqual({
            motd: 'Hi',
            levelName: 'Hub',
            maxPlayers: 10,
            enabled: false
        });
        expect(list.current()).toEqual(ManualServerList.OWN);

        expect(command(['set', 'Later'])).toEqual({
            status: 'success',
            message: 'MOTD template set. Run /motd enable to show it in the list.'
        });
        tick(2);
        expect(list.current()).toEqual(ManualServerList.OWN);

        expect(command(['enable'])).toMatchObject({ status: 'success' });
        tick(2);
        expect(list.current()).toMatchObject({ motd: 'Later', levelName: 'Hub', maxPlayers: 10 });
    });

    it('pins a temporary MOTD over the config, without writing it there, and unpins it', () => {
        const configured = { enabled: false, motd: 'Hi' };
        const { list, store, pack, tick, command } = start(configured);
        tick(2);

        expect(command(['temp', 'set', '&cBack at {server:max}; sorry'])).toMatchObject({ status: 'success' });
        tick(1);
        expect(list.calls).toEqual(['pin §cBack at 50: sorry']);
        expect(store.values.get(pack.directory)).toEqual(configured);
        expect(command(['show'])?.message).toContain('A temporary MOTD shows over it');

        expect(command(['temp', 'clear'])).toMatchObject({ status: 'success' });
        tick(1);
        expect(list.calls.at(-1)).toBe('unpin');
        expect(command(['temp', 'clear'])).toEqual({ status: 'failure', message: 'No temporary MOTD is set.' });
        for (const args of [['temp'], ['temp', 'set'], ['temp', 'pause']]) {
            expect(command(args)).toEqual({
                status: 'failure',
                message: 'Usage: /motd temp set <text>, or /motd temp clear'
            });
        }
    });

    it('leaves the list to the copy in the entry level, and still pins a temporary MOTD from another', () => {
        const { list, tick, command } = start({ motd: ['One', 'Two'], frameInterval: 5 }, readAddonPack(MOTD), false);
        tick(20);
        expect(list.calls).toEqual([]);

        command(['temp', 'set', 'Down']);
        tick(1);
        expect(list.calls).toEqual(['pin Down']);
    });

    it('keeps the real count and says so once when a count template renders no number', () => {
        const { list, tick, printed } = start({ onlinePlayers: '{server:word}' });
        tick(60);

        expect(list.calls).toEqual([]);
        expect(printed()).toEqual([
            '[MOTD] `onlinePlayers` rendered to "many", which is not a count, so the list keeps its own.'
        ]);
    });

    it('names a field of the wrong shape on the console, and applies the rest', () => {
        const { list, tick, printed } = start({ motd: 7, maxPlayers: 30 });
        tick(2);

        expect(printed()).toEqual(['[MOTD] addons/motd.config.json: `motd` is not a template or a list of templates.']);
        expect(list.calls).toEqual(['update {"maxPlayers":30}']);
    });

    it('takes its changes back when the scripts stop', () => {
        const { scripts, list, tick } = start({ motd: 'Hi' });
        tick(2);
        scripts.shutdown();

        expect(list.calls).toEqual(['update {"motd":"Hi"}', 'reset']);
    });

    it('says it needs JSPrismarine on Bedrock Dedicated Server, and changes nothing', () => {
        const { list, tick, command } = start({ motd: 'Hi' }, motdOnBds());
        tick(20);

        expect(command(['show'])).toEqual({
            status: 'failure',
            message: 'The MOTD addon needs JSPrismarine 0.30.4 or newer, and this server is not one.'
        });
        expect(list.calls).toEqual([]);
    });
});
