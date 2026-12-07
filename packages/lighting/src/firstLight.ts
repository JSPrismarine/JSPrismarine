/**
 * A chunk's first light, computed where the chunk was built.
 *
 * A generation worker lights the chunk it built here, with no neighbors, and the server thread
 * adopts the result with {@link LightEngine.adoptChunk}, which floods only what crosses the
 * chunk's border. A scan on the server thread reads every block of the chunk and floods every
 * source in it.
 */
import type { BlockLightView } from './BlockLightView';
import type { ChunkLight } from './LightEngine';
import { LightEngine } from './LightEngine';

/**
 * A chunk's light computed with no neighbors: what a scan and a full flood give a chunk whose
 * neighbors are not loaded.
 * @param view - The chunk's blocks; a position outside the chunk is never read.
 * @param chunkX - The chunk x.
 * @param chunkZ - The chunk z.
 */
export const firstLightOf = (view: BlockLightView, chunkX: number, chunkZ: number): ChunkLight => {
    const engine = new LightEngine(view);
    engine.onChunkLoaded(chunkX, chunkZ);
    engine.flush();
    // The engine was just handed the chunk, so it holds it.
    return engine.exportChunk(chunkX, chunkZ)!;
};

/** Whether one entry of a section list that crossed a thread is a section's light. */
const isSectionLight = (value: unknown): boolean =>
    typeof value === 'object' &&
    value !== null &&
    'y' in value &&
    typeof value.y === 'number' &&
    'levels' in value &&
    value.levels instanceof Uint8Array;

/** Whether a value that crossed a thread boundary is a chunk's light. */
export const isChunkLight = (value: unknown): value is ChunkLight =>
    typeof value === 'object' &&
    value !== null &&
    'heightmap' in value &&
    value.heightmap instanceof Int32Array &&
    'block' in value &&
    Array.isArray(value.block) &&
    value.block.every(isSectionLight) &&
    'sky' in value &&
    Array.isArray(value.sky) &&
    value.sky.every(isSectionLight);

/** Every buffer a chunk's light owns, so a worker moves them rather than copying. */
export const chunkLightBuffers = (light: ChunkLight): ArrayBuffer[] => [
    light.heightmap.buffer,
    ...light.block.map(({ levels }) => levels.buffer),
    ...light.sky.map(({ levels }) => levels.buffer)
];
