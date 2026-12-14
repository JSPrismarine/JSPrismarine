import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Difficulty, Gametype, PacketCompressionAlgorithm } from '@jsprismarine/minecraft';
import { DEFAULT_DEBUGGER_PORT } from '@jsprismarine/script-host/debugger/protocol';
import { DEFAULT_LISTEN_ADDRESS } from '@jsprismarine/script-host/debugger/transport';
import pkg from '../../package.json' with { type: 'json' };
import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';
import {
    BEDROCK_KEEP_ALIVE_TIMEOUT_SECONDS,
    CONFIG_SCHEMA_VERSION,
    Config,
    toPacketCompressionLevel,
    toPacketCompressionThreshold
} from './Config';
import { parseConfigDocument } from './ConfigDocument';
import { normalizeWorldData, worldDataOf } from './normalizeWorldData';
import { chunkWorkerCount } from '../world/generators/chunkConcurrency';
import { BSTATS_ENDPOINT } from '../stats/bstats/service';

describe('config', () => {
    describe('Config', () => {
        let config: Config;
        let configDirectory: string;

        beforeEach(async () => {
            configDirectory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-config-test-'));
            vi.stubEnv('JSP_DIR', configDirectory);
            config = new Config();
            await config.enable();
        });

        afterEach(() => {
            vi.unstubAllEnvs();
            rmSync(configDirectory, { recursive: true, force: true });
        });

        it('should have the default server port', () => {
            expect(config.getServerPort()).toBe(19132);
        });

        it('puts the IPv6 listener on 19133, where Bedrock clients look for it, and writes it', () => {
            expect(config.getServerPortV6()).toBe(19133);
            expect(readFileSync(path.join(configDirectory, 'config.json'), 'utf8')).toContain('"server-portv6": 19133');
        });

        it('writes server-port and server-udp-ports to a fresh file, and leaves out query and the public address', async () => {
            const read = () => readFileSync(path.join(configDirectory, 'config.json'), 'utf8');
            const reread = new Config();
            await reread.enable();

            expect(read()).toContain('"server-port": 19132');
            expect(read()).toContain('"server-udp-ports": "19132"');
            for (const key of ['port', 'query-port', 'server-public-ip']) {
                expect(read()).not.toContain(`"${key}"`);
            }
            expect([reread.getQueryPort(), reread.getServerUdpPorts()]).toStrictEqual([25565, '19132']);
        });

        it("writes a file's own server-port as server-udp-ports when the file has none", async () => {
            const file = path.join(configDirectory, 'config.json');
            writeFileSync(file, `{ "schemaVersion": ${CONFIG_SCHEMA_VERSION}, "server-port": 19200 }\n`);
            const reread = new Config();
            await reread.enable();

            expect(readFileSync(file, 'utf8')).toContain('"server-udp-ports": "19200"');
            expect(reread.getServerUdpPorts()).toBe('19200');
        });

        it('takes a server-udp-ports written as one port number, and reports no problem', async () => {
            const file = path.join(configDirectory, 'config.json');
            writeFileSync(file, `{ "schemaVersion": ${CONFIG_SCHEMA_VERSION}, "server-udp-ports": 19400 }\n`);
            const reread = new Config();
            await reread.enable();

            expect(reread.getServerUdpPorts()).toBe('19400');
            expect(reread.getProblems()).toEqual([]);
            // The file keeps what its owner wrote.
            expect(readFileSync(file, 'utf8')).toContain('"server-udp-ports": 19400');
        });

        it('leaves server-udp-ports empty for a file whose server-port asks for any free port', async () => {
            const file = path.join(configDirectory, 'config.json');
            writeFileSync(file, `{ "schemaVersion": ${CONFIG_SCHEMA_VERSION}, "server-port": 0 }\n`);
            const reread = new Config();
            await reread.enable();

            // 0 is no port server-udp-ports takes: the server refused to start with it.
            expect(readFileSync(file, 'utf8')).toContain('"server-udp-ports": ""');
            expect(reread.getServerUdpPorts()).toBe('');
        });

        it('lets a server-udp-ports equal to server-port follow a server port given at runtime', async () => {
            const overridden = new Config({ serverPort: 0 });
            await overridden.enable();

            expect(overridden.getServerUdpPorts()).toBe('');
        });

        it("renames an older file's port to server-port, keeping its value and comments", async () => {
            const file = path.join(configDirectory, 'config.json');
            const original = '{\n  // My server.\n  "port": 25565, // forwarded\n  "motd": "Hi there"\n}\n';
            writeFileSync(file, original);
            const heard: string[] = [];

            const reread = new Config();
            await reread.enable({ info: (message) => void heard.push(message) });

            const text = readFileSync(file, 'utf8');
            expect(reread.getServerPort()).toBe(25565);
            expect(text).toContain('  // My server.\n  "server-port": 25565, // forwarded');
            expect(text).not.toContain('"port"');
            expect(parseConfigDocument(text).get(['schemaVersion'])).toBe(CONFIG_SCHEMA_VERSION);
            expect(readFileSync(`${file}.v0.bak`, 'utf8')).toBe(original);
            expect(heard).toHaveLength(1);
        });

        it('refuses a file that has both port and server-port, and leaves it as it was', async () => {
            const file = path.join(configDirectory, 'config.json');
            const original = '{ "port": 19132, "server-port": 19200 }\n';
            writeFileSync(file, original);

            await expect(new Config().enable({ info: () => {} })).rejects.toBeInstanceOf(
                PrismarineServerErrors.PortAndServerPortBothSet
            );
            expect(readFileSync(file, 'utf8')).toBe(original);
            expect(readdirSync(configDirectory).filter((name) => name.endsWith('.bak'))).toEqual([]);
        });

        it('writes a fresh file at the current version, so no later start migrates or backs it up', async () => {
            const heard: string[] = [];

            await new Config().enable({ info: (message) => void heard.push(message) });

            const file = path.join(configDirectory, 'config.json');
            expect(parseConfigDocument(readFileSync(file, 'utf8')).get(['schemaVersion'])).toBe(CONFIG_SCHEMA_VERSION);
            expect(readdirSync(configDirectory).filter((name) => name.endsWith('.bak'))).toEqual([]);
            expect(heard).toEqual([]);
        });

        it('names a value of the wrong JSON type, and keeps it in the file, rather than reading the default silently', async () => {
            const file = path.join(configDirectory, 'config.json');
            writeFileSync(
                file,
                `{ "schemaVersion": ${CONFIG_SCHEMA_VERSION}, "allow-list": "true", "max-players": [20], "query-port": "25565" }\n`
            );

            const reread = new Config();
            await reread.enable();

            // The default still applies, so the server starts.
            expect(reread.getAllowList()).toBe(false);
            expect(reread.getProblems()).toEqual([
                'max-players in config.json is a list, not a number, so the server uses the default. Change it to a number, or remove it.',
                'allow-list in config.json is a string, not true or false, so the server uses the default. Change it to true or false, or remove it.',
                'query-port in config.json is a string, not a number, so the server uses the default. Change it to a number, or remove it.'
            ]);
            expect(parseConfigDocument(readFileSync(file, 'utf8')).get(['allow-list'])).toBe('true');
            expect(config.getProblems()).toEqual([]);
        });

        it('should have the default server IP', () => {
            expect(config.getServerIp()).toBe('0.0.0.0');
        });

        it('should have the default level name', () => {
            expect(config.getLevelName()).toBe('world');
        });

        it('should have the default worlds', () => {
            expect(config.getWorlds()).toEqual({
                world: {
                    preset: 'minecraft:normal',
                    provider: 'LevelDB',
                    // A string, because the seed is 64 bits and a JSON number is a double.
                    seed: expect.stringMatching(/^-?\d+$/)
                }
            });
        });

        it('should have the default max players', () => {
            expect(config.getMaxPlayers()).toBe(20);
        });

        it('should have the default gamemode', () => {
            expect(config.getGamemode().toLowerCase()).toBe('survival');
        });

        it('should have the default MOTD', () => {
            expect(config.getMotd()).toBe('Another JSPrismarine server!');
        });

        it('should have the default view distance', () => {
            expect(config.getViewDistance()).toBe(10);
        });

        it('should default chunk workers to the available worker count', () => {
            expect(config.getChunkWorkers()).toBe(Math.max(0, chunkWorkerCount()));
        });

        it('allows chunk generation to stay on the server thread', async () => {
            writeFileSync(path.join(configDirectory, 'config.json'), '{"chunk-workers":0}');

            const configured = new Config();
            await configured.enable();

            expect(configured.getChunkWorkers()).toBe(0);
        });

        it('clamps invalid negative chunk worker counts to zero', async () => {
            writeFileSync(path.join(configDirectory, 'config.json'), '{"chunk-workers":-2}');

            const configured = new Config();
            await configured.enable();

            expect(configured.getChunkWorkers()).toBe(0);
        });

        it('keeps up to a gigabyte of terrain on disk by default', () => {
            expect(config.getTerrainCacheSizeMb()).toBe(1024);
        });

        it('turns the terrain cache off at zero and clamps invalid sizes', async () => {
            for (const [configured, expected] of [
                ['0', 0],
                ['256', 256],
                ['-5', 0],
                ['2.9', 2],
                ['"lots"', 1024]
            ] as const) {
                writeFileSync(path.join(configDirectory, 'config.json'), `{"terrain-cache-size-mb":${configured}}`);

                const reconfigured = new Config();
                await reconfigured.enable();

                expect(reconfigured.getTerrainCacheSizeMb(), configured).toBe(expected);
            }
        });

        it('runs generation workers in a host process unless told to keep them in the server', async () => {
            expect(config.getChunkHost()).toBe('process');
            expect(config.getInvalidChunkHost()).toBeUndefined();

            for (const [configured, expected] of [
                ['"process"', 'process'],
                ['"in-process"', 'in-process'],
                ['"elsewhere"', 'process']
            ] as const) {
                writeFileSync(path.join(configDirectory, 'config.json'), `{"chunk-host":${configured}}`);

                const reconfigured = new Config();
                await reconfigured.enable();

                expect(reconfigured.getChunkHost(), configured).toBe(expected);
            }

            writeFileSync(path.join(configDirectory, 'config.json'), '{"chunk-host":"elsewhere"}');
            const invalid = new Config();
            await invalid.enable();
            expect(invalid.getInvalidChunkHost()).toBe('elsewhere');
        });

        it("follows Java's rule for what a flowing fluid destroys unless told to follow Bedrock's", async () => {
            expect(config.getFluidReplacement()).toBe('java');

            for (const [configured, expected] of [
                ['"java"', 'java'],
                ['"bedrock"', 'bedrock'],
                ['"pocket"', 'java']
            ] as const) {
                writeFileSync(path.join(configDirectory, 'config.json'), `{"fluid-replacement":${configured}}`);

                const reconfigured = new Config();
                await reconfigured.enable();

                expect(reconfigured.getFluidReplacement(), configured).toBe(expected);
            }
        });

        it("reads the console's commands in Java's syntax unless told to read Bedrock's", async () => {
            expect(config.getConsoleCommandDialect()).toBe('java');

            for (const [configured, expected] of [
                ['"java"', 'java'],
                ['"bedrock"', 'bedrock'],
                ['"pocket"', 'java']
            ] as const) {
                writeFileSync(path.join(configDirectory, 'config.json'), `{"console-command-dialect":${configured}}`);

                const reconfigured = new Config();
                await reconfigured.enable();

                expect(reconfigured.getConsoleCommandDialect(), configured).toBe(expected);
            }
        });

        it('leaves Education Edition features off unless config.json turns them on', async () => {
            expect(config.getEducationFeatures()).toBe(false);

            writeFileSync(path.join(configDirectory, 'config.json'), '{"education-features":true}');
            const reconfigured = new Config();
            await reconfigured.enable();

            expect(reconfigured.getEducationFeatures()).toBe(true);
        });

        it('should have online mode enabled by default', () => {
            expect(config.getOnlineMode()).toBe(true);
        });

        it('lets Bedrock players earn Xbox achievements by default, and reads the switch from config.json', async () => {
            expect(config.getXboxAchievements()).toBe(true);

            writeFileSync(path.join(configDirectory, 'config.json'), '{"xbox-achievements":false}');
            const reconfigured = new Config();
            await reconfigured.enable();

            expect(reconfigured.getXboxAchievements()).toBe(false);
        });

        it('runs RakNet on a worker thread by default', () => {
            expect(config.getUseRakNetWorker()).toBe(true);
        });

        it('accepts RakNet and NetherNet clients and shows on the LAN by default, as BDS ships', () => {
            expect(config.getEnableRakNet()).toBe(true);
            expect(config.getEnableNetherNet()).toBe(true);
            expect(config.getEnableLanVisibility()).toBe(true);
            // Written as the server port, so NetherNet's UDP shares it with RakNet.
            expect(config.getServerUdpPorts()).toBe('19132');
        });

        it('advertises no public address unless config.json names one, and writes none to a fresh file', async () => {
            expect(config.getServerPublicIp()).toBe('');
            expect(readFileSync(path.join(configDirectory, 'config.json'), 'utf8')).not.toContain('"server-public-ip"');

            writeFileSync(
                path.join(configDirectory, 'config.json'),
                JSON.stringify({ 'server-public-ip': '203.0.113.7' })
            );
            const fromFile = new Config();
            await fromFile.enable();
            expect(fromFile.getServerPublicIp()).toBe('203.0.113.7');
        });

        it('looks up a public address by default, and reads the switch from config.json', async () => {
            expect(config.getEnableServerPublicIpLookup()).toBe(true);

            writeFileSync(
                path.join(configDirectory, 'config.json'),
                JSON.stringify({ 'enable-server-public-ip-lookup': false })
            );
            const fromFile = new Config();
            await fromFile.enable();
            expect(fromFile.getEnableServerPublicIpLookup()).toBe(false);
        });

        it('reads the transport and LAN visibility switches from config.json', async () => {
            writeFileSync(
                path.join(configDirectory, 'config.json'),
                JSON.stringify({ 'enable-raknet': false, 'enable-nethernet': false, 'enable-lan-visibility': false })
            );
            const fromFile = new Config();
            await fromFile.enable();

            expect(fromFile.getEnableRakNet()).toBe(false);
            expect(fromFile.getEnableNetherNet()).toBe(false);
            expect(fromFile.getEnableLanVisibility()).toBe(false);
        });

        it('should have the default packet compression level', () => {
            expect(config.getPacketCompressionLevel()).toBe(7);
        });

        it('keeps zlib as the default packet compression algorithm', () => {
            expect(config.getPacketCompressionAlgorithm()).toBe(PacketCompressionAlgorithm.ZLIB);
        });

        it.each([
            ['zlib', PacketCompressionAlgorithm.ZLIB],
            ['snappy', PacketCompressionAlgorithm.SNAPPY],
            ['none', PacketCompressionAlgorithm.NONE],
            ['unknown', PacketCompressionAlgorithm.ZLIB]
        ] as const)('selects the configured packet compression algorithm: %s', async (value, expected) => {
            writeFileSync(
                path.join(configDirectory, 'config.json'),
                JSON.stringify({ 'packet-compression-algorithm': value })
            );
            const fromFile = new Config();
            await fromFile.enable();

            expect(fromFile.getPacketCompressionAlgorithm()).toBe(expected);
        });

        it('uses the default packet compression threshold', () => {
            expect(config.getPacketCompressionThreshold()).toBe(256);
        });

        it('keeps full-flush packet fragments disabled until retail clients validate them', () => {
            expect(config.getPacketFullFlushFragments()).toBe(false);
        });

        it('reads the full-flush packet fragment flag from config.json', async () => {
            writeFileSync(path.join(configDirectory, 'config.json'), '{ "packet-full-flush-fragments": true }\n');
            const configured = new Config();
            await configured.enable();

            expect(configured.getPacketFullFlushFragments()).toBe(true);
        });

        it('reads the packet compression threshold from config.json', async () => {
            writeFileSync(path.join(configDirectory, 'config.json'), '{ "packet-compression-threshold": 512 }\n');
            const configured = new Config();
            await configured.enable();

            expect(configured.getPacketCompressionThreshold()).toBe(512);
        });

        it('should write every key with a comment explaining it', () => {
            const text = readFileSync(path.join(configDirectory, 'config.json'), 'utf8');

            expect(text).toContain(
                `https://unpkg.com/@jsprismarine/prismarine@${pkg.version}/schemas/config.schema.json`
            );
            expect(text).toContain("// The port the server listens on, as Bedrock Dedicated Server's server-port");
            expect(text).toContain('"server-port": 19132');
            expect(text).toContain('// How far players see, in chunks.');
            expect(text).toContain('"view-distance": 10');
            expect(text).toContain(
                '// How many worker threads to use for chunk generation. 0 keeps it on the server thread.'
            );
            expect(text).toContain('"chunk-workers":');
            // Every setting has a comment; `$schema` is the only top-level key without one.
            const keys = text.match(/^ {4}"[^"]+":/gm) ?? [];
            const comments = text.match(/^ {4}\/\//gm) ?? [];
            expect(keys.length).toBeGreaterThan(20);
            expect(comments).toHaveLength(keys.length - 1);
        });

        it('should add a new key to an older file without touching what is there', async () => {
            const file = path.join(configDirectory, 'config.json');
            const oldConfig = '{\n  // My server.\n  "server-port": 25565, // forwarded\n  "motd": "Hi there"\n}\n';
            writeFileSync(file, oldConfig);

            const reread = new Config();
            await reread.enable();

            const text = readFileSync(file, 'utf8');
            expect(reread.getServerPort()).toBe(25565);
            expect(reread.getMotd()).toBe('Hi there');
            expect(text).toContain('  // My server.');
            expect(text).toContain('"server-port": 25565, // forwarded');
            expect(text).toContain('"motd": "Hi there"');
            expect(text.indexOf('"server-port":') < text.indexOf('"motd":')).toBe(true);
            expect(text).toContain('// How far players see, in chunks.');
            expect(text).toContain('"view-distance": 10');
        });

        it("answers query on Java's port by default, whatever the server port", async () => {
            expect(config.getEnableQuery()).toBe(true);
            expect(config.getQueryPort()).toBe(25565);

            writeFileSync(path.join(configDirectory, 'config.json'), '{ "server-port": 19200 }\n');
            const reread = new Config();
            await reread.enable();
            expect(reread.getQueryPort()).toBe(25565);

            writeFileSync(path.join(configDirectory, 'config.json'), '{ "query-port": 19132 }\n');
            const set = new Config();
            await set.enable();
            expect(set.getQueryPort()).toBe(19132);
        });

        it("gives Java vanilla's keep-alive timeout and Bedrock a longer one, which the file can override", async () => {
            const text = readFileSync(path.join(configDirectory, 'config.json'), 'utf8');
            expect(text).toContain('"keep-alive-timeout": 15');
            expect(text).not.toContain('"bedrock-keep-alive-timeout"');
            expect(config.getKeepAliveTimeoutMs()).toBe(15_000);
            expect(config.getBedrockKeepAliveTimeoutMs()).toBe(BEDROCK_KEEP_ALIVE_TIMEOUT_SECONDS * 1000);

            // Unset, Bedrock's follows the universal timeout once that is the longer.
            writeFileSync(path.join(configDirectory, 'config.json'), '{ "keep-alive-timeout": 90 }\n');
            const longer = new Config();
            await longer.enable();
            expect(longer.getBedrockKeepAliveTimeoutMs()).toBe(90_000);

            writeFileSync(
                path.join(configDirectory, 'config.json'),
                '{ "keep-alive-timeout": 90, "bedrock-keep-alive-timeout": 20 }\n'
            );
            const overridden = new Config();
            await overridden.enable();
            expect(overridden.getKeepAliveTimeoutMs()).toBe(90_000);
            expect(overridden.getBedrockKeepAliveTimeoutMs()).toBe(20_000);
        });

        it("keeps the script debugger off with BDS's defaults, and writes none of its keys to a fresh file", () => {
            const text = readFileSync(path.join(configDirectory, 'config.json'), 'utf8');

            expect(config.getScriptDebugger()).toStrictEqual({
                allowInbound: false,
                allowOutbound: false,
                listenPort: DEFAULT_DEBUGGER_PORT,
                portForced: false,
                listenAddress: DEFAULT_LISTEN_ADDRESS,
                autoAttach: 'disabled',
                autoAttachConnectAddress: '',
                autoAttachTimeout: 0,
                passcode: ''
            });
            expect(text).not.toMatch(/script-debug|debug-port/);
        });

        it("reads the script debugger's settings under BDS's names", async () => {
            writeFileSync(
                path.join(configDirectory, 'config.json'),
                JSON.stringify({
                    'allow-inbound-script-debugging': true,
                    'allow-outbound-script-debugging': true,
                    'force-inbound-debug-port': 19200,
                    'script-debugger-listen-address': '0.0.0.0',
                    'script-debugger-auto-attach': 'connect',
                    'script-debugger-auto-attach-connect-address': 'localhost:19300',
                    'script-debugger-auto-attach-timeout': 5,
                    'script-debugger-passcode': 'hunter2'
                })
            );
            const reread = new Config();
            await reread.enable();

            expect(reread.getScriptDebugger()).toStrictEqual({
                allowInbound: true,
                allowOutbound: true,
                listenPort: 19200,
                portForced: true,
                listenAddress: '0.0.0.0',
                autoAttach: 'connect',
                autoAttachConnectAddress: 'localhost:19300',
                autoAttachTimeout: 5,
                passcode: 'hunter2'
            });
        });

        it('leaves script-random-seed unset in a fresh file, and reads a number, text or world from it', async () => {
            expect(config.getScriptRandomSeed()).toBeUndefined();
            expect(readFileSync(path.join(configDirectory, 'config.json'), 'utf8')).not.toContain('script-random-seed');

            for (const value of [42, '8475011743740320021', 'world']) {
                writeFileSync(
                    path.join(configDirectory, 'config.json'),
                    JSON.stringify({ 'script-random-seed': value })
                );
                const reread = new Config();
                await reread.enable();
                expect(reread.getScriptRandomSeed()).toBe(value);
            }

            for (const value of ['  ', true]) {
                writeFileSync(
                    path.join(configDirectory, 'config.json'),
                    JSON.stringify({ 'script-random-seed': value })
                );
                const reread = new Config();
                await reread.enable();
                expect(reread.getScriptRandomSeed()).toBeUndefined();
            }
        });

        it('leaves auto-attach disabled for a mode BDS does not have', async () => {
            writeFileSync(
                path.join(configDirectory, 'config.json'),
                JSON.stringify({ 'script-debugger-auto-attach': 'always' })
            );
            const reread = new Config();
            await reread.enable();

            expect(reread.getScriptDebugger().autoAttach).toBe('disabled');
        });

        it('keeps the query port when the server port is overridden, and writes no query port', async () => {
            const overridden = new Config({ serverPort: 19200 });
            await overridden.enable();

            expect(overridden.getServerPort()).toBe(19200);
            expect(overridden.getQueryPort()).toBe(25565);
            expect(readFileSync(path.join(configDirectory, 'config.json'), 'utf8')).not.toContain('"query-port"');
        });

        it('should rewrite a world read in the old spelling without touching the rest', async () => {
            const file = path.join(configDirectory, 'config.json');
            writeFileSync(
                file,
                [
                    '{',
                    '  // My server.',
                    '  "server-port": 25565, // forwarded',
                    '  "worlds": {',
                    '    "world": { "generator": "Flat", "layers": [{ "block": "stone", "size": 3 }], "seed": "9" }',
                    '  },',
                    '  "motd": "Hi there"',
                    '}',
                    ''
                ].join('\n')
            );

            const reread = new Config();
            await reread.enable();
            expect(reread.getWorlds()).toEqual({
                world: { generator: 'Flat', layers: [{ block: 'stone', size: 3 }], seed: '9' }
            });

            const normalized = normalizeWorldData(reread.getWorlds()['world']!, ['minecraft:flat']);
            reread.setWorld('world', worldDataOf(normalized), true);

            const text = readFileSync(file, 'utf8');
            expect(text).toContain('  // My server.');
            expect(text).toContain('"server-port": 25565, // forwarded');
            expect(text).toContain('"motd": "Hi there"');
            expect(text).not.toContain('"generator": "Flat"');
            expect(text).not.toContain('"size"');
            expect(text.indexOf('"worlds":')).toBeLessThan(text.indexOf('"motd":'));
            const written = new Config();
            await written.enable();
            expect(written.getWorlds()).toEqual({
                world: {
                    preset: 'minecraft:flat',
                    seed: '9',
                    dimensions: {
                        'minecraft:overworld': {
                            generator: {
                                type: 'minecraft:flat',
                                settings: {
                                    biome: 'minecraft:plains',
                                    layers: [{ block: 'stone', height: 3 }],
                                    lakes: false,
                                    features: false,
                                    structure_overrides: []
                                }
                            }
                        }
                    }
                }
            });
        });

        it.each(['config.yml', 'config.yaml'])('ignores an existing %s', (name) => {
            const yamlFile = path.join(configDirectory, name);
            writeFileSync(yamlFile, 'port: 25565\n');

            expect(() => new Config()).not.toThrow();
            expect(readFileSync(yamlFile, 'utf8')).toBe('port: 25565\n');
        });

        it('should set the gamemode', () => {
            config.setGamemode(Gametype.CREATIVE);
            expect(config.getGamemode().toLowerCase()).toBe('creative');
        });

        it('changes the default gamemode at once and writes it to the file afterwards', async () => {
            const file = path.join(configDirectory, 'config.json');
            const before = readFileSync(file, 'utf8');

            const written = config.setGamemode(Gametype.CREATIVE, true);

            expect(config.getGamemode()).toBe('Creative');
            expect(readFileSync(file, 'utf8')).toBe(before);

            // A key another setter writes before the queued one runs is kept.
            config.setMotd('Written first', true);
            await written;

            const reopened = new Config();
            await reopened.enable();
            expect(reopened.getGamemode()).toBe('Creative');
            expect(reopened.getMotd()).toBe('Written first');
        });

        it('writes the difficulty an options screen picked along with its lock', async () => {
            config.setDifficulty(Difficulty.HARD);
            await config.setDifficultyLocked(true);

            const reopened = new Config();
            await reopened.enable();
            expect([reopened.getDifficulty(), reopened.isDifficultyLocked()]).toEqual([Difficulty.HARD, true]);
        });

        it('finishes a queued write before it is disabled', async () => {
            void config.setGamemode(Gametype.ADVENTURE, true);
            await config.disable();

            const reopened = new Config();
            await reopened.enable();
            expect(reopened.getGamemode()).toBe('Adventure');
        });

        it('should set the MOTD', () => {
            config.setMotd('Welcome to my server!');
            expect(config.getMotd()).toBe('Welcome to my server!');
        });
    });

    describe('stats.bstats', () => {
        let configDirectory: string;
        const file = () => path.join(configDirectory, 'config.json');
        const read = () => readFileSync(file(), 'utf8');
        const boot = async (): Promise<Config> => {
            const config = new Config();
            await config.enable();
            return config;
        };

        beforeEach(() => {
            configDirectory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-config-stats-test-'));
            vi.stubEnv('JSP_DIR', configDirectory);
        });

        afterEach(() => {
            vi.unstubAllEnvs();
            rmSync(configDirectory, { recursive: true, force: true });
        });

        it('writes the bStats section, with its comment, on first start', async () => {
            const config = await boot();

            expect(read()).not.toContain('uuid');
            expect(read()).toContain(
                [
                    '    "stats": {',
                    '        // This server sends pseudonymous usage statistics, such as the player count and operating system,',
                    '        // to bStats (https://bStats.org). This has no noticeable impact on performance. To turn it off,',
                    '        // set enabled to false. To see exactly what is sent, set log-sent-data to true.',
                    '        // Learn more here: https://bstats.org/docs/server-owners',
                    '        "bstats": {',
                    '            "enabled": true,',
                    '            "log-errors": false,',
                    '            "log-sent-data": false,',
                    '            "log-response-status-text": false,',
                    `            "endpoint": "${BSTATS_ENDPOINT}"`,
                    '        }',
                    '    }'
                ].join('\n')
            );
            expect(config.getBStatsSettings()).toStrictEqual({
                enabled: true,
                'log-errors': false,
                'log-sent-data': false,
                'log-response-status-text': false,
                endpoint: BSTATS_ENDPOINT
            });
        });

        it('says the section was created on the start that wrote it, and not on the next', async () => {
            expect((await boot()).wasBStatsSectionCreated()).toBe(true);
            expect((await boot()).wasBStatsSectionCreated()).toBe(false);
        });

        it('keeps a hand-edited enabled: false across later starts', async () => {
            await boot();
            writeFileSync(file(), read().replace('"enabled": true', '"enabled": false'));

            const edited = await boot();
            const later = await boot();

            expect(edited.getBStatsSettings().enabled).toBe(false);
            expect(later.getBStatsSettings().enabled).toBe(false);
            expect(read()).toContain('"enabled": false');
        });

        it('reads the logging switches from the file, and fills in a switch the file lacks', async () => {
            writeFileSync(file(), JSON.stringify({ stats: { bstats: { enabled: true, 'log-sent-data': true } } }));

            const config = await boot();

            expect(config.wasBStatsSectionCreated()).toBe(false);
            expect(config.getBStatsSettings()).toStrictEqual({
                enabled: true,
                'log-errors': false,
                'log-sent-data': true,
                'log-response-status-text': false,
                endpoint: BSTATS_ENDPOINT
            });
            expect(read()).toContain('"log-errors": false');
            expect(read()).toContain(`"endpoint": "${BSTATS_ENDPOINT}"`);
        });

        it.each(['https://bstats.example.com/api/v2/data/server-implementation', 'http://localhost:8080/submit'])(
            'posts to the endpoint the file names (%s)',
            async (endpoint) => {
                writeFileSync(file(), JSON.stringify({ stats: { bstats: { enabled: true, endpoint } } }));

                expect((await boot()).getBStatsSettings()).toMatchObject({ enabled: true, endpoint });
            }
        );

        it.each([['"bStats.org"'], ['"ftp://bstats.org/submit"'], ['""'], ['42'], ['null']])(
            'turns bStats off for an endpoint that is not an http or https URL (%s) and keeps it',
            async (stored) => {
                writeFileSync(file(), `{ "stats": { "bstats": { "enabled": true, "endpoint": ${stored} } } }\n`);

                const config = await boot();

                expect(config.getBStatsSettings()).toMatchObject({
                    enabled: false,
                    endpoint: BSTATS_ENDPOINT,
                    problem: `stats.bstats.endpoint in config.json is ${stored}, not an http or https URL, so bStats is off. Set it to a URL, or remove it to use ${BSTATS_ENDPOINT}.`
                });
                expect(parseConfigDocument(read()).get(['stats', 'bstats', 'endpoint'])).toStrictEqual(
                    JSON.parse(stored)
                );
            }
        );

        describe('a stats section that is not well formed', () => {
            /** The logging switches a section lacks, which the server writes in. */
            const switches = {
                'log-errors': false,
                'log-sent-data': false,
                'log-response-status-text': false,
                endpoint: BSTATS_ENDPOINT
            };
            const notASection = 'a section';
            const notABoolean = 'true or false';

            it.each([
                { stats: false, key: 'stats', value: 'false', expected: notASection, kept: false },
                { stats: null, key: 'stats', value: 'null', expected: notASection, kept: null },
                {
                    stats: { bstats: false },
                    key: 'stats.bstats',
                    value: 'false',
                    expected: notASection,
                    kept: { bstats: false }
                },
                {
                    stats: { bstats: null },
                    key: 'stats.bstats',
                    value: 'null',
                    expected: notASection,
                    kept: { bstats: null }
                },
                ...[
                    { enabled: 'false', value: '"false"' },
                    { enabled: 0, value: '0' },
                    { enabled: null, value: 'null' }
                ].map(({ enabled, value }) => ({
                    stats: { bstats: { enabled } },
                    key: 'stats.bstats.enabled',
                    value,
                    expected: notABoolean,
                    kept: { bstats: { enabled, ...switches } }
                })),
                {
                    stats: { bstats: { enabeld: true } },
                    key: 'stats.bstats.enabled',
                    value: 'missing',
                    expected: notABoolean,
                    kept: { bstats: { enabeld: true, ...switches } }
                }
            ])(
                'turns bStats off for stats: $stats and keeps the value',
                async ({ stats, key, value, expected, kept }) => {
                    writeFileSync(file(), `${JSON.stringify({ stats }, null, 4)}\n`);

                    const config = await boot();
                    const settings = config.getBStatsSettings();

                    expect(settings.enabled).toBe(false);
                    expect(settings.problem).toBe(
                        `${key} in config.json is ${value}, not ${expected}, so bStats is off. Set stats.bstats.enabled to true or false.`
                    );
                    expect(config.wasBStatsSectionCreated()).toBe(false);
                    expect(parseConfigDocument(read()).get(['stats'])).toStrictEqual(kept);
                    expect((await boot()).getBStatsSettings().enabled).toBe(false);
                }
            );

            it('creates the section with bStats on when the file has none at all', async () => {
                writeFileSync(file(), '{}\n');

                const config = await boot();

                expect(config.getBStatsSettings()).toStrictEqual({
                    enabled: true,
                    'log-errors': false,
                    'log-sent-data': false,
                    'log-response-status-text': false,
                    endpoint: BSTATS_ENDPOINT
                });
                expect(config.wasBStatsSectionCreated()).toBe(true);
            });

            it('turns bStats off for a top-level key spelled stats.bstats and keeps it', async () => {
                writeFileSync(file(), `${JSON.stringify({ 'stats.bstats': { enabled: false } }, null, 4)}\n`);

                const config = await boot();

                expect(config.getBStatsSettings()).toMatchObject({
                    enabled: false,
                    problem:
                        '"stats.bstats" in config.json is a top-level key, not a section inside stats, so bStats is off. Move it into the stats section.'
                });
                expect(config.wasBStatsSectionCreated()).toBe(false);
                expect(parseConfigDocument(read()).get(['stats.bstats'])).toStrictEqual({ enabled: false });
                expect((await boot()).getBStatsSettings().enabled).toBe(false);
            });

            it('creates stats.bstats inside an empty stats section', async () => {
                writeFileSync(file(), JSON.stringify({ stats: {} }));

                const config = await boot();

                expect(config.getBStatsSettings().enabled).toBe(true);
                expect(config.wasBStatsSectionCreated()).toBe(true);
                expect(parseConfigDocument(read()).get(['stats', 'bstats', 'enabled'])).toBe(true);
            });
        });

        // Root ignores file modes, so the write this test expects to be refused would succeed.
        it.skipIf(process.getuid?.() === 0)(
            'turns bStats off on a read-only file that has no stats section',
            async () => {
                await boot();
                // The sections from `stats` to the end of the file, `updates` with it.
                const text = read().replace(/,\n {4}\/\/ The services the server reports[\s\S]*\n}\n$/, '\n}\n');
                expect(text).not.toContain('"stats"');
                writeFileSync(file(), text);
                chmodSync(file(), 0o444);

                const config = await boot();

                expect(read()).toBe(text);
                expect(config.wasBStatsSectionCreated()).toBe(false);
                expect(config.getBStatsSettings()).toMatchObject({
                    enabled: false,
                    problem: 'config.json could not be written to add stats, so bStats is off.'
                });
            }
        );
    });

    /**
     * What a subclass that answers startup questions itself gets.
     *
     * Every test server in this repository stubs `enable` so nothing reads a
     * file, and the fields used to be left unset. `getDifficulty` lowercased
     * an undefined and threw partway through the join burst, which left the
     * joining client waiting at `AWAITING_SPAWN` for packets that never came.
     * Each getter has to answer with what the file's default would be.
     */
    describe('a Config whose enable never ran', () => {
        let configDirectory: string;

        // The constructor reads `log-level`, which writes the file, so even a config nothing
        // enables needs a directory of its own rather than the repository's.
        beforeEach(() => {
            configDirectory = mkdtempSync(path.join(tmpdir(), 'jsprismarine-config-test-'));
            vi.stubEnv('JSP_DIR', configDirectory);
        });

        afterEach(() => {
            vi.unstubAllEnvs();
            rmSync(configDirectory, { recursive: true, force: true });
        });

        const stubbed = () =>
            new (class extends Config {
                public override async enable() {}
            })();

        it('answers with the difficulty the config file defaults to', () => {
            expect(stubbed().getDifficulty()).toBe(Difficulty.NORMAL);
        });

        it('answers every other startup question the join path asks', () => {
            const config = stubbed();

            expect(config.getGamemode()).toBe('survival');
            expect(config.getServerPort()).toBe(19132);
            expect(config.getServerIp()).toBe('0.0.0.0');
            expect(config.getLevelName()).toBe('world');
            expect(config.getMotd()).toBe('Another JSPrismarine server!');
            expect(config.getMaxPlayers()).toBe(20);
            expect(config.getViewDistance()).toBe(10);
            expect(config.getOnlineMode()).toBe(true);
            expect(config.getPacketCompressionLevel()).toBe(7);
            expect(config.getWorlds()).toEqual({
                world: { preset: 'minecraft:normal', provider: 'LevelDB', seed: expect.stringMatching(/^-?\d+$/) }
            });
        });

        it('answers the same as a config enabled over an empty directory', async () => {
            const fromFile = new Config();
            await fromFile.enable();

            const config = stubbed();
            expect(config.getDifficulty()).toBe(fromFile.getDifficulty());
            expect(config.getGamemode()).toBe(fromFile.getGamemode());
            expect(config.getViewDistance()).toBe(fromFile.getViewDistance());
            expect(config.getLogExcludedPackets()).toStrictEqual(fromFile.getLogExcludedPackets());
            expect(config.getCraftingRecipeLimit()).toBe(fromFile.getCraftingRecipeLimit());
        });
    });

    describe('toPacketCompressionLevel', () => {
        it('should clamp a compression level zlib would reject', () => {
            // A typo in the config file used to surface as a rejection on the chunk sending
            // path, which took the server's tick down with it.
            for (const [configured, expected] of [
                [10, 9],
                [100, 9],
                [-2, -1],
                [0, 0],
                [9, 9],
                [-1, -1]
            ]) {
                expect(toPacketCompressionLevel(configured)).toBe(expected);
            }
        });

        it('should fall back to the default for a compression level that is not a number', () => {
            for (const configured of ['fast', undefined, Number.NaN, 4.5]) {
                expect(toPacketCompressionLevel(configured)).toBe(7);
            }
        });
    });

    describe('toPacketCompressionThreshold', () => {
        it("clamps values to Bedrock's unsigned threshold range", () => {
            expect(toPacketCompressionThreshold(-1)).toBe(0);
            expect(toPacketCompressionThreshold(0)).toBe(0);
            expect(toPacketCompressionThreshold(256)).toBe(256);
            expect(toPacketCompressionThreshold(65_535)).toBe(65_535);
            expect(toPacketCompressionThreshold(65_536)).toBe(65_535);
        });

        it('uses the default when the configured threshold is not an integer', () => {
            for (const configured of ['fast', undefined, Number.NaN, 4.5]) {
                expect(toPacketCompressionThreshold(configured)).toBe(256);
            }
        });
    });
});
