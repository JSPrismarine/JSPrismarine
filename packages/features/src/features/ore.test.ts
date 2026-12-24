import { describe, expect, it, vi } from 'vitest';
import type { MthTrig } from '@jsprismarine/math/javaMth';
import { ROUNDING_MTH_TRIG, TRUNCATING_MTH_TRIG } from '@jsprismarine/math/javaMth';
import type { RandomSource } from '@jsprismarine/worldgen';

import { WorldgenRandom } from '../placement/WorldgenRandom';
import type { BlockState } from '../world/BlockState';
import { blockState, blockStateKey } from '../world/BlockState';
import type { BlockNumbers, BlockPos, BulkBlockAccess, HeightmapType } from '../world/FeatureWorld';
import { createTestOracle, TestFeatureWorld } from '../world/TestFeatureWorld';
import { ore } from './ore';
import type { BlockReplacement } from './ruleTest';
import { parseBlockReplacements } from './ruleTest';

const f32 = Math.fround;
const AIR = blockState('minecraft:air');
const STONE = blockState('minecraft:stone');
const DEEPSLATE = blockState('minecraft:deepslate');
const GRANITE = blockState('minecraft:granite');
const TUFF = blockState('minecraft:tuff');

const oracle = createTestOracle({
    tags: {
        'minecraft:stone_ore_replaceables': ['minecraft:stone', 'minecraft:granite'],
        'minecraft:deepslate_ore_replaceables': ['minecraft:deepslate'],
        'minecraft:height_specific_ore_replaceables': ['minecraft:tuff']
    }
});

const tagMatch = (tag: string) => ({ predicate_type: 'minecraft:tag_match', tag });
/** The targets of vanilla's `ore_coal`, with the height that tells the ores in tuff apart moved into the test world. */
const COAL = parseBlockReplacements(
    [
        { target: tagMatch('minecraft:stone_ore_replaceables'), state: { Name: 'minecraft:coal_ore' } },
        { target: tagMatch('minecraft:deepslate_ore_replaceables'), state: { Name: 'minecraft:deepslate_coal_ore' } },
        {
            target: {
                predicate_type: 'minecraft:all_of',
                rules: [
                    { predicate_type: 'minecraft:height_match', min_inclusive: 25, max_inclusive: 2031 },
                    tagMatch('minecraft:height_specific_ore_replaceables')
                ]
            },
            state: { Name: 'minecraft:coal_ore' }
        },
        {
            target: tagMatch('minecraft:height_specific_ore_replaceables'),
            state: { Name: 'minecraft:deepslate_coal_ore' }
        }
    ],
    'test'
);

/** Takes whatever is there, air and the cells past the build height included. */
const ANYTHING = parseBlockReplacements(
    [{ target: { predicate_type: 'minecraft:always_true' }, state: { Name: 'minecraft:gravel' } }],
    'test'
);

/** A test world that also numbers its blocks, the way a server's decoration world does. */
class NumberedTestWorld extends TestFeatureWorld implements BulkBlockAccess {
    public readonly bulk = this;
    public readonly heightsAsked: number[] = [];
    public reads = 0;

    public constructor(
        fill: (x: number, y: number, z: number) => BlockState,
        extent: { center: BlockPos; radius: number },
        public readonly numbers: BlockNumbers = numberBlocks()
    ) {
        super({ minY: 0, height: 64, blocks: oracle });
        const { center, radius } = extent;
        for (let x = center.x - radius; x <= center.x + radius; x++) {
            for (let z = center.z - radius; z <= center.z + radius; z++) {
                for (let y = this.minY; y < this.minY + this.height; y++)
                    this.fill({ x, y, z }, { x, y, z }, fill(x, y, z));
            }
        }
    }

    public getNumber(x: number, y: number, z: number): number {
        this.reads++;
        return this.numbers.numberOf(this.getBlock({ x, y, z }));
    }

    public setNumber(x: number, y: number, z: number, number: number): boolean {
        return this.setBlock({ x, y, z }, this.numbers.stateOf(number), { postProcess: false });
    }

