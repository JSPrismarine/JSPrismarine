import type { BlockLightProperties, LightSectionBlocks } from '@jsprismarine/lighting';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type { ReadonlyBlockStorage } from './chunk/BlockStorage';

/**
 * What the blocks of one section do to light, read by their place in the section.
 *
 * The answer is kept per palette slot, so a read is an index into the section and an index into an
 * array. A storage only ever appends to its palette, so a slot names the same block for as long as
 * the storage lives.
 */
export class SectionLightBlocks implements LightSectionBlocks {
    private readonly bySlot: (BlockLightProperties | undefined)[] = [];

    /**
     * @param storage - The section's block layer, or null for a section with none, which is all air.
     * @param propertiesOf - What the block of a runtime id does to light.
     */
    public constructor(
        private readonly storage: ReadonlyBlockStorage | null,
        private readonly propertiesOf: (runtimeId: number) => BlockLightProperties
    ) {}

    /**
     * What one block does to light.
     * @param index - `(x << 8) | (z << 4) | y` in section-local coordinates, the storage's own order.
     */
    public at(index: number): BlockLightProperties {
        const { storage } = this;
        const slot = storage === null ? 0 : storage.getPaletteIndexAtIndex(index);
        const known = this.bySlot[slot];
        if (known !== undefined) return known;

        const runtimeId = storage === null ? BlockRuntimeIds.getByName('minecraft:air') : storage.getPalette()[slot]!;
        const properties = this.propertiesOf(runtimeId);
        this.bySlot[slot] = properties;
        return properties;
    }
}
