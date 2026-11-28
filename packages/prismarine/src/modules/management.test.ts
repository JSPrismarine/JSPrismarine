import { readFileSync } from 'node:fs';
import path from 'node:path';

import { isValidSecret } from '@jsprismarine/management-protocol/secret';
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
});
