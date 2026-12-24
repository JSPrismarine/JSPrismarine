import type { LightSectionBlocks } from './BlockLightView';
import type { LightSection } from './LightSection';

/** One light layer of one chunk column: the sections that have held light. */
export class LightSections {
    /** The section ys in the order each got its section, which is the order an export lists them in. */
    private readonly order: number[] = [];
    private readonly places: (LightSection | undefined)[];

    /**
     * @param lowest - The dimension's lowest section y, the block y shifted right by 4.
     * @param count - How many sections tall the dimension is.
     */
    public constructor(
        private readonly lowest: number,
        count: number
    ) {
        this.places = Array.from({ length: count }, () => undefined);
    }

    /** The light at a section y, or undefined where no block has been lit. */
    public at(sectionY: number): LightSection | undefined {
        return this.places[sectionY - this.lowest];
    }

    /** Files the light at a section y. */
    public put(sectionY: number, section: LightSection): void {
        if (this.at(sectionY) === undefined) this.order.push(sectionY);
        this.places[sectionY - this.lowest] = section;
    }

    /** The section ys that have light filed, in the order each was filed first. */
    public ys(): readonly number[] {
        return this.order;
    }

    /** The sections with a lit block in them and their ys, in the order each was filed first. */
    public lit(): (readonly [number, LightSection])[] {
        const lit: (readonly [number, LightSection])[] = [];
        for (const sectionY of this.order) {
            const section = this.at(sectionY);
            if (section !== undefined && !section.isEmpty()) lit.push([sectionY, section]);
        }
        return lit;
    }
}

/** What the engine holds for one chunk column it was told about. */
export class LightColumn {
    /** The columns beside this one that the engine holds, by horizontal direction. */
    public readonly beside: (LightColumn | undefined)[] = [undefined, undefined, undefined, undefined];
    /** The view's sections this column's flood has read, for as long as {@link pass} is the engine's. */
    public readonly blocks: (LightSectionBlocks | undefined)[];
    /** The pass {@link blocks} was read in. */
    public pass = -1;

    /**
     * @param chunkX - The chunk x.
     * @param chunkZ - The chunk z.
     * @param heightmap - For each of the 256 block columns, one past the y of the highest block with
     *   a dampening above 0. Everything at or above it has sky light 15 and is not stored.
     * @param block - The block light.
     * @param sky - The sky light.
     * @param sectionCount - How many sections tall the dimension is.
     */
    public constructor(
        public readonly chunkX: number,
        public readonly chunkZ: number,
        public readonly heightmap: Int32Array,
        public readonly block: LightSections,
        public readonly sky: LightSections,
        sectionCount: number
    ) {
        this.blocks = Array.from({ length: sectionCount }, () => undefined);
    }
}
