/**
 * The world a chunk's structures and features are placed in.
 *
 * Java's `WorldGenRegion` for the `features` step: a pass reads the terrain of the eight chunks
 * around its own and writes across their borders. The terrain tiles are shared with the passes
 * around this one, so nothing is written into them. A write lands in an overlay, and the pass ends
 * by handing the overlay out as one patch for each chunk it wrote into.
 */
import type {
    BlockEntityRequest,
    BlockOracle,
    BlockPos,
    BlockState,
    BulkBlockAccess,
    EntitySpawnOptions,
    FeatureWorld,
    HeightmapType,
    SetBlockOptions,
    TemplateRequest
} from '@jsprismarine/features';
import { javaBlockStateToBedrock } from '@jsprismarine/mapping';
import type { BedrockBlockState } from '@jsprismarine/structures';

import type { HeightmapTest } from './BlockTable';
import { BlockTable, HEIGHTMAP_TESTS } from './BlockTable';
import type {
    GenerationRegionPayload,
    RegionBlock,
    RegionBlockEntity,
    RegionBlockPosition,
    RegionChunkPatch,
    RegionEntitySpawn,
    RegionFluidTick
} from './GenerationRegion';
import { PackedBlockWrites, packWritePosition } from './GenerationRegion';
import type { TemplateSource, TemplateTarget } from './javaTemplatePlacement';
import { placeJavaTemplate } from './javaTemplatePlacement';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/** How far a view reaches around its center chunk, in chunks, and what that makes it hold. */
const RADIUS = 1;
const TILES_ACROSS = RADIUS * 2 + 1;
const TILES = TILES_ACROSS * TILES_ACROSS;
const WIDTH = TILES_ACROSS * 16;
const TILE_COLUMNS = 16 * 16;
const COLUMNS = TILES * TILE_COLUMNS;
/** How many squares of 4 by 4 columns a view is across. */
const SQUARES_ACROSS = WIDTH / 4;

/** One heightmap as a view keeps it. */
interface ViewHeightmap {
    /** Which of a column's places in {@link ViewMemory.heights} is its answer's. */
    readonly slot: number;
    readonly test: HeightmapTest;
    /** Whether it reads the terrain alone, past everything the pass wrote. */
    readonly terrainOnly: boolean;
}

/** How many heightmaps there are, and how many a write can move. Those have the lowest slots. */
const HEIGHTMAP_COUNT = 6;
const LIVE_HEIGHTMAPS = 4;

/**
 * Java's `terrain` status keeps the final heightmaps, so once a chunk's terrain is done nothing
 * updates its two worldgen ones again: a structure's street drops onto the carved terrain, not onto
 * the floor of the well another piece just placed beside it, and a feature that asks for
 * `OCEAN_FLOOR_WG` sees the sea floor under a shipwreck.
 */
const HEIGHTMAPS: Readonly<Record<HeightmapType, ViewHeightmap>> = {
    WORLD_SURFACE: { slot: 0, test: HEIGHTMAP_TESTS.WORLD_SURFACE, terrainOnly: false },
    OCEAN_FLOOR: { slot: 1, test: HEIGHTMAP_TESTS.OCEAN_FLOOR, terrainOnly: false },
    MOTION_BLOCKING: { slot: 2, test: HEIGHTMAP_TESTS.MOTION_BLOCKING, terrainOnly: false },
    MOTION_BLOCKING_NO_LEAVES: { slot: 3, test: HEIGHTMAP_TESTS.MOTION_BLOCKING_NO_LEAVES, terrainOnly: false },
    WORLD_SURFACE_WG: { slot: 4, test: HEIGHTMAP_TESTS.WORLD_SURFACE_WG, terrainOnly: true },
    OCEAN_FLOOR_WG: { slot: 5, test: HEIGHTMAP_TESTS.OCEAN_FLOOR_WG, terrainOnly: true }
};

