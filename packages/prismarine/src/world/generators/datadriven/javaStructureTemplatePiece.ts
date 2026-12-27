/**
 * The piece every template-driven structure is built out of, and the store it reads from.
 *
 * Java's `TemplateStructurePiece` is one `.nbt` file stamped at a position under a rotation and
 * a mirror, with a processor chain over it and its data markers handed to the structure that
 * owns it. Villages, igloos, shipwrecks, ocean ruins, ruined portals, end cities, woodland
 * mansions and nether fossils are all that piece with different files; between them they account
 * for most of the 52 structures.
 *
 * Two caches make it affordable. A template is read, translated to Bedrock states and stripped
 * of its data markers once per world, and transformed once per rotation and mirror. The
 * processors are not cached: Java runs them again in every chunk a piece reaches, against the
 * blocks that chunk already holds and the surface it has at that moment, which is what a rule's
 * location test and a street's gravity read.
 */
import type { BlockEntityRequest, BlockState } from '@jsprismarine/features';
import { bedrockBlockStateToJava, javaBlockFluidKindOf, javaBlockStateToBedrock } from '@jsprismarine/mapping';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import type {
    BedrockBlockState,
    BedrockStructureTemplate,
    BoundingBox,
    Placement,
    RandomSource,
    StructureProcessor,
    TemplatePosition
} from '@jsprismarine/structures';
import {
    NO_BLOCK,
    applyProcessors,
    createProcessor,
    createProcessorList,
    positionalRandom,
    transformPosition,
    transformTemplate,
    transformedSize,
    translateJavaTemplate
} from '@jsprismarine/structures';

import { javaBlockEntityTypeForBedrockBlock } from '../../../blockentity/bedrockBlockEntityIds';
import { settleShapes, shapeReaderOf, updateShapesAtEdge } from './javaShapeUpdates';
import type { StructurePiece, StructurePieceTransferContext, StructureWriter } from './javaStructureWorld';
import { registerStructurePieceTransferCodec } from './javaStructureWorld';
import { boxCenter, boxContains, boxFromSize, inflated } from './javaStructureWorld';
import type { TemplateSource } from './javaTemplatePlacement';
import { isRecord } from '../../../utils/isRecord';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

const AIR = 'minecraft:air';
const STRUCTURE_VOID = 'minecraft:structure_void';
const STRUCTURE_BLOCK = 'minecraft:structure_block';
const JIGSAW = 'minecraft:jigsaw';

/**
 * The block entities that are Java's `RandomizableContainer`, by the type a template block's
 * entity resolves to. A trapped chest, a dropper and the copper chests are the same classes.
 *
 * @javaSee StructureTemplate.placeInWorld
 */
const RANDOMIZABLE_CONTAINERS: ReadonlySet<string> = new Set([
    'minecraft:chest',
    'minecraft:trapped_chest',
    'minecraft:barrel',
    'minecraft:dispenser',
    'minecraft:dropper',
    'minecraft:hopper',
    'minecraft:shulker_box',
    'minecraft:crafter',
    'minecraft:decorated_pot',
    'minecraft:brushable_block'
]);

/**
 * Java's `JigsawReplacementProcessor`, which every pool element is placed through unless the
 * caller asks to keep its jigsaws. It runs before the element's own processors, as Java adds it.
 */
const JIGSAW_REPLACEMENT = createProcessor({ processor_type: 'minecraft:jigsaw_replacement' });

/**
 * What Java's `StructureTemplatePool.Projection.TERRAIN_MATCHING` adds to an element's processors:
 * a gravity processor that drops each block to the world surface, one below, so a village street
 * follows the ground instead of keeping the height its template was drawn at.
 *
 * @javaSource StructureTemplatePool$Projection.TERRAIN_MATCHING
 */
const TERRAIN_MATCHING = createProcessor({
    processor_type: 'minecraft:gravity',
    heightmap: 'WORLD_SURFACE_WG',
    offset: -1
});

/** A processor chain named by identifier, or written inline as Java 26.3 lets a field be. */
export type ProcessorsReference = string | { readonly processors: readonly unknown[] } | undefined;

