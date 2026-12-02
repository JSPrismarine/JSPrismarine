/**
 * The `minecraft:jigsaw` structure type, which is 28 of the 52.
 *
 * Everything the assembly itself does lives in `@jsprismarine/structures`. This is the layer
 * that reads the `worldgen/structure` document, gives the assembler the terrain it settles
 * against, and turns the pieces it produced into template pieces the chunk can be written from.
 *
 * The five villages, the pillager outpost, the bastion, the ancient city, the trail ruins, the
 * trial chambers and the eighteen abandoned camps are all this one builder.
 */
import type {
    BoundingBox,
    JigsawJunction,
    PlacedPiece,
    PoolElement,
    RandomSource,
    Rotation,
    TemplatePosition
} from '@jsprismarine/structures';
import { createLegacyRandom, parsePoolAliases, startJigsaw } from '@jsprismarine/structures';
import type { PlacedFeatureReference } from '@jsprismarine/structures/jigsaw';
import { elementWaterlogs, poolElementCorner } from '@jsprismarine/structures/jigsaw';

import { sampleStructureHeight } from './javaStructureHeight';
import type { StructureBuildContext, StructureBuilder, StructureLayout } from './javaStructureStarts';
import type { ProcessorsReference, TemplatePieceOptions } from './javaStructureTemplatePiece';
import { TemplatePiece } from './javaStructureTemplatePiece';
import type { StructurePiece, StructurePiecePlan, StructureWriter } from './javaStructureWorld';
import {
    registerStructurePieceFieldsCodec,
    registerStructurePieceTransferCodec,
    structurePieceFromPlan,
    structurePiecePlanOf
} from './javaStructureWorld';
import { isRecord } from '../../../utils/isRecord';

/**
 * The stream the pool alias draws come from.
 *
 * Java forks a positional random off the world seed at the structure's position, which is a
 * stream of its own rather than part of the structure's. This is a stream of its own too, keyed
 * the same way, so the aliases are the same every time a chunk is generated and drawing them
 * never moves the layout.
 */
const aliasRandom = (context: StructureBuildContext) =>
    createLegacyRandom(
        BigInt.asIntN(
            64,
            context.seed + BigInt(context.chunkX) * 341873128712n + BigInt(context.chunkZ) * 132897987541n
        )
    );

/** How far above a pool piece's own floor its ground sits, Java's `getGroundLevelDelta`. */
const GROUND_LEVEL_DELTA = 1;

/** Java's quarter turns, in the order `Rotation.values()` lists them. */
const ROTATIONS: readonly Rotation[] = ['none', 'clockwise_90', 'clockwise_180', 'counterclockwise_90'];

/**
 * Places one jigsaw structure's start piece, and leaves the rest to `pieces`.
 *
 * The start position is the chunk's minimum block corner, not its middle, which is what decides
 * where a village centers. The `size` field is Java's `maxDepth`.
 */
export const buildJigsawStructure: StructureBuilder = (context): StructureLayout | undefined => {
    const definition = context.definition;
    const startPool = definition.start_pool;
    if (typeof startPool !== 'string') return undefined;

    const startY = sampleStructureHeight(definition.start_height, context.random, context.level, 0);
    const startJigsawName = definition.start_jigsaw_name;
    const heightmap = definition.project_start_to_heightmap;

    const start = startJigsaw(
        {
            startPool,
            maxDepth: typeof definition.size === 'number' ? definition.size : 0,
            startPosition: [context.chunkX * 16, startY, context.chunkZ * 16],
            ...(typeof startJigsawName === 'string' ? { startJigsawName } : {}),
            ...maxDistanceOf(definition.max_distance_from_center),
            ...(typeof heightmap === 'string' ? { projectStartToHeightmap: heightmap } : {}),
            heightLimits: {
                minY: context.level.minY,
                maxY: context.level.minY + context.level.height - 1,
                ...dimensionPaddingOf(definition.dimension_padding)
            },
            useExpansionHack: definition.use_expansion_hack === true
        },
        {
            pool: context.pool,
            template: (location) => context.templates.template(location),
            random: context.random,
            poolAliases: parsePoolAliases(definition.pool_aliases, aliasRandom(context)),
            terrainHeight: (x, z, name) => context.level.baseHeight(x, z, asHeightmap(name))
        }
    );

    const origin = start.origin;
    if (origin === undefined) return undefined;

    return {
        origin: { x: origin[0], y: origin[1], z: origin[2] },
        pieces: () => start.expand().pieces.flatMap((piece) => piecesOf(piece, context))
    };
};

