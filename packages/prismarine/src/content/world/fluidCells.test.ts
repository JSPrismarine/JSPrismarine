import { fluidCellOf, fluidTick, liquidStateOf } from '@jsprismarine/block-behaviors/rules/fluid';
import type { FluidCell } from '@jsprismarine/block-behaviors/rules/fluid';
import { vanillaBlockPalette } from '@jsprismarine/blocks';
import type { HookBlock } from '@jsprismarine/blocks';
import { Difficulty } from '@jsprismarine/minecraft';
import { beforeEach, describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../../block/state/BlockStateSchema';
import type { Config } from '../../config/Config';
import type Server from '../../Server';
import { fakeLevel, testWorld } from '../../testing/level';
import { stub } from '../../testing/stub.test.helper';
import Chunk from '../../world/chunk/Chunk';
import type { World } from '../../world/World';
import { definitionOf, definitionsOf } from '../ContentOptions';
import { buildServerContent } from '../ServerContent';
import type { ServerContent } from '../ServerContent';
import { fixtureContentOptions, fixtureDefinitions } from '../testing';
import type { ContentPosition } from './adapter';
import type { FluidReplacement } from './fluidReplacement';
import { serverWorldSource } from './serverSource';
import { contentWorldViews } from './views';

const DIMENSION = 'minecraft:overworld';
const TORCH = { x: 4, y: 70, z: 4 };

describe('the fluid cells of a loaded world', () => {
    let world: World;
    let content: ServerContent;
    let replacement: FluidReplacement;

    /** The built content, whose `#minecraft:washed_away_by_fluids` holds the given blocks. */
    const contentWashing = (blocks: readonly string[]): ServerContent => {
        const base = fixtureDefinitions();
        const id = 'block/minecraft:washed_away_by_fluids';
        const definitions = definitionsOf({
            ...base,
            tags: new Map([...base.tags, [id, definitionOf('tags', id, { values: blocks })]])
        });
        return buildServerContent(
            fixtureContentOptions({
                blockPalette: vanillaBlockPalette(),
                load: () => ({ definitions, diagnostics: [] })
            })
        );
    };

    /** The block actions the server's own source gives the behaviors over {@link world}. */
    const actionsOver = (loaded: () => World | undefined) =>
        contentWorldViews(
            serverWorldSource({
                worldFor: loaded,
                content: () => content,
                seed: 1n,
                difficulty: () => Difficulty.NORMAL
            }),
            () => content
        ).blockWorld.at(DIMENSION);

    const idOf = (identifier: string, states: HookBlock['states'] = {}): number =>
        BlockRuntimeIds.tryGetByState(identifier, states)!;

    const place = ({ x, y, z }: ContentPosition, runtimeId: number, layer = 0): void =>
        world.getLoadedChunk(x >> 4, z >> 4)!.setBlockRuntimeId(x & 15, y, z & 15, runtimeId, layer);

    /** A cell without its block's position, which stands for every block in the state. */
    const factsOf = (cell: FluidCell | undefined) =>
        cell && { ...cell, block: { identifier: cell.block.identifier, states: cell.block.states } };

    beforeEach(() => {
        replacement = 'java';
        content = contentWashing(['minecraft:torch']);
        world = Object.assign(
            testWorld({
                level: fakeLevel(),
                server: stub<Server>({ getConfig: () => stub<Config>({ getFluidReplacement: () => replacement }) })
            }),
            { chunks: new Map([[Chunk.packXZ(0, 0), new Chunk(0, 0)]]) }
        );
    });

    it('answers for every block as the rules would describe the block they read there', () => {
        const actions = actionsOver(() => world);
        // One state from the start, the middle and the end of each block's states, once where a
        // description is made and once where it is looked up.
        for (const name of BlockStateSchemas.names()) {
            const states = BlockStateSchemas.get(name)!.getAllStates();
            for (const state of new Set([states[0]!, states[states.length >> 1]!, states.at(-1)!])) {
                const runtimeId = BlockRuntimeIds.get(state);
                for (const at of [
                    { x: 1, y: 64, z: 1 },
                    { x: 14, y: -20, z: 9 }
                ]) {
                    place(at, runtimeId);
                    const cell = actions.fluidCells!()!.at(at.x, at.y, at.z);
                    expect(factsOf(cell), state.toString()).toEqual(
                        factsOf(fluidCellOf(actions, actions.getBlock(at)!))
                    );
                }
            }
        }
    });

    it('reads the liquid beside a block as getLiquid does', () => {
        const actions = actionsOver(() => world);
        const at = { x: 3, y: 80, z: 3 };
        const read = () => actions.fluidCells!()!.liquidAt(at.x, at.y, at.z);

        expect(read()).toBeUndefined();
        for (const runtimeId of [
            idOf('minecraft:water', { liquid_depth: 0 }),
            idOf('minecraft:flowing_water', { liquid_depth: 9 }),
            idOf('minecraft:air'),
            idOf('minecraft:lava', { liquid_depth: 0 }),
            // Not a liquid, so `getLiquid` has none, though its Java block holds water.
            idOf('minecraft:seagrass')
        ]) {
            place(at, runtimeId, 1);
            expect(read()).toEqual(liquidStateOf(actions.getLiquid!(at)));
        }
    });

    it('reads air above a column and nothing outside the world', () => {
        const cells = actionsOver(() => world).fluidCells!()!;

        expect(cells.at(3, 200, 3)?.block.identifier).toBe('minecraft:air');
        expect(cells.at(3, 400, 3)).toBeUndefined();
        expect(cells.at(40, 64, 3)).toBeUndefined();
        expect(cells.liquidAt(40, 64, 3)).toBeUndefined();
    });

    it('shows a write and a chunk that left to the cells handed out before it', () => {
        const cells = actionsOver(() => world).fluidCells!()!;
        const at = { x: 5, y: 64, z: 5 };
        place(at, idOf('minecraft:stone'));
        expect(cells.at(5, 64, 5)?.fullCube).toBe(true);

        place(at, idOf('minecraft:water', { liquid_depth: 0 }));
        expect(cells.at(5, 64, 5)?.fluid?.source).toBe(true);

        world.replayChunkLeave(0, 0);
        expect(cells.at(5, 64, 5)).toBeUndefined();
    });

    it('describes the blocks again for new content and for the other replacement rule', () => {
        const actions = actionsOver(() => world);
        const torch = () => actions.fluidCells!()!.at(TORCH.x, TORCH.y, TORCH.z)!;
        const fence = () => actions.fluidCells!()!.at(6, 70, 6)!;
        place(TORCH, idOf('minecraft:torch'));
        place({ x: 6, y: 70, z: 6 }, idOf('minecraft:oak_fence'));
        expect(torch().yields).toBe(true);
        expect(fence().holdsWater).toBe(true);
        // The same descriptions answer until one of the two changes.
        expect(torch()).toBe(torch());

        content = contentWashing([]);
        expect(torch().yields).toBe(false);

        replacement = 'bedrock';
        expect(torch().yields).toBe(true);
        expect(fence().holdsWater).toBe(false);
    });

    it('reads the world that took the place of the one it read before', () => {
        let loaded: World | undefined = world;
        const actions = actionsOver(() => loaded);
        expect(actions.fluidCells!()?.at(1, 64, 1)?.block.identifier).toBe('minecraft:air');

        loaded = undefined;
        expect(actions.fluidCells!()).toBeUndefined();

        loaded = Object.assign(testWorld({ level: fakeLevel(), server: world.getServer() }), { chunks: new Map() });
        expect(actions.fluidCells!()?.at(1, 64, 1)).toBeUndefined();
    });

    it('ticks settled water without building a block record', () => {
        const actions = actionsOver(() => world);
        for (let x = 0; x < 16; x++) {
            for (let z = 0; z < 16; z++) {
                place({ x, y: 63, z }, idOf('minecraft:stone'));
                place({ x, y: 64, z }, idOf('minecraft:water', { liquid_depth: 0 }));
            }
        }
        const still = actions.getBlock({ x: 8, y: 64, z: 8 })!;
        const tick = () => fluidTick(actions, still);
        expect(tick()).toEqual({ down: false, sides: [] });

        let reads = 0;
        const loadedBlockAt = world.loadedBlockAt.bind(world);
        world.loadedBlockAt = (x, y, z) => {
            reads++;
            return loadedBlockAt(x, y, z);
        };
        expect(tick()).toEqual({ down: false, sides: [] });
        expect(reads).toBe(0);
    });
});
