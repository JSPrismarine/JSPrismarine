/**
 * The buffer a chunk's terrain is written into, and the merge of feature patches over it.
 */
import type { BlockOracle, BlockState } from '@jsprismarine/features';
import { WorldgenRandom } from '@jsprismarine/features';
import type { ChunkTerrain } from '@jsprismarine/worldgen';
import { describe, expect, it } from 'vitest';

import type {
    ApplyPatchOptions,
    RegionBlock,
    RegionBlockEntity,
    RegionBlockPosition,
    RegionChunkPatch,
    RegionEntitySpawn,
    RegionFluidTick
} from './GenerationRegion';
import { GenerationRegion, PackedBlockWrites, packWritePosition, paletteKeyOf } from './GenerationRegion';
import { VIEW_OPTIONS, contentsOf, patchOf, terrainTile, writesOf } from './featureView.test-utils';
import { createJavaBlockOracle } from './javaBlockOracle';

const STONE: BlockState = { name: 'minecraft:stone', properties: {} };
const AIR: BlockState = { name: 'minecraft:air', properties: {} };
const CAVE_AIR = 'minecraft:cave_air';
const { blocks: BLOCKS } = VIEW_OPTIONS;

describe('applyPatch', () => {
    it("carries a terrain tile's fluid ticks across a thread and into the region built from it", () => {
        const tile = terrainTile(1, -2);
        tile.markForPostProcessing(20, 10, -30);
        tile.markForPostProcessing(21, 11, -29);
        // Outside the tile: nothing there to tick, as Java's region drops a write it does not hold.
        tile.markForPostProcessing(40, 10, -30);

        const fromInput = GenerationRegion.adopt(structuredClone(tile.workerInput()), BLOCKS);
        const transferred = tile.transfer();
        const fromTransfer = GenerationRegion.adopt(
            structuredClone(transferred.payload, { transfer: [...transferred.transferList] }),
            BLOCKS
        );
        const expected = [
            { x: 20, y: 10, z: -30, postProcess: true },
            { x: 21, y: 11, z: -29, postProcess: true }
        ];
        expect(fromInput.centerFluidTicks()).toEqual(expected);
        expect(fromTransfer.centerFluidTicks()).toEqual(expected);

        expect(fromTransfer.copy().centerFluidTicks()).toEqual(expected);
    });

    it('does not let a patch drop grass or leaf litter over a block it never saw', () => {
        const patch = patchOf([1, 0], [1, 0], (view) => {
            view.write(16, 64, 8, { name: 'minecraft:leaf_litter', properties: {} });
            view.write(16, 65, 8, AIR);
        });

        // Another chunk's tree stands here, which the patch was drawn without.
        const destination = terrainTile(1, 0);
        for (const y of [64, 65]) destination.writeName(16, y, 8, 'minecraft:oak_log');
        destination.applyPatch(patch);

        expect(destination.stateAt(16, 64, 8).name).toBe('minecraft:oak_log');
        // Air is a carve, not ground cover, and still goes through.
        expect(destination.stateAt(16, 65, 8).name).toBe('minecraft:air');
    });

    it('does not let a patch drop leaf litter into another chunk tree leaves, as Java never places it there', () => {
        // Java's `PlaceOnGroundDecorator` places only where the block is air or a vine, and a tree
        // that grows later replaces litter through `#replaceable_by_trees`, so leaves win either way.
        const patch = patchOf([1, 0], [1, 0], (view) =>
            view.write(16, 117, 8, { name: 'minecraft:leaf_litter', properties: {} })
        );

        const destination = terrainTile(1, 0);
        destination.writeName(16, 117, 8, 'minecraft:oak_leaves');
        destination.applyPatch(patch);

        expect(destination.stateAt(16, 117, 8).name).toBe('minecraft:oak_leaves');
    });

    it('checks each distinct block of a packed patch once, however many writes it has', () => {
        let tagChecks = 0;
        const destination = terrainTile(1, 0, {
            ...BLOCKS,
            hasTag: (...args) => {
                tagChecks++;
                return BLOCKS.hasTag(...args);
            }
        });
        const writes = 200;
        const positions = Uint32Array.from({ length: writes }, (_, index) =>
            packWritePosition(16 + (index % 16), 70 + (index >> 4), 8)
        );
        const slots = Uint16Array.from({ length: writes }, (_, index) => index % 2);
        const blocks = new PackedBlockWrites(
            [{ java: STONE }, { java: { name: 'minecraft:dirt', properties: {} } }],
            1,
            0,
            positions,
            slots
        );
        tagChecks = 0;

        destination.applyPatch({
            chunkX: 1,
            chunkZ: 0,
            blocks,
            blockEntityRemovals: [],
            blockEntities: [],
            entitySpawns: [],
            structureBlocks: []
        });

        expect(destination.stateAt(16, 70, 8).name).toBe('minecraft:stone');
        expect(destination.stateAt(17, 70, 8).name).toBe('minecraft:dirt');
        // One ground cover check per distinct block, not per write.
        expect(tagChecks).toBe(2);
    });

    it('takes away the block entity a patch wrote over', () => {
        const position = { x: 16, y: 64, z: 8 };
        const chest = patchOf([1, 0], [1, 0], (view) => {
            view.write(position.x, position.y, position.z, { name: 'minecraft:chest', properties: {} });
            view.setBlockEntity(position, { id: 'minecraft:chest' });
        });
        const destination = terrainTile(1, 0);
        destination.applyPatch(chest);
        expect(destination.centerBlockEntities()).toHaveLength(1);

        destination.applyPatch(patchOf([1, 0], [1, 0], (view) => view.write(16, 64, 8, STONE)));

        expect(destination.centerBlockEntities()).toHaveLength(0);
    });

    it('keeps a structure\u2019s blocks against a neighbor\u2019s patch at the merge', () => {
        // The fortress wall, written by this chunk's own pass.
        const own = patchOf([0, 0], [0, 0], (view) => {
            view.withStructureWrites(() => {
                view.write(4, 64, 4, { name: 'minecraft:nether_bricks', properties: {} });
                view.write(4, 65, 4, AIR);
            });
        });
        // The neighbor's quartz vein, decided against bare netherrack it saw where the wall is.
        const inbound = patchOf([1, 0], [0, 0], (view) => {
            const quartz = { name: 'minecraft:nether_quartz_ore', properties: {} };
            view.write(4, 64, 4, quartz);
            view.write(4, 65, 4, quartz);
            view.write(5, 64, 4, quartz);
        });

        const final = terrainTile(0, 0);
        final.applyPatch(own);
        final.applyPatch(inbound, { keep: own.structureBlocks });

        expect(final.stateAt(4, 64, 4).name).toBe('minecraft:nether_bricks');
        expect(final.stateAt(4, 65, 4).name).toBe('minecraft:air');
        // Beside the wall the vein lands as it would have.
        expect(final.stateAt(5, 64, 4).name).toBe('minecraft:nether_quartz_ore');
    });

    it('keeps a structure\u2019s block entity against a neighbor\u2019s write over it', () => {
        const chest = { name: 'minecraft:chest', properties: {} };
        const own = patchOf([0, 0], [0, 0], (view) => {
            view.withStructureWrites(() => {
                view.write(4, 64, 4, chest);
                view.setBlockEntity({ x: 4, y: 64, z: 4 }, { id: 'minecraft:chest' });
            });
        });
        // The neighbor put a chest there itself and then wrote over it, so its patch removes one.
        const inbound = patchOf([1, 0], [0, 0], (view) => {
            view.write(4, 64, 4, chest);
            view.setBlockEntity({ x: 4, y: 64, z: 4 }, { id: 'minecraft:chest' });
            view.write(4, 64, 4, STONE);
        });
        expect(inbound.blockEntityRemovals).toHaveLength(1);

        const final = terrainTile(0, 0);
        final.applyPatch(own);
        final.applyPatch(inbound, { keep: own.structureBlocks });

        expect(final.stateAt(4, 64, 4).name).toBe('minecraft:chest');
        expect(final.centerBlockEntities()).toHaveLength(1);
    });
});

