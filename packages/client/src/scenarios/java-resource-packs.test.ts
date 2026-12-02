// @module-tag integration

/**
 * A Java Edition client and an installed addon's resource pack: the server converts the Bedrock
 * pack into a Java one, pushes it as the client configures, and serves it from its own Java port,
 * so the client downloads it, checks its SHA-1 and loads it before it joins.
 */
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ClientErrors } from '@jsprismarine/errors/client';
import { JavaResourcePackAction } from '@jsprismarine/protocol/java/packet/configuration';
import { PlayResourcePackPop, SystemChat } from '@jsprismarine/protocol/java/packet/play';
import { readZip, writeZip } from '@jsprismarine/packs/zip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { tga } from './scenarioSupport.test-utils';

const encoder = new TextEncoder();

/**
 * A Bedrock resource pack with one language file and a stone texture, as an addon's `.mcpack`
 * holds it. The texture retextures Java's stone, so the pack changes what a Java client shows and
 * is offered; a pack of translations alone is not.
 */
const mcpack = (uuid: string, lang: string, retextures = true): Uint8Array =>
    writeZip(
        new Map([
            [
                'manifest.json',
                encoder.encode(
                    JSON.stringify({
                        format_version: 2,
                        header: {
                            name: 'Loopback resources',
                            uuid,
                            version: [1, 0, 0],
                            min_engine_version: [1, 21, 0]
                        },
                        modules: [
                            { type: 'resources', uuid: '5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c61', version: [1, 0, 0] }
                        ]
                    })
                )
            ],
            ['texts/en_US.lang', encoder.encode(lang)],
            ...(retextures ? [['textures/blocks/stone.tga', tga()] as const] : [])
        ])
    );

/** The description of the pack that carries custom content and every addon's translations. */
const CONTENT_DESCRIPTION = "Custom items, blocks and translations from the server's addons";

/** The packs a client loaded for the addons themselves, leaving out the content pack. */
const addonPacks = (java: JavaClient) =>
    [...java.getResourcePacks().values()].filter(
        ({ bytes }) =>
            JSON.parse(new TextDecoder().decode(readZip(bytes).get('pack.mcmeta'))).pack.description !==
            CONTENT_DESCRIPTION
    );

describe("a Java Edition client and an addon's resource pack", () => {
    let loopback: LoopbackServer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-resource-packs',
            config: { 'java-enabled': true, 'java-port': 0, 'texturepack-required': true },
            files: {
                'addons/loopback-resources.mcpack': mcpack(
                    '5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c60',
                    'tile.loopback:lamp.name=Loopback Lamp'
                )
            }
        });
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it("downloads the addon's converted pack from the server's Java port as it configures, and joins with it", async () => {
        const java = await loopback.joinJava('Alex');
        const [pack, ...others] = addonPacks(java);

        expect(others).toEqual([]);
        // No custom item or block draws, so there is no content pack beside it.
        expect(java.getResourcePacks().size).toBe(1);
        expect(pack!.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/resource-packs\/[0-9a-f]{40}\.zip$/);
        expect(pack!.url).toContain(pack!.sha1);
        const files = readZip(pack!.bytes);
        // The pack shows in the pack list as the addon's pack does on Bedrock.
        expect(JSON.parse(new TextDecoder().decode(files.get('pack.mcmeta')))).toMatchObject({
            pack: { description: 'Loopback resources' }
        });
        expect(JSON.parse(new TextDecoder().decode(files.get('assets/bedrock/lang/en_us.json')))).toEqual({
            'tile.loopback:lamp.name': 'Loopback Lamp'
        });
    });

    it("takes a pack of its own for an addon installed while the player plays, keeping the other addon's", async () => {
        const java = await loopback.joinJava('Sam');
        const [before] = java.getResourcePacks().keys();
        writeFileSync(
            path.join(loopback.stateRoot, 'addons', 'loopback-more.mcpack'),
            mcpack('5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c62', 'tile.loopback:chair.name=Loopback Chair')
        );

        await loopback.command('addon sync');
        await loopback.untilJava(
            () => addonPacks(java).length === 2 && java.getResourcePacks().has(before!),
            "the client never took the new addon's pack beside the first"
        );

        const langs = addonPacks(java).map((pack) =>
            JSON.parse(new TextDecoder().decode(readZip(pack.bytes).get('assets/bedrock/lang/en_us.json')))
        );
        expect(langs).toEqual(
            expect.arrayContaining([
                { 'tile.loopback:lamp.name': 'Loopback Lamp' },
                { 'tile.loopback:chair.name': 'Loopback Chair' }
            ])
        );
    });

    it('discards a pack the server removed while the client was still downloading it', async () => {
        // The real downloads, held at a gate the test opens, so the removal lands while they run.
        let gate: PromiseWithResolvers<void> | undefined;
        const downloads: string[] = [];
        const java = await loopback.joinJava('Lee', {
            fetch: async (url, init) => {
                downloads.push(String(url));
                await gate?.promise;
                return fetch(url, init);
            }
        });
        const loaded = new Set(java.getResourcePacks().keys());
        const joined = downloads.length;
        const answers: string[] = [];
        java.on('resourcePack', (id, action) => answers.push(`${id} ${JavaResourcePackAction[action]}`));
        gate = Promise.withResolvers<void>();

        // A third addon: the server pushes a pack for it, whose download waits at the gate.
        const third = path.join(loopback.stateRoot, 'addons', 'loopback-third.mcpack');
        writeFileSync(third, mcpack('5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c63', 'tile.loopback:table.name=Loopback Table'));
        await loopback.command('addon sync');
        await loopback.untilJava(() => downloads.length > joined, 'the client never started the new download');

        // The addon goes again before the download finishes: the server removes the pack it pushed.
        let removed: string | null | undefined;
        void java.next(PlayResourcePackPop).then(({ id }) => {
            removed = id;
        });
        rmSync(third);
        await loopback.command('addon sync');
        await loopback.untilJava(() => removed !== undefined, 'the server never removed the pack still downloading');
        gate.resolve();
        await loopback.untilJava(
            () => answers.includes(`${removed} Discarded`),
            'the client never finished with the removed pack'
        );

        expect(loaded.has(removed!)).toBe(false);
        expect(new Set(java.getResourcePacks().keys())).toEqual(loaded);
    });

    it('turns away a client that declines the pack the server requires', async () => {
        // The server's disconnect, not the scenario running out of ticks, which throws another error.
        const refused = loopback.joinJava('Steve', { resourcePacks: 'decline' });
        await expect(refused).rejects.toBeInstanceOf(ClientErrors.DisconnectedByServer);
        await expect(refused).rejects.toThrow('multiplayer.requiredTexturePrompt.disconnect');
    });
});