/**
 * Java's `max_distance_from_center`: a number bounds both axes, an object names each.
 *
 * @javaSee JigsawStructure$MaxDistance.CODEC
 */
const maxDistanceOf = (value: unknown): { maxDistanceFromCenter?: number; maxVerticalDistanceFromCenter?: number } => {
    if (typeof value === 'number') return { maxDistanceFromCenter: value };
    if (!isRecord(value) || typeof value.horizontal !== 'number') return {};
    return {
        maxDistanceFromCenter: value.horizontal,
        maxVerticalDistanceFromCenter: typeof value.vertical === 'number' ? value.vertical : value.horizontal
    };
};

/**
 * Java's `dimension_padding`: a number pads both ends, an object names each.
 *
 * @javaSee DimensionPadding.CODEC
 */
const dimensionPaddingOf = (value: unknown): { paddingBottom: number; paddingTop: number } => {
    if (typeof value === 'number') return { paddingBottom: value, paddingTop: value };
    if (isRecord(value)) {
        return {
            paddingBottom: typeof value.bottom === 'number' ? value.bottom : 0,
            paddingTop: typeof value.top === 'number' ? value.top : 0
        };
    }
    return { paddingBottom: 0, paddingTop: 0 };
};

/**
 * A jigsaw feature element: one block of the structure that runs a placed feature, which is how a
 * village street gets its trees, flowers and hay bales.
 *
 * Java places it through the structure, from the structure's own random, once the chunk holding
 * its block is decorated. The feature then writes wherever a feature may.
 *
 * @javaSource FeaturePoolElement.place
 */
export class FeaturePiece implements StructurePiece {
    public readonly boundingBox: BoundingBox;
    public readonly groundLevelDelta: number;
    public readonly ignoresTerrainAdaptation: boolean;
    public readonly junctions: readonly JigsawJunction[] | undefined;

    public constructor(
        public readonly feature: PlacedFeatureReference,
        public readonly position: readonly [number, number, number],
        options: {
            readonly groundLevelDelta: number;
            readonly ignoresTerrainAdaptation: boolean;
            readonly junctions?: readonly JigsawJunction[];
        }
    ) {
        const [x, y, z] = position;
        this.boundingBox = { minX: x, minY: y, minZ: z, maxX: x, maxY: y, maxZ: z };
        this.groundLevelDelta = options.groundLevelDelta;
        this.ignoresTerrainAdaptation = options.ignoresTerrainAdaptation;
        this.junctions = options.junctions;
    }

    /**
     * Runs the feature, answering whether it placed, as Java's `FeaturePoolElement.place` does.
     *
     * @javaSource FeaturePoolElement.place
     */
    public place(writer: StructureWriter): boolean {
        const [x, y, z] = this.position;
        return writer.placeFeature?.(this.feature, x, y, z) ?? true;
    }
}

registerStructurePieceFieldsCodec<FeaturePiece>('jigsaw-feature', FeaturePiece.prototype);

/** What a list holds once its inner lists are flattened: templates and features. */
type ListMember = TemplatePiece | FeaturePiece;

const isListMember = (piece: StructurePiece): piece is ListMember =>
    piece instanceof TemplatePiece || piece instanceof FeaturePiece;

/**
 * A jigsaw list element: its members placed at one position, in list order, as one piece.
 *
 * Java keeps a list element as a single piece with a single box, so it is bearded once and
 * counted once however many members it stacks.
 *
 * @javaSource ListPoolElement.place
 */
