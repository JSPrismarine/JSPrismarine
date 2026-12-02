import { GENERATED_DEFAULT_JAVA_DATA_TARGET } from './defaultJavaDataTarget';
import type { PackFormat } from './mcmeta';

/**
 * The Java release a load reads datapacks for.
 *
 * The server loads one Java data set at a time: world generation, loot, recipes and the command
 * tree all come from the same datapack, and a save's chunks carry that release's data version. The
 * target names that release. `pack.mcmeta` ranges and overlays are gated on its `format`, and the
 * mcdoc validator gates `#[since]` and `#[until]` on its `release`.
 *
 * The values come from the `version.json` the Java server jar declares, which `datagen:java`
 * writes beside the generated vanilla datapack.
 */
export interface JavaDataTarget {
    /** The Java release id, such as `26.3` or `26.4-snapshot-8`. */
    readonly release: string;
    /** The data pack format the release reads, as `[major, minor]`. */
    readonly format: PackFormat;
    /** The world data version a save written by the release records. */
    readonly dataVersion: number;
}

/**
 * The target a load uses when it is given none: the release `sources.json` in
 * `@jsprismarine/bedrock-data` names as the default, with the format and data version its jar
 * declares. `dump:java-target` generates it, so promoting a release moves it too.
 *
 * A caller that knows which release it runs passes that release's target instead.
 */
export const DEFAULT_JAVA_DATA_TARGET: JavaDataTarget = GENERATED_DEFAULT_JAVA_DATA_TARGET;

/**
 * Whether a target reads Java's behavior from the version that introduced it on.
 *
 * Gates come in two kinds, which compare different numbers:
 *
 * - A grammar gate asks which spelling a datapack file uses. It compares the target's data pack
 *   format major, which Mojang moves exactly when a grammar breaks.
 * - A behavior gate asks which version of a Java method a copy follows. It compares the target's
 *   data version, which moves with every snapshot and pre-release, so it can tell apart two
 *   versions that share a format.
 *
 * Either way the gate is a `SINCE_` constant named for the change, in the package that owns the
 * copy. A behavior gate holds the data version of the first pinned version the change was
 * measured in, since the transcription check compares pinned jars, not every snapshot.
 *
 * @param value - The target's format major or data version, or undefined for the oldest
 *   behavior the caller reads.
 * @param since - The format major or data version the changed behavior starts at.
 */
export const readsSince = (value: number | undefined, since: number): boolean => value !== undefined && value >= since;