/** A `structure_block` in DATA mode: how a legacy structure marks a spot it fills in from code. */
export interface DataMarker {
    /** The `metadata` string the structure block carries, such as `chest` or `bookshelf`. */
    readonly value: string;
    /** The marker's position, in template space for a stored one and in the world for a handled one. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Serializable name and arguments for a worker-local template-piece action. */
export interface TemplatePieceAction {
    /** Stable action id registered by the structure builder module. */
    readonly type: string;
    /** Cloneable data the registered handler needs, such as a rotation or loot-table choice. */
    readonly data?: unknown;
}

/** A worker-local callback a template piece runs at one of its data markers. */
export type TemplatePieceActionHandler = (
    marker: DataMarker,
    writer: StructureWriter,
    random: RandomSource,
    data: unknown
) => void;
/** A worker-local callback a template piece runs once its template is placed. */
export type TemplatePiecePostPlacementHandler = (
    piece: TemplatePiece,
    writer: StructureWriter,
    random: RandomSource,
    data: unknown
) => void;

const markerHandlers = new Map<string, TemplatePieceActionHandler>();
const postPlacementHandlers = new Map<string, TemplatePiecePostPlacementHandler>();

/**
 * Registers a marker callback that can be named in a transferable template-piece plan.
 * @param type - Stable marker action id stored in piece plans.
 * @param handler - Worker-local callback invoked at the original marker placement point.
 */
export const registerTemplatePieceMarkerHandler = (type: string, handler: TemplatePieceActionHandler): void => {
    if (markerHandlers.has(type)) throw new PrismarineGenerationErrors.DuplicateTemplateMarker({ type });
    markerHandlers.set(type, handler);
};

/**
 * Registers a post-placement callback that can be named in a transferable template-piece plan.
 * @param type - Stable post-placement action id stored in piece plans.
 * @param handler - Worker-local callback invoked after the template is placed.
 */
export const registerTemplatePiecePostPlacementHandler = (
    type: string,
    handler: TemplatePiecePostPlacementHandler
): void => {
    if (postPlacementHandlers.has(type)) throw new PrismarineGenerationErrors.DuplicatePostPlacementStep({ type });
    postPlacementHandlers.set(type, handler);
};

/** A template ready to place: its data markers lifted out and the blocks that remain. */
export interface PreparedTemplate {
    readonly template: BedrockStructureTemplate;
    /** The data markers, in template space, in the order the file lists them. */
    readonly markers: readonly DataMarker[];
    /** Whether any block is a jigsaw, which decides whether the replacement processor is needed. */
    readonly hasJigsaw: boolean;
}

/** Where a template piece reads its template, its transforms and its processors. */
export interface StructureTemplateStore {
    /**
     * The Bedrock-shaped template for an identifier, translated once and kept.
     *
     * @param variant - Which of the file's `palettes` to read, the first when absent.
     */
    template(identifier: string, variant?: number): BedrockStructureTemplate | undefined;
    /**
     * The same template under a rotation and a mirror, prepared once and kept.
     *
     * @param variant - Which of the file's `palettes` to read, the first when absent.
     */
    prepared(identifier: string, placement: Placement, variant?: number): PreparedTemplate | undefined;
    /**
     * How many block palettes the file carries, which is more than one only for a template that
     * draws its look, as a shipwreck draws its wood. Absent from a store that has only one.
     */
    paletteCount?(identifier: string): number;
    /** The size a template occupies under a rotation, which a layout needs before it places. */
    size(identifier: string, placement: Placement): TemplatePosition | undefined;
    /** The processor chain a reference names, parsed once and kept. */
    processors(reference: ProcessorsReference): readonly StructureProcessor[];
    /**
     * The Java block a saved block entity sat in, for a compound of this template.
     *
     * The translation to Bedrock drops the Java palette, and a banner's color lives there and
     * nowhere else. The saved compounds travel by reference through the translation, the
     * transforms and the processors, so they index this directly.
     *
     * @param variant - The palette the piece drew, the first when absent.
     * @returns The Java block name, or undefined for a compound this template never saved.
     */
    javaBlockOf(identifier: string, nbt: NBTTagCompound, variant?: number): string | undefined;
}

const placementKey = (placement: Placement): string => `${placement.rotation ?? 'none'}|${placement.mirror ?? 'none'}`;

/**
 * Builds the store over the raw `.nbt` source.
 *
 * Everything is deferred and memoized: a world that generates no igloo never translates an
 * igloo template, and a world that generates two hundred villages translates each house once.
 */
export const createStructureTemplateStore = (source: TemplateSource): StructureTemplateStore => {
    const translated = new Map<string, BedrockStructureTemplate | undefined>();
    const variantCounts = new Map<string, number>();
    const prepares = new Map<string, PreparedTemplate | undefined>();
    const chains = new Map<string, readonly StructureProcessor[]>();
    const javaBlocks = new Map<string, Map<NBTTagCompound, string>>();

    const template = (identifier: string, variant = 0): BedrockStructureTemplate | undefined => {
        const key = variant === 0 ? identifier : `${identifier}#${variant}`;
        if (translated.has(key)) return translated.get(key);

        const raw = source.template(identifier);
        variantCounts.set(identifier, raw?.paletteVariants?.length ?? 1);
        if (raw !== undefined) {
            // Indexed before the translation drops the Java palette. `translateJavaTemplate`
            // reads the same variant this does, so the names line up with the blocks it keeps,
            // and a banner keeps the color of the palette the wreck drew.
            const palette = variant === 0 ? raw.palette : (raw.paletteVariants?.[variant] ?? raw.palette);
            const blocks = new Map<NBTTagCompound, string>();
            for (const block of raw.blocks) {
                const name = palette[block.state]?.name;
                if (block.nbt !== undefined && name !== undefined) blocks.set(block.nbt, name);
            }
            javaBlocks.set(key, blocks);
        }

        const result = raw === undefined ? undefined : translateJavaTemplate(raw, { paletteVariant: variant }).template;
        translated.set(key, result);
        return result;
    };

    return {
        template: (identifier, variant) => template(identifier, variant),
        paletteCount: (identifier) => {
            if (!variantCounts.has(identifier)) template(identifier);
            return variantCounts.get(identifier) ?? 1;
        },
        javaBlockOf: (identifier, nbt, variant = 0) => {
            template(identifier, variant);
            return javaBlocks.get(variant === 0 ? identifier : `${identifier}#${variant}`)?.get(nbt);
        },
        prepared: (identifier, placement, variant = 0) => {
            const key = `${identifier}|${placementKey(placement)}|${variant}`;
            if (prepares.has(key)) return prepares.get(key);

            const base = template(identifier, variant);
            const result = base === undefined ? undefined : prepare(transformTemplate(base, placement).template);
            prepares.set(key, result);
            return result;
        },
        size: (identifier, placement) => {
            const base = template(identifier);
            return base === undefined ? undefined : transformedSize(base.size, placement);
        },
        processors: (reference) => {
            if (reference === undefined) return [];

            const document = typeof reference === 'string' ? source.processorList(reference) : reference;
            if (document === undefined) return [];
            if (typeof reference !== 'string') return readChain(document);

            const cached = chains.get(reference);
            if (cached !== undefined) return cached;

            const chain = readChain(document);
            chains.set(reference, chain);
            return chain;
        }
    };
};

/**
 * Lifts the data markers out of a transformed template.
 *
 * Java drops the structure blocks with `BlockIgnoreProcessor.STRUCTURE_BLOCK` before any other
 * processor sees them, and reads their metadata from the unprocessed file, so the two happen
 * here rather than during placement.
 */
const prepare = (template: BedrockStructureTemplate): PreparedTemplate => {
    const markers: DataMarker[] = [];
    let hasJigsaw = false;
    let hasMarker = false;

    for (const block of template.blocks) {
        const state = block.state === NO_BLOCK ? undefined : template.palette[block.state];
        if (state === undefined) continue;
        if (state.name === JIGSAW) hasJigsaw = true;
        if (state.name !== STRUCTURE_BLOCK) continue;

        hasMarker = true;
        const marker = block.nbt === undefined ? undefined : dataMarkerOf(block.nbt);
        if (marker !== undefined) markers.push({ value: marker, x: block.pos[0], y: block.pos[1], z: block.pos[2] });
    }

    if (!hasMarker) return { template, markers, hasJigsaw };

    const blocks = template.blocks.filter(
        (block) => (block.state === NO_BLOCK ? undefined : template.palette[block.state]?.name) !== STRUCTURE_BLOCK
    );
    return { template: { ...template, blocks }, markers, hasJigsaw };
};

/** Reads a chain, treating one this server cannot parse as no processors rather than no piece. */
const readChain = (document: unknown): readonly StructureProcessor[] => {
    try {
        return createProcessorList(document);
    } catch {
        // Extracted game data: an unreadable list places the template unprocessed, which is a
        // visible house rather than a hole in the village.
        return [];
    }
};

/** How far past its box a piece placed whole from one chunk may write: the chunks around it. */
const WHOLE_PIECE_REACH = 16;

/** How a {@link TemplatePiece} is built. */
export interface TemplatePieceOptions {
    readonly store: StructureTemplateStore;
    /** The template identifier, for example `minecraft:igloo/top`. */
    readonly template: string;
    /** Where the transformed template's origin corner lands in the world. */
    readonly position: TemplatePosition;
    /**
     * Where Java's own template position is, when the piece is turned about a pivot that moves
     * it off {@link position}. Java seeds the choice of a palette variant from it.
     */
    readonly javaPosition?: TemplatePosition;
    readonly placement: Placement;
    readonly processors?: ProcessorsReference;
    /**
     * Whether the piece places itself whole, and its post-placement step with it, from the one
     * chunk that holds its box's center, as Java's `RuinedPortalPiece` widens that chunk's box
     * to its own and leaves every other chunk alone.
     */
    readonly wholeFromCenterChunk?: boolean;
    /** Whether the template's air overwrites what the world already has. Java's default is yes. */
    readonly overwrite?: boolean;
    /**
     * Whether a block placed in or beside source water takes the water in, Java's
     * `LiquidSettings.APPLY_WATERLOGGING`. Java's default is yes; a trial chamber says no.
     */
    readonly waterlogging?: boolean;
    /** Whether a jigsaw block stays rather than being replaced by its `final_state`. */
    readonly keepJigsaws?: boolean;
    /** Java's `getGroundLevelDelta`, which only a jigsaw pool piece carries. */
    readonly groundLevelDelta?: number;
    /** Whether the terrain adaptation leaves this piece alone, as it does a terrain-matching one. */
    readonly ignoresTerrainAdaptation?: boolean;
    /**
     * Java's `StructurePlaceSettings.setKnownShape`: the template's saved shapes stand, rather than
     * each placed block settling against its neighbors. A jigsaw element sets it.
     *
     * @javaSee StructurePlaceSettings.setKnownShape
     */
    readonly knownShape?: boolean;
    /** Whether the element is `terrain_matching`, which hugs the ground through a gravity processor. */
    readonly terrainMatching?: boolean;
    /** Jigsaw junctions Java stores on this pool element piece. */
    readonly junctions?: StructurePiece['junctions'];
    /**
     * The piece's box, when it is not the template's own. A jigsaw piece keeps the box the
     * assembler gave it, which the expansion hack can make taller than the template, and Java
     * reads that box for the terrain adaptation and for whether a block is inside the structure.
     */
    readonly boundingBox?: BoundingBox;
    /** A registered marker action in place of a callback closure that cannot cross worker threads. */
    readonly markerAction?: TemplatePieceAction;
    /** A registered after-placement action in place of a callback closure that cannot be cloned. */
    readonly postPlacementAction?: TemplatePieceAction;
    /**
     * Handles one data marker, which is how a legacy structure fills in a chest, a spawner or a
     * decoration from code. Java's `TemplateStructurePiece.handleDataMarker`.
     *
     * @javaSee TemplateStructurePiece.handleDataMarker
     */
    readonly onDataMarker?: (marker: DataMarker, writer: StructureWriter, random: RandomSource) => void;
    /**
     * Runs once the template's blocks and its markers are placed, which is where a structure
     * does the touching up Java does after `placeInWorld` returns.
     */
    readonly onPlaced?: (writer: StructureWriter, random: RandomSource) => void;
}

/** The box a template takes where it is placed, empty for one that is not there. */
const templateBoxOf = ({ store, template, placement, position: [x, y, z] }: TemplatePieceOptions): BoundingBox => {
    const [width, height, depth] = store.size(template, placement) ?? [0, 0, 0];
    return boxFromSize(x, y, z, width, height, depth);
};

/** One structure template stamped at a position. */
export class TemplatePiece implements StructurePiece {
    /** @inheritDoc */
    public readonly boundingBox: BoundingBox;

