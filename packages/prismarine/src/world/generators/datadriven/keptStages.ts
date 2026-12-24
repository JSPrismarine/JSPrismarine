/**
 * The terrain tiles and feature patches a stage pool keeps, as the server thread knows them.
 *
 * When the pool's workers run every stage of a chunk, nothing on the server thread reads a tile's
 * blocks or a patch's writes. The pool keeps both and answers with the blocks they are made of,
 * which is what the server thread translates for the merge; a later task names the rest. A tile
 * brought back whole was 200 KB a chunk, and went out again whenever the generation host had let
 * go of its copy.
 */
import type { KeptPart, KeptResult } from '@jsprismarine/chunkgen';

import { isRecord } from '../../../utils/isRecord';
import type { GenerationRegionPayload, RegionBlock } from './GenerationRegion';
import type { PackedRegionChunkPatch } from './featurePatchWire';

/** A result the stage pool keeps for one chunk. */
export interface KeptStageResult extends KeptResult {
    /** Set when the chunk's last holder goes; see `KeptResult.forgotten`. */
    forgotten: boolean;
}

/** A terrain tile, or what a feature pass wrote into one chunk, that stayed in the pool. */
export interface KeptStage {
    /** Names it to a later task. */
    readonly part: KeptPart;
    /** The blocks it is made of. */
    readonly palette: readonly RegionBlock[];
}

/** The fields of a terrain tile that the server thread reads when the pool keeps the tile. */
export const KEPT_TILE_ANSWER = ['palette', 'cached'] as const satisfies readonly (keyof GenerationRegionPayload)[];

/** What the task that builds a kept tile answers with. */
export type KeptTileAnswer = Pick<GenerationRegionPayload, (typeof KEPT_TILE_ANSWER)[number]>;

/** The fields of a feature patch that the server thread reads when the pool keeps the patch. */
export const KEPT_PATCH_ANSWER = [
    'chunkX',
    'chunkZ',
    'palette'
] as const satisfies readonly (keyof PackedRegionChunkPatch)[];

/** What a kept feature pass answers with for each of its patches. */
export type KeptPatchAnswer = Pick<PackedRegionChunkPatch, (typeof KEPT_PATCH_ANSWER)[number]>;

/** Whether a value that crossed a thread or process boundary is a kept feature pass's answer. */
export const isKeptPatchAnswers = (value: unknown): value is readonly KeptPatchAnswer[] =>
    Array.isArray(value) &&
    value.every(
        (patch) =>
            isRecord(patch) &&
            typeof patch.chunkX === 'number' &&
            typeof patch.chunkZ === 'number' &&
            Array.isArray(patch.palette)
    );
