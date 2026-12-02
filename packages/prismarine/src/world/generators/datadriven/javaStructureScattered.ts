/**
 * The four structures Java builds block by block in code, with no template behind them.
 *
 * The desert pyramid, the jungle temple and the swamp hut are Java's `ScatteredFeaturePiece`
 * subclasses, and buried treasure is the one-block piece that hides a chest under the sea floor.
 * None of them reads an `.nbt` template, so each has a piece class here whose `place` writes the
 * blocks the Java class writes.
 *
 * Java builds a scattered piece in its own frame. The piece is given one of the four horizontal
 * directions, `getWorldX`, `getWorldY` and `getWorldZ` map its local coordinates into the world,
 * and `Mirror.LEFT_RIGHT` plus a quarter turn carry the block states along with them. That frame
 * is reproduced below, so a pyramid can face any of the four directions rather than only north.
 *
 * One thing is done differently from Java, for the reason `javaStructureLegacyTemplates.ts`
 * gives. Java settles a scattered feature onto the terrain inside `postProcess`, which runs once
 * per chunk the piece covers and draws that chunk's own random. A pyramid that spans a chunk
 * border can sink by a different amount on each side. The height is settled here while the
 * structure is laid out, so the whole of it lands at one y. Laying out sees only the bare noise
 * terrain, so the average is taken over `WORLD_SURFACE_WG` where Java's
 * `updateAverageGroundHeight` reads `MOTION_BLOCKING_NO_LEAVES` off a chunk whose surface rules
 * have already run. Buried treasure settles the same way: Java walks down from the sea floor
 * inside `postProcess`, and the walk happens here against `StructureLevel.baseBlock` instead.
 *
 * Each piece writes the blocks its Java class writes, in the same order, so the draws it takes
 * from the chunk's random line up with Java's.
 */
import type { BlockState, Direction } from '@jsprismarine/features';
import { DIRECTION_STEPS } from '@jsprismarine/features';
import type { BoundingBox, RandomSource } from '@jsprismarine/structures';
import { rotateDirection, shuffled, worldPositionalRandom } from '@jsprismarine/structures';

import { rotationOf } from './javaStructureJigsaw';
import type { StructureBuildContext, StructureBuilder, StructureLayout } from './javaStructureStarts';
import type { StructureLevel, StructurePiece, StructureWriter } from './javaStructureWorld';
import { registerStructurePieceFieldsCodec } from './javaStructureWorld';
import { boxCenter, boxFromSize, firstOccupiedHeight } from './javaStructureWorld';
import { mthRandomBetweenInclusive } from './javaMth';
import { chestFacing } from './javaStructureStronghold';

// ---------------------------------------------------------------------------
// The frame a scattered piece is written in
// ---------------------------------------------------------------------------

/** The four horizontal directions, in the order `Direction.Plane.HORIZONTAL` lists them. */
const HORIZONTAL_DIRECTIONS = ['north', 'east', 'south', 'west'] as const;

/** The direction a piece's local `+z` axis points along, which Java calls its orientation. */
type PieceFacing = (typeof HORIZONTAL_DIRECTIONS)[number];

const DIRECTION_NAMES: ReadonlySet<string> = new Set(Object.keys(DIRECTION_STEPS));

const isDirection = (value: string): value is Direction => DIRECTION_NAMES.has(value);

const isPieceFacing = (value: string): value is PieceFacing =>
    HORIZONTAL_DIRECTIONS.some((candidate) => candidate === value);

/**
 * Java's `Direction.Plane.HORIZONTAL.getRandomDirection`: one draw over four faces.
 *
 * @javaSource Direction$Plane.getRandomDirection
 */
const randomHorizontal = (random: RandomSource): PieceFacing =>
    HORIZONTAL_DIRECTIONS[random.nextInt(HORIZONTAL_DIRECTIONS.length)] ?? 'north';

/**
 * The mirror and turn Java's `StructurePiece.setOrientation` derives from an orientation.
 *
 * @javaSee StructurePiece.setOrientation
 */
interface StateTransform {
    /** Whether `Mirror.LEFT_RIGHT` runs first, which inverts the z axis. */
    readonly mirrored: boolean;
    /** The quarter turns applied after the mirror. */
    readonly quarterTurns: number;
}

const STATE_TRANSFORMS: Readonly<Record<PieceFacing, StateTransform>> = {
    north: { mirrored: false, quarterTurns: 0 },
    east: { mirrored: false, quarterTurns: 1 },
    south: { mirrored: true, quarterTurns: 0 },
    west: { mirrored: true, quarterTurns: 1 }
};

/**
 * Java's `Mirror.LEFT_RIGHT`: north and south swap, the other four faces stay.
 *
 * @javaSource Mirror.LEFT_RIGHT
 */
const mirrorAcrossZ = (direction: Direction): Direction =>
    direction === 'north' ? 'south' : direction === 'south' ? 'north' : direction;

/** A facing, mirrored and then turned, which is the order `mirror` and `rotate` run in. */
const turnFacing = (direction: Direction, transform: StateTransform): Direction =>
    rotateDirection(transform.mirrored ? mirrorAcrossZ(direction) : direction, rotationOf(transform.quarterTurns));

/** A quarter turn swaps the two horizontal axes of a pillar. */
const turnAxis = (axis: string, transform: StateTransform): string =>
    transform.quarterTurns % 2 === 0 ? axis : axis === 'x' ? 'z' : axis === 'z' ? 'x' : axis;

/** A mirror swaps the left and right corners of a stair; a turn leaves the corner alone. */
const MIRRORED_SHAPES: Readonly<Record<string, string>> = {
    inner_left: 'inner_right',
    inner_right: 'inner_left',
    outer_left: 'outer_right',
    outer_right: 'outer_left'
};

/**
 * A block state carried into the piece's orientation.
 *
 * The three property shapes a scattered piece writes all move: `facing` and `axis` turn, `shape`
 * flips under the mirror, and the per-side booleans a vine or a tripwire carries move to the
 * side they end up on.
 */
const turnState = (state: BlockState, transform: StateTransform): BlockState => {
    if (!transform.mirrored && transform.quarterTurns === 0) return state;

    const properties: Record<string, string> = {};
    for (const [name, value] of Object.entries(state.properties)) {
        if (name === 'facing' && isDirection(value)) properties[name] = turnFacing(value, transform);
        else if (name === 'axis') properties[name] = turnAxis(value, transform);
        else if (name === 'shape' && transform.mirrored) properties[name] = MIRRORED_SHAPES[value] ?? value;
        else if (isPieceFacing(name)) properties[turnFacing(name, transform)] = value;
        else properties[name] = value;
    }

    return { name: state.name, properties };
};

/**
 * Java's `StructurePiece.makeBoundingBox`: the depth runs along the piece's own facing.
 *
 * @javaSource StructurePiece.makeBoundingBox
 */
const scatteredBox = (
    x: number,
    y: number,
    z: number,
    facing: PieceFacing,
    width: number,
    height: number,
    depth: number
): BoundingBox =>
    facing === 'north' || facing === 'south'
        ? boxFromSize(x, y, z, width, height, depth)
        : boxFromSize(x, y, z, depth, height, width);

/**
 * Java's `ScatteredFeaturePiece.updateAverageGroundHeight`, taken against the bare terrain.
 *
 * Java averages the surface over the part of the footprint inside the first chunk that places
 * the piece, and keeps that height for every chunk after. The start chunk stands in for that
 * first chunk here; it always holds the footprint's corner.
 *
 * @returns The mean `MOTION_BLOCKING_NO_LEAVES` surface under that part of the footprint,
 *   truncated the way Java's integer division truncates.
 *
 * @javaSource ScatteredFeaturePiece.updateAverageGroundHeight
 */
