import { describe, expect, it } from 'vitest';

import { scratchWorld } from '../scratchWorld';
import { createVoxelWorld } from '../voxelWorld';
import type { WorldActions } from '../world';
import type { FluidCell } from './fluid';
import {
    applyLavaWaterReaction,
    depthStep,
    fluidCellOf,
    fluidNeighborChanged,
    LAVA_SPREAD_TICKS,
    lavaWaterProduct,
    liquidStateOf,
    MAX_LIQUID_DEPTH,
    NETHER,
    NETHER_LAVA_SPREAD_TICKS,
    removedBlockOf,
    spreadLiquid,
    spreadTicks,
    WATER_SPREAD_TICKS
} from './fluid';

const source = { x: 0, y: 1, z: 0 };

const floorUnder = (world: ReturnType<typeof createVoxelWorld>['overworld']): void => {
    world.fill({ x: -4, y: 0, z: -4 }, { x: 4, y: 0, z: 4 }, 'minecraft:stone');
};

describe('depthStep and spreadTicks', () => {
    it('gives lava a longer step and a slower tick outside the nether', () => {
        expect(depthStep('minecraft:water', 'minecraft:overworld')).toBe(1);
        expect(depthStep('minecraft:lava', 'minecraft:overworld')).toBe(2);
        expect(depthStep('minecraft:lava', NETHER)).toBe(1);

        expect(spreadTicks('minecraft:water', 'minecraft:overworld')).toBe(WATER_SPREAD_TICKS);
        expect(spreadTicks('minecraft:lava', 'minecraft:overworld')).toBe(LAVA_SPREAD_TICKS);
        expect(spreadTicks('minecraft:lava', NETHER)).toBe(NETHER_LAVA_SPREAD_TICKS);
    });
});

