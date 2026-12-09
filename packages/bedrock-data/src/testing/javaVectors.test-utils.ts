/**
 * The vectors a Java oracle wrote for the release a test run plays. Each package's oracle writes
 * one directory per pinned Java release, `vectors/<release>/`, and a run compares the port with
 * the release it plays, the one `JSP_JAVA_RELEASE` names or the default.
 *
 * Tests and their helpers read this; it stays out of the package's published exports.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { JAVA_RELEASE_ENV, javaReleaseUnderTest } from '../sources';

const release = javaReleaseUnderTest();
if (release === undefined) {
    // A typo would otherwise run the default release and record it as the one it names.
    throw new Error(`${JAVA_RELEASE_ENV} names ${process.env[JAVA_RELEASE_ENV]}, which sources.json does not pin`);
}

/** The Java release whose vectors this run reads, which names their directory. */
export const VECTOR_RELEASE: string = release;

/**
 * Reads one file of {@link VECTOR_RELEASE}'s vectors, `<directory>/<release>/<file>`.
 *
 * The caller names the file's shape, as the type of one release's copy of it: every release's
 * dumper writes the same shape, and parsed JSON has none the compiler can see.
 *
 * @param directory - The package's `vectors` directory.
 * @param file - The file name, such as `circuit.json`.
 */
export const readJavaVectors = <T>(directory: string, file: string): T =>
    JSON.parse(readFileSync(join(directory, VECTOR_RELEASE, file), 'utf8')) as T;
