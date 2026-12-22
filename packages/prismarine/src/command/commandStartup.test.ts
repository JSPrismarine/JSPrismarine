// @module-tag integration

/**
 * The vanilla command set against a real booted server.
 *
 * `host.test.ts` exercises the host's verbs over doubles; this boots the thing
 * itself - real managers, a real Flat world, a real LevelDB provider - and
 * runs command lines through `CommandManager.dispatchCommand`, which is the
 * path a player's `CommandRequestPacket` takes. The two together are what say
 * the command layer is wired rather than merely present.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { SelectorDialect } from '@jsprismarine/commands/selector';
import { Logger } from '@jsprismarine/logger';
import { load } from '@jsprismarine/packs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import Server from '../Server';
import { Config } from '../config/Config';
import { buildContentTags } from '../content/tags';
import { openContainerContents } from '../inventory/containerStore';
import { EYE_HEIGHT } from '../entity/playerEyes';
import { stub } from '../testing/stub.test.helper';
import { sessionOnPrototype } from '../testing/storePlayer.test.helper';
import type PlayerSession from '../player/PlayerSession';
import type { World } from '../world/World';
import { Position } from '../world/Position';
import type { CommandExecutor } from './CommandExecutor';
import { UNWIRED_COMMANDS } from './vanillaCommands';
import { stubRakNetListener } from '../testing/rakNetListener.test.helper';

stubRakNetListener();

/** A config that answers every startup question without reading a file, as `startup.test.ts` does. */
const debugConfig = (levelName: string) =>
    new (class DebugConfig extends Config {
        public override async enable() {}
        public override getServerIp() {
            return '0.0.0.0';
        }
        public override getLevelName() {
            return levelName;
        }
        public override getWorlds() {
            return { [levelName]: { preset: 'minecraft:flat', provider: 'LevelDB', seed: 1 } };
        }
        public override getPreloadRadius() {
            return 0;
        }
        public override getMaxPlayers() {
            return 1;
        }
        public override getGamemode() {
            return 'creative';
        }
        public override getMotd() {
            return 'CI';
        }
        public override getViewDistance() {
            return 4;
        }
        public override getOnlineMode() {
            return false;
        }
        public override getJavaEnabled() {
            return false;
        }
        public override getEnableTicking() {
            return false;
        }
        public override getEnableProcessTitle() {
            return false;
        }
    })();

/** What an entity definition adds to the fixture's health and family: components, groups and events. */
interface DefinitionParts {
    readonly components?: Record<string, unknown>;
    readonly component_groups?: Record<string, unknown>;
    readonly events?: Record<string, unknown>;
}

/**
 * Writes the entity definitions this command integration test exercises.
 *
 * @param notSummonable - The identifiers whose definitions say `"is_summonable": false`.
 * @param parts - What each identifier's definition carries beyond its health and family, so a
 *   test does not lean on the vanilla pack, which CI does not have.
 */
const writeBehaviorPack = (
    at: string,
    identifiers: readonly string[],
    notSummonable: readonly string[] = [],
    parts: Readonly<Record<string, DefinitionParts>> = {}
): void => {
    const files: Record<string, unknown> = {
        'manifest.json': {
            format_version: 2,
            header: {
                name: 'commandfixture',
                uuid: '2f3c1f00-0000-4000-8000-0000000000a1',
                version: [1, 0, 0],
                min_engine_version: [1, 26, 50]
            },
            modules: [{ type: 'data', uuid: '2f3c1f00-0000-4000-8001-0000000000a1', version: [1, 0, 0] }]
        }
    };
    for (const [index, identifier] of identifiers.entries()) {
        files[`entities/${index}-${identifier.replace(':', '_')}.json`] = {
            format_version: '1.21.0',
            'minecraft:entity': {
                description: { identifier, is_spawnable: true, is_summonable: !notSummonable.includes(identifier) },
                components: {
                    'minecraft:health': { value: 40, max: 40 },
                    'minecraft:type_family': { family: [identifier.split(':')[1], 'mob'] },
                    ...parts[identifier]?.components
                },
                ...(parts[identifier]?.component_groups === undefined
                    ? {}
                    : { component_groups: parts[identifier]?.component_groups }),
                ...(parts[identifier]?.events === undefined ? {} : { events: parts[identifier]?.events })
            }
        };
    }

    for (const [relative, data] of Object.entries(files)) {
        const absolute = path.join(at, ...relative.split('/'));
        mkdirSync(path.dirname(absolute), { recursive: true });
        writeFileSync(absolute, JSON.stringify(data));
    }
};

