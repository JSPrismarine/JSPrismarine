import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { isValidSecret } from '@jsprismarine/management-protocol/secret';
import { stub } from '../testing/stub.test.helper';
import ScriptErrorEvent from '../events/other/ScriptErrorEvent';
import LevelAttachedEvent from '../events/level/LevelAttachedEvent';
import type { Level } from '../world/Level';
import { afterEach, describe, expect, it } from 'vitest';

import type { ManagementFixture } from '../management/managementServer.test-utils';
import { leave, startManagementFixture } from '../management/managementServer.test-utils';

let fixture: ManagementFixture | undefined;

afterEach(async () => {
    await fixture?.close();
    fixture = undefined;
});

const JEB = { id: '853c80ef-3c37-49fd-aa49-938b674adae6', name: 'jeb_' };

/** Waits for the frames already sent to arrive, by a round trip behind them. */
const flush = async (client: Awaited<ReturnType<ManagementFixture['connect']>>) => {
    await client.call('minecraft:players');
};

describe('management module', () => {
    it('generates a secret on a start that finds none, and writes it to config.json', async () => {
        fixture = await startManagementFixture();
        expect(isValidSecret(fixture.secret())).toBe(true);
        await expect
            .poll(() => readFileSync(path.join(fixture!.directory, 'config.json'), 'utf8'))
            .toContain(fixture.secret());
    });

    it('refuses to start with a secret that is not 40 letters and digits', async () => {
        await expect(startManagementFixture({ 'management-server-secret': 'short' })).rejects.toThrow(
            /must be 40 alphanumeric characters/
        );
    });

    it('refuses to start with TLS on and no keystore', async () => {
        await expect(startManagementFixture({ 'management-server-tls-enabled': true })).rejects.toThrow(/keystore/);
    });

    it('lists the online players and tells clients who joins and leaves', async () => {
        fixture = await startManagementFixture();
        const client = await fixture.connect();
        const jeb = fixture.join(JEB.name, JEB.id);
        expect(await client.call('minecraft:players')).toMatchObject({ result: [JEB] });
        await leave(jeb);
        await flush(client);
        expect(client.notifications).toEqual([
            { method: 'minecraft:notification/players/joined', params: [JEB] },
            { method: 'minecraft:notification/players/left', params: [JEB] }
        ]);
    });

    it('adds a name to the allow list, writes the file and tells clients', async () => {
        fixture = await startManagementFixture();
        const client = await fixture.connect();
        expect(await client.call('minecraft:allowlist/add', [[{ name: 'Notch' }]])).toMatchObject({
            result: [{ name: 'Notch' }]
        });
        expect(JSON.parse(readFileSync(path.join(fixture.directory, 'allowlist.json'), 'utf8'))).toEqual([
            { ignoresPlayerLimit: false, name: 'Notch' }
        ]);
        expect(client.notifications).toEqual([
            { method: 'minecraft:notification/allowlist/added', params: [{ name: 'Notch' }] }
        ]);
        expect(await client.call('minecraft:allowlist/clear')).toMatchObject({ result: [] });
    });

    it('bans and kicks an online player, and lifts the ban', async () => {
        fixture = await startManagementFixture();
        const client = await fixture.connect();
        const jeb = fixture.join(JEB.name, JEB.id);
        expect(
            await client.call('minecraft:bans/add', [[{ player: { id: JEB.id }, reason: 'griefing' }]])
        ).toMatchObject({ result: [{ player: { name: JEB.name }, reason: 'griefing' }] });
        expect(jeb.kickedWith()).toBe('griefing');
        expect(await client.call('minecraft:bans/remove', [[{ name: JEB.name }]])).toMatchObject({ result: [] });
    });

    it('makes an online player an operator', async () => {
        fixture = await startManagementFixture();
        const client = await fixture.connect();
        fixture.join(JEB.name, JEB.id);
        expect(await client.call('minecraft:operators/add', [[{ player: { name: JEB.name } }]])).toMatchObject({
            result: [{ player: JEB, permissionLevel: 4, bypassesPlayerLimit: false }]
        });
    });

    it('sends a system message to every player', async () => {
        fixture = await startManagementFixture();
        const client = await fixture.connect();
        const jeb = fixture.join(JEB.name, JEB.id);
        expect(
            await client.call('minecraft:server/system_message', [
                { message: { literal: 'Restart soon' }, overlay: false }
            ])
        ).toMatchObject({ result: true });
        expect(jeb.messages).toMatchObject([{ message: 'Restart soon' }]);
    });

    it('answers only rpc.discover until the first tick, then tells clients it started', async () => {
        fixture = await startManagementFixture({}, { started: false });
        const client = await fixture.connect();
        expect(await client.call('minecraft:server/status')).toMatchObject({ error: { code: -32600 } });
        expect(await client.call('rpc.discover')).toMatchObject({ result: { openrpc: '1.3.2' } });
        fixture.tick();
        expect(await client.call('minecraft:server/status')).toMatchObject({ result: { started: true } });
        expect(client.notifications).toEqual([{ method: 'minecraft:notification/server/started' }]);
    });

    it('updates a game rule by its Java name and refuses one of the wrong type', async () => {
        fixture = await startManagementFixture();
        const client = await fixture.connect();
        expect(
            await client.call('minecraft:gamerules/update', [{ key: 'minecraft:advance_time', value: false }])
        ).toMatchObject({ result: { key: 'minecraft:advance_time', type: 'boolean', value: false } });
        expect(client.notifications).toEqual([
            {
                method: 'minecraft:notification/gamerules/updated',
                params: [{ key: 'minecraft:advance_time', type: 'boolean', value: false }]
            }
        ]);
        expect(
            await client.call('minecraft:gamerules/update', [{ key: 'minecraft:advance_time', value: 3 }])
        ).toMatchObject({ error: { code: -32602 } });
    });

    describe('jsprismarine methods', () => {
        /** Writes a behavior pack folder the addon manager installs from a path. */
        const writePack = (directory: string, key: string) => {
            const folder = path.join(directory, 'packs', key);
            mkdirSync(folder, { recursive: true });
            writeFileSync(
                path.join(folder, 'manifest.json'),
                JSON.stringify({
                    format_version: 2,
                    header: { name: 'Shop', uuid: '1f9e4b0c-7a52-4d2b-8f3e-6c1d2a9b0e11', version: [1, 2, 0] },
                    modules: [{ type: 'data', uuid: '1f9e4b0c-7a52-4d2b-8f3e-6c1d2a9b0e12', version: [1, 2, 0] }]
                })
            );
        };

        it('lists the levels with their players', async () => {
            fixture = await startManagementFixture();
            const client = await fixture.connect();
            fixture.join(JEB.name, JEB.id);
            expect(await client.call('jsprismarine:levels')).toMatchObject({
                result: [{ id: fixture.level.id, name: 'world', attached: true, entry: true, players: [JEB] }]
            });
        });

        it('tells clients when a level attaches and when a script logs an error', async () => {
            fixture = await startManagementFixture();
            const client = await fixture.connect();
            const arena = stub<Level>({ id: '0b0e8f3a-1c35-4a3c-9a8e-5a7cfb0a8a10', name: 'arena' });
            fixture.events.post('levelAttached', new LevelAttachedEvent(arena));
            fixture.events.post('scriptError', new ScriptErrorEvent(arena, '[Scripting] TypeError: boom'));
            await flush(client);
            expect(client.notifications).toEqual([
                {
                    method: 'jsprismarine:notification/levels/attached',
                    params: [{ id: arena.id, name: 'arena', attached: true, entry: false, players: [] }]
                },
                {
                    method: 'jsprismarine:notification/scripts/error',
                    params: [{ level: 'arena', message: '[Scripting] TypeError: boom' }]
                }
            ]);
        });

        it('gives the newest log lines, and refuses a count past what it keeps', async () => {
            fixture = await startManagementFixture();
            const client = await fixture.connect();
            fixture.server.getLogger().error('First failure');
            fixture.server.getLogger().error('Second failure');
            const { result } = await client.call('jsprismarine:logs', [1]);
            expect(result).toEqual([
                { level: 'error', message: 'Second failure', namespace: expect.any(String), time: expect.any(String) }
            ]);
            expect(await client.call('jsprismarine:logs', [0])).toMatchObject({ error: { code: -32602 } });
        });

        it('installs an addon from a folder, lists it and removes it', async () => {
            fixture = await startManagementFixture();
            const client = await fixture.connect();
            writePack(fixture.directory, 'shop');
            expect(await client.call('jsprismarine:addons/install', [{ spec: './packs/shop' }])).toMatchObject({
                result: [
                    {
                        key: 'shop',
                        version: '1.2.0',
                        from: path.join('packs', 'shop'),
                        installed: true,
                        packs: [{ kind: 'behavior', name: 'Shop', version: '1.2.0' }]
                    }
                ]
            });
            expect(await client.call('jsprismarine:addons')).toMatchObject({ result: [{ key: 'shop' }] });
            expect(await client.call('jsprismarine:addons/remove', ['shop'])).toMatchObject({ result: [] });
        });

        it('answers an operation the server refuses with a server error that names its code', async () => {
            fixture = await startManagementFixture();
            const client = await fixture.connect();
            const { error } = await client.call('jsprismarine:addons/remove', ['shop']);
            expect(error).toMatchObject({ code: -32000, message: 'Server error' });
            expect(String((error as { data: unknown }).data)).toMatch(/^PRISMARINE_ADDON_NOT_INSTALLED: /);
            expect(await client.call('jsprismarine:addons/install', [{}])).toMatchObject({
                error: { code: -32602, data: 'addon.spec is required' }
            });
        });

        it('reloads the functions, the scripts and the permissions, as /reload does', async () => {
            fixture = await startManagementFixture();
            const client = await fixture.connect();
            expect(await client.call('jsprismarine:packs/reload')).toMatchObject({ result: { failedAddons: [] } });
            expect([...fixture.reloads()].sort()).toEqual(['functions', 'permissions', 'scripts']);
        });
    });
});