/**
 * The blocks Java 26.3 gives a post-process position, and how far above the block it is.
 *
 * Read from `Blocks`: the two small mushrooms register `postProcessSelf` and soul sand and the
 * magma block register `postProcessAbove`, which is where a bubble column starts. Every other
 * block returns null, so `WorldGenRegion.setBlock` marks nothing for it.
 */
const JAVA_POST_PROCESS_OFFSETS: ReadonlyMap<string, number> = new Map([
    ['minecraft:brown_mushroom', 0],
    ['minecraft:red_mushroom', 0],
    ['minecraft:soul_sand', 1],
    ['minecraft:magma_block', 1]
]);

/**
 * The same offsets by either spelling: a feature or a structure piece writes the Java name, and a
 * template writes the Bedrock one the mapping gives it, `minecraft:magma` for the magma block.
 */
const POST_PROCESS_OFFSETS: ReadonlyMap<string, number> = (() => {
    const offsets = new Map(JAVA_POST_PROCESS_OFFSETS);
    for (const [java, offset] of JAVA_POST_PROCESS_OFFSETS) {
        const mapped = javaBlockStateToBedrock(java);
        if (mapped.kind === 'mapped') offsets.set(mapped.bedrock.name, offset);
    }
    return offsets;
})();

/** What every view of one world reads, whichever chunk it is for. */
export interface FeatureViewOptions {
    /** The lowest y the dimension generates. */
    readonly minY: number;
    /** How many y levels the dimension generates. */
    readonly height: number;
    readonly seaLevel: number;
    readonly seed: bigint;
    /** The static block facts, which the features package reads through the world. */
    readonly blocks: BlockOracle;
    /**
     * Where the structure templates come from. Absent on a server that carries none, which
     * makes `template` and `fossil` report that they placed nothing.
     */
    readonly templates?: TemplateSource;
}

/** The biome at a block position. */
export type BiomeAt = (x: number, y: number, z: number) => string;

/** A column's number in a view, from its x and z counted from the view's corner. */
const columnAt = (viewX: number, viewZ: number): number =>
    (((viewX >> 4) * TILES_ACROSS + (viewZ >> 4)) << 8) | ((viewX & 15) << 4) | (viewZ & 15);

/** The square of 4 by 4 columns a column is in. */
const squareAt = (viewX: number, viewZ: number): number => (viewX >> 2) * SQUARES_ACROSS + (viewZ >> 2);

/** The buffers one view works in. */
class ViewMemory {
    /** One more than the number of the block the pass left at each index, 0 where it wrote none. */
    public readonly overlay: Uint16Array;
    /** The indices the pass wrote, in the order it first wrote each. */
    public written = new Int32Array(4096);
    public writtenCount = 0;
    /** Each column's answers side by side, one for every {@link ViewHeightmap.slot}. */
    public readonly heights = new Int32Array(COLUMNS * HEIGHTMAP_COUNT);

    public constructor(height: number) {
        this.overlay = new Uint16Array(COLUMNS * height);
    }

    public recordWrite(index: number): void {
        if (this.writtenCount === this.written.length) {
            const longer = new Int32Array(this.written.length * 2);
            longer.set(this.written);
            this.written = longer;
        }
        this.written[this.writtenCount++] = index;
    }

    /** Empties the overlay, cell by cell for the cells that were written. */
    public clear(): void {
        for (let at = 0; at < this.writtenCount; at++) this.overlay[this.written[at]!] = 0;
        this.writtenCount = 0;
    }
}

/**
 * Opens the feature views of one world, and keeps what they can share: the numbers of the blocks
 * they meet, and one view's buffers. An Overworld view's overlay is 1.7 MiB, of which a pass writes
 * a few thousand blocks, so it is cleared block by block and used again.
 */
export class FeatureViews {
    /** @internal */
    public readonly table: BlockTable;
    private idle: ViewMemory | undefined;

    public constructor(public readonly options: FeatureViewOptions) {
        this.table = new BlockTable(options.blocks);
    }

