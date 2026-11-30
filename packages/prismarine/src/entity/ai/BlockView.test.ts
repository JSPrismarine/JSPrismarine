import type { Definition } from '@jsprismarine/packs';
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import type { ServerContent } from '../../content/ServerContent';
import { buildContentTags } from '../../content/tags';
import type Server from '../../Server';
import { stub } from '../../testing/stub.test.helper';
import type Chunk from '../../world/chunk/Chunk';
import type { World } from '../../world/World';
import { BlockView } from './BlockView';

const tagFile = (identifier: string, values: readonly string[]): readonly [string, Definition] => [
    identifier,
    { identifier, registry: 'tags', pack: 'vanilla', path: `data/${identifier}.json`, data: { values } }
];

const tagsFor = (climbables: readonly string[]) =>
    buildContentTags(new Map([tagFile('block/minecraft:climbable', climbables)]));

const viewWith = (blockName: string, tags: ReturnType<typeof tagsFor> | undefined) => {
    const runtimeId = BlockRuntimeIds.getByName(blockName);
    const chunk = stub<Chunk>({
        getMinY: () => -64,
        getMaxY: () => 319,
        getBlockRuntimeId: () => runtimeId
    });
    const world = stub<World>({
        getLoadedChunk: (chunkX, chunkZ) => (chunkX === 0 && chunkZ === 0 ? chunk : null),
        getServer: () => stub<Server>(tags === undefined ? {} : { getContent: () => stub<ServerContent>({ tags }) })
    });
    return new BlockView(world);
};

describe('BlockView.breaksAFall', () => {
    it('reads #minecraft:climbable from the server content tags rather than the climbing family', () => {
        const tags = tagsFor(['minecraft:ladder', 'minecraft:cave_vines']);

        expect(viewWith('minecraft:ladder', tags).breaksAFall(0, 64, 0)).toBe(true);
        expect(viewWith('minecraft:cave_vines_head_with_berries', tags).breaksAFall(0, 64, 0)).toBe(true);
        expect(viewWith('minecraft:glow_lichen', tags).breaksAFall(0, 64, 0)).toBe(false);
        expect(viewWith('minecraft:hanging_roots', tags).breaksAFall(0, 64, 0)).toBe(false);
        expect(viewWith('minecraft:water', tags).breaksAFall(0, 64, 0)).toBe(true);
        expect(viewWith('minecraft:web', tags).breaksAFall(0, 64, 0)).toBe(true);
    });

    it('returns false outside loaded chunks or vertical bounds, and does not cache tags across content reloads', () => {
        const withoutLadder = tagsFor([]);
        const withLadder = tagsFor(['minecraft:ladder']);

        expect(viewWith('minecraft:water', withoutLadder).breaksAFall(16, 64, 0)).toBe(false);
        expect(viewWith('minecraft:water', withoutLadder).breaksAFall(0, 320, 0)).toBe(false);
        expect(viewWith('minecraft:water', withoutLadder).breaksAFall(0, -65, 0)).toBe(false);
        expect(viewWith('minecraft:ladder', withoutLadder).breaksAFall(0, 64, 0)).toBe(false);
        expect(viewWith('minecraft:ladder', withLadder).breaksAFall(0, 64, 0)).toBe(true);
        expect(viewWith('minecraft:ladder', undefined).breaksAFall(0, 64, 0)).toBe(false);
    });
});
