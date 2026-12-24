import type { BlockHooks, BlockState, BlockStepOnEvent, BlockType, HookActor } from '@jsprismarine/blocks';
import { HookTable } from '@jsprismarine/content';
import { beforeEach, describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type { ServerContent } from '../content/ServerContent';
import { testWorld } from '../testing/level';
import { stub } from '../testing/stub.test.helper';
import type { World } from './World';
import { dispatchStepOn } from './blockStepOn';
import Chunk from './chunk/Chunk';

const PLATE = 'minecraft:stone_pressure_plate';
const AT = { x: 4, y: 70, z: 4 };
const PIG: HookActor = { identifier: 'minecraft:pig', entityId: '7', position: AT };

/** A content build whose stone declares no hook and whose pressure plate reports what steps on it. */
const contentOver = (steps: BlockStepOnEvent[]) => {
    const resolved: string[] = [];
    const typeOf = (identifier: string, handlers: Partial<BlockHooks>): [string, BlockType] => {
        const type: BlockType = stub<BlockType>({
            identifier,
            state: (values = {}) => {
                resolved.push(identifier);
                const hooks = new HookTable<BlockHooks>([{ source: 'test', handlers }]);
                return stub<BlockState>({ type, values, content: stub<BlockState['content']>({ hooks }) });
            }
        });
        return [identifier, type];
    };
    const types = new Map([
        typeOf('minecraft:stone', {}),
        typeOf(PLATE, { onStepOn: (event) => void steps.push(event) })
    ]);
    return { content: stub<ServerContent>({ blocks: stub<ServerContent['blocks']>({ types }) }), resolved };
};

describe('dispatchStepOn', () => {
    let world: World;

    const place = (identifier: string, states: Parameters<typeof BlockRuntimeIds.tryGetByState>[1] = {}): void =>
        world
            .getLoadedChunk(0, 0)!
            .setBlockRuntimeId(AT.x, AT.y, AT.z, BlockRuntimeIds.tryGetByState(identifier, states)!);

    beforeEach(() => {
        world = Object.assign(testWorld(), { chunks: new Map([[Chunk.packXZ(0, 0), new Chunk(0, 0)]]) });
    });

    it('runs the hook of the block there, with its states and the entity', () => {
        const steps: BlockStepOnEvent[] = [];
        const { content } = contentOver(steps);
        place(PLATE, { redstone_signal: 0 });

        expect(dispatchStepOn(content, world, AT, () => PIG)).toBe(true);
        place(PLATE, { redstone_signal: 15 });
        expect(dispatchStepOn(content, world, AT, () => PIG, true)).toBe(true);

        const block = { identifier: PLATE, position: AT, dimension: 'minecraft:overworld', level: 'test' };
        expect(steps).toMatchObject([
            { block: { ...block, states: { redstone_signal: 0 } }, entity: PIG },
            { block: { ...block, states: { redstone_signal: 15 } }, entity: PIG, standing: true }
        ]);
        expect(steps[0]).not.toHaveProperty('standing');
    });

    it('describes no entity and resolves a state once for a block without the hook', () => {
        const { content, resolved } = contentOver([]);
        let described = 0;
        const actor = () => {
            described += 1;
            return PIG;
        };
        place('minecraft:stone');

        for (let tick = 0; tick < 5; tick += 1) expect(dispatchStepOn(content, world, AT, actor, true)).toBe(false);
        expect(dispatchStepOn(content, world, { ...AT, x: 40 }, actor)).toBe(false);

        expect(resolved).toEqual(['minecraft:stone']);
        expect(described).toBe(0);
    });

    it('asks each content build for the hook of a state of its own', () => {
        const [before, after]: [BlockStepOnEvent[], BlockStepOnEvent[]] = [[], []];
        place(PLATE);

        dispatchStepOn(contentOver(before).content, world, AT, () => PIG);
        dispatchStepOn(contentOver(after).content, world, AT, () => PIG);

        expect([before.length, after.length]).toEqual([1, 1]);
    });
});