/** Every kind of block a merge tells apart, some of them under two entries. */
const PALETTE: readonly RegionBlock[] = [
    ...[
        'minecraft:air',
        'minecraft:cave_air',
        'minecraft:water',
        'minecraft:stone',
        'minecraft:oak_log',
        'minecraft:oak_leaves',
        'minecraft:short_grass',
        'minecraft:poppy',
        'minecraft:chest'
    ].map((name) => ({ java: { name, properties: {} } })),
    { java: { name: 'minecraft:oak_log', properties: { axis: 'x' } } },
    { java: STONE, bedrock: { name: 'minecraft:stone', states: {} } },
    { java: AIR, bedrock: { name: 'minecraft:air', states: {} } },
    { java: { name: 'minecraft:short_grass', properties: {} }, bedrock: { name: 'minecraft:short_grass', states: {} } }
];

/** The heights of the merges below: one section, so that each patch can be checked on its own. */
const MERGE_BOUNDS = { minY: -64, height: 16 } as const;

/** A merge kept as one object per position: what the packed one has to come to. */
class PlainMerge {
    private readonly blocks = new Map<string, RegionBlock>();
    private readonly palette: RegionBlock[] = [{ java: AIR }];
    private readonly patchWritten = new Set<string>();
    private readonly blockEntities = new Map<string, RegionBlockEntity>();
    private readonly entitySpawns: RegionEntitySpawn[] = [];
    private readonly fluidTicks: RegionFluidTick[] = [];

    public constructor(private readonly oracle: BlockOracle) {}

    /** A position's name, or undefined outside chunk 0, 0. */
    private keyOf({ x, y, z }: RegionBlockPosition): string | undefined {
        const { minY, height } = MERGE_BOUNDS;
        return x >= 0 && x < 16 && z >= 0 && z < 16 && y >= minY && y < minY + height ? `${x},${y},${z}` : undefined;
    }

