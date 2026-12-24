import type BinaryStream from '@jsprismarine/binaryutils';

import { minSubChunk, subChunkCount } from '../Dimension';
import type { DimensionType } from '../DimensionType';
import type { PackedBiomePalette } from './biomePalette';
import { packBiomePalette, unpackBiomePalette } from './biomePalette';
import { paletteIndexAt } from './paletteIndices';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

/**
 * The biome of every block in one chunk column.
 *
 * Bedrock stores biomes per block rather than per 4x4x4 cell, which is 4096 numbers a sub chunk
 * and 98304 a column. Almost every sub chunk holds one biome, so a section is either a single id
 * or, once something writes a second biome into it, a packed array of ids. A column of one biome
 * therefore costs twenty-four numbers.
 *
 * The on-disk `Data3D` record and the biome half of a `LevelChunkPacket` are both built from
 * this; see `providers/leveldb/BiomeCodec.ts` for the disk form.
 */

/** How many blocks one sub chunk holds. */
const BLOCKS_PER_SUBCHUNK = 4096;

/** The widths a Bedrock paletted storage allows. */
const VALID_BITS_PER_BLOCK = [0, 1, 2, 3, 4, 5, 6, 8, 16];

/**
 * `minecraft:plains`, the biome a column falls back to.
 *
 * The id the client knows the biome by, not a registry position: the numbers are Mojang's and
 * the client resolves grass color, fog and ambient sound from them.
 */
export const PLAINS_BIOME = 1;

/** The widest biome id a packed section can hold. */
const MAX_BIOME_ID = 0xffff;

/**
 * One sub chunk's biomes: a single id while the section is uniform. A mixed section is one id per
 * block once something wrote to it here, and packed as the save and the wire carry it when a
 * generation worker handed it over that way.
 */
type Section = number | Uint16Array | PackedBiomePalette;

/**
 * One sub chunk's biomes as the disk codec hands them over: a single id for a uniform section,
 * or one id per block.
 *
 * Almost every section of almost every column is uniform, and spelling those out was the single
 * most expensive thing a chunk read did - 24 arrays of 4096 built and scanned per column, only to
 * collapse back to one number. The format already distinguishes the two cases, with a zero bit
 * width and a one entry palette, so the exchange type says so too.
 */
export type BiomeSection = number | Int32Array;

/** XZY with y fastest, the order both the disk and the network form pack. */
const indexOf = (x: number, y: number, z: number): number => ((x & 0xf) << 8) | ((z & 0xf) << 4) | (y & 0xf);

/**
 * A biome column that can be read and not written, which is what a chunk hands out.
 *
 * A write goes through the chunk, which tells a save cut holding the column before the write
 * lands (ADR 0018).
 */
export type ReadonlyChunkBiomes = Pick<
    ChunkBiomes,
    'getRevision' | 'get' | 'distinctIds' | 'sectionIds' | 'toSectionIds' | 'sectionsToEncode' | 'networkSerialize'
>;

/**
 * One column's biomes, held as a palette per sub chunk.
 *
 * A section that is all one biome stays a single number rather than 4096 entries, so a column of
 * untouched terrain costs one value per sub chunk. Writing a second biome into a section expands
 * it, and the disk and network forms both pack from whichever representation a section is in.
 */
export class ChunkBiomes implements ReadonlyChunkBiomes {
    private readonly dimension: DimensionType;
    private readonly sections: Section[];
    /** The palette and words of each section of one id per block, with the column revision they were packed at. */
    private readonly packed: ({ readonly revision: number; readonly palette: PackedBiomePalette } | undefined)[] = [];
    /** The answer of {@link distinctIds}, with the column revision it was made at. */
    private distinct: { readonly revision: number; readonly ids: readonly number[] } | undefined;
    private revision = 0;

    /**
     * @param dimension - Decides how many sub chunks the column carries: 24, 8 or 16.
     * @param fill - The biome every block starts as.
     */
    public constructor(dimension: DimensionType, fill: number = PLAINS_BIOME) {
        this.dimension = dimension;
        this.sections = Array.from({ length: subChunkCount(dimension) }, () => fill);
    }

    /** Revision of the palette state written to disk and to LevelChunk packets. */
    public getRevision(): number {
        return this.revision;
    }