describe('spreadLiquid', () => {
    it('falls straight down and spreads no further sideways', () => {
        const world = createVoxelWorld().overworld;
        world.set(source, 'minecraft:water');

        expect(spreadLiquid(world, world.block(source))).toEqual({ down: true, sides: [] });
        expect(world.identifierAt({ x: 0, y: 0, z: 0 })).toBe('minecraft:flowing_water');
    });

    it('spreads to all four sides at depth 1 when it cannot fall', () => {
        const world = createVoxelWorld().overworld;
        floorUnder(world);
        world.set(source, 'minecraft:water');

        expect(spreadLiquid(world, world.block(source)).sides).toEqual(['north', 'south', 'west', 'east']);
        expect(world.stateAt({ x: 1, y: 1, z: 0 }, 'liquid_depth')).toBe(1);
    });

    it('reads each cell of its slope search once', () => {
        const world = createVoxelWorld().overworld;
        world.fill({ x: -6, y: 0, z: -6 }, { x: 6, y: 0, z: 6 }, 'minecraft:stone');
        world.set(source, 'minecraft:water');
        let reads = 0;
        const cells = new Set<string>();
        const counting: typeof world = Object.create(world);
        counting.getBlock = (at) => {
            reads++;
            cells.add(`${at.x},${at.y},${at.z}`);
            return world.getBlock(at);
        };

        expect(spreadLiquid(counting, world.block(source)).sides).toHaveLength(4);
        // The search reads 126 cells. Without its cache, each visit read them again: 1979 reads.
        expect(reads).toBeLessThan(cells.size * 1.2);
    });

    it('asks the host about each block of its slope search once', () => {
        const world = createVoxelWorld().overworld;
        world.fill({ x: -6, y: 0, z: -6 }, { x: 6, y: 0, z: 6 }, 'minecraft:stone');
        world.set(source, 'minecraft:water');
        let questions = 0;
        const cells = new Set<string>();
        const counting: WorldActions = Object.create(world);
        counting.getBlock = (at) => {
            cells.add(`${at.x},${at.y},${at.z}`);
            return world.getBlock(at);
        };
        counting.liquidReactionOf = () => {
            questions++;
            return undefined;
        };
        counting.isFullCube = (block) => {
            questions++;
            return block.identifier === 'minecraft:stone';
        };

        expect(spreadLiquid(counting, world.block(source)).sides).toHaveLength(4);
        // The search walks every path to a depth of four; asked per visit, the same 126 cells
        // drew 513 questions, 453 of them how fluid reacts to the block.
        expect(questions).toBeLessThan(cells.size * 1.2);
    });

    it('searches no slope when every side already holds its own water', () => {
        const world = createVoxelWorld().overworld;
        world.fill({ x: -6, y: 0, z: -6 }, { x: 6, y: 0, z: 6 }, 'minecraft:stone');
        // A hole three blocks out, which a slope search from any side would walk toward.
        world.set({ x: 3, y: 0, z: 0 }, 'minecraft:air');
        world.set(source, 'minecraft:water');
        for (const [x, z] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ] as const) {
            world.set({ x, y: 1, z }, 'minecraft:flowing_water', { liquid_depth: 1 });
        }
        let farthest = 0;
        const counting: typeof world = Object.create(world);
        counting.getBlock = (at) => {
            farthest = Math.max(farthest, Math.abs(at.x - source.x) + Math.abs(at.z - source.z));
            return world.getBlock(at);
        };

        expect(spreadLiquid(counting, world.block(source))).toEqual({ down: false, sides: [] });
        // Water cannot replace water sideways, so Java's search would find nothing to fill. It
        // reads the sides and their neighbors and stops there; the search reached five blocks.
        expect(farthest).toBeLessThanOrEqual(2);
    });

    it('stops once the depth would pass the maximum', () => {
        const world = createVoxelWorld().overworld;
        floorUnder(world);
        world.set(source, 'minecraft:flowing_water', { liquid_depth: MAX_LIQUID_DEPTH });

        expect(spreadLiquid(world, world.block(source))).toEqual({ down: false, sides: [] });
    });

    it('does not rewrite a position already holding the same liquid as shallow', () => {
        const world = createVoxelWorld().overworld;
        floorUnder(world);
        world.set(source, 'minecraft:water');
        world.set({ x: 1, y: 1, z: 0 }, 'minecraft:flowing_water', { liquid_depth: 1 });

        expect(spreadLiquid(world, world.block(source)).sides).toEqual(['north', 'south', 'west']);
    });

    it("washes a block away by Bedrock's reaction when the host names no rule", () => {
        const world = createVoxelWorld().overworld;
        floorUnder(world);
        world.set(source, 'minecraft:water');
        world.set({ x: 1, y: 1, z: 0 }, 'minecraft:torch');

        expect(spreadLiquid(world, world.block(source)).sides).toContain('east');
        expect(world.identifierAt({ x: 1, y: 1, z: 0 })).toBe('minecraft:flowing_water');
    });

    it("leaves a block the host's rule says dams the water", () => {
        const world = Object.assign(createVoxelWorld().overworld, {
            liquidReactionOf: (block: { identifier: string }) =>
                block.identifier === 'minecraft:torch' ? ('blocking' as const) : undefined
        });
        floorUnder(world);
        world.set(source, 'minecraft:water');
        world.set({ x: 1, y: 1, z: 0 }, 'minecraft:torch');

        expect(spreadLiquid(world, world.block(source)).sides).not.toContain('east');
        expect(world.identifierAt({ x: 1, y: 1, z: 0 })).toBe('minecraft:torch');
    });

    it('reaches three blocks of overworld lava, which is the doubled step', () => {
        const world = createVoxelWorld().overworld;
        floorUnder(world);
        world.set(source, 'minecraft:lava');

        spreadLiquid(world, world.block(source));

        expect(world.stateAt({ x: 1, y: 1, z: 0 }, 'liquid_depth')).toBe(2);

        spreadLiquid(world, world.block({ x: 1, y: 1, z: 0 }));

        expect(world.stateAt({ x: 2, y: 1, z: 0 }, 'liquid_depth')).toBe(4);
    });
});

