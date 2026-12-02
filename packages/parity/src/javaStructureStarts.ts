import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { JAVA_STRUCTURE_STARTS_PATH } from './references.ts';

/** A structure and the chunk it starts in, or is known not to start in. */
export interface StructureChunk {
    readonly structure: string;
    readonly chunkX: number;
    readonly chunkZ: number;
}

/**
 * Which structures Java starts in which chunks for one seed, as the pinned Java dedicated
 * server's `/locate structure` answered. `scripts/capture-java-structure-starts.ts` writes it.
 */
export interface JavaStructureStarts {
    readonly provenance: {
        readonly edition: 'java';
        readonly version: string;
        readonly seed: number;
        readonly dimension: string;
        /** The command that wrote the file. */
        readonly source: string;
    };
    /** Chunks Java starts the structure in. */
    readonly starts: readonly StructureChunk[];
    /** Chunks a placement offered the structure's set, where Java starts no such structure. */
    readonly absent: readonly StructureChunk[];
}

/**
 * The scenario names `worldgen.structureStarts.test.ts` files its rows under.
 *
 * Its gaps share the `worldgen.structures` family with the generation corpus' own, so each
 * suite reads the other's names to leave those rows alone.
 */
export const JAVA_STRUCTURE_SCENARIOS = { starts: 'java-start', absent: 'java-no-start' } as const;

/**
 * The start a server lays out for a structure in a chunk, wherever its pieces reach.
 *
 * A server lists a start for the chunks its pieces touch, and a turned ruined portal can touch
 * only the chunk beside its own, so the chunks around the start chunk are asked too.
 *
 * @param startsAt - The starts the server lists for a chunk.
 */
export const startLaidOutIn = <T extends StructureChunk>(
    startsAt: (chunkX: number, chunkZ: number) => readonly T[],
    { structure, chunkX, chunkZ }: StructureChunk
): T | undefined => {
    for (const dx of [0, -1, 1]) {
        for (const dz of [0, -1, 1]) {
            const found = startsAt(chunkX + dx, chunkZ + dz).find(
                (start) => start.structure === structure && start.chunkX === chunkX && start.chunkZ === chunkZ
            );
            if (found !== undefined) return found;
        }
    }
    return undefined;
};

/** Reads the committed capture. */
export const loadJavaStructureStarts = (): JavaStructureStarts =>
    // Parsed JSON boundary; the capture script is the file's only writer.
    JSON.parse(
        readFileSync(join(import.meta.dirname, '..', '..', '..', JAVA_STRUCTURE_STARTS_PATH), 'utf-8')
    ) as JavaStructureStarts;