    /** @inheritDoc */
    public readonly groundLevelDelta: number;

    /** @inheritDoc */
    public readonly ignoresTerrainAdaptation: boolean;
    /** @inheritDoc */
    public readonly junctions: StructurePiece['junctions'];

    public constructor(private readonly options: TemplatePieceOptions) {
        this.groundLevelDelta = options.groundLevelDelta ?? 0;
        this.ignoresTerrainAdaptation = options.ignoresTerrainAdaptation ?? false;
        this.junctions = options.junctions;
        this.boundingBox = options.boundingBox ?? templateBoxOf(options);
    }

    /** Whether the template this piece names was found at all. */
    public get isPresent(): boolean {
        return this.options.store.template(this.options.template) !== undefined;
    }

    /**
     * Places the template, as Java's `StructureTemplate.placeInWorld` does.
     *
     * @returns Whether the template is there to place, which is what Java's pool element answers
     *   and what stops a jigsaw list at a missing member.
     *
     * @javaSee StructureTemplate.placeInWorld
     */
    public place(chunkWriter: StructureWriter, random: RandomSource): boolean {
        let writer = chunkWriter;
        if (this.options.wholeFromCenterChunk === true) {
            const [centerX, centerY, centerZ] = boxCenter(this.boundingBox);
            const chunk = chunkWriter.chunkBox;
            if (chunk !== undefined && !boxContains(chunk, centerX, centerY, centerZ)) return true;
            // The post-placement step writes past the template, as far as Java's region reaches.
            writer = chunkWriter.widened?.(inflated(this.boundingBox, WHOLE_PIECE_REACH)) ?? chunkWriter;
        }
        const variant = this.paletteVariant();
        // Java's `placeInWorld` answers false for a template with nothing saved in it, before any
        // marker is lifted out: no blocks and no entities, or no extent.
        const drawn = this.options.store.template(this.options.template, variant);
        if (
            drawn === undefined ||
            (drawn.blocks.length === 0 && drawn.entities.length === 0) ||
            drawn.size.some((extent) => extent < 1)
        ) {
            return false;
        }
        const prepared = this.options.store.prepared(this.options.template, this.options.placement, variant);
        if (prepared === undefined) return false;

        const [originX, originY, originZ] = this.options.position;
        const named = this.options.store.processors(this.options.processors);
        const withJigsaws =
            prepared.hasJigsaw && this.options.keepJigsaws !== true ? [JIGSAW_REPLACEMENT, ...named] : named;
        // After the element's own processors, as Java appends the projection's last.
        const chain = this.options.terrainMatching === true ? [...withJigsaws, TERRAIN_MATCHING] : withJigsaws;
        const template = this.withinChunk(prepared.template, chain, writer);

        const processed =
            chain.length === 0
                ? template
                : applyProcessors(template, chain, {
                      origin: this.options.position,
                      // A structure piece sets no random on its placement settings, so each
                      // processor seeds its own from positions, and `capped` from the world seed.
                      ...(writer.seed === undefined ? {} : { seed: writer.seed }),
                      templatePosition: this.javaPosition(),
                      // The template is already turned; a state a processor names has to be.
                      placement: this.options.placement,
                      blockAt: ([x, y, z]) => bedrockViewOf(writer.blockAt(x, y, z)),
                      heightAt: (heightmap, x, z) => writer.heightAt(asHeightmap(heightmap), x, z),
                      hasTag: (identifier, tag) => writer.hasTag(identifier, tag),
                      isFullBlock: (state) => state.name !== AIR
                  });

        const overwrite = this.options.overwrite ?? true;

        const waterlogging = this.options.waterlogging !== false;
        /** The template's own water sources, which a waiting block does not take its water from. */
        const ownSources = new Set<string>();
        /** Blocks that can hold water and were placed out of a source, waiting for one beside them. */
        const waiting: Array<readonly [number, number, number]> = [];

        const placed: Array<readonly [number, number, number]> = [];
        for (const block of processed.blocks) {
            if (block.state === NO_BLOCK) continue;

            const state = processed.palette[block.state];
            if (state === undefined || state.name === STRUCTURE_VOID) continue;
            if (!overwrite && state.name === AIR) continue;

            const x = originX + block.pos[0];
            const y = originY + block.pos[1];
            const z = originZ + block.pos[2];
            const saved = block.extraState !== NO_BLOCK && processed.palette[block.extraState]?.name === WATER;
            const java = waterlogging ? javaViewOf(state) : undefined;
            const holdsWater = java !== undefined && 'waterlogged' in java.properties;
            const inSource = holdsWater && isWaterSource(writer.blockAt(x, y, z));
            if (!writer.setBedrockBlock(x, y, z, state, saved || inSource)) continue;
            placed.push([x, y, z]);
            // Java locks the sources the template itself places, a block it saved waterlogged
            // among them; a block that only took water in from the world can still pass it on.
            if (saved || (java !== undefined && isWaterSource(java))) ownSources.add(`${x},${y},${z}`);
            else if (holdsWater && !saved && !inSource) waiting.push([x, y, z]);

            const request =
                block.nbt === undefined
                    ? undefined
                    : blockEntityOf(
                          block.nbt,
                          state.name,
                          this.options.store.javaBlockOf(this.options.template, block.nbt, variant)
                      );
            if (request === undefined) continue;
            writer.setBlockEntity(x, y, z, request);
            // Java's `placeInWorld` seeds a container's loot from the piece's random as it places
            // it. The seed is not what this server rolls the loot from, but the draw is taken all
            // the same: a village's hay pile and its trees draw from the same stream after it.
            if (RANDOMIZABLE_CONTAINERS.has(request.id)) random.nextLong();
        }

        if (waiting.length > 0) waterlogFromNeighbors(writer, waiting, ownSources);

        // Java settles every block it placed against its neighbors, unless the placement says
        // their shapes are already known, as a jigsaw element's does.
        if (this.options.knownShape !== true) {
            // A block of this piece beyond the chunk being written is not in the world yet, but it
            // will be once the next chunk places it, and Java settles both sides of the border
            // then. Reading the piece's own block there gives the shape the two settle to.
            const own = new Map<string, BedrockBlockState>();
            for (const block of processed.blocks) {
                const state = block.state === NO_BLOCK ? undefined : processed.palette[block.state];
                if (state === undefined || state.name === STRUCTURE_VOID || (!overwrite && state.name === AIR))
                    continue;
                own.set(`${originX + block.pos[0]},${originY + block.pos[1]},${originZ + block.pos[2]}`, state);
            }
            const inChunk = new Set(placed.map((at) => at.join(',')));
            // Java sorts the palette it drew, so a block is ranked as the variant this piece placed.
            const original = this.options.store.template(this.options.template, variant);
            const rank = original === undefined ? undefined : javaListRanks(original, this.options.placement, writer);
            const rankOf = (at: readonly [number, number, number]): number =>
                rank?.get(`${at[0] - originX},${at[1] - originY},${at[2] - originZ}`) ?? Number.MAX_SAFE_INTEGER;
            const reader = shapeReaderOf(writer, (x, y, z) => {
                const key = `${x},${y},${z}`;
                const state = inChunk.has(key) ? undefined : own.get(key);
                return state === undefined ? undefined : javaViewOf(state);
            });
            const write = (x: number, y: number, z: number, state: BlockState): void => {
                // Bedrock's state has no water in it, so a settled block that held water says so.
                const bedrock = bedrockViewOf(state);
                if (bedrock !== undefined) {
                    writer.setBedrockBlock(x, y, z, bedrock, state.properties.waterlogged === 'true');
                }
            };
            // Java first turns the blocks around the template toward it, then settles its own.
            updateShapesAtEdge(writer, placed, reader, write);
            settleShapes(
                writer,
                // A stable sort, so a block the template does not list keeps its place at the end.
                [...placed].sort((a, b) => rankOf(a) - rankOf(b)),
                reader,
                write
            );
        }

        this.placeEntities(writer);

        const handler = this.options.onDataMarker;
        const markerAction = this.options.markerAction;
        if (handler !== undefined || markerAction !== undefined) {
            for (const marker of prepared.markers) {
                const worldMarker = {
                    value: marker.value,
                    x: originX + marker.x,
                    y: originY + marker.y,
                    z: originZ + marker.z
                };
                handler?.(worldMarker, writer, random);
                if (markerAction !== undefined) {
                    const action = markerHandlers.get(markerAction.type);
                    if (action === undefined) {
                        throw new PrismarineGenerationErrors.UnknownTemplateMarker({
                            type: markerAction.type
                        });
                    }
                    action(worldMarker, writer, random, markerAction.data);
                }
            }
        }

        this.options.onPlaced?.(writer, random);
        const postPlacementAction = this.options.postPlacementAction;
        if (postPlacementAction !== undefined) {
            const action = postPlacementHandlers.get(postPlacementAction.type);
            if (action === undefined) {
                throw new PrismarineGenerationErrors.UnknownPostPlacementStep({
                    type: postPlacementAction.type
                });
            }
            action(this, writer, random, postPlacementAction.data);
        }
        return true;
    }

