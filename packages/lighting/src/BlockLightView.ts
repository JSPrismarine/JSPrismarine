/**
 * The two per-state block values the light engine reads.
 *
 * `@jsprismarine/mapping`'s `BedrockBlockProperties` already has both fields with these names, so a
 * property row from `bedrockBlockPropertiesOf` satisfies this type without conversion. The engine
 * declares its own shape rather than importing it so that `@jsprismarine/lighting` depends on
 * nothing.
 */
export interface BlockLightProperties {
    /** The light the block emits, 0 to 15. Glowstone and a lantern are 15, a torch 14. */
    readonly lightEmission: number;
    /**
     * The light the block swallows, 0 to 15. A full opaque block is 15, air and glass are 0.
     * Light entering the block loses `max(1, lightDampening)` levels, so a dampening of 15 stops
     * it. Bedrock applies one scalar in every direction; Java's per-face opacity is deliberately
     * not modeled, see the package README.
     */
    readonly lightDampening: number;
}

/** Palette facts that let a section scan skip states which cannot affect one light layer. */
export interface LightSectionHint {
    /** At least one palette state emits block light. */
    readonly mayEmit: boolean;
    /** No palette state dampens light, so the section cannot move the sky heightmap. */
    readonly allTransparent: boolean;
}

/** The blocks of one chunk section, for a flood, which reads many blocks of one section in a row. */
export interface LightSectionBlocks {
    /**
     * The light properties of one block of the section.
     * @param {number} index - `(x << 8) | (z << 4) | y` in section-local coordinates, 0 to 4095.
     * @returns {BlockLightProperties} The block's properties.
     */
    at(index: number): BlockLightProperties;
}

/**
 * The world as the light engine sees it: one lookup that answers what a block does to light, and
 * whether that block is loaded at all.
 *
 * The server injects an implementation. The engine never touches chunk, block or world classes, so
 * the two sides can change independently and the engine is testable against a plain array. See
 * `@jsprismarine/lighting/testing` for a double that implements this interface.
 *
 * Positions outside `minY` to `maxY` are never queried; the engine bounds-checks first. Everything
 * else that returns `undefined` is an unloaded chunk, and the engine defers the propagation that
 * would have crossed into it rather than treating it as opaque.
 */
export interface BlockLightView {
    /** The lowest block y in the dimension, inclusive. Overworld worlds use -64. */
    readonly minY: number;
    /** One past the highest block y in the dimension. The overworld uses 320, the nether 128. */
    readonly maxY: number;
    /**
     * Whether the dimension has a sky. The nether and the end have none, so the engine keeps the
     * sky layer at 0 there and skips heightmap work entirely.
     */
    readonly hasSkyLight: boolean;

    /**
     * The light properties of the block at a world position.
     * @param {number} x - World x.
     * @param {number} y - World y, always within `minY` to `maxY`.
     * @param {number} z - World z.
     * @returns {BlockLightProperties | undefined} The block's properties, or `undefined` when the
     * chunk holding the position is not loaded.
     */
    blockAt(x: number, y: number, z: number): BlockLightProperties | undefined;

    /**
     * The blocks of a chunk section, each the block {@link BlockLightView.blockAt} answers with at
     * its position, or `undefined` when the chunk is not loaded.
     *
     * Optional, and a view that leaves it out is read through {@link BlockLightView.blockAt}. The
     * engine keeps the answer only while one flush or one chunk scan runs, during which no block
     * may change.
     * @param {number} chunkX - The chunk x.
     * @param {number} sectionY - The signed subchunk y, always within the dimension.
     * @param {number} chunkZ - The chunk z.
     * @returns {LightSectionBlocks | undefined} The section's blocks, or `undefined` for a chunk
     * that is not loaded.
     */
    sectionAt?(chunkX: number, sectionY: number, chunkZ: number): LightSectionBlocks | undefined;

    /**
     * Facts about every block state in a chunk section's palette, when the view can answer them.
     * A missing hint keeps the full block scan. Palette entries that are unused may cause extra
     * reads, but never let the engine skip a block that could emit or dampen light.
     * @param {number} chunkX - The chunk x.
     * @param {number} sectionY - The signed subchunk y.
     * @param {number} chunkZ - The chunk z.
     * @returns {LightSectionHint | undefined} The section facts, or no hint for a generic view.
     */
    sectionHintAt?(chunkX: number, sectionY: number, chunkZ: number): LightSectionHint | undefined;

    /**
     * One past the highest y in a block column that does anything to light, so a chunk's first
     * scan can start below the empty sky instead of at {@link BlockLightView.maxY}.
     *
     * Optional, and a view that leaves it out is scanned from `maxY`, which is what every view
     * was scanned from before. It is worth answering: a fresh chunk reads every block of all 256
     * of its columns, so an Overworld view that says 96 rather than 320 turns 98304 reads into
     * 41000. An answer that is too high only costs time; one that is too low loses the light of
     * every block above it, so a view that is unsure says `maxY`.
     * @param {number} x - World x.
     * @param {number} z - World z.
     * @returns {number} One past the highest y that emits or dampens light. Everything from there
     * up to `maxY` has to be transparent and unlit.
     */
    topOfColumn?(x: number, z: number): number;
}