    public reachesHeight(
        heightmap: HeightmapType,
        y: number,
        minX: number,
        minZ: number,
        maxX: number,
        maxZ: number
    ): boolean {
        this.heightsAsked.push(y);
        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) if (this.getHeight(heightmap, x, z) >= y) return true;
        }
        return false;
    }
}

const numberBlocks = (): BlockNumbers => {
    const states: BlockState[] = [AIR];
    const numbers = new Map([[blockStateKey(AIR), 0]]);
    return {
        numberOf: (state) => {
            const key = blockStateKey(state);
            const number = numbers.get(key) ?? states.push(state) - 1;
            numbers.set(key, number);
            return number;
        },
        stateOf: (number) => states[number]!,
        isAir: (number) => oracle.isAir(states[number]!)
    };
};

/**
 * Java's `OreFeature.place` and `doPlace`, statement by statement, over a world read a state at a
 * time. What it writes is what any faster way of filling a vein has to write.
 */
const javaOre = (
    targets: readonly BlockReplacement[],
    size: number,
    discardChance: number,
    trig: MthTrig,
    world: TestFeatureWorld,
    random: RandomSource,
    origin: BlockPos
): boolean => {
    const angle = f32(random.nextFloat() * Math.PI);
    const spreadXY = f32(size / 8);
    const maxRadius = Math.ceil(f32(f32(f32(size / 16) * 2) + 1) / 2);
    const x0 = origin.x + Math.sin(angle) * spreadXY;
    const x1 = origin.x - Math.sin(angle) * spreadXY;
    const z0 = origin.z + Math.cos(angle) * spreadXY;
    const z1 = origin.z - Math.cos(angle) * spreadXY;
    const y0 = origin.y + random.nextIntBounded(3) - 2;
    const y1 = origin.y + random.nextIntBounded(3) - 2;
    const xStart = origin.x - Math.ceil(spreadXY) - maxRadius;
    const yStart = origin.y - 2 - maxRadius;
    const zStart = origin.z - Math.ceil(spreadXY) - maxRadius;
    const sizeXZ = 2 * (Math.ceil(spreadXY) + maxRadius);
    const sizeY = 2 * (2 + maxRadius);

    let reached = false;
    for (let x = xStart; x <= xStart + sizeXZ; x++) {
        for (let z = zStart; z <= zStart + sizeXZ; z++) reached ||= yStart <= world.getHeight('OCEAN_FLOOR_WG', x, z);
    }
    if (!reached) return false;

    const spheres = Array.from({ length: size }, (_, index) => {
        const step = f32(index / size);
        const scale = (random.nextDouble() * size) / 16;
        return {
            x: x0 + (x1 - x0) * step,
            y: y0 + (y1 - y0) * step,
            z: z0 + (z1 - z0) * step,
            radius: (f32(trig.sin(f32(f32(Math.PI) * step)) + 1) * scale + 1) / 2
        };
    });
    for (const [index, first] of spheres.entries()) {
        for (const second of spheres.slice(index + 1)) {
            if (first.radius <= 0 || second.radius <= 0) continue;
            const dr = first.radius - second.radius;
            const distance = (first.x - second.x) ** 2 + (first.y - second.y) ** 2 + (first.z - second.z) ** 2;
            if (dr * dr > distance) (dr > 0 ? second : first).radius = -1;
        }
    }

    const tested = new Set<number>();
    let placed = 0;
    for (const { x: centerX, y: centerY, z: centerZ, radius } of spheres) {
        if (radius < 0) continue;
        const minX = Math.max(Math.floor(centerX - radius), xStart);
        const minY = Math.max(Math.floor(centerY - radius), yStart);
        const minZ = Math.max(Math.floor(centerZ - radius), zStart);
        for (let x = minX; x <= Math.max(Math.floor(centerX + radius), minX); x++) {
            for (let y = minY; y <= Math.max(Math.floor(centerY + radius), minY); y++) {
                for (let z = minZ; z <= Math.max(Math.floor(centerZ + radius), minZ); z++) {
                    const xd = (x + 0.5 - centerX) / radius;
                    const yd = (y + 0.5 - centerY) / radius;
                    const zd = (z + 0.5 - centerZ) / radius;
                    if (xd * xd + yd * yd + zd * zd >= 1 || y < world.minY || y >= world.minY + world.height) continue;
                    const key = x - xStart + (y - yStart) * sizeXZ + (z - zStart) * sizeXZ * sizeY;
                    if (tested.has(key)) continue;
                    tested.add(key);

                    const touchesAir = () =>
                        [
                            { x, y: y - 1, z },
                            { x, y: y + 1, z },
                            { x, y, z: z - 1 },
                            { x, y, z: z + 1 },
                            { x: x - 1, y, z },
                            { x: x + 1, y, z }
                        ].some((neighbor) => oracle.isAir(world.getBlock(neighbor)));
                    const existing = world.getBlock({ x, y, z });
                    const taker = targets.find(({ target }) => {
                        if (!target(oracle, existing, { x, y, z }, random)) return false;
                        if (discardChance <= 0) return true;
                        if (discardChance < 1 && random.nextFloat() >= discardChance) return true;
                        return !touchesAir();
                    });
                    if (taker === undefined) continue;
                    world.setBlock({ x, y, z }, taker.state, { postProcess: false });
                    placed++;
                }
            }
        }
    }
    return placed > 0;
};