describe('the command layer on a booted server', () => {
    let root: string;
    let server: Server;
    let world: World;
    const answers: string[] = [];

    /** The console, as far as the dispatcher is concerned. */
    let sender: CommandExecutor;

    /**
     * Runs a line at the console, in the console's syntax unless told which edition's. A sender that
     * states its dialect reads every line in it, as a player does.
     */
    const run = async (line: string, dialect?: SelectorDialect) => {
        answers.length = 0;
        const as: CommandExecutor = dialect === undefined ? sender : { ...sender, getCommandDialect: () => dialect };
        return server.getCommandManager().dispatchCommand(as, as, line);
    };

    /** Restored in `afterAll`, so a later test in the same worker reads what it expects. */
    let previousDir: string | undefined;

    beforeAll(async () => {
        root = mkdtempSync(path.join(tmpdir(), 'jsprismarine-command-startup-'));
        writeBehaviorPack(
            path.join(root, 'behaviorpack'),
            ['minecraft:pig', 'minecraft:cow', 'minecraft:sheep', 'minecraft:zombie'],
            [],
            {
                // A pig's baby grows up and a zombie's never does, as in the vanilla pack.
                'minecraft:pig': {
                    component_groups: {
                        'minecraft:pig_baby': { 'minecraft:is_baby': {}, 'minecraft:ageable': { duration: 1200 } }
                    },
                    events: { 'minecraft:entity_born': { add: { component_groups: ['minecraft:pig_baby'] } } }
                },
                'minecraft:zombie': {
                    component_groups: { 'minecraft:zombie_baby': { 'minecraft:is_baby': {} } },
                    events: { 'minecraft:entity_born': { add: { component_groups: ['minecraft:zombie_baby'] } } }
                }
            }
        );
        writeFileSync(
            path.join(root, 'config.json'),
            `${JSON.stringify(
                {
                    'content-strict': false,
                    'content-world-packs': [path.join(root, 'behaviorpack')],
                    'content-datapacks': []
                },
                null,
                4
            )}\n`
        );
        previousDir = process.env.JSP_DIR;
        process.env.JSP_DIR = root;

        server = new Server({ logger: new Logger(), config: debugConfig('commands'), headless: true });
        vi.spyOn(server, 'shutdown').mockResolvedValue(true);
        await server.bootstrap('127.0.0.1', 0);

        world = server.getWorldManager().getEntryWorld();
        // Nothing is preloaded at radius 0, and the command verbs write through
        // the synchronous loaded-chunk path on purpose, so the chunk the test
        // writes into is asked for first - which is what a player standing in
        // it would have done.
        await world.getChunkAt(0, 0);

        sender = {
            sendMessage: (message: string) => {
                answers.push(message);
            },
            getName: () => 'CONSOLE',
            getFormattedUsername: () => 'CONSOLE',
            getServer: () => server
        };
    }, 120_000);

    afterAll(async () => {
        // Guarded: a boot that threw leaves no world, and failing to tidy up
        // would report a second failure on top of the real one.
        await world?.getProvider().disable();
        rmSync(root, { recursive: true, force: true });
        if (previousDir === undefined) delete process.env.JSP_DIR;
        else process.env.JSP_DIR = previousDir;
    });

    it('registers the wired set and nothing else', () => {
        const registry = server.getCommandManager().getVanillaCommands('java');

        expect(registry.getNames().length).toBeGreaterThan(0);
        expect(registry.getExcludedNames().sort()).toEqual(Object.keys(UNWIRED_COMMANDS).sort());
    });

    it('places a block through /setblock', async () => {
        await expect(run('/setblock 0 70 0 minecraft:stone')).resolves.toBe(true);

        expect(world.loadedBlockAt(0, 70, 0)?.name).toBe('minecraft:stone');
    });

    it('fills a region through /fill', async () => {
        await expect(run('/fill 1 70 1 2 70 2 minecraft:cobblestone')).resolves.toBe(true);

        expect(world.loadedBlockAt(1, 70, 1)?.name).toBe('minecraft:cobblestone');
        expect(world.loadedBlockAt(2, 70, 2)?.name).toBe('minecraft:cobblestone');
    });

    // Without the states, every /fill writes a default state: logs all point one way and the
    // leaves it places are the decaying kind, with no way to ask for anything else.
    it('fills a region in the block state /fill was given', async () => {
        await expect(run('/fill 1 72 1 2 72 2 minecraft:oak_log ["pillar_axis"="x"]')).resolves.toBe(true);

        expect(world.loadedBlockAt(1, 72, 1)?.states).toMatchObject({ pillar_axis: 'x' });
        expect(world.loadedBlockAt(2, 72, 2)?.states).toMatchObject({ pillar_axis: 'x' });
    });

    it('still reads the fill mode after a block state', async () => {
        await run('/fill 1 73 1 2 73 2 minecraft:stone');
        await run('/setblock 1 73 1 minecraft:air');

        await expect(run('/fill 1 73 1 2 73 2 minecraft:oak_log ["pillar_axis"="z"] keep')).resolves.toBe(true);

        // `keep` writes only where the region was empty, and what it wrote there is the state
        // the line named rather than the block's default.
        expect(world.loadedBlockAt(1, 73, 1)?.name).toBe('minecraft:oak_log');
        expect(world.loadedBlockAt(1, 73, 1)?.states).toMatchObject({ pillar_axis: 'z' });
        expect(world.loadedBlockAt(2, 73, 2)?.name).toBe('minecraft:stone');
    });

    it('summons an entity through /summon', async () => {
        const before = world.getActors().length;

        await expect(run('/summon minecraft:pig 4 70 4')).resolves.toBe(true);

        expect(world.getActors().length).toBe(before + 1);
        expect(world.getActors().at(-1)?.getType()).toBe('minecraft:pig');
    });

    it('summons a baby when the tag says so, reading the tag the type reads', async () => {
        /** The store entity standing in a block column, wherever in the block Java centered it. */
        const entityAt = (x: number) =>
            world
                .dataEntities()
                ?.runtime.entities()
                .toArray()
                .find((entity) => Math.floor(entity.position.x) === x);
        const isBaby = (x: number) => entityAt(x)?.instance.hasComponent('minecraft:is_baby');

        await expect(run('/summon minecraft:zombie 20 70 20 {IsBaby:1b}')).resolves.toBe(true);
        await expect(run('/summon minecraft:pig 21 70 21 {Age:-6000}')).resolves.toBe(true);
        await expect(run('/summon minecraft:pig 22 70 22 {Age:0}')).resolves.toBe(true);
        await expect(run('/summon minecraft:pig 23 70 23 {IsBaby:1b}')).resolves.toBe(true);
        await expect(run('/summon minecraft:zombie 24 70 24 {Age:-24000}')).resolves.toBe(true);

        expect(isBaby(20)).toBe(true);
        expect(isBaby(21)).toBe(true);
        expect(entityAt(21)?.instance.componentState.snapshot()['minecraft:ageable']).toMatchObject({
            remaining: 6000
        });
        // An adult's age, and the tag the other kind of mob reads, make no baby.
        expect(isBaby(22)).toBe(false);
        expect(isBaby(23)).toBe(false);
        expect(isBaby(24)).toBe(false);
    });

    it('uses a player’s feet when /summon has no coordinates', async () => {
        const player = sessionOnPrototype({
            getRuntimeId: () => 99n,
            getType: () => 'minecraft:player',
            getName: () => 'TestPlayer',
            getPosition: () => new Position(11.5, 70 + EYE_HEIGHT, 12.5, world),
            getFeetY: () => 70,
            getWorld: () => world,
            yaw: 0,
            pitch: 0
        });

        await expect(
            server.getCommandManager().dispatchCommand(sender, player, '/summon minecraft:pig ~ ~ ~')
        ).resolves.toBe(true);

        const summoned = world
            .dataEntities()
            ?.runtime.entities()
            .toArray()
            .find((entity) => entity.identifier === 'minecraft:pig' && entity.position.x === 11.5);
        expect(summoned?.position).toEqual({ x: 11.5, y: 70, z: 12.5 });
    });

    it('kills what it summoned through /kill', async () => {
        await run('/summon minecraft:cow 6 70 6');
        const cow = world.getActors().find((entity) => entity.getType() === 'minecraft:cow');

        const id = cow === undefined ? undefined : Number(cow.getRuntimeId());

        await expect(run('/kill @e[type=cow]')).resolves.toBe(true);
        // Gone from the store inside the command, although this server is booted with ticking
        // off: a death runs in the commit of the blow that caused it.
        expect(id).toBeDefined();
        expect(id === undefined ? undefined : world.dataEntities().runtime.byId(id)).toBeUndefined();
    });

    it('changes the time through /time', async () => {
        await expect(run('/time set 6000')).resolves.toBe(true);

        expect(world.getDayTime()).toBe(6000);
    });

    it('reads and writes a gamerule under the name the world keeps', async () => {
        await expect(run('/gamerule fall_damage false')).resolves.toBe(true);

        expect(world.getGameRuleManager()?.getGameRule('fallDamage')?.[0]).toBe(false);
    });

    it('answers /help with a bordered page of the wired set', async () => {
        await expect(run('/help')).resolves.toBe(true);

        expect(answers.some((line) => line.includes('§f Help §b1§f/'))).toBe(true);
        expect(answers.some((line) => line.includes('/clear'))).toBe(true);
        expect(answers.some((line) => line.includes('/attribute'))).toBe(false);
        expect(answers.some((line) => line.includes('Usage:'))).toBe(true);
    });

    it('runs a chain through /execute', async () => {
        await run('/summon minecraft:pig 8 70 8');

        await expect(run('/execute as @e[type=pig] at @s run setblock ~ ~-1 ~ minecraft:gold_block')).resolves.toBe(
            true
        );
        expect(world.loadedBlockAt(8, 69, 8)?.name).toBe('minecraft:gold_block');
    });

    it('tests a real block through /testforblock', async () => {
        await run('/setblock 3 70 3 minecraft:stone');

        await expect(run('/testforblock 3 70 3 minecraft:stone', 'bedrock')).resolves.toBe(true);
        await expect(run('/testforblock 3 70 3 minecraft:dirt', 'bedrock')).resolves.toBe(false);
    });

    it('counts real entities through /testfor', async () => {
        await run('/summon minecraft:sheep 9 70 9');

        await expect(run('/testfor @e[type=sheep]', 'bedrock')).resolves.toBe(true);
        await expect(run('/testfor @e[type=wolf]', 'bedrock')).resolves.toBe(false);
    });

    // Every `family` test used to fail, because the host answered no families at all, so
    // `/kill @e[family=monster]` and every other family selector reached nothing.
    it('matches a mob by the type families its definition declares', async () => {
        await run('/summon minecraft:cow 11 70 11');

        await expect(run('/testfor @e[type=cow,family=cow]', 'bedrock')).resolves.toBe(true);
        await expect(run('/testfor @e[type=cow,family=mob]', 'bedrock')).resolves.toBe(true);
        await expect(run('/testfor @e[type=cow,family=monster]', 'bedrock')).resolves.toBe(false);
    });

    it('excludes a family the selector negates', async () => {
        await run('/summon minecraft:pig 12 70 12');

        await expect(run('/testfor @e[type=pig,family=!mob]', 'bedrock')).resolves.toBe(false);
        await expect(run('/testfor @e[type=pig,family=!monster]', 'bedrock')).resolves.toBe(true);
    });

    it('reports an unregistered command as unknown', async () => {
        await expect(run('/jsprismarine_test_command_does_not_exist')).resolves.toBe(false);

        expect(answers.some((line) => line.includes('Unknown command'))).toBe(true);
    });

    it('still runs the class-registered commands the package does not supersede', async () => {
        await expect(run('/version')).resolves.toBe(true);

        expect(answers.some((line) => line.includes('JSPrismarine'))).toBe(true);
    });

    describe('the mcfunction runtime, over a datapack on disk', () => {
        /**
         * Loaded through `@jsprismarine/packs` and handed to the command
         * manager, rather than through a whole content build: the functions
         * are the only half of a pack stack this exercises, and swapping the
         * server's content would also swap the block tables the rest of this
         * file writes through.
         */
        beforeAll(() => {
            const pack = path.join(root, 'datapack');
            const files: Record<string, string> = {
                'pack.mcmeta': JSON.stringify({ pack: { description: 'fixture', min_format: 121, max_format: 121 } }),
                'data/fixture/function/build.mcfunction': [
                    '# Two blocks, one function.',
                    'setblock 10 70 10 minecraft:stone',
                    'setblock 10 71 10 minecraft:cobblestone',
                    ''
                ].join('\n'),
                'data/fixture/function/place.mcfunction': '$setblock $(x) $(y) $(z) minecraft:gold_block\n',
                'data/fixture/function/under.mcfunction': 'setblock ~ ~-1 ~ minecraft:diamond_block\n',
                'data/fixture/function/redirected.mcfunction': 'setblock ~ ~-2 ~ minecraft:gold_block\n',
                'data/fixture/function/cache-block.mcfunction': 'setblock 16 70 16 mypack:cache_block\n',
                'data/fixture/function/call.mcfunction': 'function fixture:build\n',
                'data/fixture/function/ticked.mcfunction': 'setblock 11 70 11 minecraft:emerald_block\n',
                'data/fixture/function/plain.mcfunction': 'setblock 14 70 14 minecraft:iron_block\n',
                'data/fixture/function/wins.mcfunction': 'return 1\n',
                'data/fixture/function/loses.mcfunction': 'return 0\n',
                'data/fixture/tags/function/both.json': JSON.stringify({
                    values: ['fixture:build', 'fixture:place']
                }),
                'data/fixture/tags/function/either.json': JSON.stringify({
                    values: ['fixture:loses', 'fixture:wins']
                }),
                'data/fixture/function/noisy.mcfunction': [
                    'kill @e[type=item,name="Click to turn on"]',
                    'data get entity @p',
                    'kill @e[type=item,name="unterminated]',
                    ''
                ].join('\n'),
                'data/minecraft/tags/function/tick.json': JSON.stringify({
                    values: ['fixture:ticked', 'fixture:noisy']
                })
            };
            for (const [relative, text] of Object.entries(files)) {
                const absolute = path.join(pack, ...relative.split('/'));
                mkdirSync(path.dirname(absolute), { recursive: true });
                writeFileSync(absolute, text);
            }

            const { definitions } = load([{ kind: 'datapack', path: pack }]);
            server.getCommandManager().setFunctionContent({
                functions: definitions.functions,
                tags: buildContentTags(definitions.tags)
            });
        });

        it('runs a function and changes the world', async () => {
            await expect(run('/function fixture:build')).resolves.toBe(true);

            expect(world.loadedBlockAt(10, 70, 10)?.name).toBe('minecraft:stone');
            expect(world.loadedBlockAt(10, 71, 10)?.name).toBe('minecraft:cobblestone');
        });

        it('substitutes a macro from the compound on the command line', async () => {
            await expect(run('/function fixture:place {x:12,y:70,z:12}')).resolves.toBe(true);

            expect(world.loadedBlockAt(12, 70, 12)?.name).toBe('minecraft:gold_block');
        });

        it('runs a function from inside another one', async () => {
            await run('/setblock 10 70 10 minecraft:air');

            await expect(run('/function fixture:call')).resolves.toBe(true);

            expect(world.loadedBlockAt(10, 70, 10)?.name).toBe('minecraft:stone');
        });

        it('runs every member of a function tag', async () => {
            await run('/setblock 10 71 10 minecraft:air');

            // `fixture:place` is a macro with no arguments here, so it is
            // skipped and `fixture:build` is what the tag actually runs.
            await expect(run('/function #fixture:both')).resolves.toBe(true);

            expect(world.loadedBlockAt(10, 71, 10)?.name).toBe('minecraft:cobblestone');
        });

        it('runs a function once per entity under /execute as', async () => {
            // Inside chunk (0, 0), which is the one chunk this test file asked
            // for: a command writes through the loaded-chunk path and never
            // generates terrain by naming a position.
            await run('/summon minecraft:pig 13 70 13');
            await run('/summon minecraft:pig 15 70 15');

            await expect(run('/execute as @e[type=pig] at @s run function fixture:under')).resolves.toBe(true);

            expect(world.loadedBlockAt(13, 69, 13)?.name).toBe('minecraft:diamond_block');
            expect(world.loadedBlockAt(15, 69, 15)?.name).toBe('minecraft:diamond_block');
        });

        it('reuses one parsed function line across sources and redirects', async () => {
            await run('/summon minecraft:pig 3 70 3');
            await run('/summon minecraft:pig 7 70 7');
            await run('/tag @e[type=pig,x=3,y=70,z=3,dx=4,dy=0,dz=4] add parse_cache_source');

            const dispatcher = server.getCommandManager().getVanillaCommands('java').getDispatcher();
            const parse = vi.spyOn(dispatcher, 'parse');
            await expect(
                run('/execute as @e[type=pig,tag=parse_cache_source] at @s run function fixture:redirected')
            ).resolves.toBe(true);

            expect(world.loadedBlockAt(3, 68, 3)?.name).toBe('minecraft:gold_block');
            expect(world.loadedBlockAt(7, 68, 7)?.name).toBe('minecraft:gold_block');
            expect(parse.mock.calls.filter(([line]) => line === 'setblock ~ ~-2 ~ minecraft:gold_block')).toHaveLength(
                1
            );
        });

        it('caches a failed parse and invalidates it when content rebuilds the vanilla tree', async () => {
            const manager = server.getCommandManager();
            const oldRegistry = manager.getVanillaCommands('java');
            const oldDispatcher = oldRegistry.getDispatcher();
            const oldFlattenedCommands = manager.getVanillaCommandList();
            const firstParse = vi.spyOn(oldDispatcher, 'parse');
            const commandLine = 'setblock 16 70 16 mypack:cache_block';
            await run('/function fixture:cache-block');
            await run('/function fixture:cache-block');
            expect(firstParse.mock.calls.filter(([line]) => line === commandLine)).toHaveLength(1);
            const invalidResult = firstParse.mock.results.find(
                (_entry, index) => firstParse.mock.calls[index]?.[0] === commandLine
            )?.value;
            expect(invalidResult?.getReader().canRead()).toBe(true);

            const content = server.getContent();
            const existingBlock = content.blocks.types.values().next().value;
            if (existingBlock === undefined) throw new Error('The command fixture has no block type to reuse.');
            const types = new Map(content.blocks.types);
            types.set('mypack:cache_block', existingBlock);
            const updatedContent = { ...content, blocks: { ...content.blocks, types } };
            const getContent = vi.spyOn(server, 'getContent').mockReturnValue(updatedContent);
            try {
                await manager.disable();
                await manager.enable();
            } finally {
                getContent.mockRestore();
            }

            const newDispatcher = manager.getVanillaCommands('java').getDispatcher();
            const rebuiltFlattenedCommands = manager.getVanillaCommandList();
            const rebuiltParse = vi.spyOn(newDispatcher, 'parse');
            await run('/function fixture:cache-block');
            const result = rebuiltParse.mock.results.find(
                (_entry, index) => rebuiltParse.mock.calls[index]?.[0] === commandLine
            )?.value;

            expect(result).toBeDefined();
            expect(result?.getReader().canRead()).toBe(false);
            expect(result?.getExceptions().size).toBe(0);
            expect(manager.getVanillaCommands('java')).not.toBe(oldRegistry);
            expect(rebuiltFlattenedCommands).not.toBe(oldFlattenedCommands);
            expect(manager.getVanillaCommandList()).toBe(rebuiltFlattenedCommands);
        });

        it('reports a function nobody declared instead of accepting the line', async () => {
            await expect(run('/function fixture:nothing')).resolves.toBe(false);
        });

        it('runs #minecraft:tick once a tick', async () => {
            expect(world.loadedBlockAt(11, 70, 11)?.name).not.toBe('minecraft:emerald_block');

            server.getCommandManager().tickFunctions();

            expect(world.loadedBlockAt(11, 70, 11)?.name).toBe('minecraft:emerald_block');
        });

        it('warns about a tick line that does not parse, and logs the commands that failed at debug level', () => {
            const logger = server.getLogger();
            const warn = vi.spyOn(logger, 'warn');
            const debug = vi.spyOn(logger, 'debug');
            try {
                server.getCommandManager().tickFunctions();
                const warned = warn.mock.calls.map(([message]) => String(message));
                const debugged = debug.mock.calls.map(([message]) => String(message));

                // The line with no closing quote, and no other: an item name with spaces reads,
                // and the lines that ran but found nobody failed as commands.
                expect(warned.filter((message) => message.includes('fixture:noisy'))).toEqual([
                    expect.stringContaining('fixture:noisy:3')
                ]);
                expect(warned.filter((message) => message.includes('function:'))).toHaveLength(1);
                expect(debugged).toEqual(
                    expect.arrayContaining([
                        'function: Killed 0 entities',
                        expect.stringMatching(/^function: .*No entity was found/)
                    ])
                );
            } finally {
                warn.mockRestore();
                debug.mockRestore();
            }
        });

        it('runs the tick functions in one call, as one input of the default world', () => {
            const runInputNow = vi.spyOn(world, 'runInputNow');
            try {
                // Synchronous: the block is written before the call returns, with nothing awaited.
                expect(server.getCommandManager().tickFunctions()).toBeGreaterThan(0);
                expect(runInputNow).toHaveBeenCalledOnce();
            } finally {
                runInputNow.mockRestore();
            }
        });

        it('runs what /schedule queued on the tick it comes due', async () => {
            await run('/setblock 10 71 10 minecraft:air');
            await expect(run('/schedule function fixture:build 2')).resolves.toBe(true);

            server.getCommandManager().tickFunctions();
            expect(world.loadedBlockAt(10, 71, 10)?.name).toBe('minecraft:air');

            server.getCommandManager().tickFunctions();
            expect(world.loadedBlockAt(10, 71, 10)?.name).toBe('minecraft:cobblestone');
        });

        it('reads a /schedule delay in seconds as the 100 ticks it is', async () => {
            await run('/setblock 10 71 10 minecraft:air');
            await expect(run('/schedule function fixture:build 5s')).resolves.toBe(true);

            for (let tick = 0; tick < 99; tick += 1) server.getCommandManager().tickFunctions();
            expect(world.loadedBlockAt(10, 71, 10)?.name).toBe('minecraft:air');

            server.getCommandManager().tickFunctions();
            expect(world.loadedBlockAt(10, 71, 10)?.name).toBe('minecraft:cobblestone');
        });

        /** Runs the body only when the named function matched, and says whether it did. */
        const ifFunction = async (reference: string, at: [number, number, number]) => {
            const [x, y, z] = at;
            await run(`/setblock ${x} ${y} ${z} minecraft:air`);
            await run(`/execute if function ${reference} run setblock ${x} ${y} ${z} minecraft:gold_block`);
            return world.loadedBlockAt(x, y, z)?.name === 'minecraft:gold_block';
        };

        it('does not match a function that ran its lines and never returned', async () => {
            // The old rule answered with the number of lines that ran, so a
            // one-line function matched and almost everything else did too.
            await expect(ifFunction('fixture:plain', [5, 70, 5])).resolves.toBe(false);

            // And it did run: the condition evaluates the function either way.
            expect(world.loadedBlockAt(14, 70, 14)?.name).toBe('minecraft:iron_block');
        });

        it('matches a function that returned a non-zero value', async () => {
            await expect(ifFunction('fixture:wins', [5, 71, 5])).resolves.toBe(true);
        });

        it('does not match a function that returned zero', async () => {
            await expect(ifFunction('fixture:loses', [5, 72, 5])).resolves.toBe(false);
        });

        it('matches a tag when any of its members matched', async () => {
            // `fixture:loses` runs first and returns 0; the tag still matches
            // because `fixture:wins` is also run and does.
            await expect(ifFunction('#fixture:either', [7, 70, 7])).resolves.toBe(true);
        });

        it('refuses a /return typed outside a function', async () => {
            await expect(run('/return 1')).resolves.toBe(false);
            expect(answers.some((line) => line.includes('inside a function'))).toBe(true);
        });
    });
});

