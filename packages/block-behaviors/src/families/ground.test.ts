import type { BlockPosition } from '@jsprismarine/blocks';
import { describe, expect, it, vi } from 'vitest';

import { bindFamily, heldItem, silkTouchTool } from '../harness';
import { offset } from '../geometry';
import { AIR } from '../identifiers';
import { fluidAt } from '../rules/fluid';
import { FALL_DELAY } from '../rules/gravity';
import { createVoxelWorld } from '../voxelWorld';
import type { VoxelDimension } from '../voxelWorld';
import type { BlockStates } from '../world';
import {
    BRITTLE_ICE_CRACK_SOUND,
    BRITTLE_ICE_TICK_DELAY,
    brittleIceFamily,
    concretePowderFamily,
    DOES_NOT_BREAK_BRITTLE_ICE_TAG,
    dripstoneFamily,
    iceFamily,
    MAINTAINS_FARMLAND_TAG,
    MELT_LIGHT,
    snowFamily,
    soilFamily
} from './ground';

const origin = { x: 0, y: 4, z: 0 };

describe('soilFamily: farmland and dirt paths', () => {
    const above = { ...origin, y: origin.y + 1 };

    it('turns a path to dirt a tick after a solid block lands on it, and not for a change below', () => {
        const harness = bindFamily(soilFamily, 'minecraft:grass_path');
        harness.dimension.set(origin, 'minecraft:grass_path');

        harness.neighborChanged(origin, 'down');
        harness.dimension.set(above, 'minecraft:stone');
        harness.neighborChanged(origin, 'down');
        expect(harness.dimension.scheduled).toEqual([]);

        harness.neighborChanged(origin, 'up');
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:grass_path');
        harness.tick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:dirt');
    });

    it('keeps farmland whose solid block went before its tick', () => {
        const harness = bindFamily(soilFamily, 'minecraft:farmland');
        harness.dimension.set(origin, 'minecraft:farmland', { moisturized_amount: 0 });
        harness.dimension.set(above, 'minecraft:stone');

        harness.neighborChanged(origin, 'up');
        harness.dimension.set(above, AIR);
        harness.tick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:farmland');
    });
});

describe('soilFamily: pale hanging moss', () => {
    it('hangs from more moss or a block above, and breaks a tick after it has neither', () => {
        const harness = bindFamily(soilFamily, 'minecraft:pale_hanging_moss');
        const moss = { x: 0, y: 1, z: 0 };
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:pale_hanging_moss');
        harness.dimension.set(moss, 'minecraft:pale_hanging_moss', { tip: true });

        harness.neighborChanged(moss, 'up');
        expect(harness.dimension.scheduled).toEqual([]);

        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:air');
        harness.neighborChanged(moss, 'west');
        expect(harness.dimension.scheduled).toEqual([{ position: moss, delay: 1 }]);
        harness.tick(moss);
        expect(harness.dimension.identifierAt(moss)).toBe('minecraft:air');
    });

    it('is a tip unless more moss hangs below it', () => {
        const harness = bindFamily(soilFamily, 'minecraft:pale_hanging_moss');
        const moss = { x: 0, y: 1, z: 0 };
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');
        harness.dimension.set(moss, 'minecraft:pale_hanging_moss', { tip: true });
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:pale_hanging_moss', { tip: true });

        harness.neighborChanged(moss, 'down');
        expect(harness.dimension.stateAt(moss, 'tip')).toBe(false);

        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:air');
        harness.neighborChanged(moss, 'down');
        expect(harness.dimension.stateAt(moss, 'tip')).toBe(true);
    });
});

describe('soilFamily: gravity', () => {
    it('falls through air block by block and lands on stone', () => {
        const harness = bindFamily(soilFamily, 'minecraft:sand');
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:sand');

        harness.place(origin);

        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: FALL_DELAY }]);

        harness.tick(origin);

        expect(harness.dimension.identifierAt({ x: 0, y: 3, z: 0 })).toBe('minecraft:sand');
        expect(harness.dimension.identifierAt(origin)).toBe(AIR);

        harness.tick({ x: 0, y: 3, z: 0 });
        harness.tick({ x: 0, y: 2, z: 0 });
        harness.tick({ x: 0, y: 1, z: 0 });

        expect(harness.dimension.identifierAt({ x: 0, y: 1, z: 0 })).toBe('minecraft:sand');
    });

    it('does not fall when something holds it up', () => {
        const harness = bindFamily(soilFamily, 'minecraft:gravel');
        harness.dimension.set({ x: 0, y: 3, z: 0 }, 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:gravel');

        harness.neighborChanged(origin, 'down');

        expect(harness.dimension.scheduled).toEqual([]);
    });

    it('leaves a block that does not fall alone', () => {
        const harness = bindFamily(soilFamily, 'minecraft:dirt');
        harness.dimension.set(origin, 'minecraft:dirt');

        harness.place(origin);

        expect(harness.dimension.scheduled).toEqual([]);
    });
});

describe('concretePowderFamily', () => {
    const powder = 'minecraft:white_concrete_powder';

    it('sets into concrete when water is beside it', () => {
        const harness = bindFamily(concretePowderFamily, powder);
        harness.dimension.set({ x: 0, y: 3, z: 0 }, 'minecraft:stone');
        harness.dimension.set({ x: 1, y: 4, z: 0 }, 'minecraft:water');
        harness.dimension.set(origin, powder);

        harness.place(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:white_concrete');
    });

    it('does not set into concrete for water only below it', () => {
        const harness = bindFamily(concretePowderFamily, powder);
        harness.dimension.set({ x: 0, y: 3, z: 0 }, 'minecraft:water');
        harness.dimension.set(origin, powder);

        harness.neighborChanged(origin, 'east');

        expect(harness.dimension.identifierAt(origin)).toBe(powder);
    });

    it('falls like sand when dry', () => {
        const harness = bindFamily(concretePowderFamily, powder);
        harness.dimension.set(origin, powder);

        harness.place(origin);

        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: FALL_DELAY }]);
    });

    it('sets into concrete when it falls into water', () => {
        const harness = bindFamily(concretePowderFamily, powder);
        harness.dimension.set({ x: 0, y: 3, z: 0 }, 'minecraft:water');
        harness.dimension.set(origin, powder);

        harness.tick(origin);

        expect(harness.dimension.identifierAt({ x: 0, y: 3, z: 0 })).toBe('minecraft:white_concrete');
        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
    });
});