    /**
     * A template without the blocks of columns outside the chunk being written, which no write of
     * this piece reaches.
     *
     * Java runs the whole template through its processors again in every chunk the piece covers and
     * drops the blocks outside each. A processor answers for a block from that block and its own
     * position, and moves none sideways, so dropping them first changes nothing, except where
     * something reads them: a finalizing processor counts over the whole piece, and a piece whose
     * shapes settle looks at its own blocks across the chunk's border.
     *
     * @javaSee StructureTemplate.processBlockInfos
     */
    private withinChunk(
        template: BedrockStructureTemplate,
        chain: readonly StructureProcessor[],
        { chunkBox }: StructureWriter
    ): BedrockStructureTemplate {
        const { knownShape, wholeFromCenterChunk, position } = this.options;
        if (chunkBox === undefined || knownShape !== true || wholeFromCenterChunk === true) return template;
        if (chain.some((processor) => processor.finalize !== undefined)) return template;

        const minX = chunkBox.minX - position[0];
        const maxX = chunkBox.maxX - position[0];
        const minZ = chunkBox.minZ - position[2];
        const maxZ = chunkBox.maxZ - position[2];
        return {
            ...template,
            blocks: template.blocks.filter(({ pos: [x, , z] }) => x >= minX && x <= maxX && z >= minZ && z <= maxZ)
        };
    }