    /**
     * Opens the view around a chunk.
     *
     * @param tiles - The nine finished terrain tiles around the chunk, in any order. They are read
     *   for as long as the view is open, and never written.
     * @throws RangeError when the tiles are not the nine the chunk's neighborhood is made of.
     */
    public open(
        chunkX: number,
        chunkZ: number,
        tiles: readonly GenerationRegionPayload[],
        biomeAt: BiomeAt
    ): FeatureView {
        const { minY, height } = this.options;
        if (tiles.length !== TILES) throw new PrismarineGenerationErrors.FeatureViewTileCountMismatch();

        const around = [...tiles];
        let seen = 0;
        for (const tile of tiles) {
            if (tile.minY !== minY || tile.height !== height) {
                throw new PrismarineGenerationErrors.InvalidFeatureTile();
            }
            const relativeX = tile.chunkX - chunkX;
            const relativeZ = tile.chunkZ - chunkZ;
            if (Math.abs(relativeX) > RADIUS || Math.abs(relativeZ) > RADIUS) {
                throw new PrismarineGenerationErrors.FeatureTileOutOfWindow();
            }
            const index = (relativeX + RADIUS) * TILES_ACROSS + relativeZ + RADIUS;
            if ((seen & (1 << index)) !== 0) throw new PrismarineGenerationErrors.DuplicateFeatureTiles();
            seen |= 1 << index;
            around[index] = tile;
        }

        const memory = this.idle ?? new ViewMemory(height);
        // Taken until the view gives it back, so two open views never share it, and a pass that
        // throws leaves nothing behind for the next one to read.
        this.idle = undefined;
        return new FeatureView(this, memory, chunkX, chunkZ, around, biomeAt);
    }

    /** @internal Takes a finished view's buffers back for the next one. */
    public reclaim(memory: ViewMemory): void {
        memory.clear();
        this.idle = memory;
    }
}

/**
 * One chunk's decoration: what its structures and features read, and everything they do.
 *
 * A block's index in the view is `column * height + (y - minY)`, and its column is
 * `tile * 256 + localX * 16 + localZ`, with the tiles in rows of z and then along x. A tile's own
 * buffer has the same order within the tile, so one position is found the same way in both.
 */
export class FeatureView implements FeatureWorld, BulkBlockAccess {
    public readonly minY: number;
    public readonly height: number;
    public readonly seaLevel: number;
    public readonly seed: bigint;
    public readonly blocks: BlockOracle;
    /** @inheritDoc */
    public readonly numbers: BlockTable;

    private readonly originX: number;
    private readonly originZ: number;

    /** Each tile's palette slot per block, which is the tile's own buffer. */
    private readonly tileSlots: Uint16Array[] = [];
    /** The block number behind each palette slot of each tile. */
    private readonly tileNumbers: Uint16Array[] = [];
    /** The highest y holding anything but air in each column of the terrain. */
    private readonly terrainTops: Int32Array = new Int32Array(COLUMNS);
    /** The most a terrain heightmap can answer in each square of 4 by 4 columns, along x and then z. */
    private readonly terrainCeilings: Int32Array = new Int32Array(SQUARES_ACROSS * SQUARES_ACROSS);
    /** A y in each column that only air stands above, whatever the pass has written. */
    private readonly tops: Int32Array;
    /**
     * The lowest y in each column where a write can raise its top or move a height it knows. Most
     * writes are an ore's, far below.
     */
    private readonly rests: Int32Array = new Int32Array(COLUMNS);
    /** {@link ViewMemory.overlay} and {@link ViewMemory.heights}. */
    private readonly overlay: Uint16Array;
    private readonly heights: Int32Array;
    /** What a place in {@link ViewMemory.heights} holds until someone asks for its answer. */
    private readonly unknownHeight: number;