describe('soilFamily: farmland', () => {
    it('stays moist next to water and dries out without it', () => {
        const harness = bindFamily(soilFamily, 'minecraft:farmland');
        harness.dimension.set(origin, 'minecraft:farmland', { moisturized_amount: 0 });
        harness.dimension.set({ x: 2, y: 4, z: 0 }, 'minecraft:water');

        harness.randomTick(origin);

        expect(harness.dimension.stateAt(origin, 'moisturized_amount')).toBe(7);

        harness.dimension.set({ x: 2, y: 4, z: 0 }, AIR);
        harness.randomTick(origin);

        expect(harness.dimension.stateAt(origin, 'moisturized_amount')).toBe(6);
    });

    /**
     * Java's `shouldMaintainFarmland` reads `#minecraft:maintains_farmland`, and the tag is
     * not the set of things that grow: a torchflower holds the field with no growth of its
     * own, and a sweet berry bush grows and does not hold it.
     */
    describe('drying all the way out', () => {
        const dryFarmlandUnder = (planted?: { identifier: string; states?: Record<string, string | number> }) => {
            const world = createVoxelWorld();
            world.overworld.tag(MAINTAINS_FARMLAND_TAG, 'minecraft:wheat', 'minecraft:torchflower');
            const harness = bindFamily(soilFamily, 'minecraft:farmland', { world });
            harness.dimension.set(origin, 'minecraft:farmland', { moisturized_amount: 0 });
            if (planted !== undefined) {
                harness.dimension.set({ x: 0, y: 5, z: 0 }, planted.identifier, planted.states ?? {});
            }

            harness.randomTick(origin);
            return harness.dimension.identifierAt(origin);
        };

        it('keeps the field under a block the tag names', () => {
            expect(dryFarmlandUnder({ identifier: 'minecraft:wheat', states: { growth: 3 } })).toBe(
                'minecraft:farmland'
            );
        });

        it('keeps the field under a tagged block that does not grow', () => {
            expect(dryFarmlandUnder({ identifier: 'minecraft:torchflower' })).toBe('minecraft:farmland');
        });

        it('gives up the field under a growing block the tag leaves out', () => {
            expect(dryFarmlandUnder({ identifier: 'minecraft:sweet_berry_bush', states: { growth: 2 } })).toBe(
                'minecraft:dirt'
            );
        });

        it('gives up bare farmland', () => {
            expect(dryFarmlandUnder()).toBe('minecraft:dirt');
        });

        it('keeps a crop on a host that answers no tags at all', () => {
            const harness = bindFamily(soilFamily, 'minecraft:farmland');
            harness.dimension.set(origin, 'minecraft:farmland', { moisturized_amount: 0 });
            harness.dimension.set({ x: 0, y: 5, z: 0 }, 'minecraft:wheat', { growth: 3 });

            harness.randomTick(origin);

            expect(harness.dimension.identifierAt(origin)).toBe('minecraft:farmland');
        });
    });

    it('turns back to dirt when something lands on it', () => {
        const harness = bindFamily(soilFamily, 'minecraft:farmland');
        harness.dimension.set(origin, 'minecraft:farmland', { moisturized_amount: 7 });

        harness.fallOn(origin, 3);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:dirt');
    });
});