const averageGroundHeight = (context: StructureBuildContext, box: BoundingBox): number => {
    const chunkMinX = context.chunkX * 16;
    const chunkMinZ = context.chunkZ * 16;
    let total = 0;
    let count = 0;
    for (let z = Math.max(box.minZ, chunkMinZ); z <= Math.min(box.maxZ, chunkMinZ + 15); z++) {
        for (let x = Math.max(box.minX, chunkMinX); x <= Math.min(box.maxX, chunkMinX + 15); x++) {
            total += context.level.baseHeight(x, z, 'MOTION_BLOCKING_NO_LEAVES');
            count++;
        }
    }

    return count === 0 ? context.level.seaLevel : Math.trunc(total / count);
};

/**
 * Java's `ScatteredFeaturePiece.updateHeightPositionToLowestGroundHeight`, taken against the bare
 * terrain: the lowest `MOTION_BLOCKING_NO_LEAVES` surface under the whole footprint.
 *
 * @javaSource ScatteredFeaturePiece.updateHeightPositionToLowestGroundHeight
 */
const lowestGroundHeight = (level: StructureLevel, box: BoundingBox): number => {
    let lowest = level.minY + level.height;
    for (let z = box.minZ; z <= box.maxZ; z++) {
        for (let x = box.minX; x <= box.maxX; x++) {
            lowest = Math.min(lowest, level.baseHeight(x, z, 'MOTION_BLOCKING_NO_LEAVES'));
        }
    }
    return lowest;
};

/** The box a scattered piece ends up in, already settled onto the terrain. */
const settledScatteredBox = (
    context: StructureBuildContext,
    facing: PieceFacing,
    width: number,
    height: number,
    depth: number
): BoundingBox => {
    const footprint = scatteredBox(context.chunkX * 16, 0, context.chunkZ * 16, facing, width, height, depth);
    const ground = averageGroundHeight(context, footprint);
    return { ...footprint, minY: ground, maxY: ground + height - 1 };
};

/** The middle of a chunk, which is where `Structure.onTopOfChunkCenter` takes its sample. */
const chunkCenter = (chunkX: number, chunkZ: number): { x: number; z: number } => ({
    x: chunkX * 16 + 8,
    z: chunkZ * 16 + 8
});

/**
 * The shape every scattered structure shares: a generation point on top of the chunk's middle,
 * and one piece turned a drawn quarter turn and settled onto the terrain under it.
 *
 * Java's `SinglePieceStructure.findGenerationPoint` reads the one column the generation point
 * sits on and hands the piece itself to `onTopOfChunkCenter` as a consumer, so the facing draw
 * and the settling happen behind the biome check. Settling is the expensive half: it averages
 * the terrain over the piece's whole footprint, which for a desert pyramid is 441 columns
 * against the generation point's one.
 *
 * @javaSource SinglePieceStructure.findGenerationPoint
 */
const scatteredLayout = (
    context: StructureBuildContext,
    heightmap: 'WORLD_SURFACE_WG' | 'OCEAN_FLOOR_WG',
    assemble: () => readonly StructurePiece[]
): StructureLayout => {
    const center = chunkCenter(context.chunkX, context.chunkZ);
    return {
        origin: { x: center.x, y: firstOccupiedHeight(context.level, center.x, center.z, heightmap), z: center.z },
        pieces: assemble
    };
};

/**
 * Java's `Structure.getLowestY` from the chunk's corner: the lowest of the four corner heights of
 * a footprint, measured one past its far edges.
 *
 * @javaSource Structure.getLowestY(Lnet/minecraft/world/level/levelgen/structure/Structure$GenerationContext;IIII)I
 */
const lowestCornerY = (context: StructureBuildContext, width: number, depth: number): number => {
    const x = context.chunkX * 16;
    const z = context.chunkZ * 16;
    const at = (cornerX: number, cornerZ: number): number =>
        firstOccupiedHeight(context.level, cornerX, cornerZ, 'WORLD_SURFACE_WG');
    return Math.min(at(x, z), at(x, z + depth), at(x + width, z), at(x + width, z + depth));
};

/**
 * Java's `SinglePieceStructure`: a desert pyramid or a jungle temple, which also needs all four
 * corners of its footprint at or above sea level, so neither stands in a lake or half off a cliff.
 *
 * @javaSource SinglePieceStructure.findGenerationPoint
 */
const singlePieceLayout = (
    context: StructureBuildContext,
    extent: { readonly width: number; readonly depth: number },
    assemble: () => readonly StructurePiece[]
): StructureLayout | undefined =>
    lowestCornerY(context, extent.width, extent.depth) < context.level.seaLevel
        ? undefined
        : scatteredLayout(context, 'WORLD_SURFACE_WG', assemble);

/** One scattered piece, turned a drawn quarter turn and settled onto the terrain under it. */
const settledScatteredPiece = <T>(
    context: StructureBuildContext,
    extent: { readonly width: number; readonly height: number; readonly depth: number },
    construct: (box: BoundingBox, facing: PieceFacing) => T
): readonly T[] => {
    const facing = randomHorizontal(context.random);
    return [construct(settledScatteredBox(context, facing, extent.width, extent.height, extent.depth), facing)];
};

/** A block state, spelled the way Java's `defaultBlockState` with explicit values would be. */
const block = (name: string, properties: Readonly<Record<string, string>> = {}): BlockState => ({ name, properties });

const AIR = block('minecraft:air');
const SAND = block('minecraft:sand');
const SANDSTONE = block('minecraft:sandstone');
const CHISELED_SANDSTONE = block('minecraft:chiseled_sandstone');
const CUT_SANDSTONE = block('minecraft:cut_sandstone');
const ORANGE_TERRACOTTA = block('minecraft:orange_terracotta');
const BLUE_TERRACOTTA = block('minecraft:blue_terracotta');
const TNT = block('minecraft:tnt');
const STONE_PRESSURE_PLATE = block('minecraft:stone_pressure_plate');
const SANDSTONE_SLAB = block('minecraft:sandstone_slab');
const SUSPICIOUS_SAND = block('minecraft:suspicious_sand');
const CHISELED_STONE_BRICKS = block('minecraft:chiseled_stone_bricks');
const SANDSTONE_STAIRS = 'minecraft:sandstone_stairs';
const COBBLESTONE_STAIRS = 'minecraft:cobblestone_stairs';
const COBBLESTONE = block('minecraft:cobblestone');
const MOSSY_COBBLESTONE = block('minecraft:mossy_cobblestone');
const CHEST = block('minecraft:chest');
const SPRUCE_PLANKS = block('minecraft:spruce_planks');
const OAK_LOG = block('minecraft:oak_log', { axis: 'y' });
const OAK_FENCE = block('minecraft:oak_fence');
const CAULDRON = block('minecraft:cauldron');
const CRAFTING_TABLE = block('minecraft:crafting_table');
const POTTED_RED_MUSHROOM = block('minecraft:potted_red_mushroom');

/** The three airs, which Java's air test answers yes for. */
const AIR_BLOCKS: ReadonlySet<string> = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air']);

/**
 * Java's `isSolidRender`, which `reorient` turns a chest away from: a block every face of which
 * is sturdy. A writer that cannot tell takes every block but air as solid.
 */
const isSolidRender = (writer: StructureWriter, state: BlockState): boolean => {
    if (writer.isFaceSturdy === undefined) return !AIR_BLOCKS.has(state.name);
    return (['north', 'east', 'south', 'west', 'up', 'down'] as const).every((face) =>
        writer.isFaceSturdy?.(state, face)
    );
};

/** The states a column may be filled through, which is Java's air-or-fluid test. */
const PASSABLE_COLUMN: ReadonlySet<string> = new Set([
    'minecraft:air',
    'minecraft:cave_air',
    'minecraft:void_air',
    'minecraft:water',
    'minecraft:lava'
]);

/**
 * A piece written in Java's scattered-feature frame.
 *
 * Everything a subclass writes is in local coordinates with `+x` to the piece's right, `+y` up
 * and `+z` into it, and the mapping into the world is this class's whole job.
 */
abstract class ScatteredPiece implements StructurePiece {
    protected constructor(
        public readonly boundingBox: BoundingBox,
        private readonly facing: PieceFacing
    ) {}

