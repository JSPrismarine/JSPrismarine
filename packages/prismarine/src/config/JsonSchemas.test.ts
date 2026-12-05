import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { beforeAll, describe, expect, it } from 'vitest';

import pkg from '../../package.json' with { type: 'json' };

const schemaFiles = [
    'config.schema.json',
    'permissions.schema.json',
    'ops.schema.json',
    'banned-players.schema.json',
    'usercache.schema.json',
    'player-data.schema.json'
];

const readSchema = (file: string) =>
    JSON.parse(readFileSync(new URL(`../../schemas/${file}`, import.meta.url), 'utf8'));

describe('JSON schemas', () => {
    const ajv = new Ajv({ strict: false });

    // Generating the schemas walks the type graph behind `JsonConfigTypes`, which reaches
    // most of this package: about half a minute here, against vitest's ten second default.
    // The budget is generous rather than measured, because what it guards against is a
    // generator that hangs, not one that is slower on a busier machine than on this one.
    beforeAll(() => {
        execFileSync(process.execPath, [fileURLToPath(new URL('../../utils/generate-schemas.mjs', import.meta.url))]);
    }, 180_000);

    it.each(schemaFiles)('compiles the Draft 7 schema %s', (file) => {
        const schema = readSchema(file);
        expect(schema.$schema).toBe('http://json-schema.org/draft-07/schema#');
        expect(schema.allowComments).toBe(true);
        expect(schema.allowTrailingCommas).toBe(true);
        expect(ajv.compile(schema)).toBeTypeOf('function');
    });

    it.each([
        {
            file: 'config.schema.json',
            valid: {
                'log-level': 'info',
                'server-port': 19132,
                'server-ip': '0.0.0.0',
                'level-name': 'world',
                worlds: {
                    world: {
                        seed: '0',
                        provider: 'LevelDB',
                        preset: 'minecraft:flat',
                        dimensions: {
                            'minecraft:overworld': {
                                type: 'minecraft:overworld',
                                generator: {
                                    type: 'minecraft:flat',
                                    settings: {
                                        biome: 'minecraft:plains',
                                        layers: [{ block: 'minecraft:stone', height: 1 }]
                                    }
                                }
                            },
                            'minecraft:the_end': { load: 'lazy' }
                        }
                    }
                },
                'max-players': 20,
                gamemode: 'survival',
                difficulty: 'normal',
                motd: 'A server',
                'view-distance': 10,
                'preload-radius': 10,
                'chunk-workers': 4,
                'chunk-send-budget-ms': 5,
                'proximity-broadcast': true,
                'server-authoritative-block-breaking': true,
                'entity-tracking-hysteresis': 2,
                'entity-tracking-interval': 4,
                'keep-alive-interval': 15,
                'keep-alive-timeout': 15,
                'bedrock-keep-alive-timeout': 60,
                'online-mode': false,
                'use-raknet-worker': true,
                'packet-compression-level': 7,
                'packet-compression-algorithm': 'zlib',
                'packet-compression-threshold': 256,
                'enable-query': true,
                'enable-process-title': true,
                'enable-ticking': true,
                'log-excluded-packets': ['SetTimePacket'],
                'crafting-recipe-limit': -1,
                stats: { bstats: { enabled: false, 'log-errors': true } }
            },
            invalid: { port: '19132' }
        },
        {
            file: 'permissions.schema.json',
            valid: {
                $schema: `https://unpkg.com/@jsprismarine/prismarine@${pkg.version}/schemas/permissions.schema.json`,
                schemaVersion: 3,
                groups: {
                    default: { weight: 0, parents: [], nodes: [{ node: 'minecraft.command.help' }], meta: {} },
                    vip: {
                        weight: 10,
                        parents: ['default'],
                        nodes: [{ node: 'minecraft.command.*', expires: '2030-01-01T00:00:00.000Z' }],
                        meta: { prefix: '[VIP] ' }
                    }
                },
                users: {
                    xbox: { '2535400000000001': { name: 'alice', groups: [{ group: 'vip' }], nodes: [], meta: {} } },
                    offline: {}
                },
                pending: [
                    {
                        name: 'bob',
                        legacyUuid: 'fbf8646c-652c-38c4-96ff-a29d86cb5943',
                        groups: [],
                        nodes: [{ node: '*' }],
                        meta: {}
                    }
                ]
            },
            invalid: {
                schemaVersion: 3,
                groups: { vip: { weight: 'heavy', parents: [], nodes: [], meta: {} } },
                users: {}
            }
        },
        {
            file: 'ops.schema.json',
            valid: [
                { name: 'alice', kind: 'xbox', id: '2535400000000001', level: 4 },
                // Written before subjects existed; a login with the UUID claims it.
                { name: 'bob', uuid: 'fbf8646c-652c-38c4-96ff-a29d86cb5943', level: 4 }
            ],
            invalid: [{ name: 'carol', kind: 'bedrock', id: '1' }]
        },
        {
            file: 'banned-players.schema.json',
            valid: [
                { name: 'alice', kind: 'offline', id: 'alice', reason: 'griefing' },
                { name: 'bob', reason: 'griefing' }
            ],
            invalid: [{ reason: 'griefing' }]
        },
        {
            file: 'usercache.schema.json',
            valid: [
                {
                    name: 'alice',
                    kind: 'xbox',
                    id: '2535400000000001',
                    uuid: 'fbf8646c-652c-38c4-96ff-a29d86cb5943',
                    expiresOn: '2027-01-02 12:00:00 +0000'
                }
            ],
            invalid: [{ name: 'bob', kind: 'offline', id: 'bob' }]
        },
        {
            file: 'player-data.schema.json',
            valid: {
                username: 'alice',
                gamemode: 'Survival',
                position: { x: 0, y: 64, z: 0, pitch: 0, yaw: 0, headYaw: 0 }
            },
            invalid: { position: { x: 0 } }
        }
    ])('validates examples against $file', ({ file, valid, invalid }) => {
        const validate = ajv.compile(readSchema(file));

        expect(validate(valid)).toBe(true);
        expect(validate(invalid)).toBe(false);
    });

    describe('config.schema.json stats', () => {
        const validate = (config: unknown) => ajv.compile(readSchema('config.schema.json'))(config);

        it('limits stats.bstats to its four switches', () => {
            expect(validate({ stats: { bstats: { 'log-sent-data': true } } })).toBe(true);
            expect(validate({ stats: { bstats: { enabled: 'no' } } })).toBe(false);
            expect(validate({ stats: { bstats: { 'submit-every': 1 } } })).toBe(false);
        });
    });

    describe('config.schema.json worlds', () => {
        const validate = (world: unknown) => ajv.compile(readSchema('config.schema.json'))({ worlds: { world } });

        // The server still translates the old `generator` and `layers` keys on its first start
        // and writes the entry back without them; the schema describes the written shape only.
        it('describes a world by preset and dimensions, without the old generator and layers keys', () => {
            const { properties } = readSchema('config.schema.json').definitions.WorldData;

            expect(Object.keys(properties).sort()).toEqual([
                'dimensions',
                'experiments',
                'preset',
                'provider',
                'script-random-seed',
                'seed'
            ]);
            expect(properties.preset.default).toBe('minecraft:normal');
            expect(validate({ seed: 1, preset: 'minecraft:flat' })).toBe(true);
            expect(validate({ seed: 1, generator: 'Flat', layers: [{ block: 'stone', size: 1 }] })).toBe(false);
        });

        // `gametest` is Bedrock's id for the Beta APIs experiment, the one the server implements.
        it('takes only the experiments the server implements', () => {
            expect(validate({ seed: 1, experiments: ['gametest'] })).toBe(true);
            expect(validate({ seed: 1, experiments: ['data_driven_items'] })).toBe(false);
        });

        it('limits load to eager or lazy and requires a generator to name its type', () => {
            expect(validate({ seed: 1, dimensions: { 'minecraft:the_nether': { load: 'eager' } } })).toBe(true);
            expect(validate({ seed: 1, dimensions: { 'minecraft:the_nether': { load: 'now' } } })).toBe(false);
            expect(
                validate({
                    seed: 1,
                    dimensions: { 'minecraft:overworld': { generator: { settings: 'minecraft:overworld' } } }
                })
            ).toBe(false);
        });
    });
});
