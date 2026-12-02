/**
 * The legacy structures Java builds out of its own `.nbt` templates.
 *
 * Java keeps these in code rather than in data: a class picks the template, the rotation and the
 * height, and `TemplateStructurePiece` stamps the file. The shipwreck, the igloo, the ocean
 * ruin, the ruined portal and the nether fossil are all that shape, and between them they are 13
 * of the 24 structures the data has no recipe for.
 *
 * One thing is done differently from Java here, and it is deliberate. Java settles these
 * structures onto the terrain inside `postProcess`, which runs once per chunk the structure
 * covers, from that chunk's own random. A beached shipwreck therefore draws its `nextInt(3)`
 * sink depth separately in each chunk and can end up sheared along a chunk border. This settles
 * the y once, while the structure is laid out, so the whole of it lands at one height. The
 * result is a whole shipwreck where Java sometimes has two halves at different heights.
 */
import type { Placement, RandomSource, Rotation, TemplatePosition } from '@jsprismarine/structures';
import { pivotedCorner } from '@jsprismarine/structures';

import { sampleStructureHeight } from './javaStructureHeight';
import { rotationOf } from './javaStructureJigsaw';
import type { StructureBuildContext, StructureBuilder, StructureLayout } from './javaStructureStarts';
import type { TemplatePieceOptions } from './javaStructureTemplatePiece';
import {
    registerTemplatePieceMarkerHandler,
    registerTemplatePiecePostPlacementHandler
} from './javaStructureTemplatePiece';
import { TemplatePiece } from './javaStructureTemplatePiece';
import type { StructurePiece } from './javaStructureWorld';
import { firstOccupiedHeight } from './javaStructureWorld';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/**
 * Java's `Util.getRandom`: one entry of an array, by a single draw.
 *
 * @javaSource Util.getRandom([Ljava/lang/Object;Lnet/minecraft/util/RandomSource;)Ljava/lang/Object;
 */
const randomOf = <T>(values: readonly T[], random: RandomSource): T => values[random.nextInt(values.length)]!;

/** The middle block of a chunk, which is where Java takes a legacy structure's generation point. */
const chunkMiddle = (chunkX: number, chunkZ: number): { x: number; z: number } => ({
    x: chunkX * 16 + 8,
    z: chunkZ * 16 + 8
});

/** Builds a template piece, dropping it when this server does not carry the template. */
const pieceOf = (options: TemplatePieceOptions): StructurePiece[] => {
    const piece = new TemplatePiece(options);
    return piece.isPresent ? [piece] : [];
};

// ---------------------------------------------------------------------------
// Shipwreck
// ---------------------------------------------------------------------------

/** The pivot Java turns a shipwreck about. */
const SHIPWRECK_PIVOT: TemplatePosition = [4, 0, 15];

/** The hulls that may wash up on a beach: nothing upside down and nothing on its side. */
const BEACHED_SHIPWRECKS = [
    'with_mast',
    'sideways_full',
    'sideways_fronthalf',
    'sideways_backhalf',
    'rightsideup_full',
    'rightsideup_fronthalf',
    'rightsideup_backhalf',
    'with_mast_degraded',
    'rightsideup_full_degraded',
    'rightsideup_fronthalf_degraded',
    'rightsideup_backhalf_degraded'
] as const;

/** Every hull, which is what sinks in open water. */
const OCEAN_SHIPWRECKS = [
    'with_mast',
    'upsidedown_full',
    'upsidedown_fronthalf',
    'upsidedown_backhalf',
    'sideways_full',
    'sideways_fronthalf',
    'sideways_backhalf',
    'rightsideup_full',
    'rightsideup_fronthalf',
    'rightsideup_backhalf',
    'with_mast_degraded',
    'upsidedown_full_degraded',
    'upsidedown_fronthalf_degraded',
    'upsidedown_backhalf_degraded',
    'sideways_full_degraded',
    'sideways_fronthalf_degraded',
    'sideways_backhalf_degraded',
    'rightsideup_full_degraded',
    'rightsideup_fronthalf_degraded',
    'rightsideup_backhalf_degraded'
] as const;

/** Which loot table each of a shipwreck's three chests rolls. */
const SHIPWRECK_CHESTS: Readonly<Record<string, string>> = {
    map_chest: 'minecraft:chests/shipwreck_map',
    treasure_chest: 'minecraft:chests/shipwreck_treasure',
    supply_chest: 'minecraft:chests/shipwreck_supply'
};

