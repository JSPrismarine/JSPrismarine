// @module-tag integration

/**
 * A Java Edition client and an addon's custom block: the server sends each of the block's states
 * as a note block state it borrows, and the converted resource pack draws that state as the
 * block, with the block's own textures.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { BlockUpdate } from '@jsprismarine/protocol/java/packet/play';
import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';
import { readZip } from '@jsprismarine/packs/zip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { json, mcpack, tga } from './scenarioSupport.test-utils';

describe("a Java Edition client and an addon's custom block", () => {
    let loopback: LoopbackServer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-custom-blocks',
            config: { 'java-enabled': true, 'java-port': 0 },
            files: {
                'addons/loopback-crate-behavior.mcpack': mcpack('data', '7b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d50', {
                    'blocks/crate.json': json({
                        format_version: '1.21.0',
                        'minecraft:block': {
                            description: { identifier: 'loopback:crate', menu_category: { category: 'construction' } },
                            components: {
                                'minecraft:material_instances': {
                                    '*': { texture: 'loopback_crate', render_method: 'opaque' }
                                }
                            }
                        }
                    })
                }),
                'addons/loopback-crate-resources.mcpack': mcpack('resources', '7b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d51', {
                    'textures/blocks/crate.tga': tga(),
                    'textures/terrain_texture.json': json({
                        resource_pack_name: 'loopback',
                        texture_data: { loopback_crate: { textures: 'textures/blocks/crate' } }
                    })
                })
            }
        });
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('is sent a placed crate as a borrowed note block state, which the converted pack draws as the crate', async () => {
        const java = await loopback.joinJava('Alex');
        const { x, y, z } = java.getPose()!;
        const at = { x: Math.floor(x) + 2, y: Math.floor(y), z: Math.floor(z) };
        let state: number | undefined;
        void java
            .next(BlockUpdate, ({ position }) => position.x === at.x && position.y === at.y && position.z === at.z)
            .then((update) => {
                state = update.state;
            });
        expect((await loopback.command(`setblock ${at.x} ${at.y} ${at.z} loopback:crate`)).ran).toBe(true);
        await loopback.untilJava(() => state !== undefined, "Alex's client was never shown the crate");

        const shown = BLOCK_STATES.stateOf(state!);
        expect(shown?.name).toBe('minecraft:note_block');
        const variant = Object.keys(shown!.properties)
            .sort()
            .map((name) => `${name}=${shown!.properties[name]}`)
            .join(',');
        expect(variant).not.toBe('instrument=harp,note=0,powered=false');

        const [pack] = java.getResourcePacks().values();
        const files = readZip(pack!.bytes);
        const text = (file: string): unknown => JSON.parse(new TextDecoder().decode(files.get(file)));
        expect(text('assets/minecraft/blockstates/note_block.json')).toEqual({
            variants: {
                'instrument=harp,note=0,powered=false': { model: 'minecraft:block/note_block' },
                [variant]: { model: 'loopback:block/crate' }
            }
        });
        expect(text('assets/loopback/models/block/crate.json')).toMatchObject({
            parent: 'minecraft:block/cube',
            textures: { up: 'bedrock:blocks/crate', north: 'bedrock:blocks/crate' }
        });
    });

    it("keeps the crate's borrowed state in java-content.json, beside the config", () => {
        const written = JSON.parse(readFileSync(path.join(loopback.stateRoot, 'java-content.json'), 'utf8'));
        expect(Object.keys(written.blocks)).toEqual(['loopback:crate[]']);
    });
});