    private javaAt(key: string): BlockState {
        return this.blocks.get(key)?.java ?? AIR;
    }

    public apply(patch: RegionChunkPatch, { keep = [], yieldToEarlierWrites = false }: ApplyPatchOptions): void {
        const { oracle } = this;
        const isGroundCover = ({ name }: BlockState) => name === 'minecraft:short_grass' || name === 'minecraft:poppy';
        const dropped = new Set(keep.map((position) => this.keyOf(position)));
        const structure = new Set(patch.structureBlocks.map((position) => this.keyOf(position)));
        const writes = writesOf(patch);
        const yielded = writes
            .map((write) => this.keyOf(write))
            .filter(
                (key) =>
                    key !== undefined &&
                    yieldToEarlierWrites &&
                    this.patchWritten.has(key) &&
                    !structure.has(key) &&
                    !oracle.isAir(this.javaAt(key)) &&
                    !oracle.hasTag(this.javaAt(key), 'minecraft:replaceable_by_trees')
            );
        for (const key of yielded) dropped.add(key);

        for (const removal of patch.blockEntityRemovals) {
            const key = this.keyOf(removal);
            if (key !== undefined && !dropped.has(key)) this.blockEntities.delete(key);
        }
        for (const { block, ...position } of writes) {
            const key = this.keyOf(position);
            if (key === undefined || dropped.has(key)) continue;
            if (!this.palette.some((entry) => paletteKeyOf(entry) === paletteKeyOf(block))) this.palette.push(block);
            const existing = this.javaAt(key);
            const open = oracle.isAir(existing) || existing.name === 'minecraft:water' || isGroundCover(existing);
            if (block.bedrock === undefined && isGroundCover(block.java) && !open) continue;
            this.blocks.set(key, block);
            this.blockEntities.delete(key);
            this.patchWritten.add(key);
        }
        for (const blockEntity of patch.blockEntities) {
            const key = this.keyOf(blockEntity);
            if (key !== undefined && !dropped.has(key)) this.blockEntities.set(key, blockEntity);
        }
        this.entitySpawns.push(...patch.entitySpawns);
        this.fluidTicks.push(...(patch.fluidTicks ?? []));
    }

    /** The merge as {@link stateOf} reads a region. */
    public state(): ReturnType<typeof stateOf> {
        const { minY, height } = MERGE_BOUNDS;
        const slots = new Uint16Array(256 * height);
        const columnTops = new Int32Array(256).fill(minY - 1);
        const keys = this.palette.map(paletteKeyOf);
        for (const [key, block] of this.blocks) {
            const [x, y, z] = key.split(',').map(Number) as [number, number, number];
            slots[(x * 16 + z) * height + y - minY] = keys.indexOf(paletteKeyOf(block));
            if (!this.oracle.isAir(block.java)) columnTops[x * 16 + z] = Math.max(columnTops[x * 16 + z]!, y);
        }
        return {
            palette: this.palette,
            slots,
            columnTops,
            blockEntities: [...this.blockEntities.values()],
            entitySpawns: this.entitySpawns,
            fluidTicks: this.fluidTicks
        };
    }
}

/** Everything a merge leaves in a region. */
const stateOf = (region: GenerationRegion) => ({
    ...region.centerBlockSlots(),
    blockEntities: region.centerBlockEntities(),
    entitySpawns: region.centerEntitySpawns(),
    fluidTicks: region.centerFluidTicks()
});

describe('a merge of several patches', () => {
    const oracle = createJavaBlockOracle(
        new Map([
            ['minecraft:flowers', { values: ['minecraft:poppy'] }],
            ['minecraft:replaceable_by_trees', { values: ['minecraft:oak_leaves', 'minecraft:short_grass'] }]
        ])
    );

    /** A patch crowded into a few columns, so that patches meet, with some of it outside the chunk. */
    const randomPatch = (random: WorldgenRandom, chunkX: number): RegionChunkPatch => {
        const pick = (bound: number): number => random.nextIntBounded(bound);
        const position = (): RegionBlockPosition => ({
            x: chunkX * 16 + pick(3),
            y: MERGE_BOUNDS.minY + (pick(2) === 0 ? -1 : MERGE_BOUNDS.height - 4) + pick(6),
            z: pick(3)
        });
        const some = <T>(bound: number, make: () => T): T[] => Array.from({ length: pick(bound) }, make);
        const writes = some(60, position);
        const palette = PALETTE.filter(() => pick(4) !== 0).concat({ java: STONE });
        return {
            chunkX,
            chunkZ: 0,
            blocks: new PackedBlockWrites(
                palette,
                chunkX,
                0,
                Uint32Array.from(writes, ({ x, y, z }) => packWritePosition(x, y, z)),
                Uint16Array.from(writes, () => pick(palette.length))
            ),
            blockEntityRemovals: some(6, position),
            blockEntities: some(8, () => ({ ...position(), request: { id: `minecraft:kind_${pick(100)}` } })),
            entitySpawns: some(2, () => ({ ...position(), type: 'minecraft:end_crystal', yaw: 0 })),
            structureBlocks: writes.filter(() => pick(5) === 0),
            ...(pick(2) === 0 ? {} : { fluidTicks: some(4, position) })
        };
    };

    it('leaves what a merge of one object per position leaves', () => {
        for (let seed = 1; seed <= 150; seed++) {
            const random = new WorldgenRandom(BigInt(seed));
            const region = new GenerationRegion({ chunkX: 0, chunkZ: 0, ...MERGE_BOUNDS, blocks: oracle });
            const plain = new PlainMerge(oracle);
            const own = randomPatch(random, 0);
            for (let at = 0; at < 5; at++) {
                const patch = randomPatch(random, random.nextIntBounded(10) === 0 ? 1 : 0);
                const options: ApplyPatchOptions = {
                    ...(random.nextBoolean() ? { keep: own.structureBlocks } : {}),
                    ...(random.nextIntBounded(5) === 0 ? {} : { yieldToEarlierWrites: true })
                };

                region.applyPatch(patch, options);
                plain.apply(patch, options);

                expect(stateOf(region), `seed ${seed}, patch ${at}`).toEqual(plain.state());
            }
        }
    });
});