/** Stone over deepslate with granite, tuff and pockets of air, and a floor that falls away to one side. */
const terrain = (x: number, y: number, z: number): BlockState => {
    if (y > 40 + (x >> 2)) return AIR;
    const noise = Math.imul(x * 73 + y * 179 + z * 283, 0x9e3779b1) >>> 28;
    if (noise === 0) return AIR;
    if (noise === 1) return GRANITE;
    if (noise < 5) return TUFF;
    return y < 24 ? DEEPSLATE : STONE;
};

/** What a vein leaves: whether it says it placed anything, its writes, and where its stream stands. */
const outcome = (
    place: (world: TestFeatureWorld, random: RandomSource) => boolean,
    world: NumberedTestWorld,
    seed: bigint
) => {
    const random = new WorldgenRandom(seed);
    const placed = place(world, random);
    return { placed, writes: world.writes, state: random.saveState() };
};

/** In the middle of the ground, across its lowest and its highest block, and far from the origin. */
const ORIGINS: readonly BlockPos[] = [
    { x: 5, y: 26, z: -9 },
    { x: -1_300_007, y: 2, z: 13 },
    { x: 21_000_003, y: 41, z: -21_000_011 },
    { x: 100, y: 65, z: 0 }
];

describe('an ore vein against Java’s own steps', () => {
    it.each([
        { size: 0, trig: TRUNCATING_MTH_TRIG },
        { size: 4, trig: TRUNCATING_MTH_TRIG },
        { size: 9, trig: TRUNCATING_MTH_TRIG },
        { size: 17, trig: ROUNDING_MTH_TRIG },
        { size: 33, trig: TRUNCATING_MTH_TRIG }
    ])('writes the same blocks in the same order for a vein of $size, by state and by number', ({ size, trig }) => {
        let written = 0;
        for (const { targets, discardChance } of [
            { targets: COAL, discardChance: 0 },
            { targets: COAL, discardChance: 0.5 },
            { targets: COAL, discardChance: 1 },
            { targets: ANYTHING, discardChance: 0.5 }
        ]) {
            const feature = ore(targets, size, discardChance, trig);
            for (const [index, origin] of ORIGINS.entries()) {
                const extent = { center: origin, radius: 9 };
                const seed = BigInt(size * 100 + index);
                const expected = outcome(
                    (world, random) => javaOre(targets, size, discardChance, trig, world, random, origin),
                    new NumberedTestWorld(terrain, extent),
                    seed
                );
                const byNumber = new NumberedTestWorld(terrain, extent);
                const byState = Object.assign(new NumberedTestWorld(terrain, extent), { bulk: undefined });

                expect(outcome((world, random) => feature.place(world, random, origin), byNumber, seed)).toEqual(
                    expected
                );
                expect(outcome((world, random) => feature.place(world, random, origin), byState, seed)).toEqual(
                    expected
                );
                written += expected.writes.length;
            }
        }
        expect(written > 0).toBe(size > 0);
    });

    it('draws for a target whose test draws, block by block', () => {
        const targets = parseBlockReplacements(
            [
                {
                    target: {
                        predicate_type: 'minecraft:random_block_match',
                        block: 'minecraft:stone',
                        probability: 0.5
                    },
                    state: { Name: 'minecraft:iron_ore' }
                },
                { target: tagMatch('minecraft:stone_ore_replaceables'), state: { Name: 'minecraft:gold_ore' } }
            ],
            'test'
        );
        const origin = { x: 5, y: 26, z: -9 };
        const expected = outcome(
            (world, random) => javaOre(targets, 17, 0, TRUNCATING_MTH_TRIG, world, random, origin),
            new NumberedTestWorld(terrain, { center: origin, radius: 9 }),
            7n
        );
        expect(new Set(expected.writes.map(({ state }) => state.name)).size).toBe(2);
        expect(
            outcome(
                (world, random) => ore(targets, 17, 0).place(world, random, origin),
                new NumberedTestWorld(terrain, { center: origin, radius: 9 }),
                7n
            )
        ).toEqual(expected);
    });

    it.each([15, 16, 40])('takes %i targets, of which only the last one takes the stone', (count) => {
        const targets = parseBlockReplacements(
            Array.from({ length: count }, (_, index) => ({
                target: tagMatch(index < count - 1 ? 'example:nothing' : 'minecraft:stone_ore_replaceables'),
                state: { Name: `example:ore_${index}` }
            })),
            'test'
        );
        const origin = { x: 5, y: 30, z: -9 };
        const world = new NumberedTestWorld(terrain, { center: origin, radius: 9 });
        expect(ore(targets, 17, 0).place(world, new WorldgenRandom(7n), origin)).toBe(true);
        expect(new Set(world.writes.map(({ state }) => state.name))).toEqual(new Set([`example:ore_${count - 1}`]));
    });
});

