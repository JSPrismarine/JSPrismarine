/**
 * A chunk's `full` merge and block pass, run together in a generation worker.
 *
 * The merge lays a chunk's own feature writes and its eight neighbors' patches over its terrain
 * tile, and the block pass turns the result into Bedrock sections. On the server thread the
 * merge cost a copy of the tile and a walk of every patch for each chunk, and the merged slots,
 * about 196 KB, then crossed to a worker for the block pass anyway. A worker that already holds
 * the tile does both and sends back the sections.
 *
 * The one thing a worker lacks is this server's Java-to-Bedrock tables. A merge can only produce
 * the blocks its tile and its patches hold, so the server thread translates those entries
 * before the task leaves, and the worker looks each merged palette entry up by its key.
 */
import type { BlockLightProperties, ChunkLight } from '@jsprismarine/lighting';
import { isChunkLight } from '@jsprismarine/lighting/firstLight';

import { isRecord } from '../../../utils/isRecord';
import type { PackedBiomePalette } from '../../chunk/biomePalette';
import { isPackedBiomePalette } from '../../chunk/biomePalette';
import type { GeneratorLight } from '../../Generator';
import type { BedrockSection } from './bedrockSections';
import { isBedrockSections } from './bedrockSections';
import type { MergeInputs } from './GenerationChunk';
import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../../../block/state/BlockStateSchema';
import type { GenerationRegion, RegionBlock, RegionBlockEntity, RegionEntitySpawn } from './GenerationRegion';
import { paletteKeyOf } from './GenerationRegion';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/** The Bedrock form of every palette entry a merge can produce, keyed by {@link paletteKeyOf}. */
export interface PaletteTranslation {
    /** The entries' palette keys. */
    readonly keys: readonly string[];
    /** The Bedrock runtime id of each key, already air where this server maps nothing. */
    readonly runtimeIds: Int32Array<ArrayBuffer>;
    /** 1 where the entry is a waterlogged Java state, which Bedrock keeps in storage layer 1. */
    readonly water: Uint8Array<ArrayBuffer>;
    /** Air's runtime id. */
    readonly air: number;
    /** What each entry does to light, for the chunk's first light. Absent when the world gave none. */
    readonly light?: PaletteLight;
}

/**
 * What each entry of a palette does to light, in the dimension the chunk is for, as the world's own
 * light model reads it.
 */
export interface PaletteLight {
    /** Whether the dimension has a sky. */
    readonly hasSkyLight: boolean;
    /** The light each entry gives off, by entry. */
    readonly emission: Uint8Array<ArrayBuffer>;
    /** How much light each entry takes away, by entry. */
    readonly dampening: Uint8Array<ArrayBuffer>;
}

/** Worker-clonable block-light properties, keyed by Bedrock runtime id. */
export interface WorkerLightTable {
    /**
     * Which build of this dimension's table this is. A worker rebuilds its lookup only when the
     * revision changes, because a thread clone gives every task a new object. A table without a
     * revision rebuilds on every task, which is what a producer written before the field did.
     */
    readonly revision?: number;
    /** Whether the dimension has a sky light layer. */
    readonly hasSkyLight: boolean;
    /** The runtime ids included in the table. */
    readonly runtimeIds: Int32Array<ArrayBuffer>;
    /** Light emitted by each runtime id, in the same order as {@link runtimeIds}. */
    readonly emission: Uint8Array<ArrayBuffer>;
    /** Light dampening by each runtime id, in the same order as {@link runtimeIds}. */
    readonly dampening: Uint8Array<ArrayBuffer>;
    /** What air does to light. */
    readonly air: BlockLightProperties;
}

/** What a merged chunk task hands back: everything the server thread builds the chunk from. */
export interface MergedChunkParts {
    /** The non-empty Bedrock sections. */
    readonly sections: readonly BedrockSection[];
    /** Every section's Bedrock biomes, bottom section first: one id, or a mixed section's packed ids. */
    readonly biomes: readonly (number | PackedBiomePalette)[];
    /** The block entities the merge left in the chunk. */
    readonly blockEntities: readonly RegionBlockEntity[];
    /** The entities features asked for inside the chunk, in the order they asked. */
    readonly entitySpawns: readonly RegionEntitySpawn[];
    /** The fluid ticks and post-processing marks asked for inside the chunk, as `packChunkMarks` packs them. */
    readonly marks: Int32Array;
    /** The chunk's light computed alone, when the translation carried what blocks do to light. */
    readonly light?: ChunkLight;
}

/**
 * Builds the table for a set of palette entries, each translated once.
 * @param blocks - The entries a merge can produce, repeats allowed.
 * @param translate - The server thread's mapping of one entry.
 */