    private get transform(): StateTransform {
        return STATE_TRANSFORMS[this.facing];
    }

    /** Writes the piece's blocks, in Java's own order so the random stream matches. */
    public abstract place(writer: StructureWriter, random: RandomSource): void;

    /**
     * Java's `StructurePiece.getWorldX`.
     *
     * @javaSource StructurePiece.getWorldX
     */
    protected worldX(x: number, z: number): number {
        if (this.facing === 'west') return this.boundingBox.maxX - z;
        if (this.facing === 'east') return this.boundingBox.minX + z;
        return this.boundingBox.minX + x;
    }

    /**
     * Java's `StructurePiece.getWorldY`.
     *
     * @javaSource StructurePiece.getWorldY
     */
    protected worldY(y: number): number {
        return this.boundingBox.minY + y;
    }

    /**
     * Java's `StructurePiece.getWorldZ`.
     *
     * @javaSource StructurePiece.getWorldZ
     */
    protected worldZ(x: number, z: number): number {
        if (this.facing === 'north') return this.boundingBox.maxZ - z;
        if (this.facing === 'south') return this.boundingBox.minZ + z;
        return this.boundingBox.minZ + x;
    }

    /**
     * Java's `StructurePiece.placeBlock`.
     *
     * @javaSource StructurePiece.placeBlock
     */
    protected put(writer: StructureWriter, x: number, y: number, z: number, state: BlockState): void {
        writer.setBlock(this.worldX(x, z), this.worldY(y), this.worldZ(x, z), turnState(state, this.transform));
    }

    /** Attaches block entity data to a block the piece already wrote. */
    protected attach(
        writer: StructureWriter,
        x: number,
        y: number,
        z: number,
        request: { id: string; lootTable?: string; spawnEntity?: string }
    ): void {
        writer.setBlockEntity(this.worldX(x, z), this.worldY(y), this.worldZ(x, z), request);
    }

    /**
     * Java's `StructurePiece.getBlock`: the block at a local position, or air outside the chunk
     * being written, which is all of the world a piece's `postProcess` may read.
     *
     * Reading past the chunk answers air rather than the neighbor's block, so a write it gates
     * is skipped there; the write would have been dropped at the chunk's edge anyway.
     *
     * @javaSource StructurePiece.getBlock
     */
    protected blockAt(writer: StructureWriter, x: number, y: number, z: number): BlockState {
        return writer.blockAt(this.worldX(x, z), this.worldY(y), this.worldZ(x, z));
    }

    /**
     * Java's `StructurePiece.createChest`: a chest turned by `reorient` against the blocks beside
     * it, written without the piece's own turn, with a loot seed drawn from the piece's random.
     *
     * @returns Whether the chest landed, which is when Java draws the seed.
     *
     * @javaSource StructurePiece.createChest(Lnet/minecraft/world/level/ServerLevelAccessor;Lnet/minecraft/world/level/levelgen/structure/BoundingBox;Lnet/minecraft/util/RandomSource;Lnet/minecraft/core/BlockPos;Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/level/block/state/BlockState;)Z
     */
    protected createChest(
        writer: StructureWriter,
        random: RandomSource,
        x: number,
        y: number,
        z: number,
        lootTable: string
    ): boolean {
        const worldX = this.worldX(x, z);
        const worldY = this.worldY(y);
        const worldZ = this.worldZ(x, z);
        if (writer.blockAt(worldX, worldY, worldZ).name === CHEST.name) return false;

        const facing = chestFacing(writer, worldX, worldY, worldZ, (state) => isSolidRender(writer, state));
        if (!writer.setBlock(worldX, worldY, worldZ, block(CHEST.name, { facing }))) return false;
        writer.setBlockEntity(worldX, worldY, worldZ, { id: CHEST.name, lootTable });
        random.nextLong();
        return true;
    }

    /**
     * Java's `StructurePiece.createDispenser`: a dispenser turned with the piece, with a loot seed
     * drawn from the piece's random.
     *
     * @javaSource StructurePiece.createDispenser
     */
    protected createDispenser(
        writer: StructureWriter,
        random: RandomSource,
        x: number,
        y: number,
        z: number,
        facing: Direction,
        lootTable: string
    ): boolean {
        if (this.blockAt(writer, x, y, z).name === 'minecraft:dispenser') return false;
        const state = block('minecraft:dispenser', { facing, triggered: 'false' });
        if (!writer.setBlock(this.worldX(x, z), this.worldY(y), this.worldZ(x, z), turnState(state, this.transform))) {
            return false;
        }
        this.attach(writer, x, y, z, { id: 'minecraft:dispenser', lootTable });
        random.nextLong();
        return true;
    }

    /**
     * Java's `StructurePiece.generateBox` with an edge and an inner state, which walks y, then x,
     * then z. With `skipAir` it leaves the air it finds, so a room is cut only into what stands.
     *
     * @javaSource StructurePiece.generateBox(Lnet/minecraft/world/level/WorldGenLevel;Lnet/minecraft/world/level/levelgen/structure/BoundingBox;IIIIIILnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/block/state/BlockState;Z)V
     */
    protected generateBox(
        writer: StructureWriter,
        x1: number,
        y1: number,
        z1: number,
        x2: number,
        y2: number,
        z2: number,
        edge: BlockState,
        inner: BlockState,
        skipAir = false
    ): void {
        for (let y = y1; y <= y2; y++) {
            for (let x = x1; x <= x2; x++) {
                for (let z = z1; z <= z2; z++) {
                    if (skipAir && AIR_BLOCKS.has(this.blockAt(writer, x, y, z).name)) continue;
                    const onEdge = y === y1 || y === y2 || x === x1 || x === x2 || z === z1 || z === z2;
                    this.put(writer, x, y, z, onEdge ? edge : inner);
                }
            }
        }
    }

    /** {@link generateBox} with one state for the edge and the inside. */
    protected fill(
        writer: StructureWriter,
        x1: number,
        y1: number,
        z1: number,
        x2: number,
        y2: number,
        z2: number,
        state: BlockState
    ): void {
        this.generateBox(writer, x1, y1, z1, x2, y2, z2, state, state);
    }

    /**
     * Java's `generateBox` with a `BlockSelector`.
     *
     * The selector draws for every position in the range, whether or not the position lands in
     * the chunk being written, which is what keeps the stream the same in every chunk the piece
     * covers.
     */
    protected fillSelected(
        writer: StructureWriter,
        random: RandomSource,
        x1: number,
        y1: number,
        z1: number,
        x2: number,
        y2: number,
        z2: number,
        select: (random: RandomSource) => BlockState
    ): void {
        for (let y = y1; y <= y2; y++) {
            for (let x = x1; x <= x2; x++) {
                for (let z = z1; z <= z2; z++) this.put(writer, x, y, z, select(random));
            }
        }
    }

    /**
     * Java's `StructurePiece.fillColumnDown`: carries a block down until it meets ground.
     *
     * The walk stops as soon as a write is dropped, because the clip box spans the chunk's whole
     * height and so a first dropped write means the column is not in this chunk at all.
     *
     * @javaSource StructurePiece.fillColumnDown
     */
    protected fillColumnDown(writer: StructureWriter, state: BlockState, x: number, y: number, z: number): void {
        const worldX = this.worldX(x, z);
        const worldZ = this.worldZ(x, z);
        const floor = writer.level.minY + 1;

        for (let worldY = this.worldY(y); worldY > floor; worldY--) {
            if (!PASSABLE_COLUMN.has(writer.blockAt(worldX, worldY, worldZ).name)) return;
            if (!writer.setBlock(worldX, worldY, worldZ, turnState(state, this.transform))) return;
        }
    }
}

// ---------------------------------------------------------------------------
// Desert pyramid
// ---------------------------------------------------------------------------

/** The extent of Java's `DesertPyramidPiece`, which it passes to `ScatteredFeaturePiece`. */
const DESERT_PYRAMID = { width: 21, height: 15, depth: 21 } as const;