describe('lavaWaterProduct', () => {
    it('makes obsidian from a source, stone from above and cobblestone from the side', () => {
        const world = createVoxelWorld().overworld;
        world.set(source, 'minecraft:lava');

        expect(lavaWaterProduct(world.block(source), false)).toBe('minecraft:obsidian');

        world.set(source, 'minecraft:flowing_lava', { liquid_depth: 1 });

        expect(lavaWaterProduct(world.block(source), true)).toBe('minecraft:stone');
        expect(lavaWaterProduct(world.block(source), false)).toBe('minecraft:cobblestone');
    });

    it('has no product for water', () => {
        const world = createVoxelWorld().overworld;
        world.set(source, 'minecraft:water');

        expect(lavaWaterProduct(world.block(source), false)).toBeUndefined();
    });
});

describe('applyLavaWaterReaction', () => {
    it('turns a lava source next to water into obsidian and tells the neighbors', () => {
        const world = createVoxelWorld().overworld;
        world.set(source, 'minecraft:lava');
        world.set({ x: 1, y: 1, z: 0 }, 'minecraft:water');

        expect(applyLavaWaterReaction(world, world.block(source))).toBe('east');
        expect(world.identifierAt(source)).toBe('minecraft:obsidian');
        expect(world.sounds.map((entry) => entry.name)).toEqual(['random.fizz']);
        expect(world.notified).toEqual([source]);
    });

    it('turns flowing lava under water into stone', () => {
        const world = createVoxelWorld().overworld;
        world.set(source, 'minecraft:flowing_lava', { liquid_depth: 2 });
        world.set({ x: 0, y: 2, z: 0 }, 'minecraft:water');

        expect(applyLavaWaterReaction(world, world.block(source))).toBe('up');
        expect(world.identifierAt(source)).toBe('minecraft:stone');
    });

    it('leaves lava alone when no water touches it', () => {
        const world = createVoxelWorld().overworld;
        world.set(source, 'minecraft:lava');

        expect(applyLavaWaterReaction(world, world.block(source))).toBeUndefined();
        expect(world.identifierAt(source)).toBe('minecraft:lava');
    });
});