describe('copy', () => {
    it('starts a merge from the tile\u2019s blocks, with plain air above each column', () => {
        const tile = terrainTile(1, 0);
        tile.writeName(16, 50, 8, 'minecraft:stone');
        tile.writeName(16, 51, 8, 'minecraft:dirt');
        // A carver takes the topmost block away and leaves cave air, here and in an empty column.
        tile.writeName(16, 51, 8, CAVE_AIR);
        tile.writeName(17, -60, 8, CAVE_AIR);
        const { slots: before } = tile.centerBlockSlots();

        const copy = tile.copy();

        const { palette, slots, columnTops } = copy.centerBlockSlots();
        expect(palette).toEqual(tile.centerBlockSlots().palette);
        expect(columnTops).toEqual(tile.centerBlockSlots().columnTops);
        expect(copy.stateAt(16, 50, 8).name).toBe('minecraft:stone');
        expect(slots.filter((slot) => slot !== 0)).toHaveLength(1);
        // The tile keeps its own, which other chunks still read.
        expect(before.filter((slot) => slot !== 0)).toHaveLength(3);
    });

    it('takes along what stands and waits in the tile, but not its biomes', () => {
        const tile = terrainTile(1, 0);
        tile.applyPatch({
            ...patchOf([1, 0], [1, 0], (view) => {
                view.write(16, 64, 8, { name: 'minecraft:chest', properties: {} });
                view.setBlockEntity({ x: 16, y: 64, z: 8 }, { id: 'minecraft:chest' });
            }),
            entitySpawns: [{ type: 'minecraft:end_crystal', x: 16, y: 65, z: 8, yaw: 0 }],
            fluidTicks: [{ x: 16, y: 63, z: 8 }]
        });
        tile.freezeSurfaceHeights();
        tile.setBiomeCells({ palette: ['minecraft:plains'], indices: new Uint16Array(1536).buffer });

        const { biomeCells: _, ...contents } = contentsOf(tile);
        // Strictly, because `toEqual` takes any two buffers for equal.
        expect(contentsOf(tile.copy())).toStrictEqual(contents);
    });

    it('shares nothing with the tile that a write to either one changes', () => {
        const GRAVEL = 'minecraft:gravel';
        const tile = terrainTile(1, 0);
        tile.writeName(16, 50, 8, 'minecraft:stone');
        const before = contentsOf(tile);

        const copy = tile.copy();
        copy.applyPatch({
            ...patchOf([1, 0], [1, 0], (view) => {
                view.write(16, 64, 8, { name: GRAVEL, properties: {} });
                view.setBlockEntity({ x: 16, y: 64, z: 8 }, { id: 'minecraft:chest' });
            }),
            entitySpawns: [{ type: 'minecraft:end_crystal', x: 16, y: 65, z: 8, yaw: 0 }],
            fluidTicks: [{ x: 16, y: 63, z: 8 }]
        });
        expect(contentsOf(tile)).toStrictEqual(before);

        // Each gives the slot after stone's to a block of its own.
        tile.writeName(17, 64, 8, CAVE_AIR);
        tile.writeName(18, 64, 8, GRAVEL);
        copy.writeName(16, 90, 8, GRAVEL);
        expect(tile.stateAt(18, 64, 8).name).toBe(GRAVEL);
        expect(copy.centerBlockSlots().columnTops[8]).toBe(90);
    });
});