/**
 * Lays out a shipwreck: one hull, turned, sunk to the sea floor or beached on the shore.
 */
export const buildShipwreck: StructureBuilder = (context): StructureLayout | undefined => {
    const beached = context.definition.is_beached === true;
    const heightmap = beached ? 'WORLD_SURFACE_WG' : 'OCEAN_FLOOR_WG';
    const middle = chunkMiddle(context.chunkX, context.chunkZ);

    return {
        origin: { x: middle.x, y: firstOccupiedHeight(context.level, middle.x, middle.z, heightmap), z: middle.z },
        pieces: () => {
            const rotation = rotationOf(context.random.nextInt(4));
            const names = beached ? BEACHED_SHIPWRECKS : OCEAN_SHIPWRECKS;
            const template = `minecraft:shipwreck/${randomOf(names, context.random)}`;

            const placement: Placement = { rotation };
            const size = context.templates.size(template, placement);
            if (size === undefined) return [];

            const corner = pivotedCorner(
                [context.chunkX * 16, 0, context.chunkZ * 16],
                context.templates.template(template)!.size,
                placement,
                SHIPWRECK_PIVOT
            );

            // Java averages the floor over the hull's whole footprint, and for a beached hull
            // takes the lowest column and sinks the ship into it.
            const floors = footprintHeights(context, corner, size, heightmap);
            const y = beached
                ? floors.lowest - Math.trunc(size[1] / 2) - context.random.nextInt(3)
                : Math.trunc(floors.total / floors.count);

            return pieceOf({
                store: context.templates,
                template,
                position: [corner[0], y, corner[2]],
                // Java's template sits at the chunk corner and turns about its pivot, and the
                // wood a wreck is built of is drawn from where it sits.
                javaPosition: [context.chunkX * 16, y, context.chunkZ * 16],
                placement,
                // Java's ShipwreckPiece uses STRUCTURE_AND_AIR, leaving the water or shore
                // terrain under the template's air blocks in place.
                overwrite: false,
                markerAction: { type: 'shipwreck' }
            });
        }
    };
};

/** The terrain heights under a piece's footprint, which is how a hull finds the sea floor. */
const footprintHeights = (
    context: StructureBuildContext,
    corner: TemplatePosition,
    size: TemplatePosition,
    heightmap: 'WORLD_SURFACE_WG' | 'OCEAN_FLOOR_WG'
): { total: number; count: number; lowest: number } => {
    let total = 0;
    let count = 0;
    let lowest = context.level.minY + context.level.height;

    for (let x = corner[0]; x < corner[0] + size[0]; x++) {
        for (let z = corner[2]; z < corner[2] + size[2]; z++) {
            const height = context.level.baseHeight(x, z, heightmap);
            total += height;
            count++;
            lowest = Math.min(lowest, height);
        }
    }

    return count === 0 ? { total: 0, count: 1, lowest } : { total, count, lowest };
};

// ---------------------------------------------------------------------------
// Igloo
// ---------------------------------------------------------------------------

/** The y Java lays an igloo out at before settling it onto the terrain. */
const IGLOO_LAYOUT_Y = 90;

/** The point each igloo template is turned about. */
const IGLOO_PIVOTS: Readonly<Record<string, TemplatePosition>> = {
    top: [3, 5, 5],
    middle: [1, 3, 1],
    bottom: [3, 6, 7]
};

/** How far each igloo template sits from the structure's own corner. */
const IGLOO_OFFSETS: Readonly<Record<string, TemplatePosition>> = {
    top: [0, 0, 0],
    middle: [2, -3, 4],
    bottom: [0, -3, -2]
};

/**
 * Lays out an igloo: the snow dome, and under half of them a ladder shaft down to the basement.
 */
