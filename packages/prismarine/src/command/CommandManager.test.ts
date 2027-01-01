import { toBedrockText } from '@jsprismarine/text/bedrock';
import type { TextComponent } from '@jsprismarine/text/component';
import { plainTextOf } from '@jsprismarine/text/component';
import { testKernel } from '../testing/kernel.test.helper';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { bedrockCommandTable } from '@jsprismarine/commands';
import type { Logger } from '@jsprismarine/logger';
import { CommandPermissionLevel } from '@jsprismarine/minecraft';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Server from '../Server';
import type { ChatManager } from '../chat/ChatManager';
import type { Config } from '../config/Config';
import type { ServerContent } from '../content/ServerContent';
import Console from '../Console';
import type PlayerSession from '../player/PlayerSession';
import { PermissionManager } from '../permission/PermissionManager';
import type SessionManager from '../SessionManager';
import { stub } from '../testing/stub.test.helper';
import { identityNamed } from '../testing/sessionIdentity.test.helper';
import { sessionOnPrototype } from '../testing/storePlayer.test.helper';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import type GameRuleManager from '../world/GameRuleManager';
import type { GameRuleEntry } from '../world/GameRuleManager';
import { LevelScriptSettings } from '../world/LevelScriptSettings';
import { DEFAULT_JAVA_DATA_TARGET } from '@jsprismarine/packs/javaDataTarget';
import { Dimensions } from '../world/DimensionType';
import { Position } from '../world/Position';
import type { Level } from '../world/Level';
import type { World } from '../world/World';
import type WorldManager from '../world/WorldManager';
import { testContent } from '../testing/entityServer';
import type { CommandExecutor } from './CommandExecutor';
import type { ConsoleSender } from './ConsoleSender';
import { CommandManager, commandPermissionOf } from './CommandManager';
import { JSPRISMARINE_COMMAND_PERMISSIONS } from './jsprismarineCommands';