describe('trees across a chunk border', () => {
    const OAK_LOG = { name: 'minecraft:oak_log', properties: { axis: 'y' } };
    const OAK_LEAVES = { name: 'minecraft:oak_leaves', properties: {} };
    const BIRCH_LOG = { name: 'minecraft:birch_log', properties: { axis: 'y' } };
    const BIRCH_LEAVES = { name: 'minecraft:birch_leaves', properties: {} };
    const BEE_NEST = { name: 'minecraft:bee_nest', properties: {} };

    /** The chunk being merged, with the two tags a tree reads. */
    const mergeTarget = (): GenerationRegion =>
        terrainTile(
            0,
            0,
            createJavaBlockOracle(
                new Map([
                    ['minecraft:leaves', { values: ['minecraft:oak_leaves', 'minecraft:birch_leaves'] }],
                    ['minecraft:replaceable_by_trees', { values: ['#minecraft:leaves', 'minecraft:short_grass'] }]
                ])
            )
        );

    /** What this chunk's own pass, and the pass of the chunk to the east or south, wrote into it. */
    const fromOwn = (write: Parameters<typeof patchOf>[2]) => patchOf([0, 0], [0, 0], write);
    const fromEast = (write: Parameters<typeof patchOf>[2]) => patchOf([1, 0], [0, 0], write);
    const fromSouth = (write: Parameters<typeof patchOf>[2]) => patchOf([0, 1], [0, 0], write);

    it('keeps this chunk\u2019s trunk where a neighbor\u2019s leaves were decided against bare terrain', () => {
        const own = fromOwn((view) => {
            view.write(15, 70, 4, OAK_LOG);
            view.write(15, 71, 4, OAK_LEAVES);
        });
        // The birch next door grew its canopy over what it saw as air.
        const inbound = fromEast((view) => {
            view.write(15, 70, 4, BIRCH_LEAVES);
            view.write(15, 71, 4, BIRCH_LEAVES);
            view.write(14, 70, 4, BIRCH_LEAVES);
        });

        const final = mergeTarget();
        final.applyPatch(own);
        final.applyPatch(inbound, { yieldToEarlierWrites: true });

        expect(final.stateAt(15, 70, 4)).toEqual(OAK_LOG);
        // Leaves replace leaves, as Java's later tree does, and fill the air beside the trunk.
        expect(final.stateAt(15, 71, 4)).toEqual(BIRCH_LEAVES);
        expect(final.stateAt(14, 70, 4)).toEqual(BIRCH_LEAVES);
    });

    it('lets a neighbor\u2019s trunk through this chunk\u2019s leaves but not through its trunk', () => {
        const own = fromOwn((view) => {
            view.write(15, 70, 4, OAK_LOG);
            view.write(15, 72, 4, OAK_LEAVES);
        });
        const inbound = fromEast((view) => {
            view.write(15, 70, 4, BIRCH_LOG);
            view.write(15, 72, 4, BIRCH_LOG);
        });

        const final = mergeTarget();
        final.applyPatch(own);
        final.applyPatch(inbound, { yieldToEarlierWrites: true });

        expect(final.stateAt(15, 70, 4)).toEqual(OAK_LOG);
        expect(final.stateAt(15, 72, 4)).toEqual(BIRCH_LOG);
    });

    it('yields to an earlier neighbor as it yields to this chunk', () => {
        const east = fromEast((view) => view.write(15, 70, 4, BIRCH_LOG));
        const south = fromSouth((view) => view.write(15, 70, 4, OAK_LEAVES));

        const final = mergeTarget();
        final.applyPatch(east, { yieldToEarlierWrites: true });
        final.applyPatch(south, { yieldToEarlierWrites: true });

        expect(final.stateAt(15, 70, 4)).toEqual(BIRCH_LOG);
    });

    it('drops the block entity of a block that yielded', () => {
        const own = fromOwn((view) => view.write(15, 70, 4, OAK_LOG));
        const inbound = fromEast((view) => {
            view.write(15, 70, 4, BEE_NEST);
            view.setBlockEntity({ x: 15, y: 70, z: 4 }, { id: 'minecraft:beehive' });
        });

        const final = mergeTarget();
        final.applyPatch(own);
        final.applyPatch(inbound, { yieldToEarlierWrites: true });

        expect(final.stateAt(15, 70, 4)).toEqual(OAK_LOG);
        expect(final.centerBlockEntities()).toHaveLength(0);
    });

    it('writes over terrain no patch touched, as before', () => {
        const inbound = fromEast((view) => view.write(15, 70, 4, BIRCH_LEAVES));
        const final = mergeTarget();
        final.writeName(15, 70, 4, STONE.name);
        final.applyPatch(inbound, { yieldToEarlierWrites: true });

        expect(final.stateAt(15, 70, 4)).toEqual(BIRCH_LEAVES);
    });
});

describe('centerBlockSlots', () => {
    it('treats cave air as air when tracking a column ceiling', () => {
        const built = terrainTile(0, 0);
        built.writeName(0, -62, 0, STONE.name);
        built.writeName(0, -61, 0, CAVE_AIR);
        built.writeName(0, -60, 0, STONE.name);
        built.writeName(0, -60, 0, CAVE_AIR);

        expect(built.centerBlockSlots().columnTops[0]).toBe(-62);
    });
});