    /** The biome at a position, with x and z chunk-local and y in world coordinates. */
    public get(x: number, y: number, z: number): number {
        const section = this.sections[this.sectionIndexOf(y)];
        return section === undefined ? PLAINS_BIOME : biomeIn(section, indexOf(x, y, z));
    }

    /** Every biome the column has a block of, each once. The list is made again after a write. */
    public distinctIds(): readonly number[] {
        if (this.distinct?.revision === this.revision) return this.distinct.ids;

        const ids = new Set<number>();
        for (const section of this.sectionsToEncode()) {
            if (typeof section === 'number') ids.add(section);
            else for (const id of section.palette) ids.add(id);
        }
        this.distinct = { revision: this.revision, ids: [...ids] };
        return this.distinct.ids;
    }

    /** Replaces the biome at a position, with x and z chunk-local and y in world coordinates. */
    public set(x: number, y: number, z: number, biome: number): void {
        this.requireBiomeId(biome);

        const index = this.sectionIndexOf(y);
        const section = this.sections[index];
        const block = indexOf(x, y, z);
        if (section === undefined || biomeIn(section, block) === biome) return;

        // The first write that disagrees with a section's single biome, or with a packed one, is
        // what makes it worth 8 KiB.
        const ids = idsOf(section);
        ids[block] = biome;
        this.sections[index] = ids;
        this.revision++;
    }

    /** Puts one biome through a whole sub chunk, which is how a uniform column is built. */
    public fillSection(sectionIndex: number, biome: number): void {
        this.requireBiomeId(biome);

        const index = sectionIndex - minSubChunk(this.dimension);
        if (index < 0 || index >= this.sections.length) return;

        if (this.sections[index] === biome) return;
        this.sections[index] = biome;
        this.revision++;
    }

    /**
     * Replaces one sub chunk's biomes outright, collapsing a uniform section back to one id.
     *
     * The write path a generator uses. Going through {@link set} costs 4096 calls a section and
     * expands the section to 8 KiB on the first id that disagrees, even when the section is about
     * to be filled with two biomes and would pack back down to a palette of two.
     *
     * @param sectionIndex - The sub chunk index, signed, the way {@link fillSection} takes it.
     * @param ids - One biome id per block in XZY order with y fastest, the same packed, or a
     * single id for a section that is all one biome.
     * @throws RangeError when `ids` is a single id outside the range a section can carry, or an
     * array of the wrong length.
     */
    public setSection(sectionIndex: number, ids: Section): void {
        const index = sectionIndex - minSubChunk(this.dimension);
        if (index < 0 || index >= this.sections.length) return;

        if (typeof ids === 'number') {
            this.requireBiomeId(ids);
            if (this.sections[index] === ids) return;
            this.sections[index] = ids;
            this.revision++;
            return;
        }

        if (!(ids instanceof Uint16Array)) {
            this.sections[index] = ids;
            this.revision++;
            return;
        }

        if (ids.length !== BLOCKS_PER_SUBCHUNK) {
            throw new PrismarineWorldErrors.SubChunkBiomeCountMismatch({
                blocksPerSubchunk: BLOCKS_PER_SUBCHUNK,
                idsCount: ids.length
            });
        }

        const first = ids[0]!;
        let at = 1;
        while (at < BLOCKS_PER_SUBCHUNK && ids[at] === first) at++;
        this.sections[index] = at === BLOCKS_PER_SUBCHUNK ? first : ids;
        this.revision++;
    }

    /** Puts one biome through a whole column of the chunk, floor to ceiling. */
    public fillColumn(x: number, z: number, biome: number): void {
        this.requireBiomeId(biome);

        for (let section = 0; section < this.sections.length; section++) {
            const y = (minSubChunk(this.dimension) + section) * 16;
            for (let offset = 0; offset < 16; offset++) this.set(x, y + offset, z, biome);
        }
    }

    /** One sub chunk's biomes, in the form the disk codec wants them. */
    public sectionIds(index: number): BiomeSection {
        const section = this.sections[index];
        if (section === undefined) return PLAINS_BIOME;

        // The constructor, not `Int32Array.from`: `from` iterates a typed array one boxed step
        // at a time, where the constructor converts the whole buffer in one go.
        return typeof section === 'number' ? section : new Int32Array(idsOf(section));
    }