describe('command', () => {
    describe('CommandManager', () => {
        const server: Server = vi.fn().mockImplementation(() => ({
            getLogger: () => ({
                debug: () => {},
                verbose: () => {},
                info: () => {},
                warn: () => {},
                error: () => {}
            }),
            getSessionManager: () => ({
                getSessions: () => []
            }),
            // No content build, which is what decides whether the commands
            // whose subsystem is the pack stack are registered at all.
            getContent: () => testContent(),
            getConfig: () => ({ getConsoleCommandDialect: () => 'java' }),
            on: vi.fn(),
            emit: vi.fn().mockResolvedValue({})
        }))();

        it("registers this server's own commands in the same registry as the vanilla set", async () => {
            const commandManager = new CommandManager(server);
            await commandManager.enable();

            const names = commandManager.getVanillaCommands('bedrock').getNames();
            for (const name of Object.keys(JSPRISMARINE_COMMAND_PERMISSIONS)) expect(names).toContain(name);
            expect(names).toContain('teleport');
            expect(commandManager.vanillaName('about')).toBe('version');
        });

        it('needs, in the Bedrock tree, the level the pinned Bedrock table gives each command', async () => {
            const commandManager = new CommandManager(server);
            await commandManager.enable();
            const registry = commandManager.getVanillaCommands('bedrock');

            const registered = bedrockCommandTable.commands.filter(({ name }) => registry.getMetadata(name));
            expect(registered.map(({ name }) => name)).toEqual(expect.arrayContaining(['kick', 'reload', 'gametest']));
            for (const { name, permissionLevel } of registered) {
                expect(registry.getMetadata(name)?.permissionLevel, name).toBe(permissionLevel);
            }
        });

        it('gates each command by the permission node it has always used', () => {
            expect(commandPermissionOf('tps')).toBe('jsprismarine.command.tps');
            expect(commandPermissionOf('version')).toBe('jsprismarine.command.version');
            expect(commandPermissionOf('ban')).toBe('minecraft.command.ban');
            expect(commandPermissionOf('teleport')).toBe('minecraft.command.teleport');
        });

        it('keeps pre-enable tree access and reuses one flattened list', () => {
            const commandManager = new CommandManager(server);
            const tree = commandManager.getVanillaCommands('bedrock');
            const commands = commandManager.getVanillaCommandList();

            expect(commandManager.getVanillaCommands('bedrock')).toBe(tree);
            expect(commandManager.getVanillaCommandList()).toBe(commands);
            expect(commands.map(({ name }) => name)).toContain('teleport');
        });

        /** A manager whose permission checks are observable, plus the spy watching them. */
        const managerWithPermissionSpy = (granted = true) => {
            const can = vi.fn().mockReturnValue({ execute: () => granted });
            // A working rule store rather than an empty one: the vanilla `/gamerule` reads
            // and writes through it, and `sendCommandFeedback` decides whether a success
            // message reaches the sender at all.
            const rules = new Map<string, GameRuleEntry>([
                ['sendCommandFeedback', [true, true]],
                ['fallDamage', [true, true]]
            ]);
            const gameRules = stub<GameRuleManager>({
                getGameRule: (name: string) => rules.get(name) ?? null,
                findGameRule: (name: string) => rules.get(name),
                setGameRule: (name: string, value: boolean | number, editable: boolean) => {
                    rules.set(name, [value, editable]);
                }
            });
            const level: Level = stub<Level>({
                loadedWorld: () => world,
                getScriptSettings: () => new LevelScriptSettings()
            });
            const world: World = stub<World>({ getGameRuleManager: () => gameRules, getLevel: () => level });
            const worldManager = stub<WorldManager>({ getEntryWorld: () => world, getEntryLevel: () => level });

            return {
                can,
                rules,
                commandManager: new CommandManager(
                    stub<Server>({
                        ...server,
                        getPermissionManager: () => stub<PermissionManager>({ can }),
                        getWorldManager: () => worldManager
                    })
                )
            };
        };

        describe('a command block', () => {
            /** A manager over one world whose rules a command block reads, with that world. */
            const commandBlockWorld = (commandBlocksEnabled = true) => {
                const rules = new Map<string, GameRuleEntry>([
                    ['sendcommandfeedback', [true, true]],
                    ['falldamage', [true, true]],
                    ['commandblocksenabled', [commandBlocksEnabled, true]]
                ]);
                const gameRules = stub<GameRuleManager>({
                    getGameRule: (name: string) => rules.get(name.toLowerCase()) ?? null,
                    findGameRule: (name: string) => rules.get(name.toLowerCase()),
                    setGameRule: (name: string, value: boolean | number, editable: boolean) => {
                        rules.set(name.toLowerCase(), [value, editable]);
                    }
                });
                const level: Level = stub<Level>({
                    loadedWorld: () => world,
                    name: 'world',
                    getScriptSettings: () => new LevelScriptSettings()
                });
                const worldManager = stub<WorldManager>({ getEntryWorld: () => world, getEntryLevel: () => level });
                const blockServer = stub<Server>({ ...server, getWorldManager: () => worldManager });
                const world: World = stub<World>({
                    getGameRuleManager: () => gameRules,
                    getLevel: () => level,
                    getDimension: () => Dimensions.Overworld,
                    getServer: () => blockServer
                });
                return { world, rules, commandManager: new CommandManager(blockServer) };
            };

            it('runs from the block, counting a success and keeping the last line it answered', async () => {
                const { world, rules, commandManager } = commandBlockWorld();
                await commandManager.enable();

                const run = commandManager.runCommandBlock(
                    world,
                    { x: 1, y: 2, z: 3 },
                    '/gamerule fallDamage false',
                    '!',
                    'bedrock'
                );

                expect(run?.successCount).toBe(1);
                expect(run?.output).not.toBe('');
                expect(rules.get('falldamage')?.[0]).toBe(false);
            });

            it('counts a command that succeeds with a result of 0 as a success', async () => {
                const { world, rules, commandManager } = commandBlockWorld();
                await commandManager.enable();
                rules.set('falldamage', [false, true]);

                const run = commandManager.runCommandBlock(
                    world,
                    { x: 0, y: 0, z: 0 },
                    'gamerule fallDamage',
                    '!',
                    'bedrock'
                );

                expect(run?.successCount).toBe(1);
            });

            it('counts a line that does not parse as no success, with the syntax error as its output', async () => {
                const { world, commandManager } = commandBlockWorld();
                await commandManager.enable();

                const run = commandManager.runCommandBlock(
                    world,
                    { x: 0, y: 0, z: 0 },
                    'gamerule fallDamage maybe',
                    '!',
                    'bedrock'
                );

                expect(run?.successCount).toBe(0);
                expect(run?.output).toMatch(/Syntax error/);
            });

            it('runs no command above the game directors level, however it is nested', async () => {
                const { world, commandManager } = commandBlockWorld();
                await commandManager.enable();

                for (const line of ['op @p', 'stop', 'execute run op @p', 'deop @p']) {
                    const run = commandManager.runCommandBlock(world, { x: 0, y: 0, z: 0 }, line, '!', 'java');
                    expect(run?.successCount, line).toBe(0);
                    // Refused as the line is read, so the command's own body never runs.
                    expect(run?.output, line).toMatch(/^Syntax error: Unexpected "(op|stop|deop)"/);
                }
            });

            it("runs a command its edition's own server gives the command block level, such as /reload", async () => {
                const { world, commandManager } = commandBlockWorld();
                await commandManager.enable();

                // Java gives /reload `gamemasters`, the level of a Java command block, and the
                // pinned Bedrock table gives it level 1, a Bedrock command block's.
                for (const dialect of ['java', 'bedrock'] as const) {
                    const run = commandManager.runCommandBlock(world, { x: 0, y: 0, z: 0 }, 'reload', '!', dialect);
                    expect(run, dialect).toEqual({ successCount: 1, output: 'Reloaded' });
                }
                for (const line of ['op @p', 'stop']) {
                    const run = commandManager.runCommandBlock(world, { x: 0, y: 0, z: 0 }, line, '!', 'bedrock');
                    expect(run?.output, line).toMatch(/^Syntax error: Unexpected "(op|stop)"/);
                }
            });

            it('counts a condition that does not hold as no success, so a chain behind it does not fire', async () => {
                const { world, commandManager } = commandBlockWorld();
                await commandManager.enable();

                const run = commandManager.runCommandBlock(
                    world,
                    { x: 0, y: 0, z: 0 },
                    'execute if entity @a',
                    '!',
                    'java'
                );

                expect(run?.successCount).toBe(0);
                expect(run?.output).toBe('Test failed');
            });

            it('runs nothing while the commandblocksenabled rule is off', async () => {
                const { world, rules, commandManager } = commandBlockWorld(false);
                await commandManager.enable();

                expect(
                    commandManager.runCommandBlock(
                        world,
                        { x: 0, y: 0, z: 0 },
                        'gamerule fallDamage false',
                        '!',
                        'bedrock'
                    )
                ).toBeUndefined();
                expect(rules.get('falldamage')?.[0]).toBe(true);
            });
        });

        it('should not consult permissions for a console-issued command', async () => {
            // The console is the process operator, so it is trusted by existing rather than
            // by holding a permission node. That used to be an `isConsole()` bypass inside
            // the permission manager, which only worked because the console pretended to be
            // an entity; the trust now lives here, where the sender's kind is known.
            const { can, commandManager } = managerWithPermissionSpy();
            await commandManager.enable();

            const console = new Console(server);
            await commandManager.dispatchCommand(console, console, '/help');

            expect(can).not.toHaveBeenCalled();
        });

        it('should consult permissions for a player-issued command, and stop on refusal', async () => {
            // The other half of the pair: dropping the console from the check must not have
            // dropped it for everyone.
            const { can, commandManager } = managerWithPermissionSpy(false);
            await commandManager.enable();

            // Prototype-only: a real player needs a live connection, and a refused command
            // returns before anything would reach for one.
            const player = sessionOnPrototype();
            const sendMessage = vi.spyOn(player, 'sendMessage').mockResolvedValue();

            await expect(commandManager.dispatchCommand(player, player, '/help')).resolves.toBe(false);

            // By identity: letting vitest pretty-print a prototype-only player walks into
            // `toString()`, which reaches for metadata and a world it has never been given.
            expect(can.mock.calls.length).toBe(1);
            expect(can.mock.calls[0]?.[0]).toBe(player);
            expect(sendMessage).toHaveBeenCalledWith(expect.stringContaining('do not have permission'));
        });

        describe('for a Java client', () => {
            /** A manager over one overworld, and an operator standing in it, as a Java client's session is. */
            const operatorIn = async () => {
                const gameRules = stub<GameRuleManager>({
                    getGameRule: () => [true, true],
                    findGameRule: () => [true, true]
                });
                const level: Level = stub<Level>({
                    loadedWorld: () => world,
                    worlds: () => [world].values(),
                    getScriptSettings: () => new LevelScriptSettings()
                });
                const worldManager = stub<WorldManager>({
                    getEntryWorld: () => world,
                    getEntryLevel: () => level,
                    getLevels: () => [level]
                });
                const host = stub<Server>({
                    ...server,
                    getPermissionManager: () =>
                        stub<PermissionManager>({
                            can: () => stub<ReturnType<PermissionManager['can']>>({ execute: () => true })
                        }),
                    getWorldManager: () => worldManager,
                    // The online player the permission gate finds by its runtime id.
                    getSessionManager: () =>
                        stub<SessionManager>({
                            sessionOf: (runtimeId: bigint) => (runtimeId === player.runtimeId ? player : null)
                        })
                });
                // No actor and no viewer: a Java player is sent its command tree as it joins,
                // before any world views it.
                const world: World = stub<World>({
                    getGameRuleManager: () => gameRules,
                    getLevel: () => level,
                    getServer: () => host,
                    getDimension: () => Dimensions.Overworld,
                    getActor: () => null,
                    viewerOf: () => undefined
                });
                const commandManager = new CommandManager(host);
                await commandManager.enable();
                const player: PlayerSession = sessionOnPrototype({
                    getName: () => 'Steve',
                    isOp: () => true,
                    hasPermission: () => true,
                    getPermissions: () => [],
                    getCommandLevel: () => 4,
                    getType: () => 'minecraft:player',
                    getFeetY: () => 64,
                    getPosition: () => new Position(0, 64, 0, world),
                    getWorld: () => world,
                    getServer: () => host
                });
                return { commandManager, player };
            };

            it('suggests the commands a line could start, counting its slash', async () => {
                const { commandManager, player } = await operatorIn();

                const { start, length, matches } = await commandManager.suggest(player, '/tel');

                // The span starts after the slash and covers what was typed of the name.
                expect({ start, length }).toEqual({ start: 1, length: 3 });
                expect(matches.map(({ text }) => text)).toEqual(expect.arrayContaining(['teleport', 'tell']));
            });

            it('suggests the values of an argument the line has reached', async () => {
                const { commandManager, player } = await operatorIn();

                const { start, matches } = await commandManager.suggest(player, '/gamemode ');

                expect(start).toBe('/gamemode '.length);
                expect(matches.map(({ text }) => text)).toEqual(
                    expect.arrayContaining(['survival', 'creative', 'adventure', 'spectator'])
                );
            });

            it('sends every command a joining player may run, before any world views them', async () => {
                const { commandManager, player } = await operatorIn();

                const graph = commandManager.commandGraphFor(player, ['gamemode', 'teleport', 'help']);
                const root = graph.nodes[graph.root]!;

                expect(root.children).toHaveLength(3);
            });

            it('sends only the commands named, marking the ones a player without permissions may not run', async () => {
                const { commandManager, player } = await operatorIn();

                const graph = commandManager.commandGraphFor(player, ['teleport', 'tp', 'help']);
                const root = graph.nodes[graph.root]!;
                const children = root.children.map((index) => graph.nodes[index]!);
                const named = (name: string) => children.find((node) => 'name' in node && node.name === name);

                expect(children.map((node) => 'name' in node && node.name).sort()).toEqual(['help', 'teleport', 'tp']);
                expect(named('teleport')).toMatchObject({ restricted: true });
                expect(named('help')).toMatchObject({ restricted: false });
            });
        });

        it('should list each command once, with the overloads of every branch', async () => {
            // The client keys commands by name, so a command reaching it twice leaves it with
            // whichever copy it read last.
            const commandManager = new CommandManager(server);
            await commandManager.enable();

            const list = commandManager.getVanillaCommandList();
            const names = list.map(({ name }) => name);
            expect(new Set(names).size).toBe(names.length);

            const overloadsOf = (name: string) => list.find((command) => command.name === name)?.overloads;
            // `/ban <player>` and `/ban <player> <reason>`.
            expect(overloadsOf('ban')?.map((overload) => overload.parameters.length)).toEqual([1, 2]);
            // `/version` runs bare and takes nothing else.
            expect(overloadsOf('version')?.map((overload) => overload.parameters.length)).toEqual([0]);
        });

        it('describes every command once for the console, each form starting with its name', async () => {
            const commandManager = new CommandManager(server);
            await commandManager.enable();

            const reference = commandManager.commandReference();
            const names = reference.map(({ name }) => name);
            expect(names).toEqual(
                // The console's, which reads Java's syntax by default.
                [...commandManager.getVanillaCommands('java').getNames()].sort((a, b) => a.localeCompare(b))
            );
            for (const command of reference) {
                expect(command.usage.length, command.name).toBeGreaterThan(0);
                for (const form of command.usage) expect(form.split(' ')[0], command.name).toBe(command.name);
            }
            const teleport = reference.find(({ name }) => name === 'teleport');
            expect(teleport?.aliases).toContain('tp');
            expect(teleport?.description).toBeDefined();
            // Several forms: a destination, or targets and a position.
            expect(teleport?.usage.length).toBeGreaterThan(1);
            // Every part after the name has a word count, and multi-word arguments say so.
            for (const command of reference) {
                expect(command.usageWords, command.name).toHaveLength(command.usage.length);
                command.usage.forEach((form, index) => {
                    expect(command.usageWords[index], form).toHaveLength(form.split(' ').length - 1);
                });
            }
            /** The word count of `part` in each of `name`'s forms that has it. */
            const wordsOf = (name: string, part: string) => {
                const command = reference.find((entry) => entry.name === name);
                return (command?.usage ?? []).flatMap((form, index) => {
                    const at = form.split(' ').indexOf(part);
                    return at > 0 ? [command?.usageWords[index]?.[at - 1]] : [];
                });
            };
            expect(wordsOf('teleport', '<location>')).toContain(3);
            expect(wordsOf('say', '<message>')).toEqual(['rest']);
            // A list capped like /help's says so, exactly where /help says more forms exist.
            for (const command of reference) {
                const helpCapped = commandManager
                    .usageLines(command.name)
                    .some((line) => plainTextOf(line).includes('More forms'));
                expect(command.moreUsage === true, command.name).toBe(helpCapped);
            }
        });

        it('should dispatch a vanilla command through the command layer', async () => {
            // `/gamerule <rule>` reads through the host, so the value reaching the console
            // proves the vanilla tree parsed it and the host answered.
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(commandManager.dispatchCommand(console, console, '/gamerule fall_damage true')).resolves.toBe(
                true
            );
            expect(sendMessage).toHaveBeenCalledWith(expect.stringContaining('minecraft:fall_damage = true'));
        });

        it('lets the console reach a command above the game directors level through execute', async () => {
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();

            /** The console, keeping what it is told. */
            class RecordingConsole extends Console {
                public readonly messages: string[] = [];
                public override sendMessage(message: string): void {
                    this.messages.push(message);
                }
            }
            const console = new RecordingConsole(server);

            // A command block's source is refused this node; the console's internal level is not.
            await commandManager.dispatchCommand(console, console, '/execute run op Nobody');
            expect(console.messages.length).toBeGreaterThan(0);
            expect(console.messages.join('\n')).not.toMatch(/Unknown command|Syntax error/);
        });

        it('should refuse a command that is not registered', async () => {
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(
                commandManager.dispatchCommand(console, console, '/jsprismarine_test_command_does_not_exist')
            ).resolves.toBe(false);
            expect(sendMessage).toHaveBeenCalledWith(expect.stringContaining('Unknown command'));
        });

        it('should resolve to true once a command has run', async () => {
            // `RunCommandHandler` reports this to a Bedrock client as the reply's success count.
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();

            const console = new Console(server);
            vi.spyOn(console, 'sendMessage').mockImplementation(() => {});
            await expect(commandManager.dispatchCommand(console, console, '/gamerule fall_damage')).resolves.toBe(true);
        });

        it("runs a script's command at once, and returns its success count or its error", async () => {
            const { commandManager, rules } = managerWithPermissionSpy();
            await commandManager.enable();

            expect(
                commandManager.runScriptCommand('gamerule falldamage false', { dimension: 'minecraft:overworld' })
            ).toEqual({
                successCount: 1
            });
            expect(rules.get('fallDamage')?.[0]).toBe(false);
            // BDS's syntax error, without the slash and ending in a newline.
            expect(commandManager.runScriptCommand('nope', { dimension: 'minecraft:overworld' })).toEqual({
                error: 'Syntax error: Unexpected "nope": at ">>nope<<"\n'
            });
            expect(
                commandManager.runScriptCommand('gamerule falldamage maybe', { dimension: 'minecraft:overworld' })
            ).toEqual({ error: 'Syntax error: Unexpected "maybe": at "alldamage >>maybe<<"\n' });
        });

        it("parses a script's command in the grammar of its pack's min_engine_version, as BDS does", async () => {
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();
            const overworld = { dimension: 'minecraft:overworld' };

            // The scripting record `world-basics`: before 1.26.60 `time set` takes a TimeSpec name,
            // and from 1.26.60 a time marker, which `nonsense` names none of.
            expect(commandManager.runScriptCommand('time set nonsense', overworld, [1, 21, 0])).toEqual({
                error: 'Syntax error: Unexpected "nonsense": at "time set >>nonsense<<"\n'
            });
            expect(commandManager.runScriptCommand('time set nonsense', overworld, [1, 26, 60])).toEqual({
                successCount: 0
            });
        });

        it("counts no success, without an error, for a script's command that fails or is above its level", async () => {
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();
            const overworld = { dimension: 'minecraft:overworld' };

            // A script runs at the game directors level, which /op and /stop are above.
            expect(commandManager.runScriptCommand('op Steve', overworld)).toEqual({ successCount: 0 });
            expect(commandManager.runScriptCommand('stop', overworld)).toEqual({ successCount: 0 });
            // A command that parsed and failed counts no success, as `execute if` that does not hold.
            expect(commandManager.runScriptCommand('execute if entity @a', overworld)).toEqual({
                successCount: 0
            });
        });

        it('selects for a script by the Bedrock grammar, and refuses a selector that does not parse or has text after it', async () => {
            const { commandManager } = managerWithPermissionSpy();
            await commandManager.enable();
            const source = { dimension: 'minecraft:overworld' };

            expect(commandManager.selectForScript('@a[tag=vip]', source)).toEqual([]);
            expect(commandManager.selectForScript('@a[tag=vip] ', source)).toEqual([]);
            expect(commandManager.selectForScript('@a[tag=vip]junk', source)).toBeUndefined();
            expect(commandManager.selectForScript('@a[tag=', source)).toBeUndefined();
        });

        it('should refuse an unknown command without throwing at the caller', async () => {
            const commandManager = new CommandManager(server);
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(commandManager.dispatchCommand(console, console, '/nope')).resolves.toBe(false);
            expect(sendMessage).toHaveBeenCalledWith(expect.stringContaining('Unknown command'));
        });

        /** A manager over the test server with some of its parts replaced, and feedback on. */
        const managerOver = (parts: Partial<Server>, onStopCommandComplete?: (stopped: boolean) => void) => {
            const gameRules = stub<GameRuleManager>({
                getGameRule: (name: string) => (name === 'sendCommandFeedback' ? [true, true] : null)
            });
            const level: Level = stub<Level>({
                loadedWorld: () => world,
                getScriptSettings: () => new LevelScriptSettings()
            });
            const world: World = stub<World>({ getGameRuleManager: () => gameRules, getLevel: () => level });
            return new CommandManager(
                stub<Server>({
                    ...server,
                    getWorldManager: () =>
                        stub<WorldManager>({ getEntryWorld: () => world, getEntryLevel: () => level }),
                    ...parts
                }),
                onStopCommandComplete
            );
        };

        // What the pinned Bedrock Dedicated Server prints at its console for each line.
        it.each([
            ['/time set', 'Syntax error: Unexpected "": at "/time set>><<"'],
            ['/time nonsense', 'Syntax error: Unexpected "nonsense": at "/time >>nonsense<<"'],
            ['/time set 100 extra', 'Syntax error: Unexpected "extra": at "e set 100 >>extra<<"'],
            ['/time add abc', 'Syntax error: Unexpected "abc": at "/time add >>abc<<"'],
            ['/give @s diamond abc', 'Syntax error: Unexpected "abc": at "s diamond >>abc<<"'],
            ['/gamerule doDaylightCycle notabool', 'Syntax error: Unexpected "notabool": at "ightCycle >>notabool<<"'],
            ['/weather clear abc', 'Syntax error: Unexpected "abc": at "her clear >>abc<<"'],
            ['/difficulty bogus', 'Syntax error: Unexpected "bogus": at "ifficulty >>bogus<<"'],
            ['/time set 1.5', 'Syntax error: Unexpected "1.5": at "/time set >>1.5<<"'],
            ['/tp ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ x', 'Syntax error: Unexpected "~": at "~ ~ ~ ~ ~ >>~<< ~ ~ ~ ~ ~"'],
            ['/effect @a speed 10 1 notabool', 'Syntax error: Unexpected "notabool": at "peed 10 1 >>notabool<<"']
        ])('refuses %s with the syntax error BDS words', async (line, expected) => {
            const commandManager = managerOver({});
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(commandManager.dispatchCommand(console, console, line)).resolves.toBe(false);
            expect(sendMessage.mock.calls.map(([message]) => message)).toEqual([`§c${expected}`]);
        });

        // 1.26.60 looks a word up as a time marker, so these parse and the command refuses them.
        it.each([
            ['/time set nonsense', "Cannot find time marker 'nonsense' on 'minecraft:overworld'"],
            ['/time   set   nonsense', "Cannot find time marker 'nonsense' on 'minecraft:overworld'"],
            ['/time set -5', 'Cannot set time to before 0 ticks, the number must be at least 0']
        ])('refuses %s with the error BDS words', async (line, expected) => {
            const commandManager = managerOver({});
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(commandManager.dispatchCommand(console, console, line)).resolves.toBe(false);
            expect(sendMessage.mock.calls.map(([message]) => message)).toEqual([`§c${expected}`]);
        });

        it("runs a command only the other edition has at the console in that edition's tree", async () => {
            const commandManager = managerOver({});
            await commandManager.enable();
            const console = new Console(server);
            // Observes only: the console's own `sendMessage` logs the line through the server.
            const sendMessage = vi.spyOn(console, 'sendMessage');

            // The console reads Java's syntax, and `/testfor` and `/daylock` are Bedrock's alone.
            await commandManager.dispatchCommand(console, console, '/testfor @a');
            await commandManager.dispatchCommand(console, console, '/daylock true');
            // A name neither edition has is still unknown.
            await commandManager.dispatchCommand(console, console, '/nonsense');

            const said = sendMessage.mock.calls.map(([message]) => message);
            expect(said.filter((message) => message.includes('Unknown command'))).toHaveLength(1);
        });

        it('tells the sender of a failure in the work a command started, and answers false', async () => {
            // `/debug loadWorld` loads the level after the dispatcher has answered, so the config
            // lookup that fails does so in the work the body parked.
            const commandManager = managerOver({
                getConfig: () => stub<Config>({ getWorlds: () => ({}), getConsoleCommandDialect: () => 'java' })
            });
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(commandManager.dispatchCommand(console, console, '/debug loadWorld nowhere')).resolves.toBe(
                false
            );
            expect(sendMessage.mock.calls.map(([message]) => message)).toEqual(['§cNo world nowhere in config']);
        });

        it('tells the process entry a /stop finished once its shutdown has, though its feedback failed', async () => {
            const stopped = vi.fn();
            let finishShutdown = () => {};
            const shutdown = new Promise<boolean>((resolve) => {
                finishShutdown = () => resolve(true);
            });
            const commandManager = managerOver({ shutdown: () => shutdown }, stopped);
            await commandManager.enable();

            // The sender is gone by the time the confirmation is sent, as a kicked player is.
            const sender: CommandExecutor = {
                sendMessage: async () => {
                    throw new Error('the connection closed');
                },
                getName: () => 'CONSOLE',
                getFormattedUsername: () => 'CONSOLE',
                getServer: () => server
            };
            const { settled } = commandManager.runCommand(sender, sender, '/stop');
            await Promise.resolve();
            expect(stopped).not.toHaveBeenCalled();

            finishShutdown();
            await settled;
            expect(stopped).toHaveBeenCalledTimes(1);
            expect(stopped).toHaveBeenCalledWith(true);
        });

        it('tells the process entry and the sender a /stop whose shutdown failed', async () => {
            // `Server.shutdown` with `stayAlive` fulfills false when a step failed, such as a
            // world save that threw. The process entry used to exit 0 regardless.
            const stopped = vi.fn();
            const commandManager = managerOver({ shutdown: async () => false }, stopped);
            await commandManager.enable();

            const console = new Console(server);
            const sendMessage = vi.spyOn(console, 'sendMessage').mockImplementation(() => {});

            await expect(commandManager.dispatchCommand(console, console, '/stop')).resolves.toBe(false);

            expect(stopped).toHaveBeenCalledExactlyOnceWith(false);
            expect(sendMessage.mock.calls.map(([message]) => message)).toContainEqual(
                expect.stringContaining('did not shut down cleanly')
            );
        });

        describe('permission config integration', () => {
            let directory: string;

            beforeEach(() => {
                directory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-command-permission-test-'));
                vi.stubEnv('JSP_DIR', directory);
            });

            afterEach(() => {
                vi.unstubAllEnvs();
                rmSync(directory, { recursive: true, force: true });
            });

            /**
             * A server with a real permission manager, a connected owner who holds `*` and a
             * connected `Target`, both resolvable as the entities a vanilla command names.
             */
            const integration = async () => {
                const ownerUuid = 'fbf8646c-652c-38c4-96ff-a29d86cb5943';
                const targetUuid = '00000000-0000-0000-0000-000000000007';
                const logger = stub<Logger>({
                    debug: () => {},
                    verbose: () => {},
                    info: () => {},
                    warn: () => {},
                    error: () => {}
                });
                // Annotated, because these three doubles refer to each other in a cycle -
                // a player knows its server, the server its session manager, and that manager
                // the player - which inference alone cannot resolve.
                // A vanilla command names its targets as `EntityRef`s and resolves them back by
                // scanning the loaded worlds, so a target's body has to have a runtime id, a
                // position and a world the way a connected player's does.
                // What a selector reads of the target's actor.
                const body = {
                    runtimeId: 2n,
                    actor: {
                        isAlive: () => true,
                        getTags: () => [],
                        getFeetY: () => 64,
                        getPosition: () => new Position(0, 64, 0, world),
                        getWorld: () => world
                    }
                };
                // The command host and the operator change read who the target is off its session.
                // The reasons the target was kicked for, in order.
                const kicks: string[] = [];
                const target: PlayerSession = sessionOnPrototype(
                    {
                        getName: () => 'Target',
                        kick: async (reason = 'unknown reason') => {
                            kicks.push(reason);
                        },
                        sendAvailableCommands: async () => {},
                        announceSettings: async () => {},
                        getServer: () => server
                    },
                    { ...body, uuid: UUID.fromString(targetUuid) }
                );
                const sessionManager: SessionManager = stub<SessionManager>({
                    // Both, and agreeing: a vanilla command resolves its targets through the
                    // player list where a legacy one looked the name up directly.
                    getSessions: () => [target],
                    findSession: ({ name }) => (name === 'Target' ? target : null),
                    // The online player the permission gate finds the one who typed a line by.
                    sessionOf: (runtimeId: bigint) =>
                        connected().find((session) => session.getRuntimeId() === runtimeId) ?? null
                });
                const permissionManager = new PermissionManager({
                    getLogger: () => logger,
                    getSessionManager: () => sessionManager,
                    getKernel: () => testKernel()
                });
                const console = stub<ConsoleSender>({
                    getName: () => 'Console',
                    getFormattedUsername: () => 'Console',
                    getServer: () => server,
                    sendMessage: () => {}
                });
                const connected = (): PlayerSession[] => [owner, target];
                const world = stub<World>({
                    getGameRuleManager: () =>
                        stub<GameRuleManager>({ getGameRule: () => [true, true], findGameRule: () => [true, true] }),
                    getDimension: () => Dimensions.Overworld,
                    getActors: () => connected().flatMap((session) => session.getActor() ?? []),
                    getActor: (runtimeId: bigint) =>
                        connected()
                            .find((session) => session.getRuntimeId() === runtimeId)
                            ?.getActor() ?? null,
                    viewerOf: (runtimeId: bigint) =>
                        connected().find((session) => session.getRuntimeId() === runtimeId),
                    getLevel: () => level,
                    getServer: () => server
                });
                const level: Level = stub<Level>({
                    worlds: function* () {
                        yield world;
                    },
                    getScriptSettings: () => new LevelScriptSettings()
                });
                const server: Server = stub<Server>({
                    getConfig: () => stub<Config>({ getConsoleCommandDialect: () => 'java' }),
                    // Empty registries rather than no content: `enable` builds the vanilla
                    // command set from them, so the arguments validate against Mojang's lists
                    // alone, which is what a server with no pack stack offers. The Java target
                    // is the default release's, whose statistics the scoreboard criteria read.
                    getContent: () =>
                        stub<ServerContent>({
                            entities: stub<ServerContent['entities']>({
                                registry: stub<ServerContent['entities']['registry']>({
                                    keys: () => [],
                                    entries: () => [].values()
                                })
                            }),
                            blocks: stub<ServerContent['blocks']>({ types: new Map() }),
                            items: stub<ServerContent['items']>({ types: new Map() }),
                            enchantments: stub<ServerContent['enchantments']>({ ids: [] }),
                            definitions: stub<ServerContent['definitions']>({ damageTypes: new Map() }),
                            javaTarget: DEFAULT_JAVA_DATA_TARGET
                        }),
                    getKernel: () => testKernel(),
                    getLogger: () => logger,
                    getSessionManager: () => sessionManager,
                    getPermissionManager: () => permissionManager,
                    getConsoleSender: () => console,
                    getChatManager: () => stub<ChatManager>({ send: async () => {} }),
                    getWorldManager: () =>
                        stub<WorldManager>({
                            getEntryWorld: () => world,
                            getEntryLevel: () => level,
                            getLevels: () => [level]
                        }),
                    // `/help` builds its page through the manager.
                    getCommandManager: () => commandManager
                });
                await permissionManager.enable();
                // The owner holds `*` of their own, which counts as operator status.
                const filfat = identityNamed('Filfat', ownerUuid);
                await permissionManager.grantUser(filfat, '*');
                /** What the owner was sent, in order. */
                const received: string[] = [];
                const owner: PlayerSession = sessionOnPrototype(
                    {
                        getName: () => 'Filfat',
                        hasPermission: (node: string) => permissionManager.has(filfat, node),
                        permissionDecision: (node: string) => permissionManager.decisionOf(filfat, node),
                        getPermissions: () => permissionManager.nodesOf(filfat),
                        getCommandLevel: () => permissionManager.commandLevelOf(filfat),
                        isOp: () => permissionManager.isOp(filfat.subject),
                        getType: () => 'minecraft:player',
                        getFeetY: () => 64,
                        getPosition: () => new Position(0, 64, 0, world),
                        getWorld: () => world,
                        getServer: () => server,
                        sendMessage: async (message: string) => {
                            received.push(message);
                        },
                        sendText: async (text: TextComponent) => {
                            received.push(toBedrockText(text));
                        }
                    },
                    { ...body, runtimeId: 1n, uuid: UUID.fromString(ownerUuid) }
                );
                const commandManager = new CommandManager(server);
                await commandManager.enable();
                return {
                    commandManager,
                    permissionManager,
                    filfat,
                    owner,
                    kicks,
                    world,
                    received,
                    sessionManager,
                    logger
                };
            };

            it('lets a script and a Bedrock command block kick a player, as the level 1 the pinned Bedrock table gives /kick allows', async () => {
                const { commandManager, kicks, world } = await integration();

                expect(
                    commandManager.runScriptCommand('kick Target cheating', { dimension: 'minecraft:overworld' })
                ).toEqual({ successCount: 1 });
                expect(
                    commandManager.runCommandBlock(world, { x: 0, y: 0, z: 0 }, 'kick Target griefing', '!', 'bedrock')
                        ?.successCount
                ).toBe(1);
                expect(kicks).toEqual(['cheating', 'griefing']);
            });

            it('lets a player holding `*` run /op, and saves the target under their subject', async () => {
                const { commandManager, permissionManager, owner, sessionManager, logger } = await integration();

                await expect(commandManager.dispatchCommand(owner, owner, '/op Target')).resolves.toBe(true);

                expect(permissionManager.isOp({ kind: 'offline', name: 'Target' })).toBe(true);
                expect(permissionManager.isOp({ kind: 'xbox', xuid: 'Target' })).toBe(false);

                const reloadedManager = new PermissionManager({
                    getLogger: () => logger,
                    getSessionManager: () => sessionManager,
                    getKernel: () => testKernel()
                });
                await reloadedManager.enable();
                expect(reloadedManager.isOp({ kind: 'offline', name: 'Target' })).toBe(true);
            });

            it('checks a command nested in `/execute ... run` against the node of the player who typed it', async () => {
                const { commandManager, permissionManager, filfat, owner } = await integration();
                // `*` grants every command; a node of the owner's own takes `/op` back.
                await permissionManager.grantUser(filfat, '-minecraft.command.op');

                await expect(commandManager.dispatchCommand(owner, owner, '/execute run op Target')).resolves.toBe(
                    false
                );
                expect(permissionManager.isOp({ kind: 'offline', name: 'Target' })).toBe(false);

                await permissionManager.revokeUser(filfat, '-minecraft.command.op');
                await expect(commandManager.dispatchCommand(owner, owner, '/execute run op Target')).resolves.toBe(
                    true
                );
                expect(permissionManager.isOp({ kind: 'offline', name: 'Target' })).toBe(true);
            });

            it("lets permissions.json grant a script's command below its level, or take it away", async () => {
                const { commandManager, permissionManager, filfat, owner } = await integration();
                const runs: string[] = [];
                commandManager.setScriptCommands({
                    enums: [],
                    commands: [
                        {
                            name: 'jsp:tpsbar',
                            description: 'Shows or hides the TPS bar.',
                            permissionLevel: CommandPermissionLevel.GAME_DIRECTORS,
                            cheatsRequired: false,
                            mandatoryParameters: [],
                            optionalParameters: []
                        }
                    ],
                    run: (name) => {
                        runs.push(name);
                        return { status: 'success' };
                    }
                });
                const run = (line: string) => commandManager.dispatchCommand(owner, owner, line);

                // Without `*` the owner runs at level 0, below the pack's game director level.
                await permissionManager.revokeUser(filfat, '*');
                await expect(run('/jsp:tpsbar')).resolves.toBe(false);
                expect(runs).toEqual([]);

                // The node every player holds opens it, by name and by alias.
                await permissionManager.grantGroup('default', 'jsp:tpsbar');
                await expect(run('/jsp:tpsbar')).resolves.toBe(true);
                await expect(run('/tpsbar')).resolves.toBe(true);
                expect(runs).toEqual(['jsp:tpsbar', 'jsp:tpsbar']);

                // A negation takes it from an operator's `*`, nested in `/execute` too.
                runs.length = 0;
                await permissionManager.grantUser(filfat, '*');
                await permissionManager.grantUser(filfat, '-jsp:tpsbar');
                await expect(run('/jsp:tpsbar')).resolves.toBe(false);
                await expect(run('/execute run jsp:tpsbar')).resolves.toBe(false);
                expect(runs).toEqual([]);
            });

            it('lists in /help only the commands the player may run', async () => {
                const { commandManager, permissionManager, filfat, owner, received } = await integration();
                await permissionManager.revokeUser(filfat, '*');
                await permissionManager.grantUser(filfat, 'minecraft.command.help');
                await permissionManager.grantUser(filfat, 'minecraft.command.me');
                const listed = (): string[] =>
                    received.flatMap((line) => [...line.matchAll(/§6\/(\S+)§r/g)].map((match) => match[1]!));

                await expect(commandManager.dispatchCommand(owner, owner, '/help')).resolves.toBe(true);
                // What they were granted, plus what every player holds by default, and nothing else.
                expect(listed()).toEqual(expect.arrayContaining(['help', 'me']));
                for (const refused of ['op', 'stop', 'gamemode', 'teleport']) expect(listed()).not.toContain(refused);

                // A command they may not run answers as one that does not exist.
                received.length = 0;
                await commandManager.dispatchCommand(owner, owner, '/help op');
                expect(listed()).toEqual([]);
                expect(received).toEqual([expect.stringContaining('No help found for /op')]);

                // The console, which asks with no player, still sees every command.
                const everything = commandManager.usageLines('op');
                expect(everything.some((line) => plainTextOf(line).startsWith('/op'))).toBe(true);
            });
        });
    });
});
