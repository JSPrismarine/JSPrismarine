/**
 * A chunk's first light, computed from the sections the generator just built.
 *
 * The generator lights the chunk alone, with no neighbors, and the server thread adopts the light
 * with `LightEngine.adoptChunk`, which floods only what crosses the chunk's border. Scanning the
 * chunk on the server thread reads every block and floods every source in it.
 */
import type { BlockLightProperties, BlockLightView, ChunkLight, LightSectionHint } from '@jsprismarine/lighting';
import { firstLightOf } from '@jsprismarine/lighting/firstLight';

import { paletteIndexAt } from '../../chunk/paletteIndices';
import type { BedrockSection } from './bedrockSections';
import type { PaletteLight, PaletteTranslation } from './mergedChunk';

/** The dimension's bounds, as the world's light model reads them. */
export interface LightBounds {
    /** The lowest block y. */
    readonly minY: number;
    /** How many blocks tall the dimension is. */
    readonly height: number;
}

/**
 * What each runtime id in the translation does to light. Two entries with one runtime id agree,
 * since the table was read by runtime id.
 */
const lightByRuntimeId = (translation: PaletteTranslation, light: PaletteLight): Map<number, BlockLightProperties> => {
    const byRuntimeId = new Map<number, BlockLightProperties>([[translation.air, light.air]]);
    for (const [entry, runtimeId] of translation.runtimeIds.entries()) {
        byRuntimeId.set(runtimeId, { lightEmission: light.emission[entry]!, lightDampening: light.dampening[entry]! });
    }
    return byRuntimeId;
};

/**
 * Lights a chunk from the sections the generator built, as the server thread's light model would
 * light it with no neighbors loaded: the same block light properties, read from storage layer 0
 * only, with air where no section was built.
 * @param chunkX - The chunk x.
 * @param chunkZ - The chunk z.
 * @param sections - The chunk's sections.
 * @param translation - The runtime ids the sections can hold, with what each does to light.
 * @param bounds - The dimension's floor and height.
 * @returns The chunk's light, or undefined when the translation carried no light table.
 */
export const lightSections = (
    chunkX: number,
    chunkZ: number,
    sections: readonly BedrockSection[],
    translation: PaletteTranslation,
    bounds: LightBounds
): ChunkLight | undefined => {
    const light = translation.light;
    if (light === undefined) return undefined;

    const byRuntimeId = lightByRuntimeId(translation, light);
    const propertiesOf = (runtimeId: number): BlockLightProperties => byRuntimeId.get(runtimeId) ?? light.air;
    const bySection = new Map(
        sections.map((section) => [
            section.section,
            { section, slots: Array.from(section.palette, (runtimeId) => propertiesOf(runtimeId)) }
        ])
    );

    const view: BlockLightView = {
        minY: bounds.minY,
        maxY: bounds.minY + bounds.height,
        hasSkyLight: light.hasSkyLight,
        blockAt: (x, y, z) => {
            if (x >> 4 !== chunkX || z >> 4 !== chunkZ) return undefined;
            const built = bySection.get(y >> 4);
            if (built === undefined) return light.air;
            const { words, bitsPerBlock } = built.section.blocks;
            return built.slots[paletteIndexAt(words, bitsPerBlock, ((x & 15) << 8) | ((z & 15) << 4) | (y & 15))];
        },
        sectionHintAt: (_chunkX, sectionY): LightSectionHint => {
            const built = bySection.get(sectionY);
            if (built === undefined) {
                return { mayEmit: light.air.lightEmission > 0, allTransparent: light.air.lightDampening === 0 };
            }
            return {
                mayEmit: built.slots.some((properties) => properties.lightEmission > 0),
                allTransparent: built.slots.every((properties) => properties.lightDampening === 0)
            };
        }
    };
    return firstLightOf(view, chunkX, chunkZ);
};