    /** Where a block entity stands, whether the terrain came with it or this pass attached it. */
    private readonly blockEntities = new Set<number>();
    /** The block entities this pass took away, and the ones it attached that still stand. */
    private readonly removedBlockEntities = new Set<number>();
    private readonly attachedBlockEntities = new Map<number, RegionBlockEntity>();
    private readonly entitySpawns: RegionEntitySpawn[] = [];
    private readonly fluidTicks: RegionFluidTick[] = [];

    /** Whether the writes arriving now come from a structure piece; see {@link withStructureWrites}. */
    private placingStructure = false;
    private readonly structureBlocks = new Set<number>();

    /** @internal Views are opened through {@link FeatureViews.open}. */
    public constructor(
        private readonly views: FeatureViews,
        private readonly memory: ViewMemory,
        chunkX: number,
        chunkZ: number,
        tiles: readonly GenerationRegionPayload[],
        private readonly biomeAt: BiomeAt
    ) {
        const { minY, height, seaLevel, seed, blocks } = views.options;
        this.minY = minY;
        this.height = height;
        this.seaLevel = seaLevel;
        this.seed = seed;
        this.blocks = blocks;
        this.numbers = views.table;
        this.originX = (chunkX - RADIUS) * 16;
        this.originZ = (chunkZ - RADIUS) * 16;
        // An answer is at least minY.
        this.unknownHeight = minY - 1;
        this.overlay = memory.overlay;
        this.heights = memory.heights;
        this.heights.fill(this.unknownHeight);

        for (const [index, tile] of tiles.entries()) {
            this.tileSlots.push(new Uint16Array(tile.states));
            this.tileNumbers.push(Uint16Array.from(tile.palette, (block) => this.numbers.numberOfBlock(block)));
            this.terrainTops.set(new Int32Array(tile.highest), index * TILE_COLUMNS);
            for (const [, { x, y, z }] of tile.blockEntities) this.blockEntities.add(this.indexOf(x, y, z));
        }
        this.tops = this.terrainTops.slice();
        this.terrainCeilings.fill(minY);
        for (let x = 0; x < WIDTH; x++) {
            for (let z = 0; z < WIDTH; z++) {
                const column = columnAt(x, z);
                const square = squareAt(x, z);
                const above = this.terrainTops[column]! + 1;
                this.rests[column] = above;
                if (above > this.terrainCeilings[square]!) this.terrainCeilings[square] = above;
            }
        }
    }

    /** @inheritDoc */
    public get bulk(): BulkBlockAccess {
        return this;
    }

    /** @inheritDoc */
    public getBlock(position: BlockPos): BlockState {
        return this.stateAt(position.x, position.y, position.z);
    }

    /** The state at a block position, air outside the view. */
    public stateAt(x: number, y: number, z: number): BlockState {
        return this.numbers.stateOf(this.getNumber(x, y, z));
    }

    /** @inheritDoc */
    public getNumber(x: number, y: number, z: number): number {
        const column = this.columnOf(x, z);
        const level = y - this.minY;
        return column === -1 || level < 0 || level >= this.height ? 0 : this.numberIn(column, level);
    }

    /** @inheritDoc */
    public setBlock(position: BlockPos, state: BlockState, options?: SetBlockOptions): boolean {
        const { x, y, z } = position;
        if (!this.write(x, y, z, state)) return false;
        if (options?.postProcess !== false) this.markPostProcessOf(x, y, z, state.name);
        return true;
    }

    /** Writes a state, ignoring a position outside the view. Returns whether it landed. */
    public write(x: number, y: number, z: number, state: BlockState): boolean {
        return this.setNumber(x, y, z, this.numbers.numberOf(state));
    }

    /** Writes a block a structure template resolved, which is already a Bedrock state. */
    public writeBedrock(x: number, y: number, z: number, state: BedrockBlockState): boolean {
        return this.setNumber(x, y, z, this.numbers.numberOfBedrock(state));
    }

