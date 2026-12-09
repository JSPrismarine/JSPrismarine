import { javaServerCacheFolder } from '@jsprismarine/bedrock-data/sources';
import { beforeAll, it } from 'vitest';

import { measureScenarios } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import type { JavaReleaseData } from './javaReleaseDatapack.ts';
import {
    javaReleaseData,
    javaReleaseDatapackScenarios,
    readJavaRelease,
    UNREAD_JAVA_TYPES
} from './javaReleaseDatapack.ts';
import { describeFamily } from './measure.ts';

/**
 * The default Java release's vanilla datapack through the public loader, with its own target,
 * against its own data generator reports. The preview has the same rows in its own family. The
 * release comes from `sources.json`, so flipping the default changes nothing here.
 */
const RELEASE = javaServerCacheFolder;

describeFamily(
    FAMILIES.datapackDefault,
    [javaReleaseData(RELEASE)],
    () => {
        // The strict load of the whole datapack is the slow part, so it runs once, before the rows.
        let data: JavaReleaseData;
        beforeAll(() => {
            data = readJavaRelease(RELEASE);
        }, 120_000);

        it('loads strict and agrees with its registry report', () => {
            measureScenarios(
                FAMILIES.datapackDefault,
                import.meta.filename,
                ...javaReleaseDatapackScenarios(data, UNREAD_JAVA_TYPES)
            );
        });
    },
    { tags: ['real-data'] }
);
