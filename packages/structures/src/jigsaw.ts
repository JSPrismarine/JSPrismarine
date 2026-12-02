/**
 * Jigsaw assembly: the algorithm that grows a village, a bastion or a set of
 * trail ruins out of template pools.
 *
 * A piece's jigsaw blocks each name a target pool, a target jigsaw name and a
 * joint type. The assembler walks them breadth first, draws a candidate
 * element from the target pool by weight, tries the four rotations, and
 * accepts the first candidate whose own jigsaw faces back and whose bounding
 * box does not overlap a piece already placed. Everything random goes through
 * the injected {@link RandomSource}, so an assembly is reproducible.
 *
 * The shape is Java Edition 26.3's `JigsawPlacement`. The terrain height it
 * reads for a projected start and for a terrain-matching element is injected
 * through {@link JigsawSources.terrainHeight}, so an assembly still runs in a
 * test with no world; without it both settle where a rigid element would.
 *
 * Java's free space is a voxel shape and here it is a list of piece bounding
 * boxes. Every box is whole blocks and Java deflates the candidate by a quarter
 * block before it tests, so the two accept the same placements.
 */
import { javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { numberAt, stringAt } from './nbtAccess';
import type { RandomSource } from './random';
import { shuffled } from './random';
import type { Rotation } from './tableShape';
import { pivotedCorner, transformPosition, transformedSize } from './transform';
import type { BedrockBlockState, BedrockStructureTemplate, TemplatePosition } from './types';
import { isRecord } from './isRecord';
import { StructuresErrors } from '@jsprismarine/errors/structures';

/** A facing, in Java's own vocabulary, which both jigsaw fields use. */
export type Direction = 'down' | 'up' | 'north' | 'south' | 'east' | 'west';

/** Whether two jigsaws must share a top facing (`aligned`) or may not (`rollable`). */
export type JointType = 'rollable' | 'aligned';

/** How a pool element sits in the world. */
export type Projection = 'rigid' | 'terrain_matching';

/** The five `worldgen/template_pool` element types Java 26.3 registers. */
export const POOL_ELEMENT_TYPES = [
    'minecraft:empty_pool_element',
    'minecraft:feature_pool_element',
    'minecraft:legacy_single_pool_element',
    'minecraft:list_pool_element',
    'minecraft:single_pool_element'
] as const;

/** One of the five pool element types. */
export type PoolElementType = (typeof POOL_ELEMENT_TYPES)[number];

/** A processor chain named by identifier, or written inline as Java 26.3 lets a field be. */
export type PoolElementProcessors = string | { readonly processors: readonly unknown[] };

/** One element of a template pool. */
export interface PoolElement {
    readonly type: PoolElementType;
    /** The structure template identifier, for the two single element types. */
    readonly location?: string;
    /**
     * The processor chain the element is placed through, as an identifier or an inline list.
     * The 245 vanilla pools write it inline 1439 times and by identifier 757.
     */
    readonly processors?: PoolElementProcessors;
    readonly projection: Projection;
    /** The placed feature, for a feature element: an identifier, or a definition written inline. */
    readonly feature?: PlacedFeatureReference;
    /** The members of a list element, all placed at the same position. */
    readonly elements?: readonly PoolElement[];
    /**
     * A single element's own `override_liquid_settings`, which Java's `SinglePoolElement` uses in
     * place of the structure's `liquid_settings` when it is set.
     */
    readonly liquidSettings?: LiquidSettings;
}

/**
 * A placed feature as a pool element names it, Java's `Holder<PlacedFeature>`: a registry
 * identifier, or a `worldgen/placed_feature` document written in place.
 */
export type PlacedFeatureReference = string | Readonly<Record<string, unknown>>;

/** Java's `LiquidSettings`: whether a placed block takes in the still water it is built into. */
export type LiquidSettings = 'apply_waterlogging' | 'ignore_waterlogging';

const isLiquidSettings = (value: unknown): value is LiquidSettings =>
    value === 'apply_waterlogging' || value === 'ignore_waterlogging';

/**
 * Whether an element's template takes in water: its own override, or else the structure's
 * setting, which is Java's default of yes when the structure names none.
 *
 * @param structureSetting - The structure's `liquid_settings`, as its document spells it.
 *
 * @javaSee SinglePoolElement.getSettings
 */
export const elementWaterlogs = (element: PoolElement, structureSetting: unknown): boolean =>
    (element.liquidSettings ?? (isLiquidSettings(structureSetting) ? structureSetting : 'apply_waterlogging')) ===
    'apply_waterlogging';

/** A `worldgen/template_pool`: weighted elements and the pool to fall back to. */
export interface TemplatePool {
    readonly elements: readonly { readonly element: PoolElement; readonly weight: number }[];
    readonly fallback: string;
}

/** One jigsaw block inside a template, with the connection it declares. */
export interface JigsawBlockInfo {
    /** The block's position inside the template. */
    readonly pos: TemplatePosition;
    /** The direction the connection points, which is where the next piece attaches. */
    readonly front: Direction;
    /** The jigsaw's own up direction, which an `aligned` joint must match. */
    readonly top: Direction;
    /**
     * This jigsaw's name, which a parent's `target` matches against. Absent on the one jigsaw a
     * feature element has, which attaches to any target, as Java's null name does.
     */
    readonly name?: string;
    /** The jigsaw name this connection looks for in the next piece. */
    readonly target: string;
    /** The template pool the next piece is drawn from. */
    readonly pool: string;
    readonly joint: JointType;
    /** The block state left where the jigsaw block was. */
    readonly finalState: string;
    readonly selectionPriority: number;
    readonly placementPriority: number;
}

/** An inclusive box in world space. */
export interface BoundingBox {
    readonly minX: number;
    readonly minY: number;
    readonly minZ: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly maxZ: number;
}

/** One piece the assembler placed. */
export interface PlacedPiece {
    /** The template identifier, or the feature identifier for a feature element. */
    readonly location: string;
    readonly element: PoolElement;
    /** The world position of the piece's origin corner. */
    readonly position: TemplatePosition;
    readonly rotation: Rotation;
    readonly boundingBox: BoundingBox;
    /** How many jigsaw connections away from the start piece this piece sits. */
    readonly depth: number;
    /** Java's `PoolElementStructurePiece.getGroundLevelDelta`. */
    readonly groundLevelDelta?: number;
    /** Java's terrain adaptation points created by accepted connections to this piece. */
    readonly junctions?: JigsawJunction[];
}

/** The source coordinates Java's beardifier reads from a jigsaw junction. */
export interface JigsawJunction {
    /** The source x coordinate Java records for this endpoint. */
    readonly sourceX: number;
    /** The source ground y coordinate Java records for this endpoint. */
    readonly sourceGroundY: number;
    /** The source z coordinate Java records for this endpoint. */
    readonly sourceZ: number;
}

/** The result of an assembly, with the count of candidates the boxes rejected. */
export interface JigsawAssembly {
    /** The placed pieces, the start piece first, then in the order they were placed. */
    readonly pieces: readonly PlacedPiece[];
    /**
     * Java's generation point: the middle of the start piece at the height it settled to. This
     * is the position the structure's biome check is made at, and what `/locate` reports.
     */
    readonly origin?: TemplatePosition;
    /** How many candidate placements were rejected because their box overlapped a placed piece. */
    readonly rejectedForCollision: number;
    /** Jigsaw connections that found no pool, no candidate or no room. */
    readonly unresolvedConnections: number;
}

/**
 * A start piece placed, with the rest of the structure still to grow.
 *
 * Java's `JigsawPlacement.addPieces` returns a `Structure.GenerationStub`: the generation point,
 * paired with a `Consumer<StructurePiecesBuilder>` that `Structure.generate` only runs once
 * `findValidGenerationPoint` has accepted the biome there. {@link JigsawStart.expand} is that
 * consumer, so a caller can read {@link JigsawStart.origin}, decide the structure does not belong
 * here, and never pay for the expansion.
 */
export interface JigsawStart {
    /** Java's generation point, absent when no start piece could be placed at all. */
    readonly origin?: TemplatePosition;
    /**
     * Grows the structure from the start piece.
     *
     * Call it at most once, and before anything else draws from
     * {@link JigsawSources.random}: the expansion continues the stream the start piece left off
     * at, which is what Java's shared `WorldgenRandom` does.
     */
    readonly expand: () => JigsawAssembly;
}

/** What an assembly draws on, all injected so a run is reproducible. */
export interface JigsawSources {
    /** Resolves a template pool identifier. */
    readonly pool: (identifier: string) => TemplatePool | undefined;
    /** Resolves a structure template identifier to a Bedrock-shaped template. */
    readonly template: (location: string) => BedrockStructureTemplate | undefined;
    readonly random: RandomSource;
    /** Pool identifiers this run replaces with another, from the structure's `pool_aliases`. */
    readonly poolAliases?: ReadonlyMap<string, string>;
    /**
     * Java's `ChunkGenerator.getFirstFreeHeight`: the bare terrain height of a column, before
     * anything is decorated.
     *
     * Absent for a caller with no world, which is what a test has. Without it a projected start
     * stays at the y it was given and a terrain-matching element sits where a rigid one would,
     * which is the flat-ground answer.
     */
    readonly terrainHeight?: (x: number, z: number, heightmap: string) => number;
}

/** The structure fields that drive an assembly. */
export interface JigsawConfig {
    readonly startPool: string;
    /** The jigsaw name in the start piece that lands on the start position. */
    readonly startJigsawName?: string;
    /** How many connections deep the assembly may go. */
    readonly maxDepth: number;
    /** The world position the start piece is placed at. */
    readonly startPosition: TemplatePosition;
    /**
     * How far from the start piece's center, in blocks, a piece may sit, horizontally and
     * vertically. Java's default is 80.
     */
    readonly maxDistanceFromCenter?: number;
    /** The vertical part of {@link JigsawConfig.maxDistanceFromCenter}, when it differs. */
    readonly maxVerticalDistanceFromCenter?: number;
    /**
     * The world's lowest and highest block y, and the rows Java's `dimension_padding` keeps
     * clear at each end. A piece outside them is not placed. Absent means no vertical bound
     * beyond the distance from the center.
     */
    readonly heightLimits?: {
        readonly minY: number;
        readonly maxY: number;
        readonly paddingBottom?: number;
        readonly paddingTop?: number;
    };
    /**
     * The heightmap the start piece settles onto, Java's `project_start_to_heightmap`. The
     * structure's own start height is added to it, so a village lands on the surface and trail
     * ruins land fifteen blocks under it.
     */
    readonly projectStartToHeightmap?: string;
    /**
     * Java's `use_expansion_hack`: a piece whose own jigsaw points back into itself reserves
     * vertical room for whatever that jigsaw will grow, so two houses never end up stacked.
     */
    readonly useExpansionHack?: boolean;
}

const HORIZONTAL: readonly Direction[] = ['north', 'east', 'south', 'west'];

/** Java's `max_distance_from_center` when a jigsaw structure names none. */
const DEFAULT_MAX_DISTANCE_FROM_CENTER = 80;

/** The rotations in Java's `Rotation.values()` order, which the shuffles depend on. */
const ROTATIONS: readonly Rotation[] = ['none', 'clockwise_90', 'clockwise_180', 'counterclockwise_90'];

const QUARTER_TURNS: Readonly<Record<Rotation, number>> = {
    none: 0,
    clockwise_90: 1,
    clockwise_180: 2,
    counterclockwise_90: 3
};

/** Turns a facing about the vertical axis; up and down do not move. */
export const rotateDirection = (direction: Direction, rotation: Rotation): Direction => {
    const index = HORIZONTAL.indexOf(direction);
    if (index < 0) return direction;
    return HORIZONTAL[(index + QUARTER_TURNS[rotation]) % 4] ?? direction;
};

/** The facing opposite another. */
export const oppositeDirection = (direction: Direction): Direction =>
    direction === 'up'
        ? 'down'
        : direction === 'down'
          ? 'up'
          : (HORIZONTAL[(HORIZONTAL.indexOf(direction) + 2) % 4] ?? direction);

const DIRECTION_STEP: Readonly<Record<Direction, TemplatePosition>> = {
    down: [0, -1, 0],
    up: [0, 1, 0],
    north: [0, 0, -1],
    south: [0, 0, 1],
    west: [-1, 0, 0],
    east: [1, 0, 0]
};

const isDirection = (value: string): value is Direction => value in DIRECTION_STEP;

/**
 * Splits a Bedrock `orientation` value, which Java calls `FrontAndTop`, into
 * its two facings: `down_east` is front down and top east, `west_up` is front
 * west and top up.
 */
export const parseOrientation = (value: string): { front: Direction; top: Direction } | undefined => {
    const [front, top] = value.split('_');
    if (front === undefined || top === undefined || !isDirection(front) || !isDirection(top)) return undefined;
    return { front, top };
};

/**
 * The twelve `FrontAndTop` values, which Java spells as a block state and
 * Bedrock spells as a `facing_direction` and `rotation` pair. The two
 * spellings are joined through the mapping rather than written down, so the
 * Bedrock encoding stays whatever the pinned palette says it is.
 */
const JAVA_ORIENTATIONS = [
    'down_east',
    'down_north',
    'down_south',
    'down_west',
    'up_east',
    'up_north',
    'up_south',
    'up_west',
    'west_up',
    'east_up',
    'north_up',
    'south_up'
] as const;

const stateKey = (state: BedrockBlockState): string =>
    Object.keys(state.states)
        .sort()
        .map((key) => `${key}=${state.states[key]}`)
        .join(',');

const orientationByState = new Map<string, { front: Direction; top: Direction }>();
const stateByOrientation = new Map<string, BedrockBlockState>();
for (const name of JAVA_ORIENTATIONS) {
    const facing = parseOrientation(name);
    const result = javaBlockStateToBedrock('minecraft:jigsaw', { orientation: name });
    if (facing === undefined || result.kind === 'unknown') continue;
    orientationByState.set(stateKey(result.bedrock), facing);
    stateByOrientation.set(`${facing.front}|${facing.top}`, result.bedrock);
}

/** The front and top facings a Bedrock jigsaw block state encodes. */
export const jigsawOrientationOf = (state: BedrockBlockState): { front: Direction; top: Direction } | undefined =>
    state.name === 'minecraft:jigsaw' ? orientationByState.get(stateKey(state)) : undefined;

/** The Bedrock jigsaw block state for a front and top facing pair. */
export const jigsawStateFor = (front: Direction, top: Direction): BedrockBlockState | undefined =>
    stateByOrientation.get(`${front}|${top}`);

const parsePoolElement = (definition: unknown): PoolElement => {
    if (!isRecord(definition)) throw new StructuresErrors.PoolElementExpectedObject();
    const type = definition.element_type;
    if (typeof type !== 'string' || !POOL_ELEMENT_TYPES.includes(type as PoolElementType)) {
        throw new StructuresErrors.PoolElementUnknownElementType({ type: String(type) });
    }

    const projection: Projection = definition.projection === 'terrain_matching' ? 'terrain_matching' : 'rigid';
    // Java's `ListPoolElement` sets its own projection on every member, lists inside it included,
    // so a rigid template in a terrain-matching list follows the ground.
    const nested = Array.isArray(definition.elements)
        ? definition.elements.map((member) => withProjection(parsePoolElement(member), projection))
        : undefined;
    const processors = definition.processors;
    return {
        type: type as PoolElementType,
        ...(typeof definition.location === 'string' ? { location: definition.location } : {}),
        ...(typeof processors === 'string'
            ? { processors }
            : isRecord(processors) && Array.isArray(processors.processors)
              ? { processors: { processors: processors.processors } }
              : {}),
        projection,
        ...(typeof definition.feature === 'string' || isRecord(definition.feature)
            ? { feature: definition.feature }
            : {}),
        ...(nested === undefined ? {} : { elements: nested }),
        ...(isLiquidSettings(definition.override_liquid_settings)
            ? { liquidSettings: definition.override_liquid_settings }
            : {})
    };
};

/**
 * Java's `ListPoolElement.setProjectionOnEachElement`: an element and, for a list, each member
 * under it, given one projection.
 *
 * @javaSource ListPoolElement.setProjectionOnEachElement
 */
const withProjection = (element: PoolElement, projection: Projection): PoolElement => ({
    ...element,
    projection,
    ...(element.elements === undefined
        ? {}
        : { elements: element.elements.map((member) => withProjection(member, projection)) })
});

/**
 * Where an element's box starts relative to the block its template's block zero lands on, Java's
 * template position, under a rotation.
 *
 * Java turns a template about its block zero, so a turned template's box starts off it. A list
 * places every member from the same block zero, so members of different sizes start at different
 * corners, and the list's box starts at the lowest of them.
 *
 * @param rawSizeOf - A template's size as saved, before any turn.
 * @returns The offset, or undefined for an element with no box: an empty element, a missing
 *   template, or a list with no member that has one.
 *
 * @javaSee ListPoolElement.getBoundingBox
 */
export const poolElementCorner = (
    element: PoolElement,
    rawSizeOf: (location: string) => TemplatePosition | undefined,
    rotation: Rotation
): TemplatePosition | undefined => {
    switch (element.type) {
        case 'minecraft:single_pool_element':
        case 'minecraft:legacy_single_pool_element': {
            const size = element.location === undefined ? undefined : rawSizeOf(element.location);
            return size === undefined ? undefined : pivotedCorner([0, 0, 0], size, { rotation }, [0, 0, 0]);
        }
        case 'minecraft:feature_pool_element':
            return element.feature === undefined ? undefined : [0, 0, 0];
        case 'minecraft:list_pool_element': {
            const corners = (element.elements ?? [])
                .map((member) => poolElementCorner(member, rawSizeOf, rotation))
                .filter((corner) => corner !== undefined);
            if (corners.length === 0) return undefined;
            const lowest = (axis: 0 | 1 | 2): number => Math.min(...corners.map((corner) => corner[axis]));
            return [lowest(0), lowest(1), lowest(2)];
        }
        case 'minecraft:empty_pool_element':
            return undefined;
    }
};

/**
 * Reads a `worldgen/template_pool` file.
 *
 * @throws {StructureFormatError} When the file has no element list or names an unknown element type.
 */
export const parseTemplatePool = (definition: unknown): TemplatePool => {
    if (!isRecord(definition) || !Array.isArray(definition.elements)) {
        throw new StructuresErrors.TemplatePoolNoElements();
    }
    return {
        elements: definition.elements.map((entry) => {
            if (!isRecord(entry)) throw new StructuresErrors.TemplatePoolEntryIsNotObject();
            return {
                element: parsePoolElement(entry.element),
                weight: typeof entry.weight === 'number' ? entry.weight : 1
            };
        }),
        fallback: typeof definition.fallback === 'string' ? definition.fallback : 'minecraft:empty'
    };
};

/**
 * The jigsaw blocks a Bedrock-shaped template holds, read from the palette
 * entries named `minecraft:jigsaw` and their block entity NBT.
 *
 * Both spellings of the pool field are accepted: Java writes `pool` and
 * Bedrock's own `.mcstructure` jigsaw block entities write `target_pool`.
 */
export const jigsawBlocksOf = (template: BedrockStructureTemplate): JigsawBlockInfo[] => [
    ...jigsawBlocksCached(template)
];

/**
 * {@link jigsawBlocksOf} without the defensive copy, memoized per template.
 *
 * An assembly rescans the same handful of templates once per parent jigsaw, per candidate
 * element and per rotation, and the scan walks every block of the template to find the four or
 * five that are jigsaws. The result depends on the template alone, so it is read once. The
 * entries are deeply readonly, which is what makes handing the same array to every caller safe;
 * the exported function copies the array itself because its signature promises a mutable one.
 */
const jigsawBlocksCached = (template: BedrockStructureTemplate): readonly JigsawBlockInfo[] => {
    const cached = jigsawBlockCache.get(template);
    if (cached !== undefined) return cached;

    const read = readJigsawBlocks(template);
    jigsawBlockCache.set(template, read);
    return read;
};

const jigsawBlockCache = new WeakMap<BedrockStructureTemplate, readonly JigsawBlockInfo[]>();

const readJigsawBlocks = (template: BedrockStructureTemplate): readonly JigsawBlockInfo[] => {
    const blocks: JigsawBlockInfo[] = [];
    for (const block of template.blocks) {
        const state = template.palette[block.state];
        if (state?.name !== 'minecraft:jigsaw' || block.nbt === undefined) continue;

        const facing = jigsawOrientationOf(state);
        const front = facing?.front ?? 'up';
        const top = facing?.top ?? 'north';
        const joint = stringAt(block.nbt, 'joint');

        blocks.push({
            pos: block.pos,
            front,
            top,
            name: stringAt(block.nbt, 'name') ?? 'minecraft:empty',
            target: stringAt(block.nbt, 'target') ?? 'minecraft:empty',
            pool: stringAt(block.nbt, 'pool') ?? stringAt(block.nbt, 'target_pool') ?? 'minecraft:empty',
            joint:
                joint === 'aligned' || joint === 'rollable'
                    ? joint
                    : front === 'up' || front === 'down'
                      ? 'rollable'
                      : 'aligned',
            finalState: stringAt(block.nbt, 'final_state') ?? 'minecraft:air',
            selectionPriority: numberAt(block.nbt, 'selection_priority') ?? 0,
            placementPriority: numberAt(block.nbt, 'placement_priority') ?? 0
        });
    }
    return blocks;
};

/**
 * Whether a child jigsaw can attach to a parent one: the two must face each
 * other, an `aligned` joint must also share a top facing, and the parent's
 * `target` must be the child's `name` when the child has one.
 *
 * @javaSource JigsawBlock.canAttach
 */
export const canAttach = (parent: JigsawBlockInfo, child: JigsawBlockInfo): boolean =>
    parent.front === oppositeDirection(child.front) &&
    (parent.joint === 'rollable' || parent.top === child.top) &&
    (child.name === undefined || parent.target === child.name);

/** Moves a jigsaw block with its template under a rotation. */
const rotateJigsaw = (
    jigsaw: JigsawBlockInfo,
    size: TemplatePosition,
    rotation: Rotation,
    origin: TemplatePosition
): JigsawBlockInfo => {
    const local = transformPosition(size, jigsaw.pos, { rotation });
    return {
        ...jigsaw,
        pos: [local[0] + origin[0], local[1] + origin[1], local[2] + origin[2]],
        front: rotateDirection(jigsaw.front, rotation),
        top: rotateDirection(jigsaw.top, rotation)
    };
};

/** Deterministic jigsaw transforms keyed by the complete template and world transform. */
const rotatedJigsawCache = new WeakMap<BedrockStructureTemplate, Map<string, readonly JigsawBlockInfo[]>>();
const ROTATED_JIGSAW_CACHE_LIMIT = 64;

/** Returns the unshuffled jigsaw list for one template, rotation, and origin. */
const rotatedJigsawsCached = (
    template: BedrockStructureTemplate,
    rotation: Rotation,
    origin: TemplatePosition
): readonly JigsawBlockInfo[] => {
    let byTransform = rotatedJigsawCache.get(template);
    if (byTransform === undefined) {
        byTransform = new Map();
        rotatedJigsawCache.set(template, byTransform);
    }

    const key = `${rotation}|${origin[0]},${origin[1]},${origin[2]}`;
    const cached = byTransform.get(key);
    if (cached !== undefined) {
        // Refresh the entry so repeated world transforms stay hot without retaining every origin.
        byTransform.delete(key);
        byTransform.set(key, cached);
        return cached;
    }

    const transformed = jigsawBlocksCached(template).map((jigsaw) =>
        rotateJigsaw(jigsaw, template.size, rotation, origin)
    );
    // World origins are unbounded across generated chunks, so keep a small LRU per template.
    if (byTransform.size >= ROTATED_JIGSAW_CACHE_LIMIT) {
        const oldest = byTransform.keys().next().value;
        if (oldest !== undefined) byTransform.delete(oldest);
    }
    byTransform.set(key, transformed);
    return transformed;
};

/**
 * How far above a piece's own floor its ground sits.
 *
 * Java's `StructurePoolElement.getGroundLevelDelta` answers 1 for every element type the vanilla
 * pools use, so the start piece settles with its second layer on the terrain surface.
 */
const GROUND_LEVEL_DELTA = 1;

/** The heightmap a terrain-matching element and the expansion hack both read. */
const TERRAIN_HEIGHTMAP = 'WORLD_SURFACE_WG';

/** The pool's elements with each repeated by its weight, which is what Java draws from. */
const expandedPoolCache = new WeakMap<TemplatePool, readonly PoolElement[]>();

const expandByWeight = (pool: TemplatePool): readonly PoolElement[] => {
    const cached = expandedPoolCache.get(pool);
    if (cached !== undefined) return cached;

    const expanded = pool.elements.flatMap((entry) =>
        Array.from({ length: Math.max(0, entry.weight) }, () => entry.element)
    );
    expandedPoolCache.set(pool, expanded);
    return expanded;
};

const boxOf = (position: TemplatePosition, size: TemplatePosition): BoundingBox => ({
    minX: position[0],
    minY: position[1],
    minZ: position[2],
    maxX: position[0] + size[0] - 1,
    maxY: position[1] + size[1] - 1,
    maxZ: position[2] + size[2] - 1
});

/** Whether two inclusive boxes share any block. Boxes that only touch do not. */
export const boxesOverlap = (left: BoundingBox, right: BoundingBox): boolean =>
    left.minX <= right.maxX &&
    left.maxX >= right.minX &&
    left.minY <= right.maxY &&
    left.maxY >= right.minY &&
    left.minZ <= right.maxZ &&
    left.maxZ >= right.minZ;

/**
 * What the assembler reads of a pool element, whatever its type: Java's `getSize`, and
 * `getShuffledJigsawBlocks` at a position.
 *
 * A single element is its template. A feature element is one block holding one jigsaw that faces
 * down, so a village street's upward jigsaw can grow a tree or a hay bale on it. A list element is
 * the box all its members cover, with the first member's jigsaws.
 */
interface ElementShape {
    readonly element: PoolElement;
    /** The template identifier, the placed feature's for a feature, or a list's first member's. */
    readonly location: string;
    /** The size of the element's box under a rotation. */
    readonly size: (rotation: Rotation) => TemplatePosition;
    /** Where the box starts relative to Java's template position, as {@link poolElementCorner}. */
    readonly corner: (rotation: Rotation) => TemplatePosition;
    /** The element's jigsaw blocks at a position, in Java's order, drawing what Java draws. */
    readonly jigsaws: (rotation: Rotation, origin: TemplatePosition, random: RandomSource) => JigsawBlockInfo[];
}

/**
 * A feature element's box: Java's `FeaturePoolElement.getSize` is zero, which boxes one block.
 *
 * @javaSee FeaturePoolElement.getSize
 */
const FEATURE_SIZE: TemplatePosition = [1, 1, 1];

/** The location a placed piece reports for a feature element that defines its feature inline. */
const INLINE_FEATURE = 'minecraft:inline_feature';

/**
 * The jigsaw a feature element carries, at the element's own position.
 *
 * It faces down with its top to the south, whatever the rotation, is rollable, has no name, and
 * opens onto the empty pool. Java builds it fresh and never shuffles a list of one.
 *
 * @javaSource FeaturePoolElement.getShuffledJigsawBlocks
 */
const featureJigsaw = (origin: TemplatePosition): JigsawBlockInfo => ({
    pos: origin,
    front: 'down',
    top: 'south',
    target: 'minecraft:empty',
    pool: 'minecraft:empty',
    joint: 'rollable',
    finalState: 'minecraft:air',
    selectionPriority: 0,
    placementPriority: 0
});

/** The shape of a pool element, or undefined for an empty element or one whose template is missing. */
const shapeOf = (element: PoolElement, sources: JigsawSources): ElementShape | undefined => {
    switch (element.type) {
        case 'minecraft:single_pool_element':
        case 'minecraft:legacy_single_pool_element': {
            const location = element.location;
            const template = location === undefined ? undefined : sources.template(location);
            if (location === undefined || template === undefined) return undefined;
            return {
                element,
                location,
                size: (rotation) => transformedSize(template.size, { rotation }),
                corner: (rotation) => pivotedCorner([0, 0, 0], template.size, { rotation }, [0, 0, 0]),
                jigsaws: (rotation, origin, random) => shuffledJigsaws(template, rotation, origin, random)
            };
        }
        case 'minecraft:feature_pool_element': {
            const feature = element.feature;
            if (feature === undefined) return undefined;
            return {
                element,
                // A feature written inline has no name, so it goes by the kind of feature it is.
                location: typeof feature === 'string' ? feature : INLINE_FEATURE,
                size: () => FEATURE_SIZE,
                corner: () => [0, 0, 0],
                jigsaws: (_rotation, origin) => [featureJigsaw(origin)]
            };
        }
        case 'minecraft:list_pool_element': {
            // Java's `ListPoolElement`: every member is placed from the same block zero, the box
            // covers the members that have one, and the jigsaws are the first member's, even when
            // that member is empty and so has none.
            const all = element.elements ?? [];
            const shapes = all.map((member) =>
                member.type === 'minecraft:empty_pool_element' ? null : shapeOf(member, sources)
            );
            if (shapes.some((shape) => shape === undefined)) return undefined;
            const first = shapes.find((shape) => shape !== null && shape !== undefined);
            if (first === undefined || first === null) return undefined;
            const rawSizeOf = (location: string): TemplatePosition | undefined => sources.template(location)?.size;
            const cornerOf = (member: PoolElement, rotation: Rotation): TemplatePosition =>
                poolElementCorner(member, rawSizeOf, rotation) ?? [0, 0, 0];
            const leading = all[0];
            return {
                element,
                location: first.location,
                corner: (rotation) => cornerOf(element, rotation),
                size: (rotation) => {
                    const corner = cornerOf(element, rotation);
                    const size: [number, number, number] = [0, 0, 0];
                    all.forEach((member, index) => {
                        const shape = shapes[index];
                        if (shape === undefined || shape === null) return;
                        const at = cornerOf(member, rotation);
                        const each = shape.size(rotation);
                        for (let axis = 0; axis < 3; axis++) {
                            size[axis] = Math.max(size[axis]!, at[axis]! - corner[axis]! + each[axis]!);
                        }
                    });
                    return size;
                },
                jigsaws: (rotation, origin, random) => {
                    const lead = shapes[0];
                    if (leading === undefined || lead === undefined || lead === null) return [];
                    const corner = cornerOf(element, rotation);
                    const at = cornerOf(leading, rotation);
                    return lead.jigsaws(
                        rotation,
                        [origin[0] + at[0] - corner[0], origin[1] + at[1] - corner[1], origin[2] + at[2] - corner[2]],
                        random
                    );
                }
            };
        }
        case 'minecraft:empty_pool_element':
            return undefined;
    }
};

/**
 * The room a connection may place into, which is Java's `VoxelShape` of free space.
 *
 * Java keeps two kinds. The outer one covers the whole structure region and every placed piece
 * is cut out of it. The inner one is made from a single piece's own box when one of its jigsaws
 * points back inside itself, and the piece is *not* cut out of it, which is what lets a trial
 * chamber put a spawner, a vault and a dispenser inside the room it just placed. A piece placed
 * into an inner space passes that space to its own children, so a spawner's decoration stays in
 * the chamber rather than spilling into the corridor.
 *
 * @see https://minecraft.wiki/w/Template_pool
 */
interface FreeSpace {
    /** The box a candidate has to fit inside, or undefined for the structure's whole region. */
    readonly bounds?: BoundingBox;
    /** The boxes already cut out of it, which a candidate may not touch. */
    readonly taken: BoundingBox[];
}

interface QueuedPiece {
    readonly piece: PlacedPiece;
    readonly shape: ElementShape;
    readonly depth: number;
    /** The space this piece was placed into, which its outward connections keep placing into. */
    readonly space: FreeSpace;
}

/**
 * The jigsaw blocks of a template under a rotation, shuffled and then ordered by selection
 * priority, which is Java's `getShuffledJigsawBlocks`.
 *
 * The shuffle happens first and the sort is stable, so the priority decides the groups and the
 * draw decides the order inside each group. Both steps consume the stream Java consumes.
 */
const shuffledJigsaws = (
    template: BedrockStructureTemplate,
    rotation: Rotation,
    origin: TemplatePosition,
    random: RandomSource
): JigsawBlockInfo[] =>
    // Cache only the deterministic transform; Java's shuffle still gets a fresh mutable copy
    // so repeated candidates consume the same random draws and cannot mutate the cached order.
    shuffled(rotatedJigsawsCached(template, rotation, origin), random).sort(
        (left, right) => right.selectionPriority - left.selectionPriority
    );

/**
 * The tallest element of a pool, which is the room the expansion hack reserves.
 *
 * Every element but the empty one counts, a feature element as the one block its box is.
 *
 * @javaSource StructureTemplatePool.getMaxSize
 */
const poolYSpan = (pool: TemplatePool | undefined, sources: JigsawSources): number => {
    if (pool === undefined) return 0;

    let span = 0;
    for (const entry of pool.elements) {
        const shape = shapeOf(entry.element, sources);
        if (shape !== undefined) span = Math.max(span, shape.size('none')[1]);
    }
    return span;
};

/**
 * Java's `SequencedPriorityIterator`: pieces wait by the placement priority of the jigsaw that
 * placed them, the highest first, and in the order they were added within one priority.
 *
 * @javaSee SequencedPriorityIterator.add
 * @javaSee SequencedPriorityIterator.computeNext
 */
class PlacementQueue {
    private readonly byPriority = new Map<number, QueuedPiece[]>();

    public add(piece: QueuedPiece, priority: number): void {
        const queue = this.byPriority.get(priority);
        if (queue === undefined) this.byPriority.set(priority, [piece]);
        else queue.push(piece);
    }

    public next(): QueuedPiece | undefined {
        let highest: QueuedPiece[] | undefined;
        let priority = Number.NEGATIVE_INFINITY;
        for (const [each, queue] of this.byPriority) {
            if (queue.length > 0 && each > priority) {
                highest = queue;
                priority = each;
            }
        }
        return highest?.shift();
    }
}

/**
 * Grows a structure from a start pool.
 *
 * The walk is breadth first from the start piece, the same order Java's
 * `JigsawPlacement` uses, and every draw comes from
 * {@link JigsawSources.random}, so the same seed and the same pools produce
 * the same layout.
 *
 * This is {@link startJigsaw} with the expansion run straight away. A caller that wants to look
 * at the generation point before paying for the expansion asks for the start instead.
 *
 * @returns The placed pieces and a count of what the bounding boxes and the
 * pools rejected, which is how a caller sees a pool that cannot close.
 */
export const assembleJigsaw = (config: JigsawConfig, sources: JigsawSources): JigsawAssembly =>
    startJigsaw(config, sources).expand();

/** What {@link startJigsaw} answers when no start piece could be placed. */
const NO_START: JigsawStart = {
    expand: () => ({ pieces: [], rejectedForCollision: 0, unresolvedConnections: 1 })
};

/**
 * Places a structure's start piece and leaves the expansion to the caller.
 *
 * Everything that decides the generation point happens here: the start rotation and element are
 * drawn, the piece is anchored and settled onto the terrain, and its middle becomes
 * {@link JigsawStart.origin}. Java splits at exactly this line. `JigsawPlacement.addPieces`
 * returns a `GenerationStub` carrying that position and a closure over the breadth-first walk,
 * and `Structure.generate` only runs the closure once the biome at the position has been
 * accepted, so a village drawn into the wrong biome costs a start piece rather than a village.
 */
export const startJigsaw = (config: JigsawConfig, sources: JigsawSources): JigsawStart => {
    const resolvePool = (identifier: string): TemplatePool | undefined =>
        sources.pool(sources.poolAliases?.get(identifier) ?? identifier);

    const startPool = resolvePool(config.startPool);
    if (startPool === undefined) return NO_START;

    // Java draws the rotation before the element, and the order is what the stream depends on.
    const startRotation = ROTATIONS[sources.random.nextInt(4)] ?? 'none';
    const startElements = expandByWeight(startPool);
    const startElement = startElements[sources.random.nextInt(Math.max(1, startElements.length))];
    const start = startElement === undefined ? undefined : shapeOf(startElement, sources);
    if (start === undefined) return NO_START;

    const startSize = start.size(startRotation);

    // Java places the start piece with its rotation pivot, block zero, on the start position, so
    // a turned piece spreads into negative x or z. Our pieces are placed by their lowest corner.
    const startCorner = start.corner(startRotation);
    let startPosition: TemplatePosition = [
        config.startPosition[0] + startCorner[0],
        config.startPosition[1] + startCorner[1],
        config.startPosition[2] + startCorner[2]
    ];
    let anchorY = 0;
    if (config.startJigsawName !== undefined) {
        const anchor = start
            .jigsaws(startRotation, [0, 0, 0], sources.random)
            .find((jigsaw) => jigsaw.name === config.startJigsawName);
        // A start pool whose element carries no such jigsaw places nothing at all, rather than
        // placing the piece somewhere the structure was not anchored to.
        if (anchor === undefined) return NO_START;

        startPosition = [
            config.startPosition[0] - anchor.pos[0],
            config.startPosition[1] - anchor.pos[1],
            config.startPosition[2] - anchor.pos[2]
        ];
        anchorY = anchor.pos[1];
    }

    const unsettled = boxOf(startPosition, startSize);
    // Java's integer division, which truncates toward zero rather than downward.
    const centerX = Math.trunc((unsettled.maxX + unsettled.minX) / 2);
    const centerZ = Math.trunc((unsettled.maxZ + unsettled.minZ) / 2);
    const settledY =
        config.projectStartToHeightmap !== undefined && sources.terrainHeight !== undefined
            ? config.startPosition[1] + sources.terrainHeight(centerX, centerZ, config.projectStartToHeightmap)
            : startPosition[1];

    const lift = settledY - (unsettled.minY + GROUND_LEVEL_DELTA);
    startPosition = [startPosition[0], startPosition[1] + lift, startPosition[2]];

    const startPiece: PlacedPiece = {
        location: start.location,
        element: start.element,
        position: startPosition,
        rotation: startRotation,
        boundingBox: boxOf(startPosition, startSize),
        depth: 0,
        groundLevelDelta: GROUND_LEVEL_DELTA,
        junctions: []
    };
    // Java's generation point is raised by the anchor's height in the piece, which is where the
    // biome is read. An ancient city's anchor is high in its center, so this decides deep dark.
    const origin: TemplatePosition = [centerX, settledY + anchorY, centerZ];

    return { origin, expand: () => expandJigsaw(config, sources, resolvePool, start, startPiece, origin) };
};

/** The breadth-first walk out from a placed start piece, which is the expensive half. */
const expandJigsaw = (
    config: JigsawConfig,
    sources: JigsawSources,
    resolvePool: (identifier: string) => TemplatePool | undefined,
    startShape: ElementShape,
    startPiece: PlacedPiece,
    origin: TemplatePosition
): JigsawAssembly => {
    const pieces: PlacedPiece[] = [startPiece];
    // The structure's own region, with the start piece already cut out of it, which is what
    // Java hands the first call to `tryPlacingChildren`.
    const outer: FreeSpace = { taken: [startPiece.boundingBox] };
    // Java grows nothing from the start piece when the structure's size is zero.
    if (config.maxDepth <= 0) return { pieces, origin, rejectedForCollision: 0, unresolvedConnections: 0 };
    const queue = new PlacementQueue();
    queue.add({ piece: startPiece, shape: startShape, depth: 0, space: outer }, 0);
    let rejectedForCollision = 0;
    let unresolvedConnections = 0;

    // Java's room for the whole structure: a box `max_distance_from_center` blocks out from the
    // generation point on every axis, cut to the world's height less the dimension padding.
    const limit = config.maxDistanceFromCenter ?? DEFAULT_MAX_DISTANCE_FROM_CENTER;
    const vertical = config.maxVerticalDistanceFromCenter ?? limit;
    const heights = config.heightLimits;
    const lowestY =
        heights === undefined
            ? origin[1] - vertical
            : Math.max(origin[1] - vertical, heights.minY + (heights.paddingBottom ?? 0));
    const highestY =
        heights === undefined
            ? origin[1] + vertical
            : Math.min(origin[1] + vertical, heights.maxY - (heights.paddingTop ?? 0));
    const withinRange = (box: BoundingBox): boolean =>
        box.minX >= origin[0] - limit &&
        box.maxX <= origin[0] + limit &&
        box.minZ >= origin[2] - limit &&
        box.maxZ <= origin[2] + limit &&
        box.minY >= lowestY &&
        box.maxY <= highestY;

    /** Whether a candidate box is inside the room a space covers at all. */
    const insideSpace = (space: FreeSpace, box: BoundingBox): boolean =>
        space.bounds === undefined ? withinRange(box) : boxWithin(space.bounds, box);

    for (let current = queue.next(); current !== undefined; current = queue.next()) {
        // Made on the first connection that points back into the piece, as Java makes it, so a
        // piece with no inward jigsaw costs nothing.
        let inner: FreeSpace | undefined;
        const parentRigid = current.piece.element.projection === 'rigid';
        const parentJigsaws = current.shape.jigsaws(current.piece.rotation, current.piece.position, sources.random);

        for (const parent of parentJigsaws) {
            const targetPool = resolvePool(parent.pool);
            if (targetPool === undefined) {
                unresolvedConnections++;
                continue;
            }
            const fallbackPool = resolvePool(targetPool.fallback);

            const candidates = [
                ...(current.depth < config.maxDepth ? shuffled(expandByWeight(targetPool), sources.random) : []),
                ...(fallbackPool === undefined ? [] : shuffled(expandByWeight(fallbackPool), sources.random))
            ];

            const step = DIRECTION_STEP[parent.front];
            const attachAt: TemplatePosition = [
                parent.pos[0] + step[0],
                parent.pos[1] + step[1],
                parent.pos[2] + step[2]
            ];

            // A jigsaw pointing back into its own piece places inside it. The piece itself is
            // not cut out of that space, so the child may overlap its parent and nothing else.
            const space = insideBox(current.piece.boundingBox, attachAt)
                ? (inner ??= { bounds: current.piece.boundingBox, taken: [] })
                : current.space;

            // Read at most once per connection, as Java caches it across the candidate loop.
            let groundY: number | undefined;
            const terrainY = (): number => {
                groundY ??= sources.terrainHeight?.(parent.pos[0], parent.pos[2], TERRAIN_HEIGHTMAP) ?? attachAt[1];
                return groundY;
            };

            let placed = false;
            for (const element of candidates) {
                if (placed) break;
                if (element.type === 'minecraft:empty_pool_element') break;

                const candidate = shapeOf(element, sources);
                if (candidate === undefined) continue;

                for (const rotation of shuffled(ROTATIONS, sources.random)) {
                    if (placed) break;
                    const size = candidate.size(rotation);
                    const childJigsaws = candidate.jigsaws(rotation, [0, 0, 0], sources.random);
                    const reserved = expansionRoom(config, sources, size, childJigsaws, resolvePool);

                    for (const child of childJigsaws) {
                        if (!canAttach(parent, child)) continue;

                        const childRigid = element.projection === 'rigid';
                        const position: TemplatePosition = [
                            attachAt[0] - child.pos[0],
                            parentRigid && childRigid ? attachAt[1] - child.pos[1] : terrainY() - child.pos[1],
                            attachAt[2] - child.pos[2]
                        ];
                        const box = reservedBox(boxOf(position, size), reserved);
                        if (!insideSpace(space, box)) continue;
                        if (space.taken.some((other) => boxesOverlap(other, box))) {
                            rejectedForCollision++;
                            continue;
                        }

                        const sourceGroundLevelDelta = current.piece.groundLevelDelta ?? GROUND_LEVEL_DELTA;
                        const deltaY = parent.pos[1] - current.piece.position[1] - child.pos[1] + step[1];
                        const targetGroundLevelDelta = childRigid
                            ? sourceGroundLevelDelta - deltaY
                            : GROUND_LEVEL_DELTA;
                        const junctionY = parentRigid
                            ? current.piece.boundingBox.minY + (parent.pos[1] - current.piece.position[1])
                            : childRigid
                              ? box.minY + child.pos[1]
                              : terrainY() + Math.trunc(deltaY / 2);
                        const piece: PlacedPiece = {
                            location: candidate.location,
                            element,
                            position,
                            rotation,
                            boundingBox: box,
                            depth: current.depth + 1,
                            groundLevelDelta: targetGroundLevelDelta,
                            junctions: []
                        };
                        current.piece.junctions?.push({
                            sourceX: attachAt[0],
                            sourceGroundY:
                                junctionY - (parent.pos[1] - current.piece.position[1]) + sourceGroundLevelDelta,
                            sourceZ: attachAt[2]
                        });
                        piece.junctions?.push({
                            sourceX: parent.pos[0],
                            sourceGroundY: junctionY - child.pos[1] + targetGroundLevelDelta,
                            sourceZ: parent.pos[2]
                        });
                        space.taken.push(box);
                        pieces.push(piece);
                        // Java queues a piece only while it may still grow, by the placement
                        // priority of the jigsaw that placed it.
                        if (current.depth + 1 <= config.maxDepth) {
                            queue.add(
                                { piece, shape: candidate, depth: current.depth + 1, space },
                                parent.placementPriority
                            );
                        }
                        placed = true;
                        break;
                    }
                }
            }

            if (!placed) unresolvedConnections++;
        }
    }

    return { pieces, origin, rejectedForCollision, unresolvedConnections };
};

/**
 * The vertical room a candidate reserves above itself, Java's expansion hack.
 *
 * A piece whose own jigsaw points back inside its own box will grow something there later, and
 * nothing is yet placed to stop another piece landing on top of it. Java answers by making the
 * candidate's box as tall as the tallest element of whatever pool that inward jigsaw targets,
 * and only for a candidate no taller than sixteen blocks.
 *
 * @returns The height the box must reach, or 0 when the candidate reserves nothing.
 */
const expansionRoom = (
    config: JigsawConfig,
    sources: JigsawSources,
    size: TemplatePosition,
    jigsaws: readonly JigsawBlockInfo[],
    resolvePool: (identifier: string) => TemplatePool | undefined
): number => {
    if (config.useExpansionHack !== true || size[1] > 16) return 0;

    const box = boxOf([0, 0, 0], size);
    let room = 0;
    for (const jigsaw of jigsaws) {
        const step = DIRECTION_STEP[jigsaw.front];
        const front: TemplatePosition = [jigsaw.pos[0] + step[0], jigsaw.pos[1] + step[1], jigsaw.pos[2] + step[2]];
        if (!insideBox(box, front)) continue;

        const pool = resolvePool(jigsaw.pool);
        room = Math.max(room, poolYSpan(pool, sources), poolYSpan(resolvePool(pool?.fallback ?? ''), sources));
    }

    return room;
};

/** A box grown upward to the room a candidate reserved, which is Java's `encapsulate`. */
const reservedBox = (box: BoundingBox, room: number): BoundingBox =>
    room <= 0 ? box : { ...box, maxY: box.minY + Math.max(room + 1, box.maxY - box.minY) };

const insideBox = (box: BoundingBox, position: TemplatePosition): boolean =>
    position[0] >= box.minX &&
    position[0] <= box.maxX &&
    position[1] >= box.minY &&
    position[1] <= box.maxY &&
    position[2] >= box.minZ &&
    position[2] <= box.maxZ;

/** Whether one box holds another whole. */
const boxWithin = (outer: BoundingBox, inner: BoundingBox): boolean =>
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minY >= outer.minY &&
    inner.maxY <= outer.maxY &&
    inner.minZ >= outer.minZ &&
    inner.maxZ <= outer.maxZ;

/**
 * Reads the `pool_aliases` list a jigsaw structure may carry, as a map from
 * the alias pool to the pool it stands for in this run.
 *
 * Java registers three binding types and the trial chambers, the only vanilla
 * structure with aliases at all, use all three: six `direct` bindings that
 * always stand for the same pool, two `random` ones that draw a pool, and one
 * `random_group` that draws a whole set of bindings. The two that draw need a
 * random source, and without one they contribute nothing, which leaves their
 * connections to close through the pool's fallback.
 *
 * @param random - The stream the draws come from. Java forks a positional one
 *   from the world seed and the structure's position; a caller that wants the
 *   same aliases every time for a structure passes a source seeded the same way.
 */
export const parsePoolAliases = (definition: unknown, random?: RandomSource): Map<string, string> => {
    const aliases = new Map<string, string>();
    if (!Array.isArray(definition)) return aliases;

    const bind = (entry: unknown): void => {
        if (!isRecord(entry)) return;

        const alias = entry.alias;
        if (typeof alias === 'string' && typeof entry.target === 'string') {
            aliases.set(alias, entry.target);
            return;
        }

        if (random === undefined) return;

        if (typeof alias === 'string' && Array.isArray(entry.targets)) {
            const target = weightedEntry(entry.targets, random);
            if (typeof target === 'string') aliases.set(alias, target);
            return;
        }

        if (Array.isArray(entry.groups)) {
            const group = weightedEntry(entry.groups, random);
            if (Array.isArray(group)) for (const nested of group) bind(nested);
        }
    };

    for (const entry of definition) bind(entry);
    return aliases;
};

/**
 * One entry of Java's `SimpleWeightedRandomList`, drawn by a single
 * `nextInt(total)` over the weights.
 */
const weightedEntry = (entries: readonly unknown[], random: RandomSource): unknown => {
    const weights = entries.map((entry) => (isRecord(entry) && typeof entry.weight === 'number' ? entry.weight : 1));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (total <= 0) return undefined;

    let remaining = random.nextInt(total);
    for (const [index, entry] of entries.entries()) {
        remaining -= weights[index] ?? 0;
        if (remaining < 0) return isRecord(entry) ? entry.data : undefined;
    }
    return undefined;
};