    /** @inheritDoc */
    public setNumber(x: number, y: number, z: number, number: number): boolean {
        const column = this.columnOf(x, z);
        const level = y - this.minY;
        if (column === -1 || level < 0 || level >= this.height) return false;

        const index = column * this.height + level;
        if (this.overlay[index] === 0) this.memory.recordWrite(index);
        this.overlay[index] = number + 1;

        if (this.placingStructure) this.structureBlocks.add(index);
        else if (this.structureBlocks.size > 0) this.structureBlocks.delete(index);

        // A block entity belongs to the block it was attached to, so overwriting that block
        // takes it away, as Java's `setBlock` does.
        if (this.blockEntities.size > 0 && this.blockEntities.delete(index)) {
            this.removedBlockEntities.add(index);
            this.attachedBlockEntities.delete(index);
        }

        if (y >= this.rests[column]!) this.moveHeights(column, y, number);
        return true;
    }

    /** @inheritDoc */
    public getHeight(heightmap: HeightmapType, x: number, z: number): number {
        const column = this.columnOf(x, z);
        if (column === -1) return this.minY;

        return this.heightIn(column, HEIGHTMAPS[heightmap]);
    }

    /** @inheritDoc */
    public reachesHeight(
        heightmap: HeightmapType,
        y: number,
        minX: number,
        minZ: number,
        maxX: number,
        maxZ: number
    ): boolean {
        // No column answers less, inside the view or outside it.
        if (y <= this.minY) return true;

        const map = HEIGHTMAPS[heightmap];
        const fromX = Math.max(minX - this.originX, 0);
        const fromZ = Math.max(minZ - this.originZ, 0);
        const toX = Math.min(maxX - this.originX, WIDTH - 1);
        const toZ = Math.min(maxZ - this.originZ, WIDTH - 1);
        const tops = map.terrainOnly ? this.terrainTops : this.tops;
        for (let squareX = fromX & ~3; squareX <= toX; squareX += 4) {
            for (let squareZ = fromZ & ~3; squareZ <= toZ; squareZ += 4) {
                if (map.terrainOnly && this.terrainCeilings[squareAt(squareX, squareZ)]! < y) continue;
                for (let x = Math.max(fromX, squareX); x <= toX && x < squareX + 4; x++) {
                    for (let z = Math.max(fromZ, squareZ); z <= toZ && z < squareZ + 4; z++) {
                        const column = columnAt(x, z);
                        // The top bounds the height without reading a block of the column.
                        if (tops[column]! + 1 >= y && this.heightIn(column, map) >= y) return true;
                    }
                }
            }
        }
        return false;
    }

    /** @inheritDoc */
    public getBiome(position: BlockPos): string {
        return this.biomeAt(position.x, position.y, position.z);
    }

    /**
     * Records a block entity against the block a feature just wrote.
     *
     * A position outside the view is dropped, the same way the block write that preceded it
     * was dropped, so the two never disagree about whether the block is there.
     */
    public setBlockEntity(position: BlockPos, request: BlockEntityRequest): void {
        const { x, y, z } = position;
        const index = this.indexOf(x, y, z);
        if (index === -1) return;

        this.blockEntities.add(index);
        this.removedBlockEntities.delete(index);
        this.attachedBlockEntities.set(index, { x, y, z, request });
    }

    /**
     * Records an entity a feature built its blocks around.
     *
     * The feature names a block position, and an entity stands in the middle of its block, which
     * is where Java's `end_spike` puts the crystal it summons.
     */
    public spawnEntity(type: string, position: BlockPos, options?: EntitySpawnOptions): void {
        this.spawnEntityAt(type, position.x + 0.5, position.y, position.z + 0.5, options?.yaw ?? 0, options);
    }