export const translatePalette = (
    blocks: Iterable<RegionBlock>,
    translate: (block: RegionBlock) => { readonly runtimeId: number; readonly water: boolean },
    air: number,
    light?: GeneratorLight
): PaletteTranslation => {
    const keys: string[] = [];
    const runtimeIds: number[] = [];
    const water: number[] = [];
    const seen = new Set<string>();
    for (const block of blocks) {
        const key = paletteKeyOf(block);
        if (seen.has(key)) continue;
        seen.add(key);
        const translated = translate(block);
        keys.push(key);
        runtimeIds.push(translated.runtimeId);
        water.push(translated.water ? 1 : 0);
    }
    return {
        keys,
        runtimeIds: Int32Array.from(runtimeIds),
        water: Uint8Array.from(water),
        air,
        ...(light === undefined ? {} : { light: paletteLightOf(runtimeIds, light) })
    };
};

/**
 * What each runtime id of a translation does to light, read once each from the world's light model.
 * @param runtimeIds - The translation's runtime ids, by entry.
 * @param light - The world's light model for the chunk's dimension.
 */
export const paletteLightOf = (runtimeIds: readonly number[], light: GeneratorLight): PaletteLight => {
    const emission = new Uint8Array(runtimeIds.length);
    const dampening = new Uint8Array(runtimeIds.length);
    for (const [entry, runtimeId] of runtimeIds.entries()) {
        const properties = light.lightOf(runtimeId);
        emission[entry] = properties.lightEmission;
        dampening[entry] = properties.lightDampening;
    }
    return { hasSkyLight: light.hasSkyLight, emission, dampening };
};

/**
 * Serializes a world's block-light properties for a worker.
 * @param revision - Which build of the dimension's table this is; a worker skips a rebuild when it already holds this revision.
 */
export const workerLightTableOf = (light: GeneratorLight, revision = 0): WorkerLightTable => {
    const runtimeIds: number[] = [];
    const seen = new Set<number>();
    for (const name of BlockStateSchemas.names()) {
        for (const state of BlockStateSchemas.get(name)!.getAllStates()) {
            const runtimeId = BlockRuntimeIds.get(state);
            if (!seen.has(runtimeId)) {
                seen.add(runtimeId);
                runtimeIds.push(runtimeId);
            }
        }
    }

    const emission = new Uint8Array(runtimeIds.length);
    const dampening = new Uint8Array(runtimeIds.length);
    for (const [entry, runtimeId] of runtimeIds.entries()) {
        const properties = light.lightOf(runtimeId);
        emission[entry] = properties.lightEmission;
        dampening[entry] = properties.lightDampening;
    }
    const air = BlockRuntimeIds.getByName('minecraft:air');
    const airProperties = light.lightOf(air);
    return {
        revision,
        hasSkyLight: light.hasSkyLight,
        runtimeIds: Int32Array.from(runtimeIds),
        emission,
        dampening,
        air: {
            lightEmission: airProperties.lightEmission,
            lightDampening: airProperties.lightDampening
        }
    };
};

/**
 * How many times a worker rebuilt its light lookup from a task's table.
 *
 * A table names every runtime id this server knows, so rebuilding it on every task is work a
 * test can count. The pipeline rebuilds only when the table's revision changes.
 */
export const workerLightInstalls = { count: 0 };

/** Recreates the GeneratorLight interface from a worker-cloned table. */
export const workerGeneratorLightOf = (table: WorkerLightTable): GeneratorLight => {
    workerLightInstalls.count++;
    const properties = new Map<number, BlockLightProperties>();
    for (let entry = 0; entry < table.runtimeIds.length; entry++) {
        properties.set(table.runtimeIds[entry]!, {
            lightEmission: table.emission[entry]!,
            lightDampening: table.dampening[entry]!
        });
    }
    return {
        hasSkyLight: table.hasSkyLight,
        lightOf: (runtimeId) => properties.get(runtimeId) ?? table.air
    };
};

/** Whether a worker task carried a complete light table. */
export const isWorkerLightTable = (value: unknown): value is WorkerLightTable =>
    isRecord(value) &&
    (value.revision === undefined || typeof value.revision === 'number') &&
    typeof value.hasSkyLight === 'boolean' &&
    value.runtimeIds instanceof Int32Array &&
    value.emission instanceof Uint8Array &&
    value.dampening instanceof Uint8Array &&
    value.runtimeIds.length === value.emission.length &&
    value.runtimeIds.length === value.dampening.length &&
    isRecord(value.air) &&
    typeof value.air.lightEmission === 'number' &&
    typeof value.air.lightDampening === 'number';

/** Whether a light table that crossed a thread boundary is one. */
const isPaletteLight = (value: unknown, entries: number): value is PaletteLight =>
    isRecord(value) &&
    typeof value.hasSkyLight === 'boolean' &&
    value.emission instanceof Uint8Array &&
    value.dampening instanceof Uint8Array &&
    value.emission.length === entries &&
    value.dampening.length === entries;