describe('an ore vein in a world that numbers its blocks', () => {
    const origin = { x: 3, y: 30, z: 3 };
    const extent = { center: origin, radius: 9 };

    it('tests a block once for all of its veins, and again in a world with other numbers', () => {
        const hasTag = vi.spyOn(oracle, 'hasTag');
        try {
            const feature = ore(COAL, 17, 0);
            const world = new NumberedTestWorld(() => STONE, extent);
            feature.place(world, new WorldgenRandom(1n), origin);
            feature.place(new NumberedTestWorld(() => STONE, extent, world.numbers), new WorldgenRandom(2n), origin);
            // Stone against both targets, then the coal ore the second vein may meet.
            const asked = hasTag.mock.calls.length;
            expect(asked).toBe(COAL.length);

            // The same numbers in other hands: what was stone's is granite's here.
            const other = new NumberedTestWorld(() => DEEPSLATE, extent);
            feature.place(other, new WorldgenRandom(1n), origin);
            expect(other.writes.length).toBeGreaterThan(0);
            expect(new Set(other.writes.map(({ state }) => state.name))).toEqual(
                new Set(['minecraft:deepslate_coal_ore'])
            );
            expect(hasTag.mock.calls.length).toBe(asked + COAL.length);
        } finally {
            hasTag.mockRestore();
        }
    });

    it('reads no block and draws no sphere where the sea floor lies below the whole vein', () => {
        const world = new NumberedTestWorld((_x, y) => (y < 10 ? STONE : AIR), extent);
        const random = new WorldgenRandom(4n);
        expect(ore(COAL, 17, 0).place(world, random, origin)).toBe(false);
        expect(world.reads).toBe(0);
        // The box starts two blocks and the largest radius under the origin.
        expect(world.heightsAsked).toEqual([origin.y - 2 - 2]);

        const expected = new WorldgenRandom(4n);
        expected.nextFloat();
        expected.nextIntBounded(3);
        expected.nextIntBounded(3);
        expect(random.saveState()).toEqual(expected.saveState());
    });
});