export const buildIgloo: StructureBuilder = (context): StructureLayout | undefined => {
    const middle = chunkMiddle(context.chunkX, context.chunkZ);

    return {
        origin: {
            x: middle.x,
            y: firstOccupiedHeight(context.level, middle.x, middle.z, 'WORLD_SURFACE_WG'),
            z: middle.z
        },
        pieces: () => {
            const rotation = rotationOf(context.random.nextInt(4));
            const corner: TemplatePosition = [context.chunkX * 16, IGLOO_LAYOUT_Y, context.chunkZ * 16];

            const shaft: { name: string; down: number }[] = [];
            if (context.random.nextDouble() < 0.5) {
                const depth = context.random.nextInt(8) + 4;
                shaft.push({ name: 'bottom', down: depth * 3 });
                for (let rung = 0; rung < depth - 1; rung++) shaft.push({ name: 'middle', down: rung * 3 });
            }

            return [...shaft, { name: 'top', down: 0 }].flatMap(({ name, down }) =>
                iglooPiece(context, name, corner, rotation, down)
            );
        }
    };
};

/**
 * Java's `StructureTemplate.transform` of a position about a pivot, for a rotation alone.
 *
 * @javaSource StructureTemplate.transform(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/Mirror;Lnet/minecraft/world/level/block/Rotation;Lnet/minecraft/core/BlockPos;)Lnet/minecraft/core/BlockPos;
 */
const turnedAbout = (
    [x, y, z]: TemplatePosition,
    rotation: Rotation,
    [pivotX, , pivotZ]: TemplatePosition
): TemplatePosition => {
    switch (rotation) {
        case 'clockwise_90':
            return [pivotX + pivotZ - z, y, pivotZ - pivotX + x];
        case 'counterclockwise_90':
            return [pivotX - pivotZ + z, y, pivotX + pivotZ - x];
        case 'clockwise_180':
            return [pivotX + pivotX - x, y, pivotZ + pivotZ - z];
        case 'none':
            return [x, y, z];
    }
};

/**
 * One igloo piece, settled the way Java's `IglooPiece.postProcess` settles it: on the surface of
 * one column of its own, three blocks in from its template's corner and turned with it.
 *
 * Each piece reads its own column, so on a slope Java's basement can sit at another height than
 * the dome above it, and this server's does too.
 *
 * @javaSource IglooPieces$IglooPiece.postProcess
 */
const iglooPiece = (
    context: StructureBuildContext,
    name: string,
    corner: TemplatePosition,
    rotation: Rotation,
    down: number
): StructurePiece[] => {
    const template = `minecraft:igloo/${name}`;
    const base = context.templates.template(template);
    if (base === undefined) return [];

    const offset = IGLOO_OFFSETS[name] ?? [0, 0, 0];
    const pivot = IGLOO_PIVOTS[name] ?? [0, 0, 0];
    const placement: Placement = { rotation };
    const origin: TemplatePosition = [corner[0] + offset[0], corner[1] + offset[1] - down, corner[2] + offset[2]];
    const sample = turnedAbout([3 - offset[0], 0, -offset[2]], rotation, pivot);
    const surface = context.level.baseHeight(origin[0] + sample[0], origin[2] + sample[2], 'WORLD_SURFACE_WG');
    const lift = surface - IGLOO_LAYOUT_Y - 1;
    const position = pivotedCorner([origin[0], origin[1] + lift, origin[2]], base.size, placement, pivot);

    return pieceOf({
        store: context.templates,
        template,
        position,
        placement,
        markerAction: { type: 'igloo' },
        ...(name === 'top'
            ? {
                  // Java caps the ladder hole with snow when the dome has no basement under it.
                  postPlacementAction: {
                      type: 'igloo-snow-cap',
                      // Java's `IglooPiece.postProcess`: its own template position, plus
                      // `(3, 0, 5)` turned about the dome's pivot.
                      data: (() => {
                          const hole = turnedAbout([3, 0, 5], rotation, pivot);
                          return [origin[0] + hole[0], origin[1] + lift + hole[1], origin[2] + hole[2]] as const;
                      })()
                  }
              }
            : {})
    });
};

// ---------------------------------------------------------------------------
// Ocean ruin
// ---------------------------------------------------------------------------

const SMALL_WARM_RUINS = numbered('warm', 1, 8);
const BIG_WARM_RUINS = numbered('big_warm', 4, 7);
/** Java's three parallel arrays of cold ruins: one index picks a building in all three. */
const COLD_RUINS = {
    brick: numbered('brick', 1, 8),
    cracked: numbered('cracked', 1, 8),
    mossy: numbered('mossy', 1, 8)
};
const BIG_COLD_RUINS = {
    brick: [...numbered('big_brick', 1, 3), 'big_brick_8'],
    cracked: [...numbered('big_cracked', 1, 3), 'big_cracked_8'],
    mossy: [...numbered('big_mossy', 1, 3), 'big_mossy_8']
};