/**
 * The same server over a pack stack with two fixtures added to it.
 *
 * A pack-defined entity needs a pack to define it, `/loot` needs a table to
 * roll, and a container block needs the block entity records the content
 * world keeps. So this boots a second server over the real pack stack plus
 * a behavior pack declaring the entity types this test exercises and a
 * datapack declaring one loot table.
 */
/** A horse's two slots and a llama's carpet and chest, as the vanilla pack declares them. */
const MOUNT_DEFINITIONS: Readonly<Record<string, DefinitionParts>> = {
    'minecraft:horse': {
        components: {
            'minecraft:inventory': { container_type: 'horse', inventory_size: 2 },
            'minecraft:equippable': {
                slots: [
                    { slot: 0, item: 'saddle', accepted_items: ['saddle'] },
                    {
                        slot: 1,
                        item: 'horsearmoriron',
                        accepted_items: ['horsearmorleather', 'horsearmoriron', 'horsearmorgold', 'horsearmordiamond']
                    }
                ]
            }
        }
    },
    'minecraft:llama': {
        components: {
            'minecraft:inventory': { container_type: 'horse', inventory_size: 16 },
            'minecraft:equippable': { slots: [{ slot: 1, item: 'carpet', accepted_items: ['carpet'] }] }
        },
        component_groups: { 'minecraft:llama_chested': { 'minecraft:is_chested': {} } },
        events: { 'minecraft:on_chest': { add: { component_groups: ['minecraft:llama_chested'] } } }
    }
};