/**
 * Where Java's `DesertPyramidPiece.addCellar` puts the middle of the cellar's floor.
 *
 * @javaSee DesertPyramidPiece.addCellar
 */
const DESERT_CELLAR: readonly [number, number, number] = [16, -4, 13];

const stairs = (name: string, facing: PieceFacing): BlockState => block(name, { facing });

/**
 * One band of a tower's face, bottom to top, as the three blocks across it: the cut sandstone
 * and orange terracotta stripes with a chiseled eye in the middle of two of them.
 */
const TOWER_SIDE_BANDS: ReadonlyArray<readonly [number, readonly [BlockState, BlockState, BlockState]]> = [
    [2, [CUT_SANDSTONE, ORANGE_TERRACOTTA, CUT_SANDSTONE]],
    [3, [CUT_SANDSTONE, ORANGE_TERRACOTTA, CUT_SANDSTONE]],
    [4, [ORANGE_TERRACOTTA, CHISELED_SANDSTONE, ORANGE_TERRACOTTA]],
    [5, [CUT_SANDSTONE, ORANGE_TERRACOTTA, CUT_SANDSTONE]],
    [6, [ORANGE_TERRACOTTA, CHISELED_SANDSTONE, ORANGE_TERRACOTTA]],
    [7, [ORANGE_TERRACOTTA, ORANGE_TERRACOTTA, ORANGE_TERRACOTTA]],
    [8, [CUT_SANDSTONE, CUT_SANDSTONE, CUT_SANDSTONE]]
];

/**
 * Java's `DesertPyramidPiece`, block for block: the stepped body, the two towers, the corridors,
 * the floor mosaic, the trapped chamber with its four chests, and the cellar whose sand
 * `DesertPyramidStructure.afterPlace` turns partly suspicious.
 *
 * @javaSource DesertPyramidPiece.postProcess
 */
class DesertPyramidPiece extends ScatteredPiece {
    public constructor(boundingBox: BoundingBox, facing: PieceFacing) {
        super(boundingBox, facing);
    }

    public place(writer: StructureWriter, random: RandomSource): void {
        // Java draws the sink in every chunk it places the pyramid in, though only the first
        // chunk's draw moves it; the layout made that move, and the stream still takes the draw.
        random.nextInt(3);
        const width = DESERT_PYRAMID.width;
        const depth = DESERT_PYRAMID.depth;

        this.fill(writer, 0, -4, 0, width - 1, 0, depth - 1, SANDSTONE);
        for (let step = 1; step <= 9; step++) {
            this.fill(writer, step, step, step, width - 1 - step, step, depth - 1 - step, SANDSTONE);
            this.fill(writer, step + 1, step, step + 1, width - 2 - step, step, depth - 2 - step, AIR);
        }
        for (let x = 0; x < width; x++) {
            for (let z = 0; z < depth; z++) this.fillColumnDown(writer, SANDSTONE, x, -5, z);
        }

        const north = stairs(SANDSTONE_STAIRS, 'north');
        const south = stairs(SANDSTONE_STAIRS, 'south');
        const east = stairs(SANDSTONE_STAIRS, 'east');
        const west = stairs(SANDSTONE_STAIRS, 'west');

        // The two towers at the front corners, hollow, capped and ringed with stairs.
        this.generateBox(writer, 0, 0, 0, 4, 9, 4, SANDSTONE, AIR);
        this.fill(writer, 1, 10, 1, 3, 10, 3, SANDSTONE);
        this.put(writer, 2, 10, 0, north);
        this.put(writer, 2, 10, 4, south);
        this.put(writer, 0, 10, 2, east);
        this.put(writer, 4, 10, 2, west);
        this.generateBox(writer, width - 5, 0, 0, width - 1, 9, 4, SANDSTONE, AIR);
        this.fill(writer, width - 4, 10, 1, width - 2, 10, 3, SANDSTONE);
        this.put(writer, width - 3, 10, 0, north);
        this.put(writer, width - 3, 10, 4, south);
        this.put(writer, width - 5, 10, 2, east);
        this.put(writer, width - 1, 10, 2, west);

        // The entrance and the corridors either side of it.
        this.generateBox(writer, 8, 0, 0, 12, 4, 4, SANDSTONE, AIR);
        this.fill(writer, 9, 1, 0, 11, 3, 4, AIR);
        for (const [x, y] of [
            [9, 1],
            [9, 2],
            [9, 3],
            [10, 3],
            [11, 3],
            [11, 2],
            [11, 1]
        ] as const) {
            this.put(writer, x, y, 1, CUT_SANDSTONE);
        }
        this.generateBox(writer, 4, 1, 1, 8, 3, 3, SANDSTONE, AIR);
        this.fill(writer, 4, 1, 2, 8, 2, 2, AIR);
        this.generateBox(writer, 12, 1, 1, 16, 3, 3, SANDSTONE, AIR);
        this.fill(writer, 12, 1, 2, 16, 2, 2, AIR);

        // The main hall: its floor, its four pillars, the side galleries and their windows.
        this.fill(writer, 5, 4, 5, width - 6, 4, depth - 6, SANDSTONE);
        this.fill(writer, 9, 4, 9, 11, 4, 11, AIR);
        this.fill(writer, 8, 1, 8, 8, 3, 8, CUT_SANDSTONE);
        this.fill(writer, 12, 1, 8, 12, 3, 8, CUT_SANDSTONE);
        this.fill(writer, 8, 1, 12, 8, 3, 12, CUT_SANDSTONE);
        this.fill(writer, 12, 1, 12, 12, 3, 12, CUT_SANDSTONE);
        this.fill(writer, 1, 1, 5, 4, 4, 11, SANDSTONE);
        this.fill(writer, width - 5, 1, 5, width - 2, 4, 11, SANDSTONE);
        this.fill(writer, 6, 7, 9, 6, 7, 11, SANDSTONE);
        this.fill(writer, width - 7, 7, 9, width - 7, 7, 11, SANDSTONE);
        this.fill(writer, 5, 5, 9, 5, 7, 11, CUT_SANDSTONE);
        this.fill(writer, width - 6, 5, 9, width - 6, 7, 11, CUT_SANDSTONE);
        this.put(writer, 5, 5, 10, AIR);
        this.put(writer, 5, 6, 10, AIR);
        this.put(writer, 6, 6, 10, AIR);
        this.put(writer, width - 6, 5, 10, AIR);
        this.put(writer, width - 6, 6, 10, AIR);
        this.put(writer, width - 7, 6, 10, AIR);
        this.fill(writer, 2, 4, 4, 2, 6, 4, AIR);
        this.fill(writer, width - 3, 4, 4, width - 3, 6, 4, AIR);
        this.put(writer, 2, 4, 5, north);
        this.put(writer, 2, 3, 4, north);
        this.put(writer, width - 3, 4, 5, north);
        this.put(writer, width - 3, 3, 4, north);
        this.fill(writer, 1, 1, 3, 2, 2, 3, SANDSTONE);
        this.fill(writer, width - 3, 1, 3, width - 2, 2, 3, SANDSTONE);
        this.put(writer, 1, 1, 2, SANDSTONE);
        this.put(writer, width - 2, 1, 2, SANDSTONE);
        this.put(writer, 1, 2, 2, SANDSTONE_SLAB);
        this.put(writer, width - 2, 2, 2, SANDSTONE_SLAB);
        this.put(writer, 2, 1, 2, west);
        this.put(writer, width - 3, 1, 2, east);
        this.fill(writer, 4, 3, 5, 4, 3, 17, SANDSTONE);
        this.fill(writer, width - 5, 3, 5, width - 5, 3, 17, SANDSTONE);
        this.fill(writer, 3, 1, 5, 4, 2, 16, AIR);
        this.fill(writer, width - 6, 1, 5, width - 5, 2, 16, AIR);
        for (let z = 5; z <= 17; z += 2) {
            this.put(writer, 4, 1, z, CUT_SANDSTONE);
            this.put(writer, 4, 2, z, CHISELED_SANDSTONE);
            this.put(writer, width - 5, 1, z, CUT_SANDSTONE);
            this.put(writer, width - 5, 2, z, CHISELED_SANDSTONE);
        }

        // The floor mosaic over the chamber.
        for (const [x, z] of [
            [10, 7],
            [10, 8],
            [9, 9],
            [11, 9],
            [8, 10],
            [12, 10],
            [7, 10],
            [13, 10],
            [9, 11],
            [11, 11],
            [10, 12],
            [10, 13]
        ] as const) {
            this.put(writer, x, 0, z, ORANGE_TERRACOTTA);
        }
        this.put(writer, 10, 0, 10, BLUE_TERRACOTTA);

        // The banded faces of the two towers, outward and to the front.
        for (const x of [0, width - 1]) {
            for (const [y, band] of TOWER_SIDE_BANDS) {
                this.put(writer, x, y, 1, band[0]);
                this.put(writer, x, y, 2, band[1]);
                this.put(writer, x, y, 3, band[2]);
            }
        }
        for (const x of [2, width - 3]) {
            for (const [y, band] of TOWER_SIDE_BANDS) {
                this.put(writer, x - 1, y, 0, band[0]);
                this.put(writer, x, y, 0, band[1]);
                this.put(writer, x + 1, y, 0, band[2]);
            }
        }
        this.fill(writer, 8, 4, 0, 12, 6, 0, CUT_SANDSTONE);
        this.put(writer, 8, 6, 0, AIR);
        this.put(writer, 12, 6, 0, AIR);
        this.put(writer, 9, 5, 0, ORANGE_TERRACOTTA);
        this.put(writer, 10, 5, 0, CHISELED_SANDSTONE);
        this.put(writer, 11, 5, 0, ORANGE_TERRACOTTA);

        // The chamber: a shaft down from the mosaic, the pressure plate over the TNT, and the four
        // alcoves a chest each.
        this.fill(writer, 8, -14, 8, 12, -11, 12, CUT_SANDSTONE);
        this.fill(writer, 8, -10, 8, 12, -10, 12, CHISELED_SANDSTONE);
        this.fill(writer, 8, -9, 8, 12, -9, 12, CUT_SANDSTONE);
        this.fill(writer, 8, -8, 8, 12, -1, 12, SANDSTONE);
        this.fill(writer, 9, -11, 9, 11, -1, 11, AIR);
        this.put(writer, 10, -11, 10, STONE_PRESSURE_PLATE);
        this.generateBox(writer, 9, -13, 9, 11, -13, 11, TNT, AIR);
        for (const [x, z, outX, outZ] of [
            [8, 10, 7, 10],
            [12, 10, 13, 10],
            [10, 8, 10, 7],
            [10, 12, 10, 13]
        ] as const) {
            this.put(writer, x, -11, z, AIR);
            this.put(writer, x, -10, z, AIR);
            this.put(writer, outX, -10, outZ, CHISELED_SANDSTONE);
            this.put(writer, outX, -11, outZ, CUT_SANDSTONE);
        }
        // Java walks `Direction.Plane.HORIZONTAL` and steps two blocks along each direction's
        // world step, read here as a local step, which is what Java's code does.
        for (const direction of HORIZONTAL_DIRECTIONS) {
            const [stepX, , stepZ] = DIRECTION_STEPS[direction];
            this.createChest(writer, random, 10 + stepX * 2, -11, 10 + stepZ * 2, 'minecraft:chests/desert_pyramid');
        }

        const sand = this.addCellar(writer, writer.regionRandom ?? random);
        this.placeSuspiciousSand(writer, sand);
    }