    /**
     * Java's `StructurePlaceSettings.getRandomPalette`: one of a file's palettes, drawn from a
     * stream seeded at the template's position, as the placement settings set no random.
     *
     * @javaSee StructurePlaceSettings.getRandomPalette
     */
    private paletteVariant(): number {
        const count = this.options.store.paletteCount?.(this.options.template) ?? 1;
        if (count <= 1) return 0;
        const [x, y, z] = this.javaPosition();
        return positionalRandom(x, y, z).nextInt(count);
    }

    /**
     * Java's position for the template: where its block zero lands once turned about block zero,
     * or the position the piece was given when it turns about another pivot.
     */
    private javaPosition(): TemplatePosition {
        if (this.options.javaPosition !== undefined) return this.options.javaPosition;
        const size = this.options.store.size(this.options.template, {}) ?? [0, 0, 0];
        const zero = transformPosition(size, [0, 0, 0], this.options.placement);
        const [x, y, z] = this.options.position;
        return [x + zero[0], y + zero[1], z + zero[2]];
    }

    /**
     * Returns the cloneable template layout fields without the world-local store or callbacks.
     *
     * The box goes with them, so a thread that only asks where the piece stands, as the server
     * thread and a chunk the piece does not reach do, never reads the template for its size.
     *
     * @internal
     */
    public transferableOptions(): Omit<TemplatePieceOptions, 'store' | 'onDataMarker' | 'onPlaced'> {
        const { store: _store, onDataMarker, onPlaced, ...options } = this.options;
        if (onDataMarker !== undefined || onPlaced !== undefined) {
            throw new PrismarineGenerationErrors.UntransferableTemplateCallback({
                template: this.options.template
            });
        }
        return { ...options, boundingBox: this.boundingBox };
    }