describe('soilFamily: grass', () => {
    /** Java's three `nextInt` draws of one spread attempt, for an offset across, down and along z. */
    const attempt = (dx: -1 | 0 | 1, dy: -3 | -2 | -1 | 0 | 1, dz: -1 | 0 | 1): number[] => [
        (dx + 1.5) / 3,
        (dy + 3.5) / 5,
        (dz + 1.5) / 3
    ];

    it('spreads onto lit dirt diagonally below it, where no face neighbor is dirt', () => {
        const harness = bindFamily(soilFamily, 'minecraft:grass_block');
        const target = { x: origin.x + 1, y: origin.y - 1, z: origin.z + 1 };
        harness.dimension.set(origin, 'minecraft:grass_block');
        harness.dimension.set(target, 'minecraft:dirt');
        harness.dimension.setLight({ ...origin, y: origin.y + 1 }, 15);
        harness.dimension.queueRandom(
            ...attempt(1, -1, 1),
            ...attempt(0, 1, 0),
            ...attempt(0, 1, 0),
            ...attempt(0, 1, 0)
        );

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt(target)).toBe('minecraft:grass_block');
    });

    it('spreads nothing below light 9, and onto no dirt under water', () => {
        const harness = bindFamily(soilFamily, 'minecraft:mycelium');
        const target = { x: origin.x + 1, y: origin.y, z: origin.z };
        harness.dimension.set(origin, 'minecraft:mycelium');
        harness.dimension.set(target, 'minecraft:dirt');
        harness.dimension.setLight({ ...origin, y: origin.y + 1 }, 8);
        harness.dimension.queueRandom(...attempt(1, 0, 0));
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(target)).toBe('minecraft:dirt');

        harness.dimension.setLight({ ...origin, y: origin.y + 1 }, 15);
        harness.dimension.set({ ...target, y: target.y + 1 }, 'minecraft:flowing_water', { liquid_depth: 3 });
        harness.dimension.queueRandom(...[0, 1, 2, 3].flatMap(() => attempt(1, 0, 0)));
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(target)).toBe('minecraft:dirt');
    });

    it('dies under a waterlogged block and lives under a dry one, and spreads under neither wet', () => {
        const harness = bindFamily(soilFamily, 'minecraft:grass_block');
        const above = { ...origin, y: origin.y + 1 };
        // A fence lets light through, as its block properties say.
        harness.dimension.defineLightDampening('minecraft:oak_fence', 0);
        harness.dimension.set(origin, 'minecraft:grass_block');
        harness.dimension.set(above, 'minecraft:oak_fence');
        harness.dimension.setLight(above, 0);
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:grass_block');

        harness.dimension.setLiquid(above, 'minecraft:water', { liquid_depth: 0 });
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:dirt');

        const target = { x: origin.x + 1, y: origin.y, z: origin.z };
        const spreading = bindFamily(soilFamily, 'minecraft:grass_block');
        spreading.dimension.defineLightDampening('minecraft:oak_fence', 0);
        spreading.dimension.set(origin, 'minecraft:grass_block');
        spreading.dimension.set(target, 'minecraft:dirt');
        spreading.dimension.set({ ...target, y: target.y + 1 }, 'minecraft:oak_fence');
        spreading.dimension.setLiquid({ ...target, y: target.y + 1 }, 'minecraft:flowing_water', { liquid_depth: 2 });
        spreading.dimension.setLight({ ...origin, y: origin.y + 1 }, 15);
        spreading.dimension.queueRandom(...[0, 1, 2, 3].flatMap(() => attempt(1, 0, 0)));
        spreading.randomTick(origin);
        expect(spreading.dimension.identifierAt(target)).toBe('minecraft:dirt');
    });

    it('reads the block above each checked block once, and no liquid under an opaque one', () => {
        // A flat world's lawn: grass over two layers of dirt over bedrock, open to the sky.
        const harness = bindFamily(soilFamily, 'minecraft:grass_block');
        for (let x = -1; x <= 1; x += 1) {
            for (let z = -1; z <= 1; z += 1) {
                harness.dimension.set({ x, y: origin.y, z }, 'minecraft:grass_block');
                harness.dimension.set({ x, y: origin.y - 1, z }, 'minecraft:dirt');
                harness.dimension.set({ x, y: origin.y - 2, z }, 'minecraft:dirt');
                harness.dimension.set({ x, y: origin.y - 3, z }, 'minecraft:bedrock');
            }
        }
        harness.dimension.setLight({ ...origin, y: origin.y + 1 }, 15);
        // Two attempts land on dirt under more soil, one on bedrock and one in the air.
        harness.dimension.queueRandom(
            ...attempt(1, -1, 0),
            ...attempt(0, -2, 1),
            ...attempt(-1, -3, 0),
            ...attempt(0, 1, 0)
        );
        const blockReads = vi.spyOn(harness.dimension, 'getBlock');
        const liquidReads = vi.spyOn(harness.dimension, 'getLiquid');

        harness.randomTick(origin);

        // The block above the grass, the four attempts, and the block above each dirt target.
        expect(blockReads).toHaveBeenCalledTimes(1 + 4 + 2);
        // Only the open air above the grass is asked for water; soil above dirt is opaque.
        expect(liquidReads).toHaveBeenCalledTimes(1);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:grass_block');
        expect(harness.dimension.identifierAt({ x: 1, y: origin.y - 1, z: 0 })).toBe('minecraft:dirt');
        expect(harness.dimension.identifierAt({ x: 0, y: origin.y - 2, z: 1 })).toBe('minecraft:dirt');
    });

    /** Java's `SpreadingSnowyBlock.randomTick`, over whole blocks and with nothing kept between reads. */
    const tickPlainly = (world: VoxelDimension, at: BlockPosition): void => {
        const survives = (position: BlockPosition): boolean => {
            const above = world.getBlock(offset(position, 'up'));
            if (above === undefined) return true;
            if (above.identifier === 'minecraft:snow_layer' && above.states['height'] === 0) return true;
            const fluid = fluidAt(world, above.position);
            return !(fluid?.kind === 'water' && fluid.source) && world.lightDampeningOf(above) < 15;
        };
        const { identifier } = world.block(at);
        if (!survives(at)) {
            world.setBlock(at, 'minecraft:dirt');
            return;
        }
        if (world.lightLevel(offset(at, 'up')) < 9) return;
        for (let tries = 0; tries < 4; tries += 1) {
            const target = {
                x: at.x + Math.floor(world.random() * 3) - 1,
                y: at.y + Math.floor(world.random() * 5) - 3,
                z: at.z + Math.floor(world.random() * 3) - 1
            };
            if (world.getBlock(target)?.identifier !== 'minecraft:dirt' || !survives(target)) continue;
            if (fluidAt(world, offset(target, 'up'))?.kind !== 'water') world.setBlock(target, identifier);
        }
    };

    it('ticks random ground as the plain rule does, whichever way the host reads a block', () => {
        const kinds: readonly (readonly [string, BlockStates])[] = [
            [AIR, {}],
            ['minecraft:dirt', {}],
            ['minecraft:dirt', {}],
            ['minecraft:grass_block', {}],
            ['minecraft:mycelium', {}],
            ['minecraft:stone', {}],
            ['minecraft:short_grass', {}],
            ['minecraft:oak_fence', {}],
            ['minecraft:seagrass', { sea_grass_type: 'default' }],
            ['minecraft:snow_layer', { height: 0 }],
            ['minecraft:snow_layer', { height: 4 }],
            ['minecraft:water', { liquid_depth: 0 }],
            ['minecraft:flowing_water', { liquid_depth: 3 }]
        ];
        const cells: BlockPosition[] = [];
        for (let y = 0; y < 6; y += 1)
            for (let x = 0; x < 4; x += 1) for (let z = 0; z < 4; z += 1) cells.push({ x, y, z });

        const dice = createVoxelWorld().overworld;
        let died = 0;
        let spread = 0;
        for (let ground = 0; ground < 40; ground += 1) {
            const plain = createVoxelWorld().overworld;
            const whole = bindFamily(soilFamily, 'minecraft:grass_block');
            const shared = bindFamily(soilFamily, 'minecraft:grass_block');
            shared.dimension.shareStates();
            const worlds = [plain, whole.dimension, shared.dimension];
            for (const world of worlds) {
                for (const clear of ['short_grass', 'oak_fence', 'seagrass', 'snow_layer', 'water', 'flowing_water']) {
                    world.defineLightDampening(`minecraft:${clear}`, 0);
                }
            }
            for (const at of cells) {
                const [identifier, states] = kinds[Math.floor(dice.random() * kinds.length)]!;
                const light = Math.floor(dice.random() * 16);
                const wet = dice.random() < 0.2;
                for (const world of worlds) {
                    world.set(at, identifier, states);
                    world.setLight(at, light);
                    if (wet) world.setLiquid(at, 'minecraft:water', { liquid_depth: 0 });
                }
            }

            const standing = (world: VoxelDimension): string[] => cells.map((at) => world.identifierAt(at));
            const before = standing(plain);
            for (const at of cells) {
                if (!['minecraft:grass_block', 'minecraft:mycelium'].includes(plain.identifierAt(at))) continue;
                tickPlainly(plain, at);
                whole.randomTick(at);
                shared.randomTick(at);
            }

            const after = standing(plain);
            expect(standing(whole.dimension)).toEqual(after);
            expect(standing(shared.dimension)).toEqual(after);
            // The same number of draws was made, so the next one is the same.
            const next = plain.random();
            expect(whole.dimension.random()).toBe(next);
            expect(shared.dimension.random()).toBe(next);
            died += after.filter((name, cell) => name === 'minecraft:dirt' && before[cell] !== name).length;
            spread += after.filter((name, cell) => before[cell] === 'minecraft:dirt' && before[cell] !== name).length;
        }
        expect(died).toBeGreaterThan(0);
        expect(spread).toBeGreaterThan(0);
    });

    it('dies under an opaque block and a water source, and lives under a single snow layer', () => {
        const harness = bindFamily(soilFamily, 'minecraft:grass_block');
        const above = { ...origin, y: origin.y + 1 };
        harness.dimension.set(origin, 'minecraft:grass_block');
        harness.dimension.set(above, 'minecraft:snow_layer', { height: 0 });
        harness.dimension.setLight(above, 0);
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:grass_block');

        harness.dimension.set(above, 'minecraft:water', { liquid_depth: 0 });
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:dirt');

        harness.dimension.set(origin, 'minecraft:grass_block');
        harness.dimension.set(above, 'minecraft:stone');
        harness.randomTick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:dirt');
    });
});