function numbered(prefix: string, from: number, to: number): string[] {
    const names: string[] = [];
    for (let index = from; index <= to; index++) names.push(`${prefix}_${index}`);
    return names;
}

/**
 * Java's `Mth.nextInt(random, min, max)`: inclusive at both ends, one draw unless they meet.
 *
 * @javaSource Mth.nextInt(Lnet/minecraft/util/RandomSource;II)I
 */
const nextIntBetween = (random: RandomSource, min: number, max: number): number =>
    min >= max ? min : random.nextInt(max - min + 1) + min;

/**
 * Lays out an ocean ruin, as Java's `OceanRuinStructure` and `OceanRuinPieces` do.
 *
 * A warm ruin is one building. A cold ruin is the same building three times over, its brick,
 * cracked and mossy templates rotted at falling integrities, so the stone ages unevenly. A large
 * ruin may also scatter four to eight small ones around it.
 *
 * @javaSource OceanRuinPieces.addPieces
 */
export const buildOceanRuin: StructureBuilder = (context): StructureLayout | undefined => {
    const middle = chunkMiddle(context.chunkX, context.chunkZ);

    return {
        origin: {
            x: middle.x,
            y: firstOccupiedHeight(context.level, middle.x, middle.z, 'OCEAN_FLOOR_WG'),
            z: middle.z
        },
        pieces: () => {
            const { random } = context;
            // Java draws the rotation before the size, in `OceanRuinStructure.generatePieces`.
            const rotation = rotationOf(random.nextInt(4));
            const warm = context.definition.biome_temp === 'warm';
            const large = random.nextFloat() <= numberAt(context.definition, 'large_probability', 0);
            const corner: TemplatePosition = [context.chunkX * 16, 90, context.chunkZ * 16];

            const pieces = ruinPieces(context, corner, rotation, warm, large, large ? 0.9 : 0.8);
            if (large && random.nextFloat() <= numberAt(context.definition, 'cluster_probability', 0)) {
                pieces.push(...clusterRuins(context, rotation, corner, warm));
            }
            return pieces;
        }
    };
};

/**
 * One ruin building: a warm template, or a cold one's brick, cracked and mossy layers.
 *
 * @javaSource OceanRuinPieces.addPiece
 */
const ruinPieces = (
    context: StructureBuildContext,
    corner: TemplatePosition,
    rotation: Rotation,
    warm: boolean,
    large: boolean,
    integrity: number
): StructurePiece[] => {
    const { random } = context;
    if (warm) {
        const template = randomOf(large ? BIG_WARM_RUINS : SMALL_WARM_RUINS, random);
        return ruinPiece(context, template, corner, rotation, integrity, warm, large);
    }

    const ruins = large ? BIG_COLD_RUINS : COLD_RUINS;
    const index = random.nextInt(ruins.brick.length);
    return [
        ...ruinPiece(context, ruins.brick[index]!, corner, rotation, integrity, warm, large),
        ...ruinPiece(context, ruins.cracked[index]!, corner, rotation, 0.7, warm, large),
        ...ruinPiece(context, ruins.mossy[index]!, corner, rotation, 0.5, warm, large)
    ];
};

/**
 * The small ruins a large one may gather: eight candidate spots around it, four to eight of them
 * drawn, each a small ruin turned its own way unless it would overlap the large one.
 *
 * @javaSource OceanRuinPieces.addClusterRuins
 */
const clusterRuins = (
    context: StructureBuildContext,
    rotation: Rotation,
    corner: TemplatePosition,
    warm: boolean
): StructurePiece[] => {
    const { random } = context;
    const base: TemplatePosition = [corner[0], 90, corner[2]];
    const reach = turnedAbout([15, 0, 15], rotation, [0, 0, 0]);
    const large = boxFromCorners(base, [base[0] + reach[0], base[1], base[2] + reach[2]]);
    const origin: TemplatePosition = [
        Math.min(base[0], base[0] + reach[0]),
        base[1],
        Math.min(base[2], base[2] + reach[2])
    ];

    const positions = clusterPositions(random, origin);
    const count = nextIntBetween(random, 4, 8);
    const pieces: StructurePiece[] = [];
    for (let attempt = 0; attempt < count; attempt++) {
        if (positions.length === 0) continue;
        const [spot] = positions.splice(random.nextInt(positions.length), 1);
        const turned = rotationOf(random.nextInt(4));
        const far = turnedAbout([5, 0, 6], turned, [0, 0, 0]);
        const box = boxFromCorners(spot!, [spot![0] + far[0], spot![1], spot![2] + far[2]]);
        if (boxesIntersect(box, large)) continue;
        pieces.push(...ruinPieces(context, spot!, turned, warm, false, 0.8));
    }
    return pieces;
};