    /**
     * Records an entity at the position it stands on, which a structure template saves whole.
     *
     * A template's entities sit between blocks: a cushion is saved at y 0.9375 and a villager
     * in the middle of its block, so the coordinates are taken as given rather than snapped to
     * the block the entity happens to be over.
     *
     * @param options - What the spawn carries beyond its yaw: an end crystal's beam target, its
     * base plate flag and its invulnerability.
     */
    public spawnEntityAt(
        type: string,
        x: number,
        y: number,
        z: number,
        yaw: number,
        options?: Omit<EntitySpawnOptions, 'yaw'>
    ): void {
        if (this.indexOf(Math.floor(x), Math.floor(y), Math.floor(z)) === -1) return;

        this.entitySpawns.push({
            type,
            x,
            y,
            z,
            yaw,
            ...(options?.beamTarget === undefined ? {} : { beamTarget: options.beamTarget }),
            ...(options?.showBottom === undefined ? {} : { showBottom: options.showBottom }),
            ...(options?.invulnerable === undefined ? {} : { invulnerable: options.invulnerable })
        });
    }

    /**
     * Asks for the fluid at a position to be ticked once the chunk is in a world, a feature's or a
     * structure piece's `WorldGenLevel.scheduleTick`. The world ticks it only if fluid still
     * stands there.
     */
    public scheduleFluidTick({ x, y, z }: BlockPos): void {
        if (this.indexOf(x, y, z) !== -1) this.fluidTicks.push({ x, y, z });
    }

    /**
     * Marks a position for the work Java's `LevelChunk.postProcessGeneration` does once the chunk
     * is in a world; see `GenerationRegion.markForPostProcessing`. A multiface growth marks each
     * face it places, and a structure piece marks its fences, torches, ladders and bars.
     *
     * @javaSee LevelChunk.postProcessGeneration
     */
    public markForPostProcessing({ x, y, z }: BlockPos): void {
        if (this.indexOf(x, y, z) !== -1) this.fluidTicks.push({ x, y, z, postProcess: true });
    }

    /**
     * Marks the position a block just written asks post-processing for, Java's
     * `WorldGenRegion.setBlock` calling `BlockState.getPostProcessPos`: a mushroom marks itself,
     * and soul sand and magma mark the block above, where a bubble column would rise.
     *
     * @javaSee WorldGenRegion.setBlock
     * @param name - The block's name, in Java or Bedrock spelling.
     */
    public markPostProcessOf(x: number, y: number, z: number, name: string): void {
        const offset = POST_PROCESS_OFFSETS.get(name);
        if (offset !== undefined) this.markForPostProcessing({ x, y: y + offset, z });
    }

    /**
     * Stamps a structure template, which `template` and `fossil` delegate to.
     *
     * @returns Whether any block landed, or false on a server that carries no templates, which
     *   is the same answer the feature gets for a placement the world refused.
     */
    public placeTemplate(request: TemplateRequest): boolean {
        const source = this.views.options.templates;
        if (source === undefined) return false;

        const target: TemplateTarget = {
            blockAt: (x, y, z) => this.stateAt(x, y, z),
            heightAt: (heightmap, x, z) => this.getHeight(heightmap, x, z),
            hasTag: (identifier, tag) => this.blocks.hasTag({ name: identifier, properties: {} }, tag),
            write: (x, y, z, state) => {
                if (!this.writeBedrock(x, y, z, state)) return false;
                this.markPostProcessOf(x, y, z, state.name);
                return true;
            },
            setBlockEntity: (x, y, z, entity) => this.setBlockEntity({ x, y, z }, entity)
        };
        return placeJavaTemplate(request, source, target, this.seed);
    }

    /** Whether the view holds a column's terrain: the center chunk's, or one of the eight around it. */
    public holdsColumn(x: number, z: number): boolean {
        return this.columnOf(x, z) !== -1;
    }

    /**
     * Runs a structure piece's placement, marking what it writes as the structure's.
     *
     * The marks ride along in the patches as {@link RegionChunkPatch.structureBlocks}. A later
     * write at the same position by a feature of this pass takes the mark away again, because
     * that feature saw the structure's block and Java would have let it through too.
     */
    public withStructureWrites<T>(place: () => T): T {
        const wasPlacing = this.placingStructure;
        this.placingStructure = true;
        try {
            return place();
        } finally {
            this.placingStructure = wasPlacing;
        }
    }

