import type { BlockOracle } from '@jsprismarine/features';

import type { FeatureView, FeatureViewOptions } from './FeatureView';
import { FeatureViews } from './FeatureView';
import type { RegionBlock, RegionBlockPosition, RegionChunkPatch } from './GenerationRegion';
import { GenerationRegion } from './GenerationRegion';
import { createJavaBlockOracle } from './javaBlockOracle';

/** What every view these helpers open has in common: an Overworld's height and sea level, and no tags. */
export const VIEW_OPTIONS = {
    minY: -64,
    height: 384,
    seaLevel: 63,
    seed: 1234n,
    blocks: createJavaBlockOracle(new Map())
} as const satisfies FeatureViewOptions;

/** An empty terrain tile. */
export const terrainTile = (
    chunkX: number,
    chunkZ: number,
    blocks: BlockOracle = VIEW_OPTIONS.blocks
): GenerationRegion =>
    new GenerationRegion({ chunkX, chunkZ, minY: VIEW_OPTIONS.minY, height: VIEW_OPTIONS.height, blocks });

/** The nine terrain tiles around a chunk in rows of z, each filled before anything reads it. */
export const tilesAround = (
    chunkX: number,
    chunkZ: number,
    fill: (tile: GenerationRegion, minX: number, minZ: number) => void = () => {}
): GenerationRegion[] => {
    const tiles: GenerationRegion[] = [];
    for (let x = chunkX - 1; x <= chunkX + 1; x++) {
        for (let z = chunkZ - 1; z <= chunkZ + 1; z++) {
            const tile = terrainTile(x, z);
            fill(tile, x * 16, z * 16);
            tiles.push(tile);
        }
    }
    return tiles;
};

/** Nine tiles of stone from `bottom` to `top`. */
export const stoneAround = (chunkX: number, chunkZ: number, bottom: number, top: number): GenerationRegion[] =>
    tilesAround(chunkX, chunkZ, (tile, minX, minZ) => {
        for (let x = minX; x < minX + 16; x++) {
            for (let z = minZ; z < minZ + 16; z++) {
                for (let y = bottom; y <= top; y++) tile.writeName(x, y, z, 'minecraft:stone');
            }
        }
    });

/** Opens the view around a chunk, over empty terrain unless the test brings tiles. */
export const openView = (
    chunkX: number,
    chunkZ: number,
    tiles: readonly GenerationRegion[] = tilesAround(chunkX, chunkZ),
    options: Partial<FeatureViewOptions> = {}
): FeatureView =>
    new FeatureViews({ ...VIEW_OPTIONS, ...options }).open(
        chunkX,
        chunkZ,
        tiles.map((tile) => tile.workerInput()),
        () => 'minecraft:plains'
    );

/** The patch a finished pass made for one chunk. Fails the test when the pass did nothing there. */
export const patchFor = (patches: readonly RegionChunkPatch[], chunkX: number, chunkZ: number): RegionChunkPatch => {
    const patch = patches.find((entry) => entry.chunkX === chunkX && entry.chunkZ === chunkZ);
    if (patch === undefined) throw new Error(`The pass left no patch for chunk ${chunkX}, ${chunkZ}`);
    return patch;
};

/** What the pass around one chunk that does `decorate` leaves for a chunk, over empty terrain. */
export const patchOf = (
    around: readonly [chunkX: number, chunkZ: number],
    chunk: readonly [chunkX: number, chunkZ: number],
    decorate: (view: FeatureView) => void
): RegionChunkPatch => {
    const view = openView(...around);
    decorate(view);
    return patchFor(view.takePatches(), ...chunk);
};

/** A patch's writes in order, each with its block. */
export const writesOf = ({
    blocks
}: RegionChunkPatch): Array<RegionBlockPosition & { readonly block: RegionBlock }> => {
    const writes: Array<RegionBlockPosition & { readonly block: RegionBlock }> = [];
    blocks.forEach((x, y, z, block) => writes.push({ x, y, z, block }));
    return writes;
};
