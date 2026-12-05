import { beforeAll, describe, expect, it } from 'vitest';

import { digestOf, SCENARIOS } from './entityAiDigest';

/**
 * Each scenario's digest, by CPU architecture. V8's `Math.sin`, `Math.cos`, `Math.atan2`,
 * `Math.exp`, `Math.log` and others return different low bits on arm64 than on x64, and a digest
 * of exact bits carries that difference through every later tick, so one value cannot hold on
 * both. An Apple silicon Mac checks `arm64`, and CI's runners check `x64`.
 */
const PINS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    arm64: {
        hostile: '4c36e1fb604714fac472038de05a9442597e63eeddd767705fb6b29d85cd3ab0',
        farm: '9008c8833466e8634e3cdf77d4a8c75d4bb89b4dabb3589d6ec543265c0d4222',
        mixed: 'd53b8eb36ad30859b20184a7fe86101327cf1bdd936807f5b2ce2217e30e418b',
        stacked: 'db8e5242ba9b03f80da38e93f6767592e9721ca95bd175c275ed4bfbc8830692',
        sparse: 'ce4f160ae6f3237a73fc08344f7ef719546974db4ec29c748012c57d5f8ad1d7',
        'brain-mix': '6685f8fb459faa25f5897b058659a7473c3b67b34cdebfc25ef85081c0c10759',
        terrain: '56fc64c11bc02cacc687fbc163cc0a4ac5596d423032895e17f556c66db92954',
        'collision-base': '9e927e7997331a6397cfc1ce35e0c1dc36b1d4b9616646cf7f3cd1215a946c7f',
        'collision-dragon': 'fd4ba9cf6da298d21e4daade99fdbc46a6e193f65d676b831c3d19a329e6a99d'
    },
    x64: {
        hostile: '8237d70803c9b7fd6ef4f0524aa45c23286c5410bab41e063e651a83aec4f925',
        farm: '766f68e5791b9d0a0492d4567a16455cb5587ea2a3473099cf399da91a4f3b4c',
        mixed: 'b728d9b7f46c3c16aac4c2bcfaeb0b46567384041902657a0beac43aa0d549a9',
        stacked: '6f44f20527662ac19fcbdc1aa927b8c34c29fb285f935cef9719ec7c69ac6731',
        sparse: '37a6b5b7ce70ea6b49a5643de900ed3ee9a75132f50efbf3d796e9a36071c791',
        'brain-mix': 'e47e7b009f94253ccf55bb64fe467a88cec03b1d4fa5777e88b647faed9586be',
        terrain: '1482924a83001b5b66c698592df3bf6fc8527a86edfc4b2687aa857f10dd5f5a',
        'collision-base': 'ad4fff27017dfb5337f80523b39008cee8ccd5ae024d6e2ab3137ec570b10274',
        'collision-dragon': '0dcda6a831b240b6d7a10da72273bf47c4e120ceb41a8865cae2aaee415a548c'
    }
};

/**
 * Pins what the entity runtime does in each seeded scenario. A change that alters any mob's
 * position, heading, target, goals, health, sounds or drops changes its digest. When the change
 * is intended, review it and replace the scenario's pin for each architecture: the failure prints
 * the new digest, and a failing CI run prints the `x64` one.
 *
 * The scenarios build the vanilla content, whose entity definitions come from the fetched BDS
 * behavior pack and the generated Java datapack, so they run only where the real-data cache is.
 * An architecture with no pins skips them.
 */
const pins = PINS[process.arch];

describe.skipIf(!process.env.JSP_CONTENT_VANILLA || pins === undefined)(
    'entity AI digest',
    { tags: ['real-data'] },
    () => {
        const digests = new Map<string, string>();

        // The scenarios drive thousands of mob ticks between them, which takes a minute or more on a
        // loaded runner, so they all run once here and each test only compares a digest.
        beforeAll(() => {
            for (const scenario of SCENARIOS) digests.set(scenario.name, digestOf(scenario).outputDigest);
        }, 600_000);

        for (const scenario of SCENARIOS) {
            it(`keeps the ${scenario.name} scenario's behavior`, () => {
                expect(digests.get(scenario.name)).toBe(pins?.[scenario.name]);
            });
        }
    }
);