/** A {@link PaletteTranslation} read by the slots of one merged palette. */
export interface TranslatedSlots {
    /** The Bedrock runtime id of each slot. */
    readonly runtimeIds: Int32Array;
    /** 1 for a slot whose Java state is waterlogged. */
    readonly waterSlots: Uint8Array;
    /** What each slot does to light, when the translation says. */
    readonly light?: PaletteLight;
}

/**
 * Looks up each merged palette entry in the table, slot by slot.
 * @throws RangeError when an entry is missing, which means the table was built from other blocks
 *   than the merge read: a chunk built with it would hold air where the block belongs.
 */
export const translateSlots = (palette: readonly RegionBlock[], translation: PaletteTranslation): TranslatedSlots => {
    const { runtimeIds, water, light } = translation;
    const indexOf = new Map(translation.keys.map((key, index) => [key, index]));
    const entries = palette.map((block) => {
        const key = paletteKeyOf(block);
        const index = indexOf.get(key);
        if (index === undefined) throw new PrismarineGenerationErrors.UntranslatedMergeBlock({ key });
        return index;
    });
    return {
        runtimeIds: Int32Array.from(entries, (entry) => runtimeIds[entry]!),
        waterSlots: Uint8Array.from(entries, (entry) => water[entry]!),
        ...(light === undefined
            ? {}
            : {
                  light: {
                      hasSkyLight: light.hasSkyLight,
                      emission: Uint8Array.from(entries, (entry) => light.emission[entry]!),
                      dampening: Uint8Array.from(entries, (entry) => light.dampening[entry]!)
                  }
              })
    };
};

/** Whether a value that crossed a thread or process boundary is a translation table. */
export const isPaletteTranslation = (value: unknown): value is PaletteTranslation =>
    isRecord(value) &&
    Array.isArray(value.keys) &&
    value.keys.every((key) => typeof key === 'string') &&
    value.runtimeIds instanceof Int32Array &&
    value.water instanceof Uint8Array &&
    value.runtimeIds.length === value.keys.length &&
    value.water.length === value.keys.length &&
    typeof value.air === 'number' &&
    (value.light === undefined || isPaletteLight(value.light, value.keys.length));

/** Whether a worker's answer to a merged chunk task has the parts a chunk is built from. */
export const isMergedChunkParts = (value: unknown): value is MergedChunkParts =>
    isRecord(value) &&
    isBedrockSections(value.sections) &&
    Array.isArray(value.biomes) &&
    value.biomes.every((section) => typeof section === 'number' || isPackedBiomePalette(section)) &&
    Array.isArray(value.blockEntities) &&
    Array.isArray(value.entitySpawns) &&
    value.marks instanceof Int32Array &&
    (value.light === undefined || isChunkLight(value.light));

/**
 * Lays a chunk's own feature writes and its neighbors' patches over its terrain.
 *
 * The patches go in as if the world decorated its chunks in one order, row by row from north to
 * south and west to east along a row, which `FEATURE_PATCH_ORDER` already follows: the
 * neighbors before the chunk, then its own writes, then the neighbors after it. Every chunk of a
 * border agrees on which of two overlapping trees grew second, so that tree's leaves win on both
 * sides, as one Java run leaves them. Merging every chunk's own writes first let each side's
 * neighbor win instead, and two canopies swapped halves across the border.
 *
 * Each pass decorated against its neighbors' bare terrain, so a later write yields to a block an
 * earlier one placed unless a tree could grow through it; see
 * `ApplyPatchOptions.yieldToEarlierWrites`. A neighbor's ore vein or grass patch also chose its
 * blocks without seeing the structure pieces this chunk placed, so those pieces are kept, which
 * is the outcome Java reaches in either order.
 *
 * @param terrain - The chunk's terrain tile, which stays as it is for the chunks around it.
 * @param inputs - What the `full` body gathered.
 * @returns A region of its own: the terrain with the writes over it.
 */
export const mergeFeatureWrites = (terrain: GenerationRegion, inputs: MergeInputs): GenerationRegion => {
    const final = terrain.copy();
    const keep = inputs.own?.structureBlocks ?? [];
    const applyOwn = (): void => {
        if (inputs.own !== undefined) final.applyPatch(inputs.own, { yieldToEarlierWrites: true });
    };
    for (const [index, patch] of inputs.inbound.entries()) {
        if (index === inputs.inboundBeforeOwn) applyOwn();
        final.applyPatch(patch, { keep, yieldToEarlierWrites: true });
    }
    if (inputs.inboundBeforeOwn >= inputs.inbound.length) applyOwn();
    return final;
};
