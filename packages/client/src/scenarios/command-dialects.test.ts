// @module-tag integration

/**
 * Each client's commands in its own edition's syntax: a Java player's selector is read with Java's
 * grammar and a Bedrock player's with Bedrock's, on one server and against one entity. It summons a
 * pig, which needs the Bedrock pack's entity types, so it is tagged `real-data`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

let loopback: LoopbackServer;
let java: JavaClient;
let bedrock: LoopbackPlayer;

beforeAll(async () => {
    loopback = await startLoopbackServer({
        name: 'command-dialects',
        config: {
            'java-enabled': true,
            'java-port': 0,
            worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
        }
    });
    // Only the summoned pig, so each selector has one entity to find.
    await loopback.command('gamerule doMobSpawning false');
    java = await loopback.joinJava('Alex');
    bedrock = await loopback.join('Steve');
    for (const name of ['Alex', 'Steve']) expect((await loopback.command(`op ${name}`)).ran).toBe(true);
}, 300_000);

afterAll(async () => {
    await loopback?.close();
}, 60_000);

/**
 * What the console answers for the pigs that carry the tag: a count of their tags when one does,
 * and an error, in red, when none does.
 */
const taggedPigs = async (tag: string): Promise<string> =>
    (await loopback.command(`tag @e[type=minecraft:pig,tag=${tag}] list`)).messages.join('\n');

/** Waits, a tick at a time, until a pig carries the tag. */
const untilTagged = async (tag: string, what: string): Promise<void> => {
    let answer = '';
    for (let ticks = 0; ticks < 200; ticks++) {
        answer = await taggedPigs(tag);
        if (answer.length > 0 && !answer.startsWith('§c')) return;
        await loopback.tick();
    }
    throw new Error(`${what}: ${answer}`);
};

describe('command-dialects', { tags: ['real-data'] }, () => {
    it("reads each player's selector in its own client's grammar", async () => {
        // Beside Alex, in a chunk the server has loaded for a player.
        const pose = java.getPose()!;
        const summoned = await loopback.command(
            `summon minecraft:pig ${Math.floor(pose.x) + 2} ${Math.floor(pose.y)} ${Math.floor(pose.z)}`
        );
        expect(summoned.ran, summoned.messages.join('\n')).toBe(true);

        const said: string[] = [];
        java.on('chat', (content) => said.push(JSON.stringify(content)));
        java.chat('/tag @e[type=minecraft:pig,limit=1] add seen_by_java');
        // The command's answer comes back over Alex's socket, which only `untilJava` reads.
        await loopback.untilJava(() => said.length > 0, 'Alex was never answered');
        await untilTagged('seen_by_java', `Alex's tag never landed: ${said.join(' / ')}`);

        await bedrock.runCommand('tag @e[type=pig,c=1] add seen_by_bedrock');
        await untilTagged('seen_by_bedrock', "Steve's tag never landed");
    });
});
