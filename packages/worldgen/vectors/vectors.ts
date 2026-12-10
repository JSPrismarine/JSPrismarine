import { readJavaVectors, VECTOR_RELEASE as RELEASE } from '@jsprismarine/bedrock-data/testing/javaVectors';

import type chunkFile from './26.4/chunk.json';
import type densityFile from './26.4/density.json';
import type noiseFile from './26.4/noise.json';
import type randomFile from './26.4/random.json';
import type spawnFile from './26.4/spawn.json';

/**
 * The Java release whose vectors a test run reads, which names their directory:
 * `utils/oracle/run.mjs` writes each pinned release's to `vectors/<release>/`, and a run reads
 * the release it plays, the one `JSP_JAVA_RELEASE` names or the default. A test that checks them
 * against a jar reads this release's jar.
 */
export const VECTOR_RELEASE: string = RELEASE;

/**
 * Reads one vectors file of {@link VECTOR_RELEASE} from this package's `vectors/`.
 *
 * @param file - The file name, such as `chunk.json`.
 */
export const readVectors = <T>(file: string): T => readJavaVectors<T>(import.meta.dirname, file);

const chunkVectors = readVectors<typeof chunkFile>('chunk.json');
const densityVectors = readVectors<typeof densityFile>('density.json');
const noiseVectors = readVectors<typeof noiseFile>('noise.json');
const randomVectors = readVectors<typeof randomFile>('random.json');
const spawnVectors = readVectors<typeof spawnFile>('spawn.json');

/**
 * The golden vectors `utils/oracle/DumpWorldgenVectors.java` captures from the Java release a
 * run plays.
 *
 * Every expected number in this package's parity tests comes from here rather than from a
 * second implementation of the same formula, so a test can disagree with the code.
 */
export const vectors = {
    /** Random source sequences, seed mixing and positional factory output. */
    random: randomVectors,
    /** Perlin, simplex, smeared Perlin, normal and old blended noise samples. */
    noise: noiseVectors,
    /** Noise router and aquifer density function samples for all seven vanilla settings. */
    density: densityVectors,
    /** Noise spawn positions captured by Java's `NoiseSpawnFinder` across representative seeds. */
    spawn: spawnVectors,
    /** Nine whole overworld columns, aquifers applied, as run lengths of block identifiers. */
    chunk: chunkVectors
};

/**
 * Reads a `float` out of a vector file.
 *
 * The dumper writes `Float.toString`, the shortest decimal that round-trips to the same
 * `float`. JavaScript parses that decimal as a `double`, so it has to be rounded back to
 * single precision before it can be compared with a value this package computes.
 */
export const expectedFloat = (value: number): number => Math.fround(value);

/** Reads an array of `float` values out of a vector file. */
export const expectedFloats = (values: readonly number[]): number[] => values.map(expectedFloat);

/** The block positions every vector file samples, in the order the arrays use. */
export const VECTOR_POSITIONS: readonly (readonly [number, number, number])[] = [
    [0, 0, 0],
    [1, 2, 3],
    [16, 64, 32],
    [-37, -51, 119],
    [1000, 200, -1000],
    [12345, 7, -54321]
];