    /**
     * Records the entities the template saved, which is Java's `addEntitiesToWorld`.
     *
     * A template's entity list is how a village gets its villagers and its cats, an igloo its
     * two villagers and a bastion its piglins. The whole saved entity is not kept: the chunk
     * carries a type and a place to stand, and the world builds the entity from its own
     * defaults when the chunk is first loaded.
     */
    private placeEntities(writer: StructureWriter): void {
        const prepared = this.options.store.prepared(this.options.template, this.options.placement);
        if (prepared === undefined) return;

        const [originX, originY, originZ] = this.options.position;
        for (const entity of prepared.template.entities) {
            const nbt = entity.nbt;
            if (nbt === undefined) continue;

            const type = stringField(nbt, 'id');
            if (type === undefined) continue;

            writer.spawnEntity(
                type,
                originX + entity.pos[0],
                originY + entity.pos[1],
                originZ + entity.pos[2],
                turnedYaw(savedYaw(nbt), this.options.placement)
            );
        }
    }
}

registerStructurePieceTransferCodec<TemplatePiece>({
    type: 'template',
    prototype: TemplatePiece.prototype,
    encode: (piece) => piece.transferableOptions(),
    decode: (data, context: StructurePieceTransferContext) => {
        if (!isRecord(data) || typeof data.template !== 'string' || !Array.isArray(data.position)) {
            throw new PrismarineGenerationErrors.InvalidTemplatePiece();
        }

        // The plan was produced by transferableOptions and structured-cloned by the worker
        // boundary. Reattaching the local store is the only worker-specific field a template piece
        // needs; writer, random, and callbacks remain scoped to placement.
        return new TemplatePiece({ ...data, store: context.templates } as TemplatePieceOptions);
    }
});

/** The yaw a saved entity faces, out of the two-float `Rotation` list Java writes. */
const savedYaw = (nbt: NBTTagCompound): number => {
    const rotation = nbt.children.get('Rotation');
    if (!(rotation instanceof Set)) return 0;

    const [yaw] = [...rotation];
    return yaw instanceof Types.FloatVal || yaw instanceof Types.DoubleVal ? yaw.getValue() : 0;
};

/**
 * The yaw an entity ends up facing under a placement, Java's `Entity.mirror` then
 * `Entity.rotate`: the mirror reflects the angle and the rotation adds its quarter turns.
 *
 * @javaSource Entity.mirror
 */
const turnedYaw = (yaw: number, placement: Placement): number => {
    const mirrored = placement.mirror === 'left_right' ? -yaw : placement.mirror === 'front_back' ? 180 - yaw : yaw;
    const quarters =
        placement.rotation === 'clockwise_90'
            ? 90
            : placement.rotation === 'clockwise_180'
              ? 180
              : placement.rotation === 'counterclockwise_90'
                ? 270
                : 0;
    return mirrored + quarters;
};

/** The Bedrock view of a Java state, for the processors' location and protection tests. */
const bedrockViewOf = (state: { name: string; properties: Readonly<Record<string, string>> }) => {
    const mapped = javaBlockStateToBedrock(state.name, state.properties);
    return mapped.kind === 'unknown' ? undefined : mapped.bedrock;
};

/** Water, as the second layer of a template block that Java saved waterlogged. */
const WATER = 'minecraft:water';

/**
 * Whether a Java state holds still water: a water source, or a block holding one, such as a
 * waterlogged stair, kelp or a bubble column.
 */
const isWaterSource = (state: BlockState): boolean =>
    javaBlockFluidKindOf(state) === 'water' && !(state.name === WATER && (state.properties.level ?? '0') !== '0');

/** The sides Java's template placement looks for water on, in its order. */
const WATER_SIDES: ReadonlyArray<readonly [number, number, number]> = [
    [0, 1, 0],
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0]
];