/**
 * Java's eight candidate spots for a cluster's small ruins, drawn in its order.
 *
 * @javaSource OceanRuinPieces.allPositions
 */
const clusterPositions = (random: RandomSource, [x, y, z]: TemplatePosition): TemplatePosition[] => {
    const at = (dx: number, dz: number): TemplatePosition => [x + dx, y, z + dz];
    const spots: TemplatePosition[] = [];
    // Each line draws its x offset before its z offset, as Java evaluates the arguments.
    let dx = -16 + nextIntBetween(random, 1, 8);
    spots.push(at(dx, 16 + nextIntBetween(random, 1, 7)));
    dx = -16 + nextIntBetween(random, 1, 8);
    spots.push(at(dx, nextIntBetween(random, 1, 7)));
    dx = -16 + nextIntBetween(random, 1, 8);
    spots.push(at(dx, -16 + nextIntBetween(random, 4, 8)));
    dx = nextIntBetween(random, 1, 7);
    spots.push(at(dx, 16 + nextIntBetween(random, 1, 7)));
    dx = nextIntBetween(random, 1, 7);
    spots.push(at(dx, -16 + nextIntBetween(random, 4, 6)));
    dx = 16 + nextIntBetween(random, 1, 7);
    spots.push(at(dx, 16 + nextIntBetween(random, 3, 8)));
    dx = 16 + nextIntBetween(random, 1, 7);
    spots.push(at(dx, nextIntBetween(random, 1, 7)));
    dx = 16 + nextIntBetween(random, 1, 7);
    spots.push(at(dx, -16 + nextIntBetween(random, 4, 8)));
    return spots;
};

/**
 * Java's `BoundingBox.fromCorners`, for two corners on one level.
 *
 * @javaSource BoundingBox.fromCorners
 */
const boxFromCorners = (a: TemplatePosition, b: TemplatePosition) => ({
    minX: Math.min(a[0], b[0]),
    minZ: Math.min(a[2], b[2]),
    maxX: Math.max(a[0], b[0]),
    maxZ: Math.max(a[2], b[2])
});

const boxesIntersect = (a: ReturnType<typeof boxFromCorners>, b: ReturnType<typeof boxFromCorners>): boolean =>
    a.maxX >= b.minX && a.minX <= b.maxX && a.maxZ >= b.minZ && a.minZ <= b.maxZ;

/** Whether a sea floor scan passes through a block: air, water or ice. */
const sinksThrough = (name: string): boolean =>
    name === 'minecraft:air' ||
    name === 'minecraft:water' ||
    name === 'minecraft:ice' ||
    name === 'minecraft:packed_ice' ||
    name === 'minecraft:blue_ice' ||
    name === 'minecraft:frosted_ice';

/**
 * The height Java's `OceanRuinPiece` settles at: the sea floor at its corner, dropped to the
 * lowest floor under it when enough of the footprint sits more than two blocks lower.
 *
 * @javaSource OceanRuinPieces$OceanRuinPiece.postProcess
 * @javaSource OceanRuinPieces$OceanRuinPiece.getHeight
 */
const ruinHeight = (
    context: StructureBuildContext,
    corner: TemplatePosition,
    size: TemplatePosition,
    rotation: Rotation
): number => {
    const { level } = context;
    const surface = level.baseHeight(corner[0], corner[2], 'OCEAN_FLOOR_WG');
    const far = turnedAbout([size[0] - 1, 0, size[2] - 1], rotation, [0, 0, 0]);
    const farX = corner[0] + far[0];
    const farZ = corner[2] + far[2];

    const below = surface - 1;
    let lowest = 512;
    let sunk = 0;
    for (let x = Math.min(corner[0], farX); x <= Math.max(corner[0], farX); x++) {
        for (let z = Math.min(corner[2], farZ); z <= Math.max(corner[2], farZ); z++) {
            let y = below;
            while (sinksThrough(level.baseBlock(x, y, z).name) && y > level.minY + 1) y--;
            lowest = Math.min(lowest, y);
            if (y < below - 2) sunk++;
        }
    }

    const span = Math.abs(corner[0] - farX);
    return below - lowest > 2 && sunk > span - 2 ? lowest + 1 : surface;
};