describe('a Java Edition client and addons merged into one pack', () => {
    let loopback: LoopbackServer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-resource-pack-merge',
            config: {
                'java-enabled': true,
                'java-port': 0,
                'java-resource-pack-merge': [
                    { addons: ['loopback-furniture-*'], name: 'Loopback furniture', description: 'Chairs and lamps' }
                ]
            },
            files: {
                'addons/loopback-furniture-chairs.mcpack': mcpack(
                    '5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c70',
                    'tile.loopback:chair.name=Loopback Chair'
                ),
                'addons/loopback-furniture-lamps.mcpack': mcpack(
                    '5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c71',
                    'tile.loopback:lamp.name=Loopback Lamp'
                ),
                'addons/loopback-vases.mcpack': mcpack(
                    '5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c72',
                    'tile.loopback:vase.name=Vase'
                )
            }
        });
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('takes the addons the merge names as one pack, named as it says, and the others as their own', async () => {
        const java = await loopback.joinJava('Alex');
        const packs = addonPacks(java).map((pack) => {
            const files = readZip(pack.bytes);
            const text = (file: string): unknown => JSON.parse(new TextDecoder().decode(files.get(file)));
            return { meta: text('pack.mcmeta'), lang: text('assets/bedrock/lang/en_us.json') };
        });

        expect(packs).toHaveLength(2);
        expect(packs).toEqual(
            expect.arrayContaining([
                {
                    meta: expect.objectContaining({
                        pack: expect.objectContaining({ description: 'Loopback furniture\nChairs and lamps' })
                    }),
                    lang: { 'tile.loopback:chair.name': 'Loopback Chair', 'tile.loopback:lamp.name': 'Loopback Lamp' }
                },
                expect.objectContaining({ lang: { 'tile.loopback:vase.name': 'Vase' } })
            ])
        );
    });
});

describe('a Java Edition client and an addon that changes nothing it shows', () => {
    let loopback: LoopbackServer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-resource-packs-unused',
            config: { 'java-enabled': true, 'java-port': 0 },
            files: {
                'addons/loopback-lights.mcpack': mcpack(
                    '5d7c1e2a-4b3f-4a6e-9c8d-1e2f3a4b5c80',
                    'tile.loopback:light.name=Loopback Light',
                    false
                )
            }
        });
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('gets no pack at all, not even one for its translations', async () => {
        const java = await loopback.joinJava('Alex');
        expect(java.getResourcePacks().size).toBe(0);
    });

    it("is sent the addon's own text with a key of the addon's, which it shows for want of the key", async () => {
        const java = await loopback.joinJava('Steve');
        let content: unknown;
        void java
            .next(SystemChat, (packet) => typeof packet.content !== 'string')
            .then((packet) => {
                content = packet.content;
            });
        const sent = await loopback.command('tellraw @a {"rawtext":[{"translate":"tile.loopback:light.name"}]}');
        expect(sent.ran).toBe(true);
        await loopback.untilJava(() => content !== undefined, 'the tellraw never reached the Java client');
        expect(content).toEqual({ translate: 'tile.loopback:light.name', fallback: 'Loopback Light' });
    });
});