describe('iceFamily', () => {
    it('leaves water behind for a plain tool and comes away whole to silk touch', () => {
        const harness = bindFamily(iceFamily, 'minecraft:ice');
        harness.dimension.set(origin, 'minecraft:ice');

        harness.breakBlock(origin, { itemStack: heldItem('minecraft:diamond_pickaxe') });

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:water');
        expect(harness.dimension.drops).toEqual([]);

        harness.dimension.set(origin, 'minecraft:ice');
        harness.breakBlock(origin, { itemStack: silkTouchTool() });

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([{ identifier: 'minecraft:ice', count: 1 }]);
    });

    it('melts to water in the light', () => {
        const harness = bindFamily(iceFamily, 'minecraft:ice');
        harness.dimension.set(origin, 'minecraft:ice');

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:water');
    });

    it('stays frozen in the dark', () => {
        const harness = bindFamily(iceFamily, 'minecraft:ice');
        harness.dimension.set(origin, 'minecraft:ice');
        harness.dimension.setLight({ x: 0, y: 5, z: 0 }, MELT_LIGHT - 1);

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:ice');
    });

    it('ages frosted ice through its four stages before it melts', () => {
        const harness = bindFamily(iceFamily, 'minecraft:frosted_ice');
        harness.dimension.set(origin, 'minecraft:frosted_ice', { age: 0 });

        harness.randomTicks(origin, 3);

        expect(harness.dimension.stateAt(origin, 'age')).toBe(3);

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:water');
    });
});

