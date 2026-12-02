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
                      data: (() => {
                          const hole = pivotedCorner(
                              [position[0], position[1], position[2]],
                              base.size,
                              placement,
                              [0, 0, 0]
                          );
                          const spot = capPosition(hole, base.size, placement);
                          return [spot.x, spot.y, spot.z] as const;
                      })()
                  }
              }
            : {})
    });
};

/** Where the dome's trapdoor hole sits once the template is turned, Java's `(3, 0, 5)`. */
const capPosition = (
    corner: TemplatePosition,
    size: TemplatePosition,
    placement: Placement
): { x: number; y: number; z: number } => {
    const local = turnedOffset([3, 0, 5], size, placement);
    return { x: corner[0] + local[0], y: corner[1] + local[1], z: corner[2] + local[2] };
};

/** A template-space offset, turned the way the template is turned. */
const turnedOffset = (offset: TemplatePosition, size: TemplatePosition, placement: Placement): TemplatePosition => {
    switch (placement.rotation) {
        case 'clockwise_90':
            return [size[2] - 1 - offset[2], offset[1], offset[0]];
        case 'clockwise_180':
            return [size[0] - 1 - offset[0], offset[1], size[2] - 1 - offset[2]];
        case 'counterclockwise_90':
            return [offset[2], offset[1], size[0] - 1 - offset[0]];
        default:
            return offset;
    }
};

// ---------------------------------------------------------------------------
// Ocean ruin
// ---------------------------------------------------------------------------

const SMALL_WARM_RUINS = numbered('warm', 1, 8);
const BIG_WARM_RUINS = numbered('big_warm', 4, 7);
const SMALL_COLD_RUINS = [...numbered('brick', 1, 8), ...numbered('cracked', 1, 8), ...numbered('mossy', 1, 8)];
const BIG_COLD_RUINS = ['brick', 'cracked', 'mossy'].flatMap((kind) => [
    ...numbered(`big_${kind}`, 1, 3),
    `big_${kind}_8`
]);

function numbered(prefix: string, from: number, to: number): string[] {
    const names: string[] = [];
    for (let index = from; index <= to; index++) names.push(`${prefix}_${index}`);
    return names;
}

/**
 * Lays out an ocean ruin: one building on the sea floor, large or small by the structure's own
 * probability.
 *
 * Java also scatters four to eight satellite ruins around a large one. They are left out, so a
 * large ruin is the single building rather than the cluster.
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
            const warm = context.definition.biome_temp === 'warm';
            const largeProbability = numberAt(context.definition, 'large_probability', 0);
            const large = context.random.nextFloat() <= largeProbability;
            const names = large ? (warm ? BIG_WARM_RUINS : BIG_COLD_RUINS) : warm ? SMALL_WARM_RUINS : SMALL_COLD_RUINS;
            const template = `minecraft:underwater_ruin/${randomOf(names, context.random)}`;

            const base = context.templates.template(template);
            if (base === undefined) return [];

            const rotation = rotationOf(context.random.nextInt(4));
            const placement: Placement = { rotation };
            const size = context.templates.size(template, placement)!;
            const corner: TemplatePosition = [context.chunkX * 16, 0, context.chunkZ * 16];
            const floors = footprintHeights(context, corner, size, 'OCEAN_FLOOR_WG');

            // Java turns the template about its origin at the chunk's corner.
            const unturned = context.templates.size(template, {}) ?? size;
            return pieceOf({
                store: context.templates,
                template,
                position: pivotedCorner([corner[0], floors.lowest - 1, corner[2]], unturned, placement, [0, 0, 0]),
                placement,
                // Java's OceanRuinPiece uses STRUCTURE_AND_AIR, leaving the sea or terrain under
                // the template's air blocks in place.
                overwrite: false,
                markerAction: { type: 'ocean-ruin', data: { large } }
            });
        }
    };
};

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

registerTemplatePieceMarkerHandler('ocean-ruin', (marker, writer, _random, data) => {
    if (marker.value !== 'chest') return;
    if (typeof data !== 'object' || data === null || !('large' in data) || typeof data.large !== 'boolean') {
        throw new PrismarineGenerationErrors.OceanRuinMarkerWithoutSize();
    }

    writer.setBlockEntity(marker.x, marker.y - 1, marker.z, {
        id: 'minecraft:chest',
        lootTable: data.large ? 'minecraft:chests/underwater_ruin_big' : 'minecraft:chests/underwater_ruin_small'
    });
});

const numberAt = (definition: Record<string, unknown>, key: string, fallback: number): number =>
    typeof definition[key] === 'number' ? definition[key] : fallback;
