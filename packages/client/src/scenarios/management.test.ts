// @module-tag integration

/**
 * What a management client does with JSPrismarine's own `jsprismarine:` methods on a real server:
 * the levels it creates, detaches and deletes, the addons it installs from a folder and removes,
 * the pack reload, the log lines it reads and the script errors it hears of, over a WebSocket to
 * the server's management listener. The server is stepped by hand, with a flat entry level and one
 * script pack that throws when told to.
 *
 * A machine without the script host library runs no scripts, so the script error test skips there
 * unless `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure instead, as CI does on Linux x64.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { ManagementClient } from '@jsprismarine/prismarine/management/managementServer.test-utils';
import { connectManagementClient } from '@jsprismarine/prismarine/management/managementServer.test-utils';
import { managementToken } from '@jsprismarine/prismarine/modules/tokens';
import type { TestContext } from 'vitest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The `/scriptevent` id that makes the pack throw. */
const FAIL_EVENT = 'e2e:fail';
/** What the pack throws. */
const FAILURE = 'management e2e failure';

const MANIFEST = {
    format_version: 2,
    header: {
        name: 'Loopback management',
        description: 'A script that throws on a script event',
        uuid: '3c6f0d2e-8a41-4f7b-b1c9-2e5d7a0f4c60',
        version: [1, 0, 0],
        min_engine_version: [1, 21, 0]
    },
    modules: [
        {
            type: 'script',
            language: 'javascript',
            uuid: '3c6f0d2e-8a41-4f7b-b1c9-2e5d7a0f4c61',
            version: [1, 0, 0],
            entry: 'scripts/main.js'
        }
    ],
    dependencies: [{ module_name: '@minecraft/server', version: '2.0.0' }]
};

const SCRIPT = `import { system } from '@minecraft/server';

system.afterEvents.scriptEventReceive.subscribe((event) => {
    if (event.id === '${FAIL_EVENT}') throw new Error('${FAILURE}');
});
`;

/** A behavior pack with no scripts, which installs as an addon from its folder. */
const ADDON_MANIFEST = {
    format_version: 2,
    header: { name: 'Shop', uuid: '7d2a9e14-5b3c-4f60-8e1d-0a6b4c2f9e30', version: [1, 2, 0] },
    modules: [{ type: 'data', uuid: '7d2a9e14-5b3c-4f60-8e1d-0a6b4c2f9e31', version: [1, 2, 0] }]
};

let jsp: LoopbackServer;
let client: ManagementClient;

beforeAll(async () => {
    jsp = await startLoopbackServer({
        name: 'management-scenarios',
        files: {
            'pack/manifest.json': JSON.stringify(MANIFEST),
            'pack/scripts/main.js': SCRIPT
        },
        config: (stateRoot) => ({
            'content-world-packs': [path.join(stateRoot, 'pack')],
            'management-server-enabled': true,
            'management-server-host': '127.0.0.1',
            'management-server-port': 0,
            'management-server-tls-enabled': false
        })
    });
    // The listener counts the server as started from its first tick.
    await jsp.tick();
    const port = jsp.server.getKernel().get(managementToken).port();
    if (port === undefined) throw new Error('the management server is not listening');
    client = await connectManagementClient(port, jsp.server.getConfig().getManagementServer().secret);
}, 900_000);

afterAll(async () => {
    client?.terminate();
    await jsp?.close();
}, 60_000);

/** How many ticks a wait below allows, each after a short pause. */
const MAX_WAIT_TICKS = 2000;

/**
 * Ticks until `condition` holds. A level's save and close go to the disk, which finishes on its
 * own time rather than in ticks, so each check waits a timer's turn first. The count bounds the
 * wait; no test reads how long it took.
 */