describe('water held by a waterlogged block', () => {
    const SLAB = 'minecraft:stone_block_slab';

    /**
     * A world whose stone is the only full cube, which is what the server's light-dampening rule
     * answers for a slab: the double's own fallback would call a slab a cube and wall its water in.
     */
    const slabWorld = () => {
        const world = createVoxelWorld().overworld;
        floorUnder(world);
        return Object.assign(world, {
            isFullCube: (block: { identifier: string }) => block.identifier === 'minecraft:stone'
        });
    };

    it('spreads its water into the air beside it as a source does', () => {
        const world = slabWorld();
        world.set(source, SLAB);
        world.setLiquid(source, 'minecraft:water');

        const result = spreadLiquid(world, { ...world.block(source), identifier: 'minecraft:water', states: {} });

        expect(result.sides).toEqual(['north', 'south', 'west', 'east']);
        expect(world.identifierAt({ x: 1, y: 1, z: 0 })).toBe('minecraft:flowing_water');
        expect(world.stateAt({ x: 1, y: 1, z: 0 }, 'liquid_depth')).toBe(1);
        // The block keeps its own place; only the air around it took water.
        expect(world.identifierAt(source)).toBe(SLAB);
    });

    it("keeps its water from the air below when the host closes the slab's floor", () => {
        const world = Object.assign(slabWorld(), {
            faceOccludes: (block: { identifier: string }, _neighbor: unknown, face: string) =>
                block.identifier === SLAB && face === 'down'
        });
        const below = { x: 0, y: 1, z: 0 };
        world.set(below, 'minecraft:air');
        const raised = { x: 0, y: 2, z: 0 };
        world.set(raised, SLAB);
        world.setLiquid(raised, 'minecraft:water');

        spreadLiquid(world, { ...world.block(raised), identifier: 'minecraft:water', states: {} });

        expect(world.identifierAt(below)).toBe('minecraft:air');
    });

    it('takes a water source between two sources into its second layer, as Java waterlogs it', () => {
        const world = Object.assign(slabWorld(), {
            holdsWater: (block: { identifier: string }) => block.identifier === SLAB
        });
        // Wide enough that no side finds a hole to flow toward, so every side gets a share.
        world.fill({ x: -10, y: 0, z: -10 }, { x: 10, y: 0, z: 10 }, 'minecraft:stone');
        const middle = { x: 1, y: 1, z: 0 };
        world.set(source, 'minecraft:water');
        world.set(middle, SLAB);
        world.set({ x: 2, y: 1, z: 0 }, 'minecraft:water');

        spreadLiquid(world, world.block(source));

        expect(world.identifierAt(middle)).toBe(SLAB);
        expect(world.getLiquid(middle)?.identifier).toBe('minecraft:water');
    });

    it('keeps flowing water out of a block that holds water', () => {
        const world = Object.assign(slabWorld(), {
            holdsWater: (block: { identifier: string }) => block.identifier === SLAB
        });
        const beside = { x: 1, y: 1, z: 0 };
        world.set(source, 'minecraft:water');
        world.set(beside, SLAB);

        spreadLiquid(world, world.block(source));

        expect(world.identifierAt(beside)).toBe(SLAB);
        expect(world.getLiquid(beside)).toBeUndefined();
    });

    it('is not entered or replaced by flowing water beside it', () => {
        const world = slabWorld();
        world.set(source, 'minecraft:water');
        world.set({ x: 1, y: 1, z: 0 }, SLAB);
        world.setLiquid({ x: 1, y: 1, z: 0 }, 'minecraft:water');

        const result = spreadLiquid(world, world.block(source));

        expect(result.sides).not.toContain('east');
        expect(world.identifierAt({ x: 1, y: 1, z: 0 })).toBe(SLAB);
    });

    it('counts as a source neighbor, so it feeds the water beside it', () => {
        const world = slabWorld();
        const between = { x: 1, y: 1, z: 0 };
        world.set(source, SLAB);
        world.setLiquid(source, 'minecraft:water');
        world.set({ x: 2, y: 1, z: 0 }, 'minecraft:water');
        world.set(between, 'minecraft:flowing_water', { liquid_depth: 1 });

        // Two sources beside it over solid ground: Java's `getNewLiquid` makes it a source too.
        spreadLiquid(world, world.block(between));

        expect(world.identifierAt(between)).toBe('minecraft:water');
    });

    it('schedules its water when a neighbor changes', () => {
        const world = slabWorld();
        world.set(source, SLAB);
        world.setLiquid(source, 'minecraft:water');

        fluidNeighborChanged(world, { ...world.block(source), identifier: 'minecraft:water', states: {} });

        expect(world.scheduled).toEqual([{ position: source, delay: WATER_SPREAD_TICKS }]);
    });

    it('turns lava beside it into obsidian', () => {
        const world = slabWorld();
        world.set({ x: 1, y: 1, z: 0 }, SLAB);
        world.setLiquid({ x: 1, y: 1, z: 0 }, 'minecraft:water');
        world.set(source, 'minecraft:lava');

        expect(applyLavaWaterReaction(world, world.block(source))).toBe('east');
        expect(world.identifierAt(source)).toBe('minecraft:obsidian');
    });
});

