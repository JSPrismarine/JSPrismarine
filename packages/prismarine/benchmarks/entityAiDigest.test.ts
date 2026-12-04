import { beforeAll, describe, expect, it } from 'vitest';

import { digestOf, SCENARIOS } from './entityAiDigest';

/**
 * Pins what the entity runtime does in each seeded scenario. A change that alters any mob's
 * position, heading, target, goals, health, sounds or drops changes its digest. When the change
 * is intended, review it and update the snapshot with `vitest run -u` on this file.
 *
 * The scenarios build the vanilla content, whose entity definitions come from the fetched BDS
 * behavior pack and the generated Java datapack, so they run only where the real-data cache is.
 */
describe.skipIf(!process.env.JSP_CONTENT_VANILLA)('entity AI digest', { tags: ['real-data'] }, () => {
    const digests = new Map<string, string>();

    // The scenarios drive thousands of mob ticks between them, which takes a minute or more on a
    // loaded runner, so they all run once here and each test only compares a digest.
    beforeAll(() => {
        for (const scenario of SCENARIOS) digests.set(scenario.name, digestOf(scenario, undefined).outputDigest);
    }, 600_000);

    for (const scenario of SCENARIOS) {
        it(`keeps the ${scenario.name} scenario's behavior`, () => {
            expect(digests.get(scenario.name)).toMatchSnapshot();
        });
    }
});