    /**
     * Java's `DesertPyramidPiece.addCellar`: the stairs down from the east gallery and the
     * cellar under it.
     *
     * @returns The cellar's sand, as Java's `afterPlace` reads it: the positions that may turn
     *   suspicious, and the one in the roof that always does.
     *
     * @javaSource DesertPyramidPiece.addCellar
     */
    private addCellar(
        writer: StructureWriter,
        regionRandom: RandomSource
    ): {
        readonly positions: Array<readonly [number, number, number]>;
        readonly roof: readonly [number, number, number];
    } {
        const [cx, cy, cz] = DESERT_CELLAR;

        // `addCellarStairs`: Java's default stair turned a quarter counterclockwise.
        const down = stairs(SANDSTONE_STAIRS, 'west');
        this.put(writer, 13, -1, 17, down);
        this.put(writer, 14, -2, 17, down);
        this.put(writer, 15, -3, 17, down);
        const flip = regionRandom.nextBoolean();
        for (let dx = -4; dx <= 0; dx++) this.put(writer, cx + dx, cy + 4, cz + 4, SAND);
        this.put(writer, cx - 2, cy + 3, cz + 4, SAND);
        this.put(writer, cx - 1, cy + 3, cz + 4, flip ? SAND : SANDSTONE);
        this.put(writer, cx, cy + 3, cz + 4, flip ? SANDSTONE : SAND);
        this.put(writer, cx - 1, cy + 2, cz + 4, SAND);
        this.put(writer, cx, cy + 2, cz + 4, SANDSTONE);
        this.put(writer, cx, cy + 1, cz + 4, SAND);

        // `addCellarRoom`: three rings of wall, cut into what stands and not into open air.
        for (const [y, state] of [
            [cy + 1, CUT_SANDSTONE],
            [cy + 2, CHISELED_SANDSTONE],
            [-1, CUT_SANDSTONE]
        ] as const) {
            this.generateBox(writer, cx - 3, y, cz - 3, cx - 3, y, cz + 2, state, state, true);
            this.generateBox(writer, cx + 3, y, cz - 3, cx + 3, y, cz + 2, state, state, true);
            this.generateBox(writer, cx - 3, y, cz - 3, cx + 3, y, cz - 2, state, state, true);
            this.generateBox(writer, cx - 3, y, cz + 3, cx + 3, y, cz + 3, state, state, true);
        }

        const positions: Array<readonly [number, number, number]> = [];
        const sandAt = (x: number, y: number, z: number): void => {
            positions.push([this.worldX(x, z), this.worldY(y), this.worldZ(x, z)]);
        };
        for (let y = cy + 1; y <= cy + 3; y++) {
            for (let x = cx - 2; x <= cx + 2; x++) {
                for (let z = cz - 2; z <= cz + 2; z++) sandAt(x, y, z);
            }
        }

        const roof = this.placeCollapsedRoof(writer, regionRandom, cx - 2, cy + 4, cz - 2, cx + 2, cz + 2);

        this.put(writer, cx, cy, cz, BLUE_TERRACOTTA);
        for (const [dx, dz] of [
            [1, -1],
            [1, 1],
            [-1, -1],
            [-1, 1],
            [2, 0],
            [-2, 0],
            [0, 2],
            [0, -2]
        ] as const) {
            this.put(writer, cx + dx, cy, cz + dz, ORANGE_TERRACOTTA);
        }
        this.put(writer, cx + 3, cy, cz, ORANGE_TERRACOTTA);
        sandAt(cx + 3, cy + 1, cz);
        sandAt(cx + 3, cy + 2, cz);
        this.put(writer, cx + 4, cy + 1, cz, CUT_SANDSTONE);
        this.put(writer, cx + 4, cy + 2, cz, CHISELED_SANDSTONE);
        this.put(writer, cx - 3, cy, cz, ORANGE_TERRACOTTA);
        sandAt(cx - 3, cy + 1, cz);
        sandAt(cx - 3, cy + 2, cz);
        this.put(writer, cx - 4, cy + 1, cz, CUT_SANDSTONE);
        this.put(writer, cx - 4, cy + 2, cz, CHISELED_SANDSTONE);
        this.put(writer, cx, cy, cz + 3, ORANGE_TERRACOTTA);
        sandAt(cx, cy + 1, cz + 3);
        sandAt(cx, cy + 2, cz + 3);
        this.put(writer, cx, cy, cz - 3, ORANGE_TERRACOTTA);
        sandAt(cx, cy + 1, cz - 3);
        sandAt(cx, cy + 2, cz - 3);
        this.put(writer, cx, cy + 1, cz - 4, CUT_SANDSTONE);
        this.put(writer, cx, -2, cz - 4, CHISELED_SANDSTONE);
        return { positions, roof };
    }

