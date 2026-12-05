// @module-tag integration

/**
 * What a player sees of `playerStore` in `@jsprismarine/server` across levels: the scenario
 * `player-store-levels`, which has no cinnabar counterpart. A pack every level loads writes an
 * entry while the player is in one level and reads it back after the player moves to another,
 * where a dynamic property would read the other level's copy.
 *
 * A machine without the script host library runs no scripts, so the scenario skips there unless
 * `JSP_SCRIPT_HOST_REQUIRE=1` asks for a failure instead, as CI does on Linux x64.
 */
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { TestContext } from 'vitest';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The entry level, which the loopback server's `worlds` key names. */
const ENTRY = 'world';
/** The level the player moves to. */
const OTHER = 'e2e_store';
/** The `/scriptevent` id that stores the event's message, parsed as JSON, for the players in the level. */
const SET_EVENT = 'e2e:store-set';
/** The `/scriptevent` id that tells the players in the level what the store holds for them. */
const GET_EVENT = 'e2e:store-get';
/** What the script tells a player for {@link GET_EVENT}, followed by the level's name and the entry as JSON. */
const GET_MESSAGE = 'client-e2e store: ';

const MANIFEST = {
    format_version: 2,
    header: {
        name: 'Loopback player store',
        description: 'Writes and reads playerStore entries on script events',
        uuid: '0b7e4f6a-1c2d-4e3f-9a8b-7c6d5e4f3a20',
        version: [1, 0, 0],
        min_engine_version: [1, 21, 0]
    },
    modules: [
        {
            type: 'script',
            language: 'javascript',
            uuid: '0b7e4f6a-1c2d-4e3f-9a8b-7c6d5e4f3a21',
            version: [1, 0, 0],
            entry: 'scripts/main.js'
        }
    ],
    dependencies: [{ module_name: '@minecraft/server', version: '2.0.0' }]
};

const SCRIPT = [
    "import { system, world } from '@minecraft/server';",
    '',
    'let jsp;',
    "import('@jsprismarine/server').then((module) => { jsp = module; });",
    'system.afterEvents.scriptEventReceive.subscribe((event) => {',
    '    for (const player of world.getAllPlayers()) {',
    `        if (event.id === '${SET_EVENT}') jsp.playerStore.set(player, 'note', JSON.parse(event.message));`,
    `        if (event.id === '${GET_EVENT}') {`,
    `            const note = jsp.playerStore.get(player, 'note');`,
    `            player.sendMessage('${GET_MESSAGE}' + jsp.levels.current.name + ' ' + JSON.stringify(note ?? null));`,
    '        }',
    '    }',
    '});',
    ''
].join('\n');

let jsp: LoopbackServer;

// Booting the server builds its content, the slow part, so it happens once for the file.
beforeAll(async () => {
    jsp = await startLoopbackServer({
        name: 'player-store-scenarios',
        files: { 'pack/manifest.json': JSON.stringify(MANIFEST), 'pack/scripts/main.js': SCRIPT },
        config: (stateRoot) => ({
            'content-world-packs': [path.join(stateRoot, 'pack')],
            worlds: {
                [ENTRY]: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' },
                [OTHER]: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '2' }
            }
        })
    });
}, 1_200_000);

afterAll(async () => {
    await jsp?.close();
}, 60_000);

/** Skips on a machine whose server runs no scripts, unless CI asks for a failure. */
const requireScripts = (context: TestContext): void => {
    const scripted = jsp.server.getScripts() !== undefined;
    if (!scripted && process.env.JSP_SCRIPT_HOST_REQUIRE !== '1') context.skip();
    expect(scripted, 'the server runs no scripts').toBe(true);
};

/** The name of the level the server holds the player in. */
const levelOf = (player: LoopbackPlayer): string | undefined => player.session()?.getWorld().getLevel().name;

/** The store lines the player was shown, without the prefix. */
const storeLines = (player: LoopbackPlayer): string[] =>
    player.world
        .chat()
        .map((text) => text.message)
        .filter((message) => message.startsWith(GET_MESSAGE))
        .map((message) => message.slice(GET_MESSAGE.length));

/** Fires a script event in the level the player is in, and ticks until the server ran it. */
const scriptEventAt = async (player: LoopbackPlayer, id: string, message = ''): Promise<void> => {
    expect((await jsp.command(`execute as ${player.name} at @s run scriptevent ${id} ${message}`.trim())).ran).toBe(
        true
    );
    await jsp.tick(2);
};

describe('player-store-levels', () => {
    it('reads an entry written in one level after the player moves to another', async (context) => {
        requireScripts(context);
        const player = await jsp.join('Keeper');
        let changes = 0;
        player.client.on('dimensionChange', () => void changes++);
        await jsp.until(() => levelOf(player) === ENTRY, 'the player never arrived in the entry level');

        await scriptEventAt(player, SET_EVENT, '{"gold":7}');
        await scriptEventAt(player, GET_EVENT);
        await jsp.until(() => storeLines(player).length === 1, 'the script never answered in the entry level');

        await jsp.command(`world tp ${OTHER} ${player.name}`);
        await jsp.until(
            () => levelOf(player) === OTHER && changes > 0 && player.client.getDimensionChange().getPending() === null,
            `the player never arrived in ${OTHER}`,
            400
        );
        await scriptEventAt(player, GET_EVENT);
        await jsp.until(() => storeLines(player).length === 2, `the script never answered in ${OTHER}`);

        expect(storeLines(player)).toEqual([`${ENTRY} {"gold":7}`, `${OTHER} {"gold":7}`]);
        player.leave();
        await jsp.tick();
    });
});