describe('the command layer on a server with packs of its own', () => {
    let root: string;
    let server: Server;
    let world: World;
    let sender: CommandExecutor;
    let previousDir: string | undefined;
    /** What the console was told by the last line run. */
    const answers: string[] = [];

    /**
     * Runs a line at the console, in the console's syntax unless told which edition's. A sender that
     * states its dialect reads every line in it, as a player does.
     */
    const run = async (line: string, dialect?: SelectorDialect) => {
        answers.length = 0;
        const as: CommandExecutor = dialect === undefined ? sender : { ...sender, getCommandDialect: () => dialect };
        return server.getCommandManager().dispatchCommand(as, as, line);
    };

    /** A datapack whose one loot table rolls a fixed, countable stack. */
    const writeDatapack = (at: string): void => {
        const files: Record<string, unknown> = {
            'pack.mcmeta': { pack: { description: 'commandfixture', min_format: 121, max_format: 121 } },
            'data/mypack/loot_table/gifts.json': {
                type: 'minecraft:chest',
                pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:cobblestone' }] }]
            },
            'data/mypack/loot_table/nothing.json': { type: 'minecraft:chest', pools: [] }
        };
        for (const [relative, data] of Object.entries(files)) {
            const absolute = path.join(at, ...relative.split('/'));
            mkdirSync(path.dirname(absolute), { recursive: true });
            writeFileSync(absolute, JSON.stringify(data));
        }
    };

    beforeAll(async () => {
        root = mkdtempSync(path.join(tmpdir(), 'jsprismarine-command-content-'));
        // The villager pair and the fishing hook carry the vanilla pack's flags: the legacy
        // `villager` is summonable, `villager_v2` and the projectile are not. The mounts carry
        // the vanilla pack's inventory and equippable slots, which their slot tests read.
        writeBehaviorPack(
            path.join(root, 'behaviorpack'),
            [
                'mypack:dragon',
                'minecraft:villager',
                'minecraft:villager_v2',
                'minecraft:fishing_hook',
                'minecraft:zombie',
                'minecraft:horse',
                'minecraft:llama'
            ],
            ['minecraft:villager_v2', 'minecraft:fishing_hook'],
            MOUNT_DEFINITIONS
        );
        writeDatapack(path.join(root, 'datapack'));
        // `readContentSettings` reads this file out of `JSP_DIR`, before the
        // `Config` the server was handed is enabled, so the two fixtures go in
        // here rather than through `debugConfig`.
        writeFileSync(
            path.join(root, 'config.json'),
            `${JSON.stringify(
                {
                    'content-strict': false,
                    'content-world-packs': [path.join(root, 'behaviorpack')],
                    'content-datapacks': [path.join(root, 'datapack')]
                },
                null,
                4
            )}\n`
        );

        previousDir = process.env.JSP_DIR;
        process.env.JSP_DIR = root;

        server = new Server({ logger: new Logger(), config: debugConfig('content-commands'), headless: true });
        vi.spyOn(server, 'shutdown').mockResolvedValue(true);
        await server.bootstrap('127.0.0.1', 0);

        world = server.getWorldManager().getEntryWorld();
        await world.getChunkAt(0, 0);

        sender = {
            sendMessage: async (message: string) => {
                answers.push(message);
            },
            getName: () => 'CONSOLE',
            getFormattedUsername: () => 'CONSOLE',
            getServer: () => server
        };
    }, 120_000);

    afterAll(async () => {
        await world?.getProvider().disable();
        rmSync(root, { recursive: true, force: true });
        if (previousDir === undefined) delete process.env.JSP_DIR;
        else process.env.JSP_DIR = previousDir;
    });

    /** The data-driven entity standing at a position, which is what a summon has to produce. */
    const dataEntityAt = (x: number, z: number) =>
        world
            .dataEntities()
            ?.runtime.entities()
            .toArray()
            .find((entity) => Math.floor(entity.body.position.x) === x && Math.floor(entity.body.position.z) === z);

    it('built its content from the pack stack, the fixtures included', () => {
        const content = server.getContent();

        expect(content.entities.registry.has('mypack:dragon')).toBe(true);
        expect(content.entities.registry.has('minecraft:villager_v2')).toBe(true);
        expect(content.loot.table('mypack:gifts')).toBeDefined();
    });

    it('summons a pack-defined entity by the name only the pack knows', async () => {
        // The parse is the half that used to fail: `mypack:dragon` is not in
        // Mojang's frozen 229-entry `EntityType` enum.
        await expect(run('/summon mypack:dragon 4 70 4')).resolves.toBe(true);

        expect(dataEntityAt(4, 4)?.identifier).toBe('mypack:dragon');
    });

    it('summons the villager Bedrock actually spawns, with its Java brain', async () => {
        // Mojang's enum has `villager` and no `villager_v2`, so the typed name
        // is the legacy entity's and the spawned one has to be the current one.
        await expect(run('/summon villager 6 70 6')).resolves.toBe(true);

        const villager = dataEntityAt(6, 6);
        expect(villager?.identifier).toBe('minecraft:villager_v2');
        expect(villager?.brainMob?.id).toBe('minecraft:villager');
    });

    it('refuses a type its definition marks not summonable, as Bedrock does', async () => {
        // Mojang's `EntityType` enum leaves out every type the pack marks not summonable,
        // so Bedrock Dedicated Server refuses these at parse.
        for (const [type, x] of [
            ['minecraft:fishing_hook', 7],
            ['minecraft:villager_v2', 9]
        ] as const) {
            await expect(run(`/summon ${type} ${x} 70 ${x}`), type).resolves.toBe(false);
            expect(dataEntityAt(x, x), type).toBeUndefined();
        }
    });

    /**
     * What a block holds, read the way opening it reads.
     *
     * `openContainerContents` is the read the client's `InventoryContent`
     * follows a `ContainerOpen` with, so a stack that shows up here is a
     * stack the next player to open the block is sent. It asks its player
     * only for the server and the dimension, because the one container whose
     * slots belong to a player is the ender chest and none of these is one.
     */
    const contentsOf = (at: readonly [number, number, number], identifier: string) =>
        openContainerContents(
            stub<PlayerSession>({ getServer: () => server, getWorld: () => world }),
            { x: at[0], y: at[1], z: at[2] },
            identifier
        );

    it('fills a real chest through /loot insert, and the chest keeps it', async () => {
        await run('/setblock 8 70 8 minecraft:chest');

        await expect(run('/loot insert 8 70 8 loot mypack:gifts')).resolves.toBe(true);

        // Read back through the open path rather than through the one the
        // command wrote with, so this says the chest holds it and not merely
        // that the write returned.
        const held = contentsOf([8, 70, 8], 'minecraft:chest');
        expect(held.filter((entry) => entry?.getName() === 'minecraft:cobblestone')).toHaveLength(1);
    });

    it('refuses /loot insert where no block stores anything', async () => {
        await run('/setblock 9 70 9 minecraft:stone');

        await expect(run('/loot insert 9 70 9 loot mypack:gifts')).resolves.toBe(false);
    });

    it('writes a container block slot through /replaceitem block', async () => {
        await run('/setblock 10 70 10 minecraft:chest');

        await expect(run('/replaceitem block 10 70 10 slot.container 5 minecraft:diamond 3', 'bedrock')).resolves.toBe(
            true
        );

        const held = contentsOf([10, 70, 10], 'minecraft:chest');
        expect(held[5]?.getName()).toBe('minecraft:diamond');
        expect(held[5]?.getAmount()).toBe(3);
    });

    it('refuses a container slot the block does not have', async () => {
        await run('/setblock 11 70 11 minecraft:hopper');

        // A hopper has five, so slot 20 is nowhere.
        await expect(run('/replaceitem block 11 70 11 slot.container 20 minecraft:diamond', 'bedrock')).resolves.toBe(
            false
        );
    });

    it('writes a container block slot through /loot replace block too', async () => {
        await run('/setblock 12 70 12 minecraft:chest');

        await expect(run('/loot replace block 12 70 12 container.2 loot mypack:gifts')).resolves.toBe(true);

        expect(contentsOf([12, 70, 12], 'minecraft:chest')[2]?.getName()).toBe('minecraft:cobblestone');
    });

    it('empties the slots an explicit count names, even when the roll is empty, as Java does', async () => {
        await run('/setblock 15 70 15 minecraft:chest');
        await run('/replaceitem block 15 70 15 slot.container 0 minecraft:diamond 4', 'bedrock');
        await run('/replaceitem block 15 70 15 slot.container 3 minecraft:diamond 4', 'bedrock');

        await run('/loot replace block 15 70 15 container.0 1 loot mypack:nothing');
        expect(contentsOf([15, 70, 15], 'minecraft:chest')[0]).toBeFalsy();

        // A count far past the chest's 27 slots writes what it can and returns.
        await run('/loot replace block 15 70 15 container.2 2147483647 loot mypack:gifts');
        const held = contentsOf([15, 70, 15], 'minecraft:chest');
        expect(held[2]?.getName()).toBe('minecraft:cobblestone');
        expect(held[3]).toBeFalsy();
    });

    it('copies between a container block and back through /item', async () => {
        await run('/setblock 13 70 13 minecraft:chest');
        await run('/setblock 14 70 14 minecraft:barrel');
        await run('/replaceitem block 13 70 13 slot.container 0 minecraft:diamond 4', 'bedrock');

        await expect(run('/item replace block 14 70 14 container.5 from block 13 70 13 container.0')).resolves.toBe(
            true
        );

        expect(contentsOf([14, 70, 14], 'minecraft:barrel')[5]?.getAmount()).toBe(4);
        // A block that stores nothing is refused in Java's words.
        await expect(run('/item replace block 0 70 0 container.0 with minecraft:diamond')).resolves.toBe(false);
        expect(answers.at(-1)).toContain('Target position 0, 70, 0 is not a container');
    });

    // #3567: a mob's slots were out of reach, and the refusal read as a garbled sentence.
    it("puts a helmet on a zombie's head through /replaceitem", async () => {
        await run('/summon minecraft:zombie 20 70 20');
        const zombie = dataEntityAt(20, 20);
        expect(zombie?.identifier).toBe('minecraft:zombie');

        await expect(
            run('/replaceitem entity @e[type=zombie] slot.armor.head 0 minecraft:iron_helmet', 'bedrock')
        ).resolves.toBe(true);

        expect(zombie?.body.inventory.equipment('head')?.getName()).toBe('minecraft:iron_helmet');
        expect(answers.join('\n')).not.toContain('This server has no');

        // Java's spelling reaches the same slot, and a slot a zombie lacks is refused in a sentence.
        await expect(run('/item replace entity @e[type=zombie] armor.head with minecraft:golden_helmet')).resolves.toBe(
            true
        );
        expect(zombie?.body.inventory.equipment('head')?.getName()).toBe('minecraft:golden_helmet');
        await expect(
            run('/replaceitem entity @e[type=zombie] slot.saddle 0 minecraft:saddle', 'bedrock')
        ).resolves.toBe(false);
        expect(answers.at(-1)).toContain('That entity has no slot.saddle slots');
    });

    /**
     * Summons a mount and tames it, as a player who rode it until it trusted them would. The
     * runtime sizes its container to the tamed group's on the next tick.
     */
    const tamed = async (type: string, at: number) => {
        await run(`/summon ${type} ${at} 70 ${at}`);
        const mount = dataEntityAt(at, at);
        mount?.instance.fire('minecraft:on_tame');
        world.dataEntities()?.runtime.tick(1);
        return mount;
    };

    it("saddles and armors a tamed horse through Java's slot names", async () => {
        const horse = await tamed('minecraft:horse', 22);
        expect(horse?.body.inventory.container('inventory').size).toBe(2);

        await expect(run('/item replace entity @e[type=horse] saddle with minecraft:saddle')).resolves.toBe(true);
        await expect(
            run('/item replace entity @e[type=horse] armor.body with minecraft:iron_horse_armor')
        ).resolves.toBe(true);

        const inventory = horse?.body.inventory;
        expect(inventory?.container('inventory').get(0)?.getName()).toBe('minecraft:saddle');
        // The armor lives in the horse's own armor slot, and its body reads it from there.
        expect(inventory?.container('inventory').get(1)?.getName()).toBe('minecraft:iron_horse_armor');
        expect(inventory?.equipment('body')?.getName()).toBe('minecraft:iron_horse_armor');
    });

    it("fills a tamed llama's chest past its carpet slot once it carries one", async () => {
        const llama = await tamed('minecraft:llama', 24);
        // Its chest slots are there only once it carries a chest.
        await expect(run('/replaceitem entity @e[type=llama] slot.chest 0 minecraft:diamond', 'bedrock')).resolves.toBe(
            false
        );
        llama?.instance.fire('minecraft:on_chest');
        llama?.instance.applyQueuedEvents();

        await expect(
            run('/replaceitem entity @e[type=llama] slot.chest 0 minecraft:diamond 3', 'bedrock')
        ).resolves.toBe(true);
        await expect(run('/item replace entity @e[type=llama] horse.1 with minecraft:emerald')).resolves.toBe(true);

        const container = llama?.body.inventory.container('inventory');
        // Slot 0 is the carpet's, where the llama's `equip_item_slot` puts it, so the chest is
        // slots 1 and on.
        expect(container?.get(0)).toBeNull();
        expect(container?.get(1)?.getName()).toBe('minecraft:diamond');
        expect(container?.get(2)?.getName()).toBe('minecraft:emerald');
    });
});