    /**
     * Ends the pass: returns what it did, split by the chunk each part landed in, and gives the
     * view's buffers up. The view may not be used afterwards.
     *
     * A block written several times is one write, in the place of the first with the block of the
     * last. The patches come in the order the pass first reached their chunks.
     */
    public takePatches(): readonly RegionChunkPatch[] {
        const { written, writtenCount } = this.memory;
        const tileBlocks = TILE_COLUMNS * this.height;
        const writeCounts = new Int32Array(TILES);
        for (let at = 0; at < writtenCount; at++) writeCounts[Math.floor(written[at]! / tileBlocks)]!++;

        const byTile = new Array<PatchBuilder | undefined>(TILES);
        const inOrder: PatchBuilder[] = [];
        const patchOf = (column: number): PatchBuilder => {
            const tile = Math.floor(column / TILE_COLUMNS);
            let patch = byTile[tile];
            if (patch === undefined) {
                patch = new PatchBuilder(
                    (this.originX >> 4) + Math.floor(tile / TILES_ACROSS),
                    (this.originZ >> 4) + (tile % TILES_ACROSS),
                    writeCounts[tile]!,
                    this.numbers
                );
                byTile[tile] = patch;
                inOrder.push(patch);
            }
            return patch;
        };

        for (let at = 0; at < writtenCount; at++) {
            const index = written[at]!;
            const column = Math.floor(index / this.height);
            // A column's low byte is its x and z within the tile.
            const position = packWritePosition(column >> 4, this.minY + index - column * this.height, column);
            patchOf(column).addWrite(position, this.overlay[index]! - 1);
        }
        for (const index of this.structureBlocks) {
            const position = this.positionOf(index);
            patchOf(this.columnOf(position.x, position.z)).structureBlocks.push(position);
        }
        for (const index of this.removedBlockEntities) {
            const position = this.positionOf(index);
            patchOf(this.columnOf(position.x, position.z)).blockEntityRemovals.push(position);
        }
        for (const entity of this.attachedBlockEntities.values()) {
            patchOf(this.columnOf(entity.x, entity.z)).blockEntities.push(entity);
        }
        for (const spawn of this.entitySpawns) {
            patchOf(this.columnOf(Math.floor(spawn.x), Math.floor(spawn.z))).entitySpawns.push(spawn);
        }
        for (const tick of this.fluidTicks) patchOf(this.columnOf(tick.x, tick.z)).fluidTicks.push(tick);

        this.views.reclaim(this.memory);
        return inOrder.map((patch) => patch.build());
    }

    /** Keeps a column's top and its known heights true after a write at or above {@link rests}. */
    private moveHeights(column: number, y: number, number: number): void {
        // Taking the topmost block away leaves the top where it was, which costs the next height a
        // few air blocks to look through.
        if (y > this.tops[column]! && !this.numbers.isAir(number)) this.tops[column] = y;
        let rest = this.tops[column]! + 1;
        const first = column * HEIGHTMAP_COUNT;
        for (let at = first; at < first + LIVE_HEIGHTMAPS; at++) {
            // The block under a height is the topmost its map counts, so a write below that one
            // leaves the height as it is.
            const under = this.heights[at]! - 1;
            if (y >= under) this.heights[at] = this.unknownHeight;
            else if (under < rest) rest = under;
        }
        this.rests[column] = rest;
    }