/** One ruin template, settled onto the sea floor and processed the way Java's piece is. */
const ruinPiece = (
    context: StructureBuildContext,
    template: string,
    corner: TemplatePosition,
    rotation: Rotation,
    integrity: number,
    warm: boolean,
    large: boolean
): StructurePiece[] => {
    const location = `minecraft:underwater_ruin/${template}`;
    const size = context.templates.size(location, {});
    if (size === undefined) return [];

    const placement: Placement = { rotation };
    const at: TemplatePosition = [corner[0], ruinHeight(context, corner, size, rotation), corner[2]];
    return pieceOf({
        store: context.templates,
        template: location,
        // Java turns the template about its own corner.
        position: pivotedCorner(at, size, placement, [0, 0, 0]),
        javaPosition: at,
        placement,
        processors: ruinProcessors(integrity, warm),
        markerAction: { type: 'ocean-ruin', data: { large } }
    });
};

/**
 * Java's `OceanRuinPiece.makeSettings`: rot to the piece's integrity, drop the template's air and
 * structure blocks so the sea stays, then bury up to five archaeology blocks in its gravel or sand.
 *
 * @javaSource OceanRuinPieces$OceanRuinPiece.makeSettings
 */
const ruinProcessors = (integrity: number, warm: boolean) => ({
    processors: [
        { processor_type: 'minecraft:block_rot', integrity },
        {
            processor_type: 'minecraft:block_ignore',
            blocks: [{ Name: 'minecraft:structure_block' }, { Name: 'minecraft:air' }]
        },
        {
            processor_type: 'minecraft:capped',
            limit: 5,
            delegate: {
                processor_type: 'minecraft:rule',
                rules: [
                    {
                        input_predicate: {
                            predicate_type: 'minecraft:block_match',
                            block: warm ? 'minecraft:sand' : 'minecraft:gravel'
                        },
                        location_predicate: { predicate_type: 'minecraft:always_true' },
                        output_state: warm ? 'minecraft:suspicious_sand' : 'minecraft:suspicious_gravel',
                        block_entity_modifier: {
                            type: 'minecraft:append_loot',
                            loot_table: warm
                                ? 'minecraft:archaeology/ocean_ruin_warm'
                                : 'minecraft:archaeology/ocean_ruin_cold'
                        }
                    }
                ]
            }
        }
    ]
});

// ---------------------------------------------------------------------------
// Nether fossil
// ---------------------------------------------------------------------------

/** The fourteen bone spines a nether fossil is one of. */
const NETHER_FOSSILS = numbered('fossil', 1, 14).map((name) => `minecraft:nether_fossils/${name}`);

/**
 * Whether a block of a noise column takes a fossil on top of it, Java's
 * `isFaceSturdy(EmptyBlockGetter.INSTANCE, pos, Direction.UP)`.
 *
 * A base column holds only air, the dimension's default block and the fluids the aquifer and the
 * default fluid put in it. The default block is a full cube and a fluid has no collision, so
 * anything that is neither air nor a fluid is sturdy on top.
 */
const sturdyInNoiseColumn = (name: string): boolean =>
    name !== 'minecraft:air' && name !== 'minecraft:water' && name !== 'minecraft:lava';

/**
 * Lays out a nether fossil: one bone spine resting on the first floor below a drawn height.
 *
 * @javaSource NetherFossilStructure.findGenerationPoint
 */