describe('brittleIceFamily', () => {
    const BRITTLE_ICE = 'minecraft:brittle_ice';
    const ZOMBIE = { identifier: 'minecraft:zombie', position: origin };

    /** Brittle ice at the origin, in a world whose ticks the test keeps track of. */
    const brittleIce = (age = 0) => {
        const harness = bindFamily(brittleIceFamily, BRITTLE_ICE);
        const queued = new Set<string>();
        Object.assign(harness.dimension, {
            hasScheduledTick: ({ x, y, z }: { x: number; y: number; z: number }) => queued.has(`${x},${y},${z}`)
        });
        harness.dimension.set(origin, BRITTLE_ICE, { age });
        /** Runs the queued tick at a position, which takes it off the queue. */
        const runTick = ({ x, y, z } = origin) => queued.delete(`${x},${y},${z}`);
        const scheduleTick = harness.dimension.scheduleTick.bind(harness.dimension);
        Object.assign(harness.dimension, {
            scheduleTick: (position: { x: number; y: number; z: number }, delay: number) => {
                queued.add(`${position.x},${position.y},${position.z}`);
                scheduleTick(position, delay);
            }
        });
        return { harness, runTick };
    };

    it('cracks a stage under a player, with the crack sound, and waits out its tick before the next', () => {
        const { harness, runTick } = brittleIce();

        harness.standOn(origin);
        expect(harness.dimension.stateAt(origin, 'age')).toBe(1);
        expect(harness.dimension.sounds.map((sound) => sound.name)).toEqual([BRITTLE_ICE_CRACK_SOUND]);
        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: BRITTLE_ICE_TICK_DELAY }]);
        // Neighbors hear nothing of a crack, which Java writes for the clients alone.
        expect(harness.dimension.notified).toEqual([]);

        harness.standOn(origin);
        expect(harness.dimension.stateAt(origin, 'age')).toBe(1);

        runTick();
        harness.standOn(origin);
        expect(harness.dimension.stateAt(origin, 'age')).toBe(2);
    });

    it('breaks into air with no drop after its last stage, and cracks the brittle ice beside it', () => {
        const { harness } = brittleIce(3);
        const east = { ...origin, x: origin.x + 1 };
        const below = { ...origin, y: origin.y - 1 };
        harness.dimension.set(east, BRITTLE_ICE, { age: 0 });
        harness.dimension.set(below, BRITTLE_ICE, { age: 3 });

        harness.standOn(origin);

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
        expect(harness.dimension.drops).toEqual([]);
        expect(harness.dimension.stateAt(east, 'age')).toBe(1);
        // A neighbor at its last stage breaks too, but breaks nothing further.
        expect(harness.dimension.identifierAt(below)).toBe(AIR);
        expect(harness.dimension.scheduled).toEqual([
            { position: east, delay: BRITTLE_ICE_TICK_DELAY },
            { position: origin, delay: BRITTLE_ICE_TICK_DELAY }
        ]);
    });

    it('takes no crack from an entity walking into it, only from one standing on it', () => {
        const { harness } = brittleIce();

        harness.stepOn(origin);

        expect(harness.dimension.stateAt(origin, 'age')).toBe(0);
    });

    it('cracks under a mob only while mobGriefing holds', () => {
        for (const griefing of [true, false]) {
            const { harness } = brittleIce();
            Object.assign(harness.dimension, { mobGriefing: () => griefing });

            harness.standOn(origin, ZOMBIE);

            expect(harness.dimension.stateAt(origin, 'age')).toBe(griefing ? 1 : 0);
        }
    });

    it('cracks under a player whatever mobGriefing says', () => {
        const { harness } = brittleIce();
        Object.assign(harness.dimension, { mobGriefing: () => false });

        harness.standOn(origin);

        expect(harness.dimension.stateAt(origin, 'age')).toBe(1);
    });

    it('holds up a living entity in #minecraft:does_not_break_brittle_ice', () => {
        const { harness } = brittleIce();
        Object.assign(harness.dimension, {
            hasEntityTag: (identifier: string, tag: string) =>
                tag === DOES_NOT_BREAK_BRITTLE_ICE_TAG && identifier === 'minecraft:stray'
        });

        harness.standOn(origin, { identifier: 'minecraft:stray', position: origin });
        expect(harness.dimension.stateAt(origin, 'age')).toBe(0);

        harness.standOn(origin, ZOMBIE);
        expect(harness.dimension.stateAt(origin, 'age')).toBe(1);
    });

    it('drops itself only to a silk touch tool', () => {
        const { harness } = brittleIce();
        harness.breakBlock(origin, { itemStack: heldItem('minecraft:diamond_pickaxe') });
        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
        expect(harness.dimension.drops).toEqual([]);

        harness.dimension.set(origin, BRITTLE_ICE);
        harness.breakBlock(origin, { itemStack: silkTouchTool() });
        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([{ identifier: BRITTLE_ICE, count: 1 }]);
    });
});

describe('snowFamily', () => {
    it('drops one snowball per layer', () => {
        const harness = bindFamily(snowFamily, 'minecraft:snow_layer');
        harness.dimension.set(origin, 'minecraft:snow_layer', { height: 3, covered_bit: false });

        harness.breakBlock(origin);

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:snowball', count: 4 }
        ]);
    });

    it('melts in the light', () => {
        const harness = bindFamily(snowFamily, 'minecraft:snow_layer');
        harness.dimension.set(origin, 'minecraft:snow_layer', { height: 0, covered_bit: false });

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
    });
});