    /** What a heightmap answers in a column. */
    private heightIn(column: number, { slot, test, terrainOnly }: ViewHeightmap): number {
        const at = column * HEIGHTMAP_COUNT + slot;
        const known = this.heights[at]!;
        if (known !== this.unknownHeight) return known;

        let y = terrainOnly ? this.terrainTops[column]! : this.tops[column]!;
        while (
            y >= this.minY &&
            !this.numbers.matches(
                test,
                terrainOnly ? this.terrainNumberIn(column, y - this.minY) : this.numberIn(column, y - this.minY)
            )
        ) {
            y--;
        }
        this.heights[at] = y + 1;
        if (!terrainOnly && y < this.rests[column]!) this.rests[column] = y;
        return y + 1;
    }

    /** The number of the block at a level of a column, as the pass has left it. */
    private numberIn(column: number, level: number): number {
        const written = this.overlay[column * this.height + level]!;
        return written === 0 ? this.terrainNumberIn(column, level) : written - 1;
    }

    /** The number of the terrain's block at a level of a column. */
    private terrainNumberIn(column: number, level: number): number {
        const slots = this.tileSlots[column >> 8];
        const numbers = this.tileNumbers[column >> 8];
        // A column of the view is in one of its nine tiles.
        if (slots === undefined || numbers === undefined) return 0;
        return numbers[slots[(column & 255) * this.height + level]!]!;
    }

    /** A block's index in the view, or -1 for a position outside it. */
    private indexOf(x: number, y: number, z: number): number {
        const column = this.columnOf(x, z);
        const level = y - this.minY;
        return column === -1 || level < 0 || level >= this.height ? -1 : column * this.height + level;
    }

    private columnOf(x: number, z: number): number {
        const viewX = x - this.originX;
        const viewZ = z - this.originZ;
        if (viewX < 0 || viewX >= WIDTH || viewZ < 0 || viewZ >= WIDTH) return -1;
        return columnAt(viewX, viewZ);
    }

    private positionOf(index: number): RegionBlockPosition {
        const column = Math.floor(index / this.height);
        const tile = column >> 8;
        return {
            x: this.originX + Math.floor(tile / TILES_ACROSS) * 16 + ((column >> 4) & 15),
            y: this.minY + index - column * this.height,
            z: this.originZ + (tile % TILES_ACROSS) * 16 + (column & 15)
        };
    }
}

/** One chunk's share of a pass while it is put together. */
class PatchBuilder {
    public readonly blockEntityRemovals: RegionBlockPosition[] = [];
    public readonly blockEntities: RegionBlockEntity[] = [];
    public readonly entitySpawns: RegionEntitySpawn[] = [];
    public readonly fluidTicks: RegionFluidTick[] = [];
    public readonly structureBlocks: RegionBlockPosition[] = [];

    private readonly palette: RegionBlock[] = [];
    private readonly positions: Uint32Array;
    private readonly slots: Uint16Array;
    private length = 0;
    /** One more than each block number's slot in the palette, 0 for a block not in it yet. */
    private readonly slotsByNumber: Uint16Array;

    public constructor(
        private readonly chunkX: number,
        private readonly chunkZ: number,
        writes: number,
        private readonly numbers: BlockTable
    ) {
        this.positions = new Uint32Array(writes);
        this.slots = new Uint16Array(writes);
        this.slotsByNumber = new Uint16Array(writes === 0 ? 0 : numbers.blocks.length);
    }

    public addWrite(position: number, number: number): void {
        let slot = this.slotsByNumber[number]!;
        if (slot === 0) {
            slot = this.palette.push(this.numbers.blocks[number]!);
            this.slotsByNumber[number] = slot;
        }
        this.positions[this.length] = position;
        this.slots[this.length] = slot - 1;
        this.length++;
    }

    public build(): RegionChunkPatch {
        return {
            chunkX: this.chunkX,
            chunkZ: this.chunkZ,
            blocks: new PackedBlockWrites(this.palette, this.chunkX, this.chunkZ, this.positions, this.slots),
            blockEntityRemovals: this.blockEntityRemovals,
            blockEntities: this.blockEntities,
            entitySpawns: this.entitySpawns,
            fluidTicks: this.fluidTicks,
            structureBlocks: this.structureBlocks
        };
    }
}