    /**
     * Java's `DesertPyramidPiece.placeCollapsedRoof`: the roof over the cellar, a third of it
     * sandstone and the rest sand, drawn from the chunk's region random, and one block of it
     * picked from the world seed to turn suspicious.
     *
     * @returns The world position of the picked block.
     *
     * @javaSource DesertPyramidPiece.placeCollapsedRoof
     */
    private placeCollapsedRoof(
        writer: StructureWriter,
        regionRandom: RandomSource,
        x1: number,
        y: number,
        z1: number,
        x2: number,
        z2: number
    ): readonly [number, number, number] {
        for (let x = x1; x <= x2; x++) {
            for (let z = z1; z <= z2; z++) {
                this.put(writer, x, y, z, regionRandom.nextFloat() < 0.33 ? SANDSTONE : SAND);
            }
        }
        const pick = worldPositionalRandom(writer.seed ?? 0n, this.worldX(x1, z1), this.worldY(y), this.worldZ(x1, z1));
        const x = mthRandomBetweenInclusive(pick, x1, x2);
        const z = mthRandomBetweenInclusive(pick, z1, z2);
        return [this.worldX(x, z), this.worldY(y), this.worldZ(x, z)];
    }

    /**
     * Java's `DesertPyramidStructure.afterPlace`: the roof's picked block and five to seven of
     * the cellar's sand turn suspicious, the rest stay sand. The order is the positions sorted
     * and shuffled from the world seed at the pyramid's center, so it is the same in every chunk.
     *
     * @javaSource DesertPyramidStructure.afterPlace
     */
    private placeSuspiciousSand(
        writer: StructureWriter,
        sand: {
            readonly positions: ReadonlyArray<readonly [number, number, number]>;
            readonly roof: readonly [number, number, number];
        }
    ): void {
        const suspicious = ([x, y, z]: readonly [number, number, number]): void => {
            if (!writer.setBlock(x, y, z, SUSPICIOUS_SAND)) return;
            writer.setBlockEntity(x, y, z, {
                id: 'minecraft:brushable_block',
                lootTable: 'minecraft:archaeology/desert_pyramid'
            });
        };
        suspicious(sand.roof);

        // Java's `SortedArraySet` under `Vec3i.compareTo`: by y, then z, then x, each once.
        const byKey = new Map(sand.positions.map((position) => [position.join(','), position] as const));
        const sorted = [...byKey.values()].sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
        const random = worldPositionalRandom(writer.seed ?? 0n, ...boxCenter(this.boundingBox));
        const order = shuffled(sorted, random);
        let remaining = Math.min(sorted.length, 5 + random.nextInt(3));
        for (const position of order) {
            if (remaining > 0) {
                remaining--;
                suspicious(position);
            } else {
                writer.setBlock(position[0], position[1], position[2], SAND);
            }
        }
    }
}

/** Lays out a desert pyramid: one piece, turned, settled onto the sand. */
export const buildDesertPyramid: StructureBuilder = (context): StructureLayout | undefined =>
    singlePieceLayout(context, DESERT_PYRAMID, () => {
        const facing = randomHorizontal(context.random);
        const { width, height, depth } = DESERT_PYRAMID;
        const footprint = scatteredBox(context.chunkX * 16, 0, context.chunkZ * 16, facing, width, height, depth);
        // Java sinks the pyramid zero to two blocks below the lowest sand under it, so its
        // suspicious sand is buried, by the first draw of the first chunk that places it.
        const ground = lowestGroundHeight(context.level, footprint) - context.startRandom().nextInt(3);
        return [new DesertPyramidPiece({ ...footprint, minY: ground, maxY: ground + height - 1 }, facing)];
    });

// ---------------------------------------------------------------------------
// Jungle temple
// ---------------------------------------------------------------------------

/** The extent of Java's `JungleTemplePiece`. */
const JUNGLE_TEMPLE = { width: 12, height: 10, depth: 15 } as const;

/**
 * Java's `JungleTemplePiece.MossStoneSelector`: two draws in five come out plain cobblestone.
 *
 * @javaSource JungleTemplePiece$MossStoneSelector.next
 */
const mossStone = (random: RandomSource): BlockState => (random.nextFloat() < 0.4 ? COBBLESTONE : MOSSY_COBBLESTONE);

const tripwireHook = (facing: PieceFacing): BlockState =>
    block('minecraft:tripwire_hook', { facing, attached: 'true' });

/** A tripwire running along an axis, attached to its hooks. */
const tripwire = (along: 'x' | 'z'): BlockState =>
    block(
        'minecraft:tripwire',
        along === 'x'
            ? { east: 'true', west: 'true', attached: 'true' }
            : { north: 'true', south: 'true', attached: 'true' }
    );

/** Redstone dust connected to the named sides, the way Java's `setValue` chain spells it. */
const redstone = (sides: Readonly<Partial<Record<PieceFacing, 'side' | 'up'>>>): BlockState =>
    block('minecraft:redstone_wire', sides);

/**
 * Java's `JungleTemplePiece`, block for block: the stepped temple, the stairs down, the two arrow
 * traps with their dispensers and the lever puzzle that opens onto the hidden chest.
 *
 * @javaSource JungleTemplePiece.postProcess
 */
class JungleTemplePiece extends ScatteredPiece {
    public constructor(boundingBox: BoundingBox, facing: PieceFacing) {
        super(boundingBox, facing);
    }