describe('dripstoneFamily', () => {
    const dripstone = 'minecraft:pointed_dripstone';
    const above = { x: 0, y: 5, z: 0 };
    const below = { x: 0, y: 3, z: 0 };

    it('keeps a stalagmite standing on the block below it', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(below, 'minecraft:dripstone_block');
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });

        harness.neighborChanged(origin, 'up');

        expect(harness.dimension.identifierAt(origin)).toBe(dripstone);
        expect(harness.dimension.drops).toEqual([]);
    });

    it('keeps a stalactite hanging from a stalactite above it', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(above, dripstone, { dripstone_thickness: 'base', hanging: true });
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });

        harness.neighborChanged(origin, 'up');

        expect(harness.dimension.identifierAt(origin)).toBe(dripstone);
    });

    it('pops a stalagmite a tick after its ground is gone', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(above, 'minecraft:dripstone_block');
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });

        harness.neighborChanged(origin, 'down');
        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: 1 }]);
        harness.tick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:air');
    });

    it('only rewrites the thickness of an unsupported stalagmite whose tip end changed, as Java does', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'merge', hanging: false });

        harness.neighborChanged(origin, 'up');

        expect(harness.dimension.identifierAt(origin)).toBe(dripstone);
        expect(harness.dimension.stateAt(origin, 'dripstone_thickness')).toBe('tip');
        expect(harness.dimension.scheduled).toEqual([]);
    });

    const lookingUp = { identifier: 'minecraft:player', position: { x: 0, y: 0, z: 0 }, pitch: -60 };
    const lookingDown = { ...lookingUp, pitch: 60 };
    const segment = (harness: ReturnType<typeof bindFamily>, y: number) => {
        const block = harness.block({ x: 0, y, z: 0 });
        return { identifier: block.identifier, ...block.states };
    };

    it('stands on the floor for a placer looking down and hangs from the ceiling for one looking up', () => {
        const floor = bindFamily(dripstoneFamily, dripstone);
        floor.dimension.set(below, 'minecraft:stone');
        floor.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });
        floor.place(origin, { placedBy: lookingDown, face: 'up' });
        expect(floor.block(origin).states).toMatchObject({ hanging: false, dripstone_thickness: 'tip' });

        const ceiling = bindFamily(dripstoneFamily, dripstone);
        ceiling.dimension.set(above, 'minecraft:stone');
        ceiling.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });
        ceiling.place(origin, { placedBy: lookingUp, face: 'down' });
        expect(ceiling.block(origin).states).toMatchObject({ hanging: true, dripstone_thickness: 'tip' });
    });

    it('stands on the only support there is for a placer whose pitch is unknown', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(below, 'minecraft:stone');
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });

        harness.place(origin, { placedBy: { identifier: 'minecraft:player', position: origin }, face: 'up' });

        expect(harness.block(origin).states).toMatchObject({ hanging: false });
    });

    it('points the other way when only that way has support', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(above, 'minecraft:stone');
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });

        harness.place(origin, { placedBy: lookingDown, face: 'north' });

        expect(harness.block(origin).states).toMatchObject({ hanging: true });
    });

    it('refuses a placement with nothing above or below to hold it', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });
        expect(harness.beforePlace(origin, 'north', lookingDown)).toBe(true);

        harness.dimension.set(above, 'minecraft:stone');
        expect(harness.beforePlace(origin, 'down', lookingUp)).toBe(false);
    });

    it('thickens a column from base to tip as segments join it', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set({ x: 0, y: 7, z: 0 }, 'minecraft:stone');
        for (const y of [6, 5, 4, 3]) {
            harness.dimension.set({ x: 0, y, z: 0 }, dripstone, { dripstone_thickness: 'tip', hanging: true });
        }

        for (const y of [3, 4, 5, 6]) harness.neighborChanged({ x: 0, y, z: 0 }, 'down');

        expect([6, 5, 4, 3].map((y) => harness.block({ x: 0, y, z: 0 }).states['dripstone_thickness'])).toEqual([
            'base',
            'middle',
            'frustum',
            'tip'
        ]);
    });

    it('keeps a tip from merging when its placer sneaks', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(above, 'minecraft:stone');
        harness.dimension.set(below, dripstone, { dripstone_thickness: 'tip', hanging: false });
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });

        harness.place(origin, { placedBy: lookingUp, face: 'down', sneaking: true });

        expect(segment(harness, 4)).toMatchObject({ hanging: true, dripstone_thickness: 'tip' });
    });

    it('merges a placed stalactite with the stalagmite tip it meets', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(above, 'minecraft:stone');
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');
        harness.dimension.set(below, dripstone, { dripstone_thickness: 'tip', hanging: false });
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });

        harness.place(origin, { placedBy: lookingUp, face: 'down' });
        harness.neighborChanged(below, 'up');

        expect(segment(harness, 4)).toMatchObject({ hanging: true, dripstone_thickness: 'merge' });
        expect(segment(harness, 3)).toMatchObject({ hanging: false, dripstone_thickness: 'merge' });
    });

    it('ignores a change beside a segment', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });

        harness.neighborChanged(origin, 'north');

        expect(harness.dimension.identifierAt(origin)).toBe(dripstone);
        expect(harness.dimension.scheduled).toEqual([]);
    });

    it('turns a stalactite whose ceiling is gone into falling blocks, down to its tip, on a scheduled tick', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        const top = { x: 0, y: 6, z: 0 };
        harness.dimension.set(top, dripstone, { dripstone_thickness: 'base', hanging: true });
        harness.dimension.set(above, dripstone, { dripstone_thickness: 'tip', hanging: true });
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: false });
        harness.dimension.set(below, 'minecraft:stone');

        harness.neighborChanged(top, 'up');
        expect(harness.dimension.scheduled).toEqual([{ position: top, delay: FALL_DELAY }]);
        expect(harness.dimension.identifierAt(top)).toBe(dripstone);
        expect(harness.dimension.entities).toEqual([]);

        harness.tick(top);

        expect(harness.dimension.identifierAt(top)).toBe(AIR);
        expect(harness.dimension.identifierAt(above)).toBe(AIR);
        // The stalagmite under the tip is not part of the falling column.
        expect(harness.dimension.identifierAt(origin)).toBe(dripstone);
        expect(harness.dimension.drops).toEqual([]);
        expect(
            harness.dimension.entities.map(({ identifier, position, data }) => ({ identifier, position, data }))
        ).toEqual([
            {
                identifier: 'minecraft:falling_block',
                position: { x: 0.5, y: 6, z: 0.5 },
                data: {
                    block: dripstone,
                    states: { dripstone_thickness: 'base', hanging: true },
                    breaks_on_landing: true
                }
            },
            {
                identifier: 'minecraft:falling_block',
                position: { x: 0.5, y: 5, z: 0.5 },
                data: {
                    block: dripstone,
                    states: { dripstone_thickness: 'tip', hanging: true },
                    breaks_on_landing: true,
                    hurts: { per_block: 6, max: 40, cause: 'stalactite' }
                }
            }
        ]);
    });

    it("sizes a long stalactite's tip damage by the column's length", () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        const thicknesses = ['base', 'middle', 'middle', 'middle', 'middle', 'middle', 'frustum', 'tip'];
        thicknesses.forEach((thickness, index) => {
            harness.dimension.set({ x: 0, y: 20 - index, z: 0 }, dripstone, {
                dripstone_thickness: thickness,
                hanging: true
            });
        });

        harness.tick({ x: 0, y: 20, z: 0 });

        expect(harness.dimension.entities).toHaveLength(8);
        expect(harness.dimension.entities.at(-1)?.data?.['hurts']).toEqual({
            per_block: 8,
            max: 40,
            cause: 'stalactite'
        });
    });

    it('drops a stalactite whose segment above was broken', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set({ x: 0, y: 6, z: 0 }, 'minecraft:stone');
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });

        harness.neighborChanged(origin, 'up');

        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: FALL_DELAY }]);
        expect(harness.dimension.drops).toEqual([]);
    });

    it('keeps a stalactite whose support came back before its tick', () => {
        const harness = bindFamily(dripstoneFamily, dripstone);
        harness.dimension.set(above, 'minecraft:stone');
        harness.dimension.set(origin, dripstone, { dripstone_thickness: 'tip', hanging: true });

        harness.tick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe(dripstone);
    });

    it('pops a sulfur spike a tick after its ground is gone, as Java does for pointed dripstone', () => {
        const harness = bindFamily(dripstoneFamily, 'minecraft:sulfur_spike');
        harness.dimension.set(below, 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:sulfur_spike', { dripstone_thickness: 'tip', hanging: false });

        harness.neighborChanged(origin, 'down');
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:sulfur_spike');

        harness.dimension.set(below, 'minecraft:air');
        harness.neighborChanged(origin, 'down');
        harness.tick(origin);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:air');
    });

    describe('an icicle', () => {
        const icicle = 'minecraft:icicle';
        const fresh = { dripstone_thickness: 'tip', hanging: false, attached_bit: false };

        it('hangs attached from a ceiling for a placer looking up, as IcicleBlock.getStateForPlacement places it', () => {
            const harness = bindFamily(dripstoneFamily, icicle);
            harness.dimension.set(above, 'minecraft:stone');
            harness.dimension.set(below, 'minecraft:stone');
            harness.dimension.set(origin, icicle, fresh);

            harness.place(origin, { placedBy: lookingUp, face: 'down' });

            expect(harness.block(origin).states).toMatchObject({ hanging: true, attached_bit: true });
        });

        it('is not attached when it hangs from another icicle, and keeps that as the column changes', () => {
            const harness = bindFamily(dripstoneFamily, icicle);
            harness.dimension.set({ x: 0, y: 6, z: 0 }, 'minecraft:stone');
            harness.dimension.set(above, icicle, { dripstone_thickness: 'tip', hanging: true, attached_bit: true });
            harness.dimension.set(origin, icicle, fresh);

            harness.place(origin, { placedBy: lookingUp, face: 'down' });
            expect(harness.block(origin).states).toMatchObject({ hanging: true, attached_bit: false });

            harness.neighborChanged(above, 'down');
            expect(harness.block(above).states).toMatchObject({ dripstone_thickness: 'frustum', attached_bit: true });
        });

        it('falls once its ceiling is gone and breaks for a fast trident', () => {
            const harness = bindFamily(dripstoneFamily, icicle);
            harness.dimension.set(origin, icicle, { dripstone_thickness: 'tip', hanging: true, attached_bit: true });

            harness.neighborChanged(origin, 'up');
            expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: FALL_DELAY }]);
            harness.tick(origin);
            expect(harness.dimension.identifierAt(origin)).toBe(AIR);

            harness.dimension.set(below, 'minecraft:stone');
            harness.dimension.set(origin, icicle, fresh);
            harness.projectileHit(origin, { projectile: 'minecraft:thrown_trident', speed: 2 });
            expect(harness.dimension.identifierAt(origin)).toBe(AIR);
        });

        describe('on a random tick, as IcicleBlock.randomTick', () => {
            const hangingTip = { dripstone_thickness: 'tip', hanging: true, attached_bit: true };
            const ceiling = { x: 0, y: 6, z: 0 };

            /** An icicle hanging from packed ice at `above`, with a tip at `origin` under it. */
            const twoLong = () => {
                const harness = bindFamily(dripstoneFamily, icicle);
                harness.dimension.set(ceiling, 'minecraft:packed_ice');
                harness.dimension.set(above, icicle, { ...hangingTip, dripstone_thickness: 'frustum' });
                harness.dimension.set(origin, icicle, { ...hangingTip, attached_bit: false });
                return harness;
            };

            it('grows its tip down from packed ice, drawing no coin for a stalagmite', () => {
                const harness = twoLong();
                harness.dimension.queueRandom(0, 0.9);

                harness.randomTick(above);

                expect(harness.dimension.identifierAt(below)).toBe(icicle);
                expect(harness.block(below).states).toMatchObject({ hanging: true, dripstone_thickness: 'tip' });
                expect(harness.dimension.identifierAt({ x: 0, y: 0, z: 0 })).toBe(AIR);
            });

            it('grows from nothing but packed ice, and not where it would melt', () => {
                const stone = twoLong();
                stone.dimension.set(ceiling, 'minecraft:stone');
                stone.dimension.queueRandom(0);
                stone.randomTick(above);
                expect(stone.dimension.identifierAt(below)).toBe(AIR);

                const lit = twoLong();
                lit.dimension.setBlockLight(above, 5);
                lit.dimension.queueRandom(0);
                lit.randomTick(above);
                expect(lit.dimension.identifierAt(below)).toBe(AIR);
                expect(lit.dimension.identifierAt(above)).toBe(icicle);
            });

            it('stops at its longest and does not merge with a tip pointing back at it', () => {
                const long = bindFamily(dripstoneFamily, icicle);
                long.dimension.set({ x: 0, y: 10, z: 0 }, 'minecraft:packed_ice');
                for (let y = 9; y >= 5; y -= 1) {
                    long.dimension.set({ x: 0, y, z: 0 }, icicle, { ...hangingTip, dripstone_thickness: 'middle' });
                }
                long.dimension.set({ x: 0, y: 5, z: 0 }, icicle, hangingTip);
                long.dimension.queueRandom(0);
                long.randomTick({ x: 0, y: 9, z: 0 });
                expect(long.dimension.identifierAt(origin)).toBe(AIR);

                const meeting = twoLong();
                meeting.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');
                meeting.dimension.set(below, icicle, {
                    dripstone_thickness: 'tip',
                    hanging: false,
                    attached_bit: true
                });
                meeting.dimension.queueRandom(0);
                meeting.randomTick(above);
                expect(meeting.block(origin).states).toMatchObject({ dripstone_thickness: 'tip', hanging: true });
                expect(meeting.block(below).states).toMatchObject({ dripstone_thickness: 'tip', hanging: false });
            });

            it('brings a lit segment below its first down as falling blocks, leaving the first', () => {
                const harness = twoLong();
                harness.dimension.setBlockLight(origin, 5);

                harness.randomTick(origin);

                expect(harness.dimension.identifierAt(origin)).toBe(AIR);
                expect(harness.dimension.identifierAt(above)).toBe(icicle);
                expect(harness.dimension.entities.map((entity) => entity.identifier)).toEqual([
                    'minecraft:falling_block'
                ]);

                const first = twoLong();
                first.dimension.setBlockLight(above, 15);
                first.randomTick(above);
                expect(first.dimension.identifierAt(above)).toBe(icicle);
                expect(first.dimension.entities).toEqual([]);
            });

            it('breaks a tip over magma with its drop, and melts a stalagmite where water evaporates', () => {
                const tip = twoLong();
                tip.dimension.set(below, 'minecraft:magma');
                tip.randomTick(origin);
                expect(tip.dimension.identifierAt(origin)).toBe(AIR);
                expect(tip.dimension.entities).toEqual([]);
                expect(tip.dimension.drops.map(({ drop }) => drop.identifier)).toEqual([icicle]);

                const stalagmite = bindFamily(dripstoneFamily, icicle);
                stalagmite.dimension.evaporatesWater = true;
                stalagmite.dimension.set(below, 'minecraft:stone');
                stalagmite.dimension.set(origin, icicle, { dripstone_thickness: 'frustum', hanging: false });
                stalagmite.dimension.set(above, icicle, { dripstone_thickness: 'tip', hanging: false });
                stalagmite.randomTick(origin);
                expect(stalagmite.dimension.identifierAt(origin)).toBe(icicle);
                stalagmite.randomTick(above);
                expect(stalagmite.dimension.identifierAt(above)).toBe(AIR);
            });
        });
    });

    it('grows a bud on a free face of a budding block', () => {
        const harness = bindFamily(dripstoneFamily, 'minecraft:budding_amethyst');
        harness.dimension.set(origin, 'minecraft:budding_amethyst');
        harness.dimension.queueRandom(0.01);

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt({ x: 0, y: 3, z: 0 })).toBe('minecraft:small_amethyst_bud');
        expect(harness.dimension.stateAt({ x: 0, y: 3, z: 0 }, 'minecraft:block_face')).toBe('down');
    });

    it('advances a bud to the next stage', () => {
        const harness = bindFamily(dripstoneFamily, 'minecraft:medium_amethyst_bud');
        harness.dimension.set(origin, 'minecraft:medium_amethyst_bud', { 'minecraft:block_face': 'up' });
        harness.dimension.queueRandom(0.01);

        harness.randomTick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:large_amethyst_bud');
    });

    it('drops four shards from a cluster', () => {
        const harness = bindFamily(dripstoneFamily, 'minecraft:amethyst_cluster');
        harness.dimension.set(origin, 'minecraft:amethyst_cluster', { 'minecraft:block_face': 'up' });

        harness.breakBlock(origin);

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:amethyst_shard', count: 4 }
        ]);
    });
});