describe('terrain name writer', () => {
    it('leaves the blocks and column heights the general writer leaves', () => {
        const baseline = terrainTile(0, 0);
        const fast = terrainTile(0, 0);
        const writeFast = fast.createTerrainNameWriter();
        const writes = [
            [0, -62, 0, 'minecraft:stone'],
            [0, -60, 0, 'minecraft:dirt'],
            [0, -60, 0, 'minecraft:air'],
            [0, -61, 0, 'minecraft:grass_block'],
            [1, -50, 0, 'minecraft:cobblestone']
        ] as const;
        for (const [x, y, z, name] of writes) {
            expect(baseline.writeName(x, y, z, name)).toBe(true);
            expect(writeFast(x, y, z, name)).toBe(true);
        }
        expect(baseline.writeName(-1, -60, 0, 'minecraft:diamond_block')).toBe(false);
        expect(writeFast(-1, -60, 0, 'minecraft:diamond_block')).toBe(false);

        expect(fast.stateAt(0, -61, 0).name).toBe('minecraft:grass_block');
        expect(fast.centerBlockSlots()).toEqual(baseline.centerBlockSlots());
    });

    it('routes name-only surface writes through the direct palette path', () => {
        const built = terrainTile(0, 0);
        const surface = built.surfaceChunk();

        surface.setBlock(0, -62, 0, 'minecraft:stone');
        surface.setBlock(0, -61, 0, 'minecraft:dirt');

        expect(built.stateAt(0, -61, 0).name).toBe('minecraft:dirt');
        expect(built.centerBlockSlots().columnTops[0]).toBe(-61);
    });

    it('leaves the same blocks, ceilings and post-processing marks as the general write path', () => {
        const writes = [
            [0, -62, 0, 'minecraft:stone'],
            [0, -61, 0, 'minecraft:grass_block'],
            [1, -60, 1, 'minecraft:water'],
            [1, -59, 1, 'minecraft:sand'],
            // Air lowers the column's ceiling, which only the general path tracks.
            [1, -59, 1, 'minecraft:air'],
            [2, 400, 2, 'minecraft:stone']
        ] as const;
        const general = terrainTile(0, 0);
        const direct = terrainTile(0, 0);
        const surface = direct.surfaceChunk();
        for (const [x, y, z, name] of writes) {
            if (general.writeName(x, y, z, name) && name === 'minecraft:water') general.markForPostProcessing(x, y, z);
            surface.setBlock(x, y, z, name);
        }

        expect(direct.centerBlockSlots()).toEqual(general.centerBlockSlots());
        expect(direct.centerFluidTicks()).toEqual(general.centerFluidTicks());
        expect(direct.centerFluidTicks()).toEqual([{ x: 1, y: -60, z: 1, postProcess: true }]);
    });

    it('takes the general write path once a surface write would replace a block entity', () => {
        const built = terrainTile(0, 0);
        built.applyPatch(
            patchOf([0, 0], [0, 0], (view) => {
                view.write(0, -61, 0, { name: 'minecraft:chest', properties: {} });
                view.setBlockEntity({ x: 0, y: -61, z: 0 }, { id: 'minecraft:chest' });
            })
        );
        expect(built.centerBlockEntities()).toHaveLength(1);

        built.surfaceChunk().setBlock(0, -61, 0, 'minecraft:stone');

        expect(built.centerBlockEntities()).toEqual([]);
    });

    describe('the storage it lends the native surface pass', () => {
        it('leaves what a write of each block leaves where a slot replaces a solid block', () => {
            const each = terrainTile(0, 0);
            const lent = terrainTile(0, 0);
            for (const built of [each, lent]) {
                for (let y = -62; y <= -58; y++) built.writeName(1, y, 2, 'minecraft:stone');
            }
            each.surfaceChunk().setBlock(1, -60, 2, 'minecraft:dirt');
            each.surfaceChunk().setBlock(1, -58, 2, 'minecraft:grass_block');

            const blocks = lent.surfaceChunk().blocks?.();
            expect(blocks?.states()).toEqual(['minecraft:air', 'minecraft:stone']);
            for (const [y, state] of [
                [-60, 'minecraft:dirt'],
                [-58, 'minecraft:grass_block']
            ] as const) {
                expect(blocks?.slotOf(state)).toBeUndefined();
                blocks?.addState(state);
                blocks?.slots.set([blocks.slotOf(state)!], (1 * 16 + 2) * 384 + y + 64);
            }

            expect(lent.stateAt(1, -60, 2).name).toBe('minecraft:dirt');
            expect(lent.centerBlockSlots()).toEqual(each.centerBlockSlots());
        });

        it('keeps the writes that move a column top or tick a fluid', () => {
            const blocks = terrainTile(0, 0).surfaceChunk().blocks?.();
            const kept = ['minecraft:sand', 'minecraft:air', 'minecraft:cave_air', 'minecraft:water', 'minecraft:lava'];
            expect(kept.map((state) => blocks?.replacesSolid(state))).toEqual([true, false, false, false, false]);
        });

        it.each<[string, () => GenerationRegion]>([
            [
                'a block entity',
                () => {
                    const built = terrainTile(0, 0);
                    built.applyPatch(
                        patchOf([0, 0], [0, 0], (view) => {
                            view.write(0, -61, 0, { name: 'minecraft:chest', properties: {} });
                            view.setBlockEntity({ x: 0, y: -61, z: 0 }, { id: 'minecraft:chest' });
                        })
                    );
                    return built;
                }
            ],
            [
                'a second kind of air',
                () => {
                    const built = terrainTile(0, 0);
                    built.writeName(0, -61, 0, CAVE_AIR);
                    return built;
                }
            ]
        ])('lends nothing with %s, which has to see each write', (_, make) => {
            expect(make().surfaceChunk().blocks?.()).toBeUndefined();
        });
    });

    it('refuses direct terrain writes after the region becomes observable', () => {
        const built = terrainTile(0, 0);
        built.writeName(0, 10, 0, 'minecraft:stone');

        expect(() => built.createTerrainNameWriter()).toThrow('fresh region');
    });

    describe('a whole terrain', () => {
        const NAMES = ['minecraft:lava', 'minecraft:stone', CAVE_AIR, 'minecraft:water'];
        /** A chunk's terrain whose columns mix every kind of block, with air above and between them. */
        const terrain = (): ChunkTerrain => {
            const blocks = new Uint16Array(256 * 384);
            const tops = new Int32Array(256).fill(-65);
            const ticks: number[] = [];
            for (let column = 0; column < 255; column++) {
                for (let row = 0; row < 20 + (column % 7); row++) {
                    const index = column * 384 + row;
                    const block = (column * 5 + row * 3) % (NAMES.length + 1);
                    blocks[index] = block;
                    if (block !== 0) tops[column] = row - 64;
                    if (NAMES[block - 1] === 'minecraft:water' && row % 4 === 0) ticks.push(index);
                }
            }
            return {
                codes: [2, 4, 3, 1],
                names: NAMES,
                blocks,
                tops,
                // Any order the walk may come to them in is the order they are kept in.
                ticks: Int32Array.from(ticks.toReversed()),
                filledCells: 0,
                solidCells: 0,
                openCells: 0
            };
        };

        it('leaves the blocks, column ceilings and fluid ticks the per-block writes leave', () => {
            const { names, blocks, ticks } = terrain();
            const at = (index: number) => {
                const column = Math.floor(index / 384);
                return [16 + Math.floor(column / 16), (index % 384) - 64, -32 + (column % 16)] as const;
            };
            const each = terrainTile(1, -2);
            const write = each.createTerrainNameWriter();
            // The first of each name in the terrain's order, then every block.
            for (const block of names.keys()) write(...at(blocks.indexOf(block + 1)), names[block]!);
            for (const [index, block] of blocks.entries()) if (block !== 0) write(...at(index), names[block - 1]!);
            for (const index of ticks) each.markForPostProcessing(...at(index));

            const whole = terrainTile(1, -2);
            whole.writeTerrain(terrain());

            expect(whole.centerBlockSlots()).toEqual(each.centerBlockSlots());
            expect(whole.centerFluidTicks()).toEqual(each.centerFluidTicks());
            expect(whole.centerFluidTicks().length).toBeGreaterThan(0);
            // Some columns end in air of another name, below which their ceiling lies.
            const ceilings = whole.centerBlockSlots().columnTops;
            expect(terrain().tops.some((top, column) => top > ceilings[column]!)).toBe(true);
        });

        it('refuses a region something has been written to', () => {
            const built = terrainTile(0, 0);
            built.writeName(0, 10, 0, 'minecraft:stone');

            expect(() => built.writeTerrain(terrain())).toThrow('fresh region');
        });
    });
});