const waitFor = async (condition: () => boolean, what: string): Promise<void> => {
    for (let ticks = 0; !condition(); ticks++) {
        if (ticks >= MAX_WAIT_TICKS) throw new Error(`${what}: still false after ${MAX_WAIT_TICKS} ticks`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        if (condition()) return;
        await jsp.tick();
    }
};

/** Calls a method, ticking the server until it answers, since some answers wait on the world. */
const answer = async (method: string, params?: unknown): Promise<Record<string, unknown>> => {
    let response: Record<string, unknown> | undefined;
    void client.call(method, params).then((answered) => {
        response = answered;
    });
    await waitFor(() => response !== undefined, `${method} never answered`);
    return response ?? {};
};

/** Ticks until the client has heard a notification of `method` whose params match. */
const heard = async (method: string, matches: (param: unknown) => boolean): Promise<void> => {
    await waitFor(
        () => client.notifications.some((note) => note.method === method && matches(note.params?.[0])),
        `the client never heard ${method}`
    );
};

const named = (name: string) => (param: unknown) =>
    typeof param === 'object' && param !== null && 'name' in param && param.name === name;

describe('jsprismarine methods', () => {
    it('creates, detaches and deletes a level, and tells the client', async () => {
        const created = await answer('jsprismarine:levels/create', [
            { name: 'arena', preset: 'minecraft:flat', seed: '7' }
        ]);
        expect(created).toMatchObject({ result: { name: 'arena', attached: true, entry: false, players: [] } });
        await heard('jsprismarine:notification/levels/attached', named('arena'));

        expect(await answer('jsprismarine:levels')).toMatchObject({
            result: [
                { name: 'world', attached: true, entry: true },
                { name: 'arena', attached: true, entry: false }
            ]
        });

        expect(await answer('jsprismarine:levels/detach', ['arena'])).toMatchObject({
            result: { name: 'arena', attached: false }
        });
        await heard('jsprismarine:notification/levels/detached', named('arena'));

        expect(await answer('jsprismarine:levels/delete', ['arena'])).toMatchObject({
            result: { name: 'arena', attached: false }
        });
        expect(await answer('jsprismarine:levels')).toMatchObject({ result: [{ name: 'world' }] });
    });

    it('refuses to delete the entry level with the code of the error', async () => {
        const { error } = await answer('jsprismarine:levels/delete', ['world']);
        expect(error).toMatchObject({ code: -32000 });
        expect(String((error as { data?: unknown }).data)).toMatch(/^PRISMARINE_ENTRY_LEVEL_CANNOT_DELETE: /);
    });

    it('installs an addon from a folder, reloads the packs and removes the addon', async () => {
        const folder = path.join(jsp.stateRoot, 'addon-src', 'shop');
        mkdirSync(folder, { recursive: true });
        writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(ADDON_MANIFEST));

        expect(await answer('jsprismarine:addons/install', [{ spec: folder }])).toMatchObject({
            result: [{ key: 'shop', version: '1.2.0', installed: true, packs: [{ kind: 'behavior', name: 'Shop' }] }]
        });
        expect(await answer('jsprismarine:packs/reload')).toMatchObject({ result: { failedAddons: [] } });
        expect(await answer('jsprismarine:addons/remove', ['shop'])).toMatchObject({ result: [] });
    });

    it('tells the client when a script throws, and keeps the line for jsprismarine:logs', async (context: TestContext) => {
        const scripted = jsp.server.getScripts() !== undefined;
        if (!scripted && process.env.JSP_SCRIPT_HOST_REQUIRE !== '1') context.skip();
        expect(scripted).toBe(true);

        await jsp.command(`scriptevent ${FAIL_EVENT}`);
        const mentionsFailure = (param: unknown) =>
            typeof param === 'object' &&
            param !== null &&
            'message' in param &&
            String(param.message).includes(FAILURE);
        await heard('jsprismarine:notification/scripts/error', mentionsFailure);

        const { result } = await answer('jsprismarine:logs', [50]);
        expect(Array.isArray(result) && result.some(mentionsFailure)).toBe(true);
    });
});