    /**
     * Every sub chunk's biomes, bottom section first: the id of a uniform section, and a mixed
     * section's palette and packed words.
     *
     * A mixed section is packed once until the column next changes, so the save and every chunk
     * send of an unchanged column share one packing.
     */
    public sectionsToEncode(): readonly (number | PackedBiomePalette)[] {
        return this.sections.map((section, index) => this.pack(index, section));
    }

    private pack(index: number, section: Section): number | PackedBiomePalette {
        if (!(section instanceof Uint16Array)) return section;
        const cached = this.packed[index];
        if (cached !== undefined && cached.revision === this.revision) return cached.palette;

        const palette = packBiomePalette(section);
        this.packed[index] = { revision: this.revision, palette };
        return palette;
    }

    /** Every sub chunk's biomes, bottom section first. */
    public toSectionIds(): BiomeSection[] {
        return this.sections.map((_, index) => this.sectionIds(index));
    }

    /** Rebuilds the column from the per-section ids the disk codec reads. */
    public static fromSectionIds(ids: readonly BiomeSection[], dimension: DimensionType): ChunkBiomes {
        const biomes = new ChunkBiomes(dimension);

        for (let index = 0; index < biomes.sections.length; index++) {
            const section = ids[index];
            if (section === undefined) continue;

            if (typeof section === 'number') {
                biomes.sections[index] = section & MAX_BIOME_ID;
                continue;
            }

            biomes.sections[index] = packSection(section);
        }

        return biomes;
    }

    /**
     * Writes the biome half of a chunk payload: one paletted storage per sub chunk of the
     * client's column, in the runtime form whose palette entries are biome ids.
     *
     * @param stream - The payload being built.
     * @param sectionCount - How many sections the client expects, which is the client's height
     *   for the dimension id rather than this chunk's own sub chunk count.
     * @param firstSectionIndex - The absolute subchunk index of the first palette in the payload.
     */
    public networkSerialize(
        stream: BinaryStream,
        sectionCount: number,
        firstSectionIndex: number = minSubChunk(this.dimension)
    ): void {
        for (let index = 0; index < sectionCount; index++) {
            const section = firstSectionIndex + index - minSubChunk(this.dimension);
            writeNetworkPalette(this.pack(section, this.sections[section] ?? PLAINS_BIOME), stream);
        }
    }

    /**
     * Reads the biome palettes carried after a request-mode chunk's zero subchunk count.
     * @param stream - The payload positioned at the first biome palette.
     * @param dimension - The chunk's own dimension bounds.
     * @param sectionCount - The number of palettes in the client column.
     * @param firstSectionIndex - The absolute subchunk index of the first palette.
     */
    public static networkDeserialize(
        stream: BinaryStream,
        dimension: DimensionType,
        sectionCount: number = subChunkCount(dimension),
        firstSectionIndex: number = minSubChunk(dimension)
    ): ChunkBiomes {
        const biomes = new ChunkBiomes(dimension);
        let previous: Section | undefined;

        for (let index = 0; index < sectionCount; index++) {
            const sectionIndex = firstSectionIndex + index - minSubChunk(dimension);
            const header = stream.readByte();
            if (header === 0xff) {
                if (index === 0) throw new PrismarineWorldErrors.LowestBiomeSectionInherits();
                if (previous === undefined) throw new PrismarineWorldErrors.BiomeSectionInheritsMissing();
                if (sectionIndex >= 0 && sectionIndex < biomes.sections.length)
                    biomes.sections[sectionIndex] = previous;
                continue;
            }
            if ((header & 1) === 0) throw new PrismarineWorldErrors.MissingBiomePaletteHeader({ header });

            const bitsPerBlock = header >>> 1;
            if (bitsPerBlock === 0) {
                const biome = stream.readVarInt();
                biomes.requireBiomeId(biome);
                previous = biome;
                if (sectionIndex >= 0 && sectionIndex < biomes.sections.length) biomes.sections[sectionIndex] = biome;
                continue;
            }
            if (!VALID_BITS_PER_BLOCK.includes(bitsPerBlock)) {
                throw new PrismarineWorldErrors.UnsupportedBiomePaletteWidth({ bitsPerBlock });
            }

            const perWord = Math.floor(32 / bitsPerBlock);
            const wordCount = Math.ceil(BLOCKS_PER_SUBCHUNK / perWord);
            const words = new Uint32Array(wordCount);
            for (let word = 0; word < wordCount; word++) words[word] = stream.readIntLE() >>> 0;

            const paletteSize = stream.readVarInt();
            if (!Number.isInteger(paletteSize) || paletteSize <= 0 || paletteSize > MAX_BIOME_ID + 1) {
                throw new PrismarineWorldErrors.InvalidBiomePaletteSize({ paletteSize });
            }
            const palette = new Uint16Array(paletteSize);
            for (let paletteIndex = 0; paletteIndex < paletteSize; paletteIndex++) {
                const biome = stream.readVarInt();
                biomes.requireBiomeId(biome);
                palette[paletteIndex] = biome;
            }

            const ids = new Int32Array(BLOCKS_PER_SUBCHUNK);
            const mask = (1 << bitsPerBlock) - 1;
            for (let block = 0; block < BLOCKS_PER_SUBCHUNK; block++) {
                const word = words[Math.floor(block / perWord)]!;
                const slot = block % perWord;
                const paletteIndex = (word >>> (slot * bitsPerBlock)) & mask;
                const biome = palette[paletteIndex];
                if (biome === undefined) throw new PrismarineWorldErrors.BiomeIndexOutOfPalette({ paletteIndex });
                ids[block] = biome;
            }

            previous = packSection(ids);
            if (sectionIndex >= 0 && sectionIndex < biomes.sections.length) biomes.sections[sectionIndex] = previous;
        }

        return biomes;
    }