    public place(writer: StructureWriter, random: RandomSource): void {
        const moss = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void =>
            this.fillSelected(writer, random, x1, y1, z1, x2, y2, z2, mossStone);
        const air = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void =>
            this.fill(writer, x1, y1, z1, x2, y2, z2, AIR);

        moss(0, -4, 0, JUNGLE_TEMPLE.width - 1, 0, JUNGLE_TEMPLE.depth - 1);
        moss(2, 1, 2, 9, 2, 2);
        moss(2, 1, 12, 9, 2, 12);
        moss(2, 1, 3, 2, 2, 11);
        moss(9, 1, 3, 9, 2, 11);
        moss(1, 3, 1, 10, 6, 1);
        moss(1, 3, 13, 10, 6, 13);
        moss(1, 3, 2, 1, 6, 12);
        moss(10, 3, 2, 10, 6, 12);
        moss(2, 3, 2, 9, 3, 12);
        moss(2, 6, 2, 9, 6, 12);
        moss(3, 7, 3, 8, 7, 11);
        moss(4, 8, 4, 7, 8, 10);
        air(3, 1, 3, 8, 2, 11);
        air(4, 3, 6, 7, 3, 9);
        air(2, 4, 2, 9, 5, 12);
        air(4, 6, 5, 7, 6, 9);
        air(5, 7, 6, 6, 7, 8);
        air(5, 1, 2, 6, 2, 2);
        air(5, 2, 12, 6, 2, 12);
        air(5, 5, 1, 6, 5, 1);
        air(5, 5, 13, 6, 5, 13);
        this.put(writer, 1, 5, 5, AIR);
        this.put(writer, 10, 5, 5, AIR);
        this.put(writer, 1, 5, 9, AIR);
        this.put(writer, 10, 5, 9, AIR);

        for (const z of [0, 14]) {
            for (const x of [2, 4, 7, 9]) moss(x, 4, z, x, 5, z);
        }
        moss(5, 6, 0, 6, 6, 0);
        for (const x of [0, 11]) {
            for (let z = 2; z <= 12; z += 2) moss(x, 4, z, x, 5, z);
            moss(x, 6, 5, x, 6, 5);
            moss(x, 6, 9, x, 6, 9);
        }
        moss(2, 7, 2, 2, 9, 2);
        moss(9, 7, 2, 9, 9, 2);
        moss(2, 7, 12, 2, 9, 12);
        moss(9, 7, 12, 9, 9, 12);
        moss(4, 9, 4, 4, 9, 4);
        moss(7, 9, 4, 7, 9, 4);
        moss(4, 9, 10, 4, 9, 10);
        moss(7, 9, 10, 7, 9, 10);
        moss(5, 9, 7, 6, 9, 7);

        const east = stairs(COBBLESTONE_STAIRS, 'east');
        const west = stairs(COBBLESTONE_STAIRS, 'west');
        const south = stairs(COBBLESTONE_STAIRS, 'south');
        const north = stairs(COBBLESTONE_STAIRS, 'north');
        this.put(writer, 5, 9, 6, north);
        this.put(writer, 6, 9, 6, north);
        this.put(writer, 5, 9, 8, south);
        this.put(writer, 6, 9, 8, south);
        for (let x = 4; x <= 7; x++) this.put(writer, x, 0, 0, north);
        this.put(writer, 4, 1, 8, north);
        this.put(writer, 4, 2, 9, north);
        this.put(writer, 4, 3, 10, north);
        this.put(writer, 7, 1, 8, north);
        this.put(writer, 7, 2, 9, north);
        this.put(writer, 7, 3, 10, north);
        moss(4, 1, 9, 4, 1, 9);
        moss(7, 1, 9, 7, 1, 9);
        moss(4, 1, 10, 7, 2, 10);
        moss(5, 4, 5, 6, 4, 5);
        this.put(writer, 4, 4, 5, east);
        this.put(writer, 7, 4, 5, west);

        // The stairs down into the basement, and the basement's corridors.
        for (let step = 0; step < 4; step++) {
            this.put(writer, 5, -step, 6 + step, south);
            this.put(writer, 6, -step, 6 + step, south);
            air(5, -step, 7 + step, 6, -step, 9 + step);
        }
        air(1, -3, 12, 10, -1, 13);
        air(1, -3, 1, 3, -1, 13);
        air(1, -3, 1, 9, -1, 5);
        for (let z = 1; z <= 13; z += 2) moss(1, -3, z, 1, -2, z);
        for (let z = 2; z <= 12; z += 2) moss(1, -1, z, 3, -1, z);
        moss(2, -2, 1, 5, -2, 1);
        moss(7, -2, 1, 9, -2, 1);
        moss(6, -3, 1, 6, -3, 1);
        moss(6, -1, 1, 6, -1, 1);

        // The first arrow trap: a tripwire across the west corridor, wired to a dispenser.
        this.put(writer, 1, -3, 8, tripwireHook('east'));
        this.put(writer, 4, -3, 8, tripwireHook('west'));
        this.put(writer, 2, -3, 8, tripwire('x'));
        this.put(writer, 3, -3, 8, tripwire('x'));
        const alongZ = redstone({ north: 'side', south: 'side' });
        for (let z = 7; z >= 2; z--) this.put(writer, 5, -3, z, alongZ);
        this.put(writer, 5, -3, 1, redstone({ north: 'side', west: 'side' }));
        this.put(writer, 4, -3, 1, redstone({ east: 'side', west: 'side' }));
        this.put(writer, 3, -3, 1, MOSSY_COBBLESTONE);
        this.createDispenser(writer, random, 3, -2, 1, 'north', 'minecraft:chests/jungle_temple_dispenser');
        this.put(writer, 3, -2, 2, block('minecraft:vine', { south: 'true' }));

        // The second arrow trap, along the north corridor.
        this.put(writer, 7, -3, 1, tripwireHook('north'));
        this.put(writer, 7, -3, 5, tripwireHook('south'));
        for (let z = 2; z <= 4; z++) this.put(writer, 7, -3, z, tripwire('z'));
        this.put(writer, 8, -3, 6, redstone({ east: 'side', west: 'side' }));
        this.put(writer, 9, -3, 6, redstone({ west: 'side', south: 'side' }));
        this.put(writer, 9, -3, 5, redstone({ north: 'side', south: 'up' }));
        this.put(writer, 9, -3, 4, MOSSY_COBBLESTONE);
        this.put(writer, 9, -2, 4, alongZ);
        this.createDispenser(writer, random, 9, -2, 3, 'west', 'minecraft:chests/jungle_temple_dispenser');
        this.put(writer, 8, -1, 3, block('minecraft:vine', { east: 'true' }));
        this.put(writer, 8, -2, 3, block('minecraft:vine', { east: 'true' }));
        this.createChest(writer, random, 8, -3, 3, 'minecraft:chests/jungle_temple');
        for (const [x, y, z] of [
            [9, -3, 2],
            [8, -3, 1],
            [4, -3, 5],
            [5, -2, 5],
            [5, -1, 5],
            [6, -3, 5],
            [7, -2, 5],
            [7, -1, 5],
            [8, -3, 5]
        ] as const) {
            this.put(writer, x, y, z, MOSSY_COBBLESTONE);
        }
        moss(9, -1, 1, 9, -1, 5);

        // The lever puzzle: three levers drive the sticky pistons that open the hidden chest.
        air(8, -3, 8, 10, -1, 10);
        for (let x = 8; x <= 10; x++) this.put(writer, x, -2, 11, CHISELED_STONE_BRICKS);
        const lever = block('minecraft:lever', { facing: 'north', face: 'wall' });
        for (let x = 8; x <= 10; x++) this.put(writer, x, -2, 12, lever);
        moss(8, -3, 8, 8, -3, 10);
        moss(10, -3, 8, 10, -3, 10);
        this.put(writer, 10, -2, 9, MOSSY_COBBLESTONE);
        this.put(writer, 8, -2, 9, alongZ);
        this.put(writer, 8, -2, 10, alongZ);
        this.put(writer, 10, -1, 9, redstone({ north: 'side', south: 'side', east: 'side', west: 'side' }));
        this.put(writer, 9, -2, 8, block('minecraft:sticky_piston', { facing: 'up' }));
        this.put(writer, 10, -2, 8, block('minecraft:sticky_piston', { facing: 'west' }));
        this.put(writer, 10, -1, 8, block('minecraft:sticky_piston', { facing: 'west' }));
        this.put(writer, 10, -2, 10, block('minecraft:repeater', { facing: 'north' }));
        this.createChest(writer, random, 9, -3, 10, 'minecraft:chests/jungle_temple');
    }
}

/** Lays out a jungle temple: one piece, turned, settled onto the jungle floor. */
export const buildJungleTemple: StructureBuilder = (context): StructureLayout | undefined =>
    singlePieceLayout(context, JUNGLE_TEMPLE, () =>
        settledScatteredPiece(context, JUNGLE_TEMPLE, (box, facing) => new JungleTemplePiece(box, facing))
    );

// ---------------------------------------------------------------------------
// Swamp hut
// ---------------------------------------------------------------------------

/** The extent of Java's `SwampHutPiece`. */
const SWAMP_HUT = { width: 7, height: 7, depth: 9 } as const;

/**
 * Java's `SwampHutPiece`, block for block.
 *
 * Java spawns the witch and the black cat as entities inside `postProcess` and marks them
 * persistent. Both are recorded through `StructureWriter.spawnEntity` here, which carries a type
 * and a position and nothing else, so the cat's black coat and the witch's persistence flag do
 * not come along.
 */
class SwampHutPiece extends ScatteredPiece {
    public constructor(boundingBox: BoundingBox, facing: PieceFacing) {
        super(boundingBox, facing);
    }

