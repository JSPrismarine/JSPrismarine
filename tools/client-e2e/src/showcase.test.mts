import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { repoRoot } from './cinnabar.mts';
import { showcaseGifs, showcaseSuites } from './showcase.mts';
import { ENCODE_LADDER } from './showcase-gifs.mts';
import { suites } from './suites.mts';

/** The gif file names the root README links to on the `readme-media` branch. */
const readmeGifs = (): string[] => {
    const readme = fs.readFileSync(path.join(repoRoot, 'README.md'), 'utf8');
    return [...readme.matchAll(/\/readme-media\/([\w.-]+\.gif)\)/g)].map((match) => match[1]!);
};

describe('the README showcase', () => {
    it('records exactly the gifs the README links to', () => {
        expect(new Set(readmeGifs())).toEqual(new Set(showcaseGifs.map((gif) => gif.file)));
    });

    it('plays each recording scenario in one showcase suite, and none in the e2e suites', () => {
        const showcase = showcaseSuites.flatMap((suite) => suite.scenarios.map((scenario) => scenario.name));
        expect(showcase.toSorted()).toEqual(showcaseGifs.map((gif) => gif.scenario.name).toSorted());
        const e2e = new Set(suites.flatMap((suite) => suite.scenarios.map((scenario) => scenario.name)));
        expect(showcase.filter((name) => e2e.has(name))).toEqual([]);
    });

    it('tries each smaller size only after the larger ones', () => {
        for (const [index, size] of ENCODE_LADDER.entries()) {
            const larger = ENCODE_LADDER[index - 1];
            if (larger === undefined) continue;
            expect(size.width * size.fps).toBeLessThan(larger.width * larger.fps);
        }
    });
});