    private sectionIndexOf(y: number): number {
        return (y >> 4) - minSubChunk(this.dimension);
    }

    private requireBiomeId(biome: number): void {
        if (!Number.isInteger(biome) || biome < 0 || biome > MAX_BIOME_ID) {
            throw new PrismarineWorldErrors.BiomeIdOutOfRange({ maxBiomeId: MAX_BIOME_ID, biome });
        }
    }
}

/** The biome of one block of a section, by its XZY index. */
const biomeIn = (section: Section, index: number): number => {
    if (typeof section === 'number') return section;
    if (section instanceof Uint16Array) return section[index]!;
    return section.palette[paletteIndexAt(section.words, section.bitsPerBlock, index)]!;
};

/** A section as one id per block, which is the section itself when it is held that way. */
const idsOf = (section: Section): Uint16Array => {
    if (typeof section === 'number') return new Uint16Array(BLOCKS_PER_SUBCHUNK).fill(section);
    return section instanceof Uint16Array ? section : unpackBiomePalette(section);
};

/**
 * One sub chunk's spelled-out biomes in the form a column keeps them: the single id when every
 * block agrees, and a packed array when they do not.
 *
 * Hand-rolled loops rather than `every` and `Uint16Array.from`. Both take a callback per element,
 * and `from` walks a typed array through the iterator protocol, which allocates a result object
 * for each of the 4096 entries. This runs on every mixed section of every chunk read.
 */
const packSection = (section: Int32Array): Section => {
    const first = (section[0] ?? PLAINS_BIOME) & MAX_BIOME_ID;

    let index = 1;
    while (index < BLOCKS_PER_SUBCHUNK && (section[index]! & MAX_BIOME_ID) === first) index++;
    if (index === BLOCKS_PER_SUBCHUNK) return first;

    const packed = new Uint16Array(BLOCKS_PER_SUBCHUNK);
    for (let i = 0; i < BLOCKS_PER_SUBCHUNK; i++) packed[i] = section[i]! & MAX_BIOME_ID;

    return packed;
};

/**
 * One sub chunk's biomes in the network form: a header whose low bit says the palette holds ids
 * rather than NBT, then the packed indices, then the palette as ZigZag varints.
 *
 * A single-biome section writes the header and the one id and no word data, which is what the
 * zero bit width means.
 */
const writeNetworkPalette = (biomes: number | PackedBiomePalette, stream: BinaryStream): void => {
    if (typeof biomes === 'number') {
        // No word data and no palette count: the single id follows the header on its own.
        stream.writeByte(1);
        stream.writeVarInt(biomes);
        return;
    }

    const { palette, bitsPerBlock, words } = biomes;
    stream.writeByte((bitsPerBlock << 1) | 1);

    if (bitsPerBlock === 0) {
        stream.writeVarInt(palette[0] ?? PLAINS_BIOME);
        return;
    }

    stream.writeWordsLE(words);
    stream.writeVarInt(palette.length);
    for (const biome of palette) stream.writeVarInt(biome);
};
