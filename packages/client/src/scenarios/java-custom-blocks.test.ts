// @module-tag integration

/**
 * A Java Edition client and an addon's custom block: the server sends each of the block's states
 * as a note block state it borrows, and the converted resource pack draws that state as the
 * block, with the block's own textures.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
    BlockDestruction,
    BlockUpdate,
    PlayerAction,
    PlayerActionStatus,
    UpdateAttributes
} from '@jsprismarine/protocol/java/packet/play';
import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { javaPackFiles, json, mcpack, tga } from './scenarioSupport.test-utils';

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
                                'minecraft:destructible_by_mining': { seconds_to_destroy: 0.5 },
                                'minecraft:material_instances': {
                                    '*': { texture: 'loopback_crate', render_method: 'opaque' }
                                }
                            }
                        }
                    }),
                    'blocks/rug.json': json({
                        format_version: '1.21.0',
                        'minecraft:block': {
                            description: { identifier: 'loopback:rug', menu_category: { category: 'construction' } },
                            components: {
                                'minecraft:collision_box': false,
                                'minecraft:geometry': 'geometry.loopback.rug',
                                'minecraft:material_instances': {
                                    '*': { texture: 'loopback_crate', render_method: 'opaque' }
                                }
                            }
                        }
                    })
                }),
                'addons/loopback-crate-resources.mcpack': mcpack('resources', '7b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d51', {
                    'textures/blocks/crate.tga': tga(),
                    'models/blocks/rug.geo.json': json({
                        format_version: '1.21.0',
                        'minecraft:geometry': [
                            {
                                description: {
                                    identifier: 'geometry.loopback.rug',
                                    texture_width: 16,
                                    texture_height: 16
                                },
                                bones: [
                                    {
                                        name: 'rug',
                                        cubes: [
                                            {
                                                origin: [-8, 0, -8],
                                                size: [16, 1, 16],
                                                uv: { up: { uv: [0, 0], uv_size: [16, 16] } }
                                            }
                                        ]
                                    }
                                ]
                            }
                        ]
                    }),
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

        // The addon's pack holds the textures and the names, the content pack the models.
        const files = javaPackFiles(java);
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

    it('lets the server time the break of a crate a survival player mines, and shows the cracks', async () => {
        const java = await loopback.joinJava('Sam');
        expect((await loopback.command('gamemode survival Sam')).ran).toBe(true);
        const { x, y, z } = java.getPose()!;
        // Beside the first test's crate, which still stands.
        const at = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) + 2 };
        const here = ({ position }: { position: typeof at }) =>
            position.x === at.x && position.y === at.y && position.z === at.z;
        let placed = false;
        void java.next(BlockUpdate, here).then(() => {
            placed = true;
        });
        expect((await loopback.command(`setblock ${at.x} ${at.y} ${at.z} loopback:crate`)).ran).toBe(true);
        await loopback.untilJava(() => placed, "Sam's client was never shown the crate");

        const seen: string[] = [];
        void java.next(UpdateAttributes).then(({ attributes }) => {
            seen.push(`mining ${attributes[0]?.modifiers.length === 0 ? 'on' : 'off'}`);
        });
        void java.next(BlockDestruction, (crack) => here(crack) && crack.stage === 0).then(() => seen.push('cracks'));
        void java
            .next(BlockUpdate, (update) => here(update) && update.state === BLOCK_STATES.idOf('minecraft:air', {}))
            .then(() => seen.push('broken'));
        // The client sends the start alone: with its own mining stopped, it never reports a break.
        java.send(PlayerAction, { status: PlayerActionStatus.StartDestroyBlock, position: at, face: 1, sequence: 1 });
        await loopback.untilJava(() => seen.includes('broken'), 'the server never broke the crate');

        expect(seen).toEqual(['mining off', 'cracks', 'broken']);

        // Any other block is the client's to mine again, such as the ground under the crate.
        const ground = { ...at, y: at.y - 1 };
        let restored: boolean | undefined;
        void java.next(UpdateAttributes).then(({ attributes }) => {
            restored = attributes[0]?.modifiers.length === 0;
        });
        java.send(PlayerAction, {
            status: PlayerActionStatus.StartDestroyBlock,
            position: ground,
            face: 1,
            sequence: 2
        });
        await loopback.untilJava(() => restored !== undefined, "Sam's mining was never started again");
        expect(restored).toBe(true);
    });

    it("is sent a rug nothing collides with as a borrowed tripwire state, drawn by the rug's geometry", async () => {
        const java = await loopback.joinJava('Robin');
        const { x, y, z } = java.getPose()!;
        const at = { x: Math.floor(x) - 2, y: Math.floor(y), z: Math.floor(z) };
        let state: number | undefined;
        void java
            .next(BlockUpdate, ({ position }) => position.x === at.x && position.y === at.y && position.z === at.z)
            .then((update) => {
                state = update.state;
            });
        expect((await loopback.command(`setblock ${at.x} ${at.y} ${at.z} loopback:rug`)).ran).toBe(true);
        await loopback.untilJava(() => state !== undefined, "Robin's client was never shown the rug");

        expect(BLOCK_STATES.stateOf(state!)?.name).toBe('minecraft:tripwire');
        const files = javaPackFiles(java);
        const text = (file: string): unknown => JSON.parse(new TextDecoder().decode(files.get(file)));
        expect(text('assets/loopback/models/block/rug.json')).toEqual({
            textures: { particle: 'bedrock:blocks/crate', m_up: 'bedrock:blocks/crate' },
            elements: [{ from: [0, 0, 0], to: [16, 1, 16], faces: { up: { uv: [16, 16, 0, 0], texture: '#m_up' } } }]
        });
    });

    it("keeps each custom block look's borrowed state in java-content.json, beside the config", () => {
        const written = JSON.parse(readFileSync(path.join(loopback.stateRoot, 'java-content.json'), 'utf8'));
        // Keyed by each look a Java client draws, one apiece here.
        const keys = Object.keys(written.blocks);
        expect(keys).toHaveLength(2);
        expect(keys[0]).toMatch(/^loopback:crate\{/);
        expect(keys[1]).toMatch(/^loopback:rug~\{/);
    });
});
