import { describe, expect, it } from 'vitest';

import type portalCreationFile from '../../vectors/26.4/portal-creation.json';
import { readVectors, VECTOR_RELEASE } from '../../vectors/release';
import { portalBlockRuleDifferences, replayPortalVector } from './portalVectors';

const vectors = readVectors<typeof portalCreationFile>('portal-creation.json');

/**
 * `portalCreationSite` and `writeNetherPortal` against Java's `PortalForcer.createPortal`, run by
 * `utils/oracle/DumpPortalVectors.java` in the layouts `vectors/<release>/portal-creation.json`
 * records for the release a run plays.
 */

/**
 * The layouts the port still gets wrong, each with its issue. A fix makes the layout match and
 * fails this test until its entry goes.
 */
const KNOWN_GAPS: Readonly<Record<string, string>> = {};

/** The block rules the port answers differently from Java, each with its issue. */
const KNOWN_RULE_GAPS: Readonly<Record<string, string>> = {};

/** Java clears room above a forced portal's platform, and writes no air anywhere else. */
const isForced = (vector: (typeof vectors.cases)[number]): boolean =>
    vector.writes.some((write) => write.block === 'minecraft:air');

describe('portal creation against Java vectors', () => {
    it('covers found and forced portals, both axes, a border and a dimension too short to force one', () => {
        expect(vectors.javaVersion).toBe(VECTOR_RELEASE);
        expect(vectors.cases.some(isForced)).toBe(true);
        expect(vectors.cases.some((vector) => vector.origin !== null && !isForced(vector))).toBe(true);
        expect(vectors.cases.some((vector) => vector.origin === null)).toBe(true);
        expect(vectors.cases.some((vector) => 'border' in vector)).toBe(true);
        expect(new Set(vectors.cases.map((vector) => vector.axis))).toEqual(new Set(['x', 'z']));
    });

    it.each(vectors.cases.map((vector) => [vector.name, vector] as const))(
        'builds where Java builds, and writes what Java writes, in %s',
        (name, vector) => {
            const replay = replayPortalVector(vector, vectors.blockRules);
            if (KNOWN_GAPS[name] === undefined) expect(replay.differences).toEqual([]);
            else expect(replay.differences, `${name} matches Java; remove it from KNOWN_GAPS`).not.toEqual([]);
            // Bedrock puts four netherrack on each side of a forced portal's platform.
            expect(replay.netherrackFlanks).toHaveLength(isForced(vector) ? 8 : 0);
        }
    );

    it('classifies every block the layouts use as Java does', () => {
        expect(portalBlockRuleDifferences(vectors)).toEqual(Object.keys(KNOWN_RULE_GAPS));
    });
});