export class ListPiece implements StructurePiece {
    public readonly groundLevelDelta: number;
    public readonly ignoresTerrainAdaptation: boolean;
    public readonly junctions: readonly JigsawJunction[] | undefined;

    public constructor(
        public readonly boundingBox: BoundingBox,
        public readonly members: readonly ListMember[],
        options: {
            readonly groundLevelDelta: number;
            readonly ignoresTerrainAdaptation: boolean;
            readonly junctions?: readonly JigsawJunction[];
        }
    ) {
        this.groundLevelDelta = options.groundLevelDelta;
        this.ignoresTerrainAdaptation = options.ignoresTerrainAdaptation;
        this.junctions = options.junctions;
    }

    /**
     * Places the members in order and stops at the first that fails, keeping what the earlier
     * ones wrote, as Java's list does.
     */
    public place(writer: StructureWriter, random: RandomSource): boolean {
        for (const member of this.members) if (!member.place(writer, random)) return false;
        return true;
    }
}

registerStructurePieceTransferCodec<ListPiece>({
    type: 'jigsaw-list',
    prototype: ListPiece.prototype,
    encode: (piece) => ({
        boundingBox: piece.boundingBox,
        members: piece.members.map(structurePiecePlanOf),
        groundLevelDelta: piece.groundLevelDelta,
        ignoresTerrainAdaptation: piece.ignoresTerrainAdaptation,
        ...(piece.junctions === undefined ? {} : { junctions: piece.junctions })
    }),
    decode: (data, context) => {
        // The plan `encode` wrote, structured-cloned across the worker boundary.
        const plan = data as {
            boundingBox: BoundingBox;
            members: StructurePiecePlan[];
            groundLevelDelta: number;
            ignoresTerrainAdaptation: boolean;
            junctions?: JigsawJunction[];
        };
        return new ListPiece(
            plan.boundingBox,
            plan.members.map((member) => structurePieceFromPlan(member, context)).filter(isListMember),
            plan
        );
    }
});

/**
 * The writable piece one placed pool element becomes, or none for an empty element or a missing
 * template.
 *
 * A single element is one template, a feature element runs its placed feature from its block, and
 * a list element places each of its members at the same position.
 */
const piecesOf = (placed: PlacedPiece, context: StructureBuildContext): StructurePiece[] => {
    const element = placed.element;
    const adaptation = {
        // Java's `StructurePoolElement.getGroundLevelDelta` answers 1 for every element type the
        // vanilla pools use, and only a rigid element is bearded.
        groundLevelDelta: placed.groundLevelDelta ?? GROUND_LEVEL_DELTA,
        ignoresTerrainAdaptation: element.projection !== 'rigid',
        ...(placed.junctions === undefined ? {} : { junctions: placed.junctions })
    };

    if (element.type === 'minecraft:list_pool_element') {
        // Every member is placed from the list's own template position, the block its box was
        // turned about, which sits off the box's corner by the list's corner.
        const corner = poolElementCorner(element, rawSizeOf(context), placed.rotation) ?? [0, 0, 0];
        const blockZero: TemplatePosition = [
            placed.position[0] - corner[0],
            placed.position[1] - corner[1],
            placed.position[2] - corner[2]
        ];
        const members = (element.elements ?? []).flatMap((member) =>
            memberPieceOf(member, blockZero, placed.rotation, context)
        );
        return members.length === 0 ? [] : [new ListPiece(placed.boundingBox, members, adaptation)];
    }
    if (element.type === 'minecraft:feature_pool_element') {
        return element.feature === undefined ? [] : [new FeaturePiece(element.feature, placed.position, adaptation)];
    }

    const location = element.location;
    if (location === undefined) return [];
    const piece = templatePieceOf(element, location, placed.position, placed.rotation, context, {
        ...adaptation,
        boundingBox: placed.boundingBox
    });
    return piece.isPresent ? [piece] : [];
};

