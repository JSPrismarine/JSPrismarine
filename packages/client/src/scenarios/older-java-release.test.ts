// @module-tag integration

/**
 * A Bedrock client of the newest release joins a server whose `content-java-version` names an
 * older pinned Java release. Mojang ships one game drop to both editions, so the server runs the
 * blocks and items of the Bedrock release that Java release pairs with, as it already runs that
 * release's vanilla behavior pack, and tells the client about nothing the older drop lacks. The
 * older release's vanilla datapack has to be generated, so the scenario is tagged `real-data`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultProtocolVersion, javaBedrockPair, pinnedJavaReleases } from '@jsprismarine/bedrock-data/sources';
import { codecForProtocol } from '@jsprismarine/prismarine/network/codec/CodecRegistry';
import { contentMissingAt } from '@jsprismarine/prismarine/content/withheldContent';
import ItemRegistryPacket from '@jsprismarine/protocol/bedrock/packet/ItemRegistryPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ItemRegistryEntry } from '@jsprismarine/protocol/bedrock/packet/ItemRegistryPacket';
import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** A pinned Java release that pairs with a Bedrock release older than the default, and its codec. */
const older = pinnedJavaReleases
    .map((release) => javaBedrockPair(release))
    .find((pair) => pair !== undefined && pair.protocol < defaultProtocolVersion);
const olderCodec = older === undefined ? undefined : codecForProtocol(older.protocol);

/** The older release's generated vanilla datapack, which a server running it loads. */
const datapack =
    older === undefined
        ? undefined
        : join(
              fileURLToPath(new URL('../../../..', import.meta.url)),
              'node_modules/.cache/jsprismarine/vanilla-datapack',
              older.java
          );

describe.skipIf(olderCodec === undefined || datapack === undefined || !existsSync(datapack))(
    'a server on an older Java release',
    { tags: ['real-data'] },
    () => {
        let loopback: LoopbackServer;
        const items: ItemRegistryEntry[] = [];

        beforeAll(async () => {
            loopback = await startLoopbackServer({
                name: 'older-java-release',
                config: { 'content-java-version': older!.java }
            });
            const { player, joined } = loopback.connect('Alex');
            // The registry arrives during the login, so the listener goes on before the join settles.
            player.client.on('packet', ({ packet }: DecodedPacket) => {
                if (packet instanceof ItemRegistryPacket) items.push(...(packet.getPacketData()?.items ?? []));
            });
            let settled = false;
            const done = (): void => {
                settled = true;
            };
            void joined.then(done, done);
            await loopback.until(() => settled, 'Alex never joined', 400);
            await joined;
        }, 120_000);

        afterAll(async () => {
            await loopback?.close();
        });

        it('holds the content of the Bedrock release its Java release pairs with', () => {
            const missing = contentMissingAt(olderCodec!);
            const content = loopback.server.getContent();

            expect(missing.items.size).toBeGreaterThan(0);
            for (const name of missing.blocks) expect(content.blocks.types.has(name), name).toBe(false);
            for (const name of missing.items) expect(content.items.types.has(name), name).toBe(false);
            for (const name of missing.entities) expect(content.entities.registry.has(name), name).toBe(false);
        });

        it('sends a client of the newest release no item the older release lacks', () => {
            const missing = contentMissingAt(olderCodec!);
            const sent = new Set(items.map(({ name }) => name));

            expect(sent.size).toBeGreaterThan(0);
            for (const name of missing.items) expect(sent.has(name), name).toBe(false);
        });
    }
);