    public place(writer: StructureWriter): void {
        this.fill(writer, 1, 1, 1, 5, 1, 7, SPRUCE_PLANKS);
        this.fill(writer, 1, 4, 2, 5, 4, 7, SPRUCE_PLANKS);
        this.fill(writer, 2, 1, 0, 4, 1, 0, SPRUCE_PLANKS);
        this.fill(writer, 2, 2, 2, 3, 3, 2, SPRUCE_PLANKS);
        this.fill(writer, 1, 2, 3, 1, 3, 6, SPRUCE_PLANKS);
        this.fill(writer, 5, 2, 3, 5, 3, 6, SPRUCE_PLANKS);
        this.fill(writer, 2, 2, 7, 4, 3, 7, SPRUCE_PLANKS);

        this.fill(writer, 1, 0, 2, 1, 3, 2, OAK_LOG);
        this.fill(writer, 5, 0, 2, 5, 3, 2, OAK_LOG);
        this.fill(writer, 1, 0, 7, 1, 3, 7, OAK_LOG);
        this.fill(writer, 5, 0, 7, 5, 3, 7, OAK_LOG);

        this.put(writer, 2, 3, 2, OAK_FENCE);
        this.put(writer, 3, 3, 7, OAK_FENCE);
        this.put(writer, 1, 3, 4, AIR);
        this.put(writer, 5, 3, 4, AIR);
        this.put(writer, 5, 3, 5, AIR);
        this.put(writer, 1, 3, 5, POTTED_RED_MUSHROOM);
        this.put(writer, 3, 2, 6, CRAFTING_TABLE);
        this.put(writer, 4, 2, 6, CAULDRON);
        this.put(writer, 1, 2, 1, OAK_FENCE);
        this.put(writer, 5, 2, 1, OAK_FENCE);

        this.placeRoof(writer);

        for (let z = 2; z <= 7; z += 5) {
            for (let x = 1; x <= 5; x += 4) this.fillColumnDown(writer, OAK_LOG, x, -1, z);
        }

        // Java creates the witch and the cat at the same spot and lets them scatter on their own.
        const standX = this.worldX(2, 5) + 0.5;
        const standZ = this.worldZ(2, 5) + 0.5;
        writer.spawnEntity('minecraft:witch', standX, this.worldY(2), standZ, 0);
        writer.spawnEntity('minecraft:cat', standX, this.worldY(2), standZ, 0);
    }

    /** The spruce stair roof, with an outer corner at each of the four ends. */
    private placeRoof(writer: StructureWriter): void {
        const north = block('minecraft:spruce_stairs', { facing: 'north', shape: 'straight' });
        const south = block('minecraft:spruce_stairs', { facing: 'south', shape: 'straight' });
        const east = block('minecraft:spruce_stairs', { facing: 'east', shape: 'straight' });
        const west = block('minecraft:spruce_stairs', { facing: 'west', shape: 'straight' });

        this.fill(writer, 0, 4, 1, 6, 4, 1, north);
        this.fill(writer, 0, 4, 2, 0, 4, 7, east);
        this.fill(writer, 6, 4, 2, 6, 4, 7, west);
        this.fill(writer, 0, 4, 8, 6, 4, 8, south);

        this.put(writer, 0, 4, 1, block('minecraft:spruce_stairs', { facing: 'north', shape: 'outer_right' }));
        this.put(writer, 6, 4, 1, block('minecraft:spruce_stairs', { facing: 'north', shape: 'outer_left' }));
        this.put(writer, 0, 4, 8, block('minecraft:spruce_stairs', { facing: 'south', shape: 'outer_left' }));
        this.put(writer, 6, 4, 8, block('minecraft:spruce_stairs', { facing: 'south', shape: 'outer_right' }));
    }
}

/** Lays out a swamp hut: one piece on stilts, turned, settled onto the swamp. */
export const buildSwampHut: StructureBuilder = (context): StructureLayout | undefined =>
    scatteredLayout(context, 'WORLD_SURFACE_WG', () =>
        settledScatteredPiece(context, SWAMP_HUT, (box, facing) => new SwampHutPiece(box, facing))
    );

// ---------------------------------------------------------------------------
// Buried treasure
// ---------------------------------------------------------------------------

/** Where in its chunk Java's `BuriedTreasureStructure` puts the chest, as a block offset. */
const BURIED_TREASURE_OFFSET = 9;

/** The blocks Java accepts as the bed a buried treasure chest is set on. */
const BURIED_TREASURE_BED: ReadonlySet<string> = new Set([
    'minecraft:sandstone',
    'minecraft:stone',
    'minecraft:andesite',
    'minecraft:granite',
    'minecraft:diorite'
]);

/**
 * Java's `BuriedTreasurePiece.isLiquid`, which the sand fill checks the chest's own block for.
 *
 * @javaSource BuriedTreasurePieces$BuriedTreasurePiece.isLiquid
 */
const isLiquid = (state: BlockState): boolean =>
    state.name === 'minecraft:water' || state.name === 'minecraft:lava' || state.properties.waterlogged === 'true';

/**
 * The y Java's `BuriedTreasurePiece` walks down to, found against the bare terrain.
 *
 * @returns The first y below the sea floor whose block below is one Java buries into, or
 *   undefined when the column holds none, which is the case Java's loop falls out of.
 */
const buriedTreasureDepth = (level: StructureLevel, x: number, z: number): number | undefined => {
    for (let y = level.baseHeight(x, z, 'OCEAN_FLOOR_WG'); y > level.minY; y--) {
        if (BURIED_TREASURE_BED.has(level.baseBlock(x, y - 1, z).name)) return y;
    }

    return undefined;
};

/**
 * Java's `BuriedTreasurePiece`: one chest, and sand packed into the air around it.
 *
 * Java takes no orientation, so the piece writes in world coordinates and the chest keeps its
 * default facing.
 */
class BuriedTreasurePiece implements StructurePiece {
    public readonly boundingBox: BoundingBox;

    public constructor(
        private readonly x: number,
        private readonly y: number,
        private readonly z: number
    ) {
        this.boundingBox = boxFromSize(x, y, z, 1, 1, 1);
    }

    /** Writes the chest and attaches the buried treasure loot table to it. */
    public place(writer: StructureWriter): void {
        const existing = writer.blockAt(this.x, this.y, this.z);
        const filler = existing.name !== 'minecraft:air' && !isLiquid(existing) ? existing : SAND;

        for (const [stepX, stepY, stepZ] of Object.values(DIRECTION_STEPS)) {
            const x = this.x + stepX;
            const y = this.y + stepY;
            const z = this.z + stepZ;
            if (writer.blockAt(x, y, z).name !== 'minecraft:air') continue;
            if (writer.blockAt(x, y - 1, z).name === 'minecraft:air') continue;

            writer.setBlock(x, y, z, filler);
        }

        writer.setBlock(this.x, this.y, this.z, CHEST);
        writer.setBlockEntity(this.x, this.y, this.z, {
            id: 'minecraft:chest',
            lootTable: 'minecraft:chests/buried_treasure'
        });
    }
}

/**
 * Lays out a buried treasure: one chest, nine blocks into the chunk and under the sea floor.
 *
 * Java walks down from the sea floor inside `postProcess`, so the chest's depth is decided once
 * per chunk; the walk happens here instead, against the bare terrain, for the reason the module
 * comment gives. The piece's box is therefore the chest's own block rather than Java's marker
 * at y 90.
 */
export const buildBuriedTreasure: StructureBuilder = (context): StructureLayout | undefined =>
    scatteredLayout(context, 'OCEAN_FLOOR_WG', () => {
        const x = context.chunkX * 16 + BURIED_TREASURE_OFFSET;
        const z = context.chunkZ * 16 + BURIED_TREASURE_OFFSET;
        const y = buriedTreasureDepth(context.level, x, z);

        // A column with no sea floor to bury the chest under holds no treasure, which the empty
        // piece list reports the same way Java's `StructureStart.isValid` does.
        return y === undefined ? [] : [new BuriedTreasurePiece(x, y, z)];
    });

registerStructurePieceFieldsCodec('scattered.desert-pyramid', DesertPyramidPiece.prototype);
registerStructurePieceFieldsCodec('scattered.jungle-temple', JungleTemplePiece.prototype);
registerStructurePieceFieldsCodec('scattered.swamp-hut', SwampHutPiece.prototype);
registerStructurePieceFieldsCodec('scattered.buried-treasure', BuriedTreasurePiece.prototype);
