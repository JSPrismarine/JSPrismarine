/**
 * The data versions that decide whether a chunk counts as old generation.
 *
 * Java stamps every chunk it saves with its `DataVersion`. When a release changes how terrain
 * generates, Mojang registers `BlendingDataFix` at that release's data version, and every
 * overworld chunk saved before it is loaded as old: new chunks blend toward it. 26.4's
 * `IOWorker.isOldChunk` calls a chunk old below 5122, so chunks saved by 26.3 blend; 26.3's drew
 * the line at 4997.
 *
 * Both numbers come from the default release's jar. `vectors/<release>/blending.json` records what
 * the jar reports, and `blending.test.ts` fails when these drift from the default's, which is the
 * reminder to update them after a Java version bump.
 *
 * They stay constants rather than reading the server's Java data target: the chunk generation
 * record is encoded and decoded below the level, where no target reaches, and the second number
 * is the release's `BlendingDataFix` version, which a target does not carry. A level records the
 * target's own data version in `level.dat` instead, and `@jsprismarine/prismarine` tests that
 * {@link GENERATION_DATA_VERSION} is the default target's.
 */

/** The `DataVersion` of the Java release this package generates, 26.4's. */
export const GENERATION_DATA_VERSION = 5136;

/**
 * The lowest `DataVersion` Java does not load as old generation: `IOWorker.isOldChunk` and the
 * last `BlendingDataFix` both use it.
 */
export const OLD_GENERATION_BELOW_DATA_VERSION = 5122;

/**
 * Whether a chunk stamped with a data version is old generation, in Java's terms.
 *
 * @param dataVersion - The chunk's stamp, or undefined for a chunk that carries none, which Java
 *   reads as 0 and so as old.
 */
export const isOldGenerationDataVersion = (dataVersion: number | undefined): boolean =>
    (dataVersion ?? 0) < OLD_GENERATION_BELOW_DATA_VERSION;
