import { javaPreviewRelease } from '@jsprismarine/bedrock-data/sources';
import { beforeAll, it } from 'vitest';

import { measureScenarios } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import type { JavaReleaseData } from './javaReleaseDatapack.ts';
import { javaReleaseData, javaReleaseDatapackScenarios, readJavaRelease } from './javaReleaseDatapack.ts';
import { describeFamily } from './measure.ts';
import type { ReferenceSource } from './references.ts';

/**
 * The Java preview's vanilla datapack through the public loader, with its own target, against its
 * own data generator reports. The release comes from `sources.json`, so re-pinning the preview
 * changes nothing here. With no preview pinned the family reports "not measured".
 */
const RELEASE = javaPreviewRelease;

/** What the family stands on when `sources.json` pins no preview. */
const NO_PREVIEW: ReferenceSource = {
    id: 'java-release-data-preview',
    kind: 'fetched',
    holds: "the Java preview's generated vanilla datapack and data generator reports",
    howToGet: 'sources.json pins no Java preview; `java:track --apply` pins one when Mojang starts a new cycle',
    locate: () => undefined
};

describeFamily(
    FAMILIES.datapackPreview,
    [RELEASE === undefined ? NO_PREVIEW : javaReleaseData(RELEASE)],
    () => {
        // The strict load of the whole datapack is the slow part, so it runs once, before the rows.
        let data: JavaReleaseData;
        beforeAll(() => {
            if (RELEASE !== undefined) data = readJavaRelease(RELEASE);
        }, 120_000);

        it('loads strict and agrees with its registry report', () => {
            measureScenarios(
                FAMILIES.datapackPreview,
                import.meta.filename,
                ...javaReleaseDatapackScenarios(data, [
                    {
                        registry: 'minecraft:worldgen/density_function_type',
                        id: 'minecraft:domain_warp',
                        reason: "26.4's domain_warp density function has no reader yet; no vanilla function uses it.",
                        reference: 'issue #3280'
                    }
                ])
            );
        });
    },
    { tags: ['real-data'] }
);