/** A template's size as saved, before any turn. */
const rawSizeOf =
    (context: StructureBuildContext) =>
    (location: string): TemplatePosition | undefined =>
        context.templates.size(location, {});

/**
 * One member of a list element, placed from the list's template position and turned the way it
 * is, so members of different sizes each start at their own turned corner.
 */
const memberPieceOf = (
    element: PoolElement,
    blockZero: TemplatePosition,
    rotation: Rotation,
    context: StructureBuildContext
): ListMember[] => {
    // A list may hold lists. Java's `ListPoolElement.place` places each member in turn, so an
    // inner list's members go in where the inner list stands, in its order.
    if (element.type === 'minecraft:list_pool_element') {
        return (element.elements ?? []).flatMap((member) => memberPieceOf(member, blockZero, rotation, context));
    }
    if (element.type === 'minecraft:feature_pool_element') {
        return element.feature === undefined
            ? []
            : [
                  new FeaturePiece(element.feature, blockZero, {
                      groundLevelDelta: GROUND_LEVEL_DELTA,
                      ignoresTerrainAdaptation: true
                  })
              ];
    }
    const location = element.location;
    const corner = poolElementCorner(element, rawSizeOf(context), rotation);
    if (location === undefined || corner === undefined) return [];
    const position: TemplatePosition = [blockZero[0] + corner[0], blockZero[1] + corner[1], blockZero[2] + corner[2]];
    const piece = templatePieceOf(element, location, position, rotation, context, {});
    return piece.isPresent ? [piece] : [];
};

/** The template piece a single element places. */
const templatePieceOf = (
    element: PoolElement,
    location: string,
    position: TemplatePosition,
    rotation: Rotation,
    context: StructureBuildContext,
    extra: Pick<TemplatePieceOptions, 'boundingBox' | 'groundLevelDelta' | 'ignoresTerrainAdaptation' | 'junctions'>
): TemplatePiece =>
    new TemplatePiece({
        store: context.templates,
        template: location,
        position,
        placement: { rotation },
        ...extra,
        terrainMatching: element.projection === 'terrain_matching',
        // Java's `SinglePoolElement.getSettings` keeps a pool element's saved shapes.
        knownShape: true,
        // Java places a legacy element through `BlockIgnoreProcessor.STRUCTURE_AND_AIR`, so the
        // air inside a village house leaves the ground under it alone instead of punching a hole
        // in the hillside the house is bearded into.
        overwrite: element.type !== 'minecraft:legacy_single_pool_element',
        // The element's own override, else `JigsawStructure.liquidSettings`, which the trial
        // chambers set to keep their blocks dry.
        waterlogging: elementWaterlogs(element, context.definition.liquid_settings),
        ...(element.processors === undefined ? {} : { processors: element.processors satisfies ProcessorsReference })
    });

/**
 * Java's `Heightmap.Types` names, which the assembler passes through as plain strings.
 *
 * @javaSource Heightmap$Types.values
 * @javaSource Heightmap$Types.valueOf
 * @javaSource Heightmap$Types.getSerializationKey
 * @javaSource Heightmap$Types.sendToClient
 * @javaSource Heightmap$Types.keepAfterWorldgen
 * @javaSource Heightmap$Types.isOpaque()Ljava/util/function/Predicate;
 * @javaSource Heightmap$Types.getSerializedName
 */
const asHeightmap = (name: string) =>
    name === 'WORLD_SURFACE' ||
    name === 'WORLD_SURFACE_WG' ||
    name === 'OCEAN_FLOOR' ||
    name === 'OCEAN_FLOOR_WG' ||
    name === 'MOTION_BLOCKING' ||
    name === 'MOTION_BLOCKING_NO_LEAVES'
        ? name
        : ('WORLD_SURFACE_WG' as const);

/** The rotation a quarter-turn count names, for a caller that has the number rather than the name. */
export const rotationOf = (quarterTurns: number): Rotation => ROTATIONS[((quarterTurns % 4) + 4) % 4] ?? 'none';
