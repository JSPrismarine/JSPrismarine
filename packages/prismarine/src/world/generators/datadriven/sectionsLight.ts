/**
 * A chunk's first light, computed from the blocks the generator just merged.
 *
 * The generator lights the chunk alone, with no neighbors, and the server thread adopts the light
 * with `LightEngine.adoptChunk`, which floods only what crosses the chunk's border. Scanning the
 * chunk on the server thread reads every block and floods every source in it.
 */
import type { ChunkLight } from '@jsprismarine/lighting';
import { firstLightOfColumns } from '@jsprismarine/lighting/firstLight';

import type { BedrockSection } from './bedrockSections';
import type { CenterBlockSlots } from './GenerationRegion';
import type { PaletteLight } from './mergedChunk';

/** The dimension's bounds, as the world's light model reads them. */
export interface LightBounds {
    /** The lowest block y. */
    readonly minY: number;
    /** How many blocks tall the dimension is. */
    readonly height: number;
}

/**
 * Lights a chunk the generator built, as the server thread's light model would light it with no
 * neighbors loaded: the same block light properties, read from storage layer 0 only.
 * @param merged - The chunk's blocks as palette slots.
 * @param sections - The Bedrock sections built from them.
 * @param runtimeIds - The runtime id of each slot, which the sections' palettes hold.
 * @param light - What each slot does to light.
 * @param bounds - The dimension's floor and height.
 */
export const lightMergedSlots = (
    { slots, columnTops }: CenterBlockSlots,
    sections: readonly BedrockSection[],
    runtimeIds: Int32Array,
    light: PaletteLight,
    { minY, height }: LightBounds
): ChunkLight => {
    const emitters = new Set(runtimeIds.filter((_, slot) => light.emission[slot]! > 0));
    const emittingSections = new Uint8Array(height >> 4);
    for (const { section, palette } of sections) {
        if (palette.some((runtimeId) => emitters.has(runtimeId))) emittingSections[section - (minY >> 4)] = 1;
    }
    return firstLightOfColumns({ ...light, minY, height, kinds: slots, columnTops, emittingSections });
};