export const buildNetherFossil: StructureBuilder = (context): StructureLayout | undefined => {
    const { level, random } = context;
    const x = context.chunkX * 16 + random.nextInt(16);
    const z = context.chunkZ * 16 + random.nextInt(16);
    let y = sampleStructureHeight(context.definition.height, random, level, level.minY);

    // Java walks down the bare noise column from the drawn height to the first air block that
    // stands on soul sand or on a sturdy top face, and the fossil goes in at the block under that
    // air. The drawn height alone lands most fossils inside the netherrack or in the open air
    // over a lava lake.
    while (y > level.seaLevel) {
        const state = level.baseBlock(x, y, z).name;
        y--;
        const below = level.baseBlock(x, y, z).name;
        if (state === 'minecraft:air' && (below === 'minecraft:soul_sand' || sturdyInNoiseColumn(below))) break;
    }
    if (y <= level.seaLevel) return undefined;

    return {
        origin: { x, y, z },
        pieces: () => {
            // Java's `NetherFossilPieces.addPieces` draws the rotation before the template.
            const rotation = rotationOf(random.nextInt(4));
            const template = randomOf(NETHER_FOSSILS, random);
            const placement: Placement = { rotation };
            // Java turns the template about its origin, which stays on the floor block; a piece
            // here is placed by the turned template's lowest corner.
            const size = context.templates.size(template, {}) ?? [0, 0, 0];
            return pieceOf({
                store: context.templates,
                template,
                position: pivotedCorner([x, y, z], size, placement, [0, 0, 0]),
                placement,
                // Java places a fossil through `BlockIgnoreProcessor.STRUCTURE_AND_AIR`, so the
                // bone blocks go in and the air between them leaves the netherrack alone.
                overwrite: false
            });
        }
    };
};

registerTemplatePieceMarkerHandler('shipwreck', (marker, writer) => {
    const table = SHIPWRECK_CHESTS[marker.value];
    if (table !== undefined) {
        writer.setBlockEntity(marker.x, marker.y - 1, marker.z, {
            id: 'minecraft:chest',
            lootTable: table
        });
    }
});

registerTemplatePieceMarkerHandler('igloo', (marker, writer) => {
    if (marker.value !== 'chest') return;

    writer.setBlock(marker.x, marker.y, marker.z, { name: 'minecraft:air', properties: {} });
    writer.setBlockEntity(marker.x, marker.y - 1, marker.z, {
        id: 'minecraft:chest',
        lootTable: 'minecraft:chests/igloo_chest'
    });
});

registerTemplatePiecePostPlacementHandler('igloo-snow-cap', (_piece, writer, _random, data) => {
    if (!Array.isArray(data) || data.length !== 3 || !data.every((value) => typeof value === 'number')) {
        throw new PrismarineGenerationErrors.IglooMarkerWithoutPosition();
    }
    const [x, y, z] = data;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') {
        throw new PrismarineGenerationErrors.IglooMarkerWithoutPosition();
    }
    const below = writer.blockAt(x, y - 1, z);
    if (below.name !== 'minecraft:air' && below.name !== 'minecraft:ladder') {
        writer.setBlock(x, y, z, { name: 'minecraft:snow_block', properties: {} });
    }
});

registerTemplatePieceMarkerHandler('ocean-ruin', (marker, writer, random, data) => {
    if (marker.value === 'drowned') {
        // Java spawns a drowned where the marker stood, and leaves air above the sea or water
        // below it.
        writer.spawnEntity('minecraft:drowned', marker.x + 0.5, marker.y, marker.z + 0.5, 0);
        writer.setBlock(marker.x, marker.y, marker.z, {
            name: marker.y > writer.level.seaLevel ? 'minecraft:air' : 'minecraft:water',
            properties: {}
        });
        return;
    }
    if (marker.value !== 'chest') return;
    if (typeof data !== 'object' || data === null || !('large' in data) || typeof data.large !== 'boolean') {
        throw new PrismarineGenerationErrors.OceanRuinMarkerWithoutSize();
    }

    // Java puts the chest where the marker stood, drowned when the sea is there, and seeds its
    // loot from the piece's random.
    const flooded = writer.blockAt(marker.x, marker.y, marker.z).name === 'minecraft:water';
    writer.setBlock(marker.x, marker.y, marker.z, {
        name: 'minecraft:chest',
        properties: { facing: 'north', type: 'single', waterlogged: flooded ? 'true' : 'false' }
    });
    random.nextLong();
    writer.setBlockEntity(marker.x, marker.y, marker.z, {
        id: 'minecraft:chest',
        lootTable: data.large ? 'minecraft:chests/underwater_ruin_big' : 'minecraft:chests/underwater_ruin_small'
    });
});

const numberAt = (definition: Record<string, unknown>, key: string, fallback: number): number =>
    typeof definition[key] === 'number' ? definition[key] : fallback;
