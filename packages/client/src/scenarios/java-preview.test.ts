// @module-tag integration

/**
 * A Java Edition client on the pinned preview joins a server whose `content-java-version` names the
 * preview: the server advertises the preview, logs the client in the preview's way and configures
 * it with the preview's registries, and a client of the release is told it is outdated. The
 * preview's vanilla datapack has to be generated, so the scenario is tagged `real-data`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

const preview = JAVA_PREVIEW_RELEASE === NEWEST_JAVA_RELEASE ? undefined : JAVA_PREVIEW_RELEASE;

/** The preview's generated vanilla datapack, which a server running the preview loads. */
const previewDatapack =
    preview === undefined
        ? undefined
        : join(
              fileURLToPath(new URL('../../../..', import.meta.url)),
              'node_modules/.cache/jsprismarine/vanilla-datapack',
              preview.minecraftVersion
          );

describe.skipIf(preview === undefined || previewDatapack === undefined || !existsSync(previewDatapack))(
    'a Java Edition client on the preview',
    { tags: ['real-data'] },
    () => {
        let loopback: LoopbackServer;
        let java: JavaClient;

        beforeAll(async () => {
            loopback = await startLoopbackServer({
                name: 'java-preview',
                config: {
                    'java-enabled': true,
                    'java-port': 0,
                    'content-java-version': preview!.minecraftVersion
                }
            });
            java = await loopback.joinJava('Alex', { protocol: preview! });
        }, 120_000);

        afterAll(async () => {
            await loopback?.close();
        });

        it('joins in play, placed in the world, with the chunks around it', () => {
            const pose = java.getPose();

            expect(java.getPhase()).toBe('play');
            expect(pose).toBeDefined();
            expect(java.getLogin()?.dimension).toBe('minecraft:overworld');
            expect(java.hasChunk(Math.floor(pose!.x / 16), Math.floor(pose!.z / 16))).toBe(true);
        });

        it('is shown the preview in the server list', async () => {
            expect(await loopback.javaStatus()).toMatchObject({
                version: { name: preview!.minecraftVersion, protocol: preview!.protocolVersion }
            });
        });

        it('tells a client of the release that it is outdated', async () => {
            await expect(loopback.joinJava('Steve')).rejects.toThrow('outdated_client');
        });
    }
);