/**
 * The second half of Java's waterlogging in `StructureTemplate.placeInWorld`: a block that can
 * hold water and was placed out of a source takes the water in from a source above it or beside
 * it, one that is not the template's own, and each block that takes it in can pass it on, until a
 * pass changes nothing.
 *
 * @javaSee StructureTemplate.placeInWorld
 */
const waterlogFromNeighbors = (
    writer: StructureWriter,
    waiting: Array<readonly [number, number, number]>,
    ownSources: ReadonlySet<string>
): void => {
    let changed = true;
    while (changed && waiting.length > 0) {
        changed = false;
        // Forward, as Java's iterator walks it, so a block that takes water in early in a pass can
        // pass it to one later in the same pass.
        for (let index = 0; index < waiting.length;) {
            const [x, y, z] = waiting[index]!;
            let source = isWaterSource(writer.blockAt(x, y, z));
            for (const [dx, dy, dz] of WATER_SIDES) {
                if (source) break;
                const key = `${x + dx},${y + dy},${z + dz}`;
                source = isWaterSource(writer.blockAt(x + dx, y + dy, z + dz)) && !ownSources.has(key);
            }
            if (!source) {
                index++;
                continue;
            }

            const state = writer.blockAt(x, y, z);
            const bedrock = 'waterlogged' in state.properties ? bedrockViewOf(state) : undefined;
            if (bedrock !== undefined && state.properties.waterlogged !== 'true') {
                writer.setBedrockBlock(x, y, z, bedrock, true);
            }
            changed = true;
            waiting.splice(index, 1);
        }
    }
};

/**
 * Where each of a template's blocks comes in the list Java places and settles it from, by its
 * position in the turned template.
 *
 * Java's `StructureTemplate.loadPalette` sorts a palette into the blocks whose collision shape
 * is a whole cube, then the other blocks, then the blocks with block entity data, each by y, then
 * x, then z in the template's own frame. The order is what a block settled early reads of a
 * neighbor settled later: a fence beside a stair sees the stair's corner only once the stair has
 * taken it.
 *
 * @javaSource StructureTemplate.buildInfoList
 * @javaSource StructureTemplate.addToLists
 */
