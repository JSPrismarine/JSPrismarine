/**
 * Which release's vectors a test run reads. `utils/oracle/run.mjs` writes each pinned Java
 * release's vectors to `vectors/<release>/`, and a run compares the port with the release it
 * plays, the one `JSP_JAVA_RELEASE` names or the default.
 */
import { readJavaVectors, VECTOR_RELEASE as RELEASE } from '@jsprismarine/bedrock-data/testing/javaVectors';

/** The Java release whose vectors this run reads, which names their directory. */
export const VECTOR_RELEASE: string = RELEASE;

/**
 * Reads one vectors file of {@link VECTOR_RELEASE} from this package's `vectors/`.
 *
 * @param file - The file name, such as `dragon-fights.json`.
 */
export const readVectors = <T>(file: string): T => readJavaVectors<T>(import.meta.dirname, file);
