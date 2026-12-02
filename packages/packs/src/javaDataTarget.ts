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