describe("Level.removeBlock's leftovers", () => {
    const water = { identifier: 'minecraft:water', states: { liquid_depth: 0 } };

    it("leaves a waterlogged block's water, and the water a block always holds", () => {
        expect(removedBlockOf({ identifier: 'minecraft:oak_slab', states: {} }, water)).toEqual(water);
        expect(removedBlockOf({ identifier: 'minecraft:kelp', states: { kelp_age: 0 } }, undefined)).toEqual(water);
    });

    it('changes nothing for a water or lava block, but settles a deeper falling one at depth 8', () => {
        expect(removedBlockOf(water, undefined)).toBeUndefined();
        expect(
            removedBlockOf({ identifier: 'minecraft:flowing_lava', states: { liquid_depth: 2 } }, undefined)
        ).toBeUndefined();
        expect(
            removedBlockOf({ identifier: 'minecraft:flowing_water', states: { liquid_depth: 12 } }, undefined)
        ).toEqual({
            identifier: 'minecraft:flowing_water',
            states: { liquid_depth: 8 }
        });
    });

    it('leaves air where no fluid stood, and nothing to do for air', () => {
        expect(removedBlockOf({ identifier: 'minecraft:stone', states: {} }, undefined)).toEqual({
            identifier: 'minecraft:air',
            states: {}
        });
        expect(removedBlockOf({ identifier: 'minecraft:air', states: {} }, undefined)).toBeUndefined();
    });
});

