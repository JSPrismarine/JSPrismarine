import { describe, it } from 'vitest';
import type { SuiteOptions } from 'vitest';

import type { Family } from './families.ts';
import { playsOnPreview } from './families.ts';
import { PARITY_JAVA_RELEASE, PLAYS_DEFAULT_RELEASE } from './javaRelease.ts';
import type { ReferenceSource } from './references.ts';
import { missingReferences, notMeasuredReason } from './references.ts';

/** The marker a not-measured test's title starts with, so the dashboard can recognize one. */
export const NOT_MEASURED_PREFIX = 'not measured:';

/**
 * Declares one family's tests, guarded by the reference data they compare against. Optional
 * Vitest suite options let each caller declare tags and other suite behavior explicitly.
 *
 * With every source present the body runs and the family's tests pass or fail on the
 * comparison. With a source missing the body does not run at all, and the family gets one
 * skipped test whose title names what is missing. The dashboard renders that as "not
 * measured", which is the honest answer: a comparison that compared nothing is not a pass. A
 * run on the Java preview skips a family outside `PREVIEW_FAMILIES` the same way.
 * @param family - The family id, which is also the describe title the dashboard groups by.
 * @param requires - The reference sources every test in the body reads.
 * @param body - The tests, run only when all sources are present.
 * @param options - Optional Vitest suite tags applied to this family.
 * @example
 * ```typescript
 * describeFamily(FAMILIES.worldgenFeatures, [REFERENCES.referenceWorld], () => {
 *     it('places ores within the measured spread', () => {
 *         // ...
 *     });
 * });
 * ```
 */
export const describeFamily = (
    family: Family,
    requires: readonly ReferenceSource[],
    body: () => void,
    options: Pick<SuiteOptions, 'tags'> = {}
): void => {
    // A run on the preview plays only the families both releases are proven by.
    const played = PLAYS_DEFAULT_RELEASE || playsOnPreview(family);
    const missing = played ? missingReferences(requires) : [];

    describe(family, options, () => {
        if (!played) {
            it.skip(`${NOT_MEASURED_PREFIX} this run plays Java ${PARITY_JAVA_RELEASE}; the family runs on the default release only`, () => {});
            return;
        }
        if (missing.length === 0) {
            body();
            return;
        }
        it.skip(`${NOT_MEASURED_PREFIX} ${notMeasuredReason(missing)}`, () => {});
    });
};