describe('soilFamily placement', () => {
    it("turns farmland placed under a solid block to dirt, as Java's FarmBlock.getStateForPlacement does", () => {
        const harness = bindFamily(soilFamily, 'minecraft:farmland');
        harness.dimension.set({ x: 0, y: 5, z: 0 }, 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:farmland', { moisturized_amount: 0 });

        harness.place(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:dirt');
    });
});

describe('dripstoneFamily: a projectile', () => {
    const at = { x: 0, y: 1, z: 0 };

    it("breaks pointed dripstone only for a thrown trident faster than 0.6, as Java's SpeleothemBlock does", () => {
        const slow = bindFamily(dripstoneFamily, 'minecraft:pointed_dripstone');
        slow.dimension.set(at, 'minecraft:pointed_dripstone', { dripstone_thickness: 'tip', hanging: false });
        slow.projectileHit(at, { projectile: 'minecraft:thrown_trident', speed: 0.5 });
        expect(slow.dimension.identifierAt(at)).toBe('minecraft:pointed_dripstone');

        const arrow = bindFamily(dripstoneFamily, 'minecraft:pointed_dripstone');
        arrow.dimension.set(at, 'minecraft:pointed_dripstone', { dripstone_thickness: 'tip', hanging: false });
        arrow.projectileHit(at, { projectile: 'minecraft:arrow', speed: 2 });
        expect(arrow.dimension.identifierAt(at)).toBe('minecraft:pointed_dripstone');

        const trident = bindFamily(dripstoneFamily, 'minecraft:pointed_dripstone');
        trident.dimension.set(at, 'minecraft:pointed_dripstone', { dripstone_thickness: 'tip', hanging: false });
        trident.projectileHit(at, { projectile: 'minecraft:thrown_trident', speed: 2 });
        expect(trident.dimension.identifierAt(at)).toBe(AIR);
    });

    it('rings amethyst', () => {
        const harness = bindFamily(dripstoneFamily, 'minecraft:amethyst_block');
        harness.dimension.set(at, 'minecraft:amethyst_block');
        harness.projectileHit(at);
        expect(harness.dimension.sounds.map((sound) => sound.name)).toEqual([
            'block.amethyst_block.hit',
            'block.amethyst_block.chime'
        ]);
    });
});