describe('transfer', () => {
    it('round trips compact biome sections through the transfer list', () => {
        const built = terrainTile(1, -2);
        const nonuniform = new Uint16Array(4096).fill(7);
        nonuniform[0] = 3;
        const ids = new Uint16Array(4097);
        ids[0] = 1;
        ids.set(nonuniform, 1);
        const offsets = new Uint32Array([0, 1, 4097]);
        built.setBiomeSections({ ids, offsets });

        const transferred = built.transfer();
        expect(transferred.transferList).toContain(ids.buffer);
        expect(transferred.transferList).toContain(offsets.buffer);
        const delivered = structuredClone(transferred.payload, { transfer: [...transferred.transferList] });
        const landed = GenerationRegion.adopt(delivered, BLOCKS);

        // And on as read-only worker input: a merge takes a blended chunk's biomes from its tile.
        for (const region of [landed, GenerationRegion.adopt(structuredClone(landed.workerInput()), BLOCKS)]) {
            expect(region.biomeSection(0)).toBe(1);
            expect(region.biomeSection(1)).toEqual(nonuniform);
        }
    });

    it('carries its biome cells through a transfer and as read-only worker input', () => {
        const built = terrainTile(1, -2);
        const indices = new Uint16Array((384 >> 2) * 16);
        indices[17] = 1;
        built.setBiomeCells({ palette: ['minecraft:plains', 'minecraft:river'], indices: indices.buffer });

        const fromInput = GenerationRegion.adopt(structuredClone(built.workerInput()), BLOCKS);
        const transferred = built.transfer();
        const fromTransfer = GenerationRegion.adopt(
            structuredClone(transferred.payload, { transfer: [...transferred.transferList] }),
            BLOCKS
        );

        for (const landed of [fromInput, fromTransfer]) {
            const cells = landed.biomeCells();
            expect(cells?.palette).toEqual(['minecraft:plains', 'minecraft:river']);
            expect(new Uint16Array(cells?.indices ?? new ArrayBuffer(0))).toEqual(indices);
        }
    });

    it('refuses biome cells that do not cover the chunk or point outside their palette', () => {
        const built = terrainTile(0, 0);
        expect(() => built.setBiomeCells({ palette: ['minecraft:plains'], indices: new ArrayBuffer(32) })).toThrow(
            RangeError
        );
        const outside = new Uint16Array((384 >> 2) * 16);
        outside[5] = 1;
        expect(() => built.setBiomeCells({ palette: ['minecraft:plains'], indices: outside.buffer })).toThrow(
            RangeError
        );
    });

    it('rebuilds air classification before updating an adopted column ceiling', () => {
        const built = terrainTile(0, 0);
        built.writeName(0, -64, 0, STONE.name);
        built.writeName(0, -63, 0, CAVE_AIR);
        built.writeName(0, -62, 0, STONE.name);
        const { payload } = built.transfer();

        const landed = GenerationRegion.adopt(payload, BLOCKS);
        landed.writeName(0, -62, 0, CAVE_AIR);

        expect(landed.centerBlockSlots().columnTops[0]).toBe(-64);
    });

    it('comes back the same region on the other side of a thread boundary', () => {
        const built = terrainTile(1, -2);
        built.applyPatch(
            patchOf([1, -2], [1, -2], (view) => {
                view.write(20, 64, -30, STONE);
                view.write(31, -64, -17, { name: 'minecraft:bedrock', properties: {} });
                view.write(20, 70, -30, { name: 'minecraft:oak_log', properties: { axis: 'y' } });
                view.writeBedrock(21, 70, -31, { name: 'minecraft:bone_block', states: { pillar_axis: 'y' } });
                view.setBlockEntity({ x: 20, y: 64, z: -30 }, { id: 'minecraft:chest' });
                view.spawnEntityAt('minecraft:end_crystal', 20.5, 65, -29.5, 90, {
                    beamTarget: { x: 0, y: 128, z: 0 },
                    invulnerable: true
                });
            })
        );
        built.freezeSurfaceHeights();

        const before = {
            stone: built.stateAt(20, 64, -30),
            log: built.stateAt(20, 70, -30),
            bedrock: built.blockAt(21, 70, -31),
            surface: built.surfaceChunk().surfaceHeight(4, 2),
            blockEntities: built.centerBlockEntities(),
            spawns: built.centerEntitySpawns(),
            slots: [...built.centerBlockSlots().slots]
        };

        const { payload, transferList } = built.transfer();
        // The block states stay where both threads read them, and the two height arrays move.
        expect(payload.states).toBeInstanceOf(SharedArrayBuffer);
        expect(transferList).toHaveLength(2);
        expect(transferList[0]).toBe(payload.highest);
        expect(transferList[1]).toBe(payload.frozenSurface);

        const landed = GenerationRegion.adopt(structuredClone(payload, { transfer: [...transferList] }), BLOCKS);

        expect(landed.stateAt(20, 64, -30)).toEqual(before.stone);
        expect(landed.stateAt(20, 70, -30)).toEqual(before.log);
        expect(landed.blockAt(21, 70, -31)).toEqual(before.bedrock);
        expect(landed.surfaceChunk().surfaceHeight(4, 2)).toBe(before.surface);
        expect(landed.centerBlockEntities()).toEqual(before.blockEntities);
        expect(landed.centerEntitySpawns()).toEqual(before.spawns);
        expect(landed.centerEntitySpawns()[0]).toMatchObject({
            beamTarget: { x: 0, y: 128, z: 0 },
            invulnerable: true
        });
        expect([...landed.centerBlockSlots().slots]).toEqual(before.slots);
    });

    it('keeps writing into the same palette slots it arrived with', () => {
        const built = terrainTile(0, 0);
        built.writeName(1, 0, 1, STONE.name);
        const { payload } = built.transfer();

        const landed = GenerationRegion.adopt(payload, BLOCKS);
        const slotsBefore = landed.centerBlockSlots().palette.length;

        // The same state again takes the slot it already has, rather than a second one.
        landed.writeName(2, 0, 2, STONE.name);
        expect(landed.centerBlockSlots().palette).toHaveLength(slotsBefore);
        expect(landed.stateAt(2, 0, 2)).toEqual(STONE);

        // And a new one appends.
        landed.writeName(3, 0, 3, 'minecraft:dirt');
        expect(landed.centerBlockSlots().palette).toHaveLength(slotsBefore + 1);
    });
});