const javaListRanks = (
    template: BedrockStructureTemplate,
    placement: Placement,
    writer: StructureWriter
): Map<string, number> => {
    const FACES = ['north', 'east', 'south', 'west', 'up', 'down'] as const;
    const categoryOf = (block: BedrockStructureTemplate['blocks'][number]): number => {
        if (block.nbt !== undefined) return 2;
        const bedrock = template.palette[block.state];
        const java = bedrock === undefined ? undefined : javaViewOf(bedrock);
        const full =
            java !== undefined &&
            java.name !== AIR &&
            FACES.every((face) => writer.isFaceSturdy?.(java, face) ?? false);
        return full ? 0 : 1;
    };

    const listed = template.blocks
        .filter((block) => block.state !== NO_BLOCK)
        .map((block) => ({ pos: block.pos, category: categoryOf(block) }))
        .sort((a, b) => a.category - b.category || a.pos[1] - b.pos[1] || a.pos[0] - b.pos[0] || a.pos[2] - b.pos[2]);
    const ranks = new Map<string, number>();
    listed.forEach(({ pos }, index) => ranks.set(transformPosition(template.size, pos, placement).join(','), index));
    return ranks;
};

/** The Java state a template's Bedrock block stands for, for rules that read Java states. */
const javaViewOf = (state: BedrockBlockState): BlockState | undefined => {
    const mapped = bedrockBlockStateToJava(state.name, state.states);
    return mapped.kind === 'mapped' ? { name: mapped.java.name, properties: { ...mapped.java.properties } } : undefined;
};

/**
 * Java's `Heightmap.Types` names, which the processor context passes as plain strings.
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

/** The `metadata` of a structure block in DATA mode, or undefined for any other mode. */
const dataMarkerOf = (nbt: NBTTagCompound): string | undefined => {
    const mode = stringField(nbt, 'mode');
    if (mode !== undefined && mode !== 'DATA') return undefined;

    const metadata = stringField(nbt, 'metadata');
    return metadata === undefined || metadata === '' ? undefined : metadata;
};

/**
 * The block entity a template block carries.
 *
 * Both halves of template placement read it: a structure piece, and the `template` and `fossil`
 * features through `placeJavaTemplate`.
 *
 * The type, the loot table and a spawner's entity are read out here because the pieces that
 * build a legacy structure from code set the same three fields. The saved compound rides along
 * whole, and `javaGeneratedContent` translates the rest of it when the chunk stores the block
 * entity.
 *
 * The type is the compound's own where the template saved one, and otherwise the block's. A rule
 * processor's `append_loot` writes a compound holding a loot table and nothing else, because Java
 * adds that table to a block entity the block itself already has. Trail ruins are where that
 * reaches a chunk. Without the fallback their suspicious gravel carries no loot table, so
 * brushing it yields nothing.
 *
 * @param bedrockBlock - The Bedrock identifier of the block the compound sits in.
 * @param javaBlock - The Java block it sat in, where the template saved the compound at all.
 */
export const blockEntityOf = (
    nbt: NBTTagCompound,
    bedrockBlock: string,
    javaBlock: string | undefined
): BlockEntityRequest | undefined => {
    const id = stringField(nbt, 'id') ?? javaBlockEntityTypeForBedrockBlock(bedrockBlock);
    if (id === undefined) return undefined;

    const lootTable = lootTableOf(nbt);
    const spawnEntity = spawnerEntityOf(nbt);
    return {
        id,
        saved: nbt,
        ...(javaBlock === undefined ? {} : { javaBlock }),
        ...(lootTable === undefined ? {} : { lootTable }),
        ...(spawnEntity === undefined ? {} : { spawnEntity })
    };
};

/**
 * The table a saved container rolls when it is first opened.
 *
 * A chest, a barrel, a decorated pot and a suspicious sand all carry it at the top level under
 * one of the two spellings Java has used.
 *
 * A vault's is not read here, though it keeps one a level down inside `config`. Bedrock's vault
 * reads `config.loot_table` and the content translation writes it there; a vault is not a
 * container, so `fillContainerLoot` never rolls it, and a top-level `LootTable` beside the real
 * one would be a tag nothing reads.
 */
const lootTableOf = (nbt: NBTTagCompound): string | undefined =>
    stringField(nbt, 'LootTable') ?? stringField(nbt, 'loot_table');

/** The entity a saved spawner produces, which both NBT spellings bury a level or two down. */
const spawnerEntityOf = (nbt: NBTTagCompound): string | undefined => {
    const spawnData = compoundField(nbt, 'SpawnData') ?? compoundField(nbt, 'spawn_data');
    const entity = spawnData === undefined ? undefined : compoundField(spawnData, 'entity');
    return entity === undefined ? undefined : stringField(entity, 'id');
};

const stringField = (nbt: NBTTagCompound, key: string): string | undefined => {
    const value = nbt.children.get(key);
    return value instanceof Types.StringVal ? value.getValue() : undefined;
};

const compoundField = (nbt: NBTTagCompound, key: string): NBTTagCompound | undefined => {
    const value = nbt.children.get(key);
    return value instanceof NBTTagCompound ? value : undefined;
};