describe('a host that keeps its fluid cells', () => {
    type Dimension = ReturnType<typeof createVoxelWorld>['overworld'];

    /** The blocks a layout draws from: open cells, walls, fluids at several depths and partial blocks. */
    const LAYOUT_BLOCKS = [
        ['minecraft:air', {}],
        ['minecraft:air', {}],
        ['minecraft:air', {}],
        ['minecraft:stone', {}],
        ['minecraft:water', { liquid_depth: 0 }],
        ['minecraft:flowing_water', { liquid_depth: 2 }],
        ['minecraft:flowing_water', { liquid_depth: 8 }],
        ['minecraft:lava', { liquid_depth: 0 }],
        ['minecraft:flowing_lava', { liquid_depth: 4 }],
        ['minecraft:oak_slab', { 'minecraft:vertical_half': 'bottom' }],
        ['minecraft:seagrass', { sea_grass_type: 'default' }],
        ['minecraft:torch', { torch_facing_direction: 'top' }]
    ] as const;

    const KEPT = ['minecraft:oak_slab', 'minecraft:seagrass'];

    /** One random layout, as the same two worlds build it from the same seed. */
    const layoutOf = (seed: number): Dimension => {
        const dimension = createVoxelWorld().overworld;
        let state = seed;
        const roll = (bound: number): number => {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return Math.floor((state / 0x1_0000_0000) * bound);
        };
        for (let x = -3; x <= 3; x++) {
            for (let z = -3; z <= 3; z++) {
                dimension.set({ x, y: 0, z }, roll(6) === 0 ? 'minecraft:air' : 'minecraft:stone');
                for (const y of [1, 2]) {
                    const [identifier, states] = LAYOUT_BLOCKS[roll(LAYOUT_BLOCKS.length)]!;
                    dimension.set({ x, y, z }, identifier, states);
                    if (KEPT.includes(identifier) && roll(2) === 0)
                        dimension.setLiquid({ x, y, z }, 'minecraft:water', { liquid_depth: 0 });
                }
            }
        }
        return dimension;
    };

    /** A host over a layout that closes a slab's bottom face and logs what the rules do. */
    const hostOf = (dimension: Dimension, log: string[]): WorldActions => {
        const host: WorldActions = Object.create(dimension);
        host.isFullCube = (block) => block.identifier === 'minecraft:stone';
        host.isSolid = (block) => ['minecraft:stone', 'minecraft:oak_slab'].includes(block.identifier);
        host.holdsWater = (block) => KEPT.includes(block.identifier);
        host.liquidReactionOf = (block) => {
            if (block.identifier === 'minecraft:torch') return 'popped';
            return liquidStateOf(block) !== undefined || block.identifier === 'minecraft:air' ? 'none' : 'blocking';
        };
        host.faceOccludes = (block, neighbor, face) =>
            (face === 'down' && block.identifier === 'minecraft:oak_slab') ||
            (face === 'up' && neighbor.identifier === 'minecraft:oak_slab');
        host.setBlock = (at, identifier, states) => {
            log.push(`${at.x},${at.y},${at.z} ${identifier} ${JSON.stringify(states)}`);
            dimension.setBlock(at, identifier, states);
        };
        host.setLiquid = (at, identifier, states) => {
            log.push(`${at.x},${at.y},${at.z} beside ${identifier}`);
            dimension.setLiquid(at, identifier, states);
        };
        host.scheduleTick = (at, delay, kind) => void log.push(`${at.x},${at.y},${at.z} ${kind} in ${delay}`);
        host.playSound = (at, sound) => void log.push(`${at.x},${at.y},${at.z} ${sound}`);
        host.dropItem = (at, item) => void log.push(`${at.x},${at.y},${at.z} drops ${item.identifier}`);
        return host;
    };

    /** The same host, describing each block state once and answering by state from then on. */
    const keeping = (dimension: Dimension, host: WorldActions, described: Map<string, FluidCell>): WorldActions => {
        host.fluidCells = () => ({
            at: (x, y, z) => {
                const block = dimension.getBlock({ x, y, z });
                if (block === undefined) return undefined;
                const key = `${block.identifier}${JSON.stringify(block.states)}`;
                const known = described.get(key) ?? fluidCellOf(host, block);
                described.set(key, known);
                return known;
            },
            liquidAt: (x, y, z) => liquidStateOf(dimension.getLiquid({ x, y, z }))
        });
        return host;
    };

    it('flows as one the rules read block by block', () => {
        let effects = 0;
        for (let seed = 1; seed <= 60; seed++) {
            const [read, kept] = [layoutOf(seed), layoutOf(seed)];
            const [readLog, keptLog]: [string[], string[]] = [[], []];
            const reading = hostOf(read, readLog);
            const keepingHost = keeping(kept, hostOf(kept, keptLog), new Map());

            for (let x = -2; x <= 2; x++) {
                for (let z = -2; z <= 2; z++) {
                    const at = { x, y: 1, z };
                    const [block, liquid] = [read.block(at), read.getLiquid(at)];
                    const ticked = liquidStateOf(block) === undefined ? liquid : block;
                    if (ticked === undefined) continue;
                    expect(spreadLiquid(keepingHost, ticked)).toEqual(spreadLiquid(reading, ticked));
                }
            }
            expect(keptLog).toEqual(readLog);
            effects += readLog.length;
        }
        expect(effects).toBeGreaterThan(1000);
    });

    it('is not asked for a block it has described, however often the fluid ticks', () => {
        const dimension = createVoxelWorld().overworld;
        dimension.fill({ x: -6, y: 0, z: -6 }, { x: 6, y: 0, z: 6 }, 'minecraft:stone');
        dimension.fill({ x: -6, y: 1, z: -6 }, { x: 6, y: 1, z: 6 }, 'minecraft:water');
        const host = hostOf(dimension, []);
        let questions = 0;
        const { isFullCube } = host;
        host.isFullCube = (block) => {
            questions++;
            return isFullCube!(block);
        };
        const described = new Map<string, FluidCell>();
        keeping(dimension, host, described);

        for (let x = -5; x <= 5; x++) spreadLiquid(host, dimension.block({ x, y: 1, z: 0 }));

        // The pool's water and the floor under it.
        expect(described.size).toBe(2);
        // Water is no full cube whatever the host says, so only the floor was asked about.
        expect(questions).toBe(1);
    });

    it('does not see a scratch world, which the rules read block by block', () => {
        const dimension = createVoxelWorld().overworld;
        floorUnder(dimension);
        const host = keeping(dimension, hostOf(dimension, []), new Map());
        const scratch = scratchWorld(host);

        scratch.setBlock(source, 'minecraft:water', { liquid_depth: 0 });
        scratch.setBlock({ x: 1, y: 1, z: 0 }, 'minecraft:stone');

        // The real world's cells hold neither block, and would have the water flow east.
        expect(spreadLiquid(scratch, scratch.getBlock(source)!).sides).toEqual(['north', 'south', 'west']);
        expect(dimension.identifierAt({ x: -1, y: 1, z: 0 })).toBe('minecraft:air');
    });
});
