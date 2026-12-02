import { describe, expect, it } from 'vitest';

import { namedPackages, unjustifiedBumps, withoutSkipped } from './check-changesets.mts';

const MIXED = `---
"@jsprismarine/addon-tps-bar": patch
'@jsprismarine/packs': patch
---

chore(deps): update all non-major dependencies
`;

const released = (name: string): boolean => !name.startsWith('@jsprismarine/addon-');

describe('check-changesets', () => {
    it('reads the packages a changeset names, quoted either way', () => {
        expect(namedPackages(MIXED)).toEqual(['@jsprismarine/addon-tps-bar', '@jsprismarine/packs']);
    });

    it('drops the packages Changesets skips and keeps the rest of the file', () => {
        expect(withoutSkipped(MIXED, released)).toBe(`---
'@jsprismarine/packs': patch
---

chore(deps): update all non-major dependencies
`);
    });

    it('answers no file for a changeset that names only skipped packages', () => {
        expect(withoutSkipped(`---\n"@jsprismarine/addon-tab-list": patch\n---\n\nbump\n`, released)).toBeUndefined();
    });

    it('reads nothing from a file without front matter', () => {
        expect(namedPackages('just text\n')).toEqual([]);
    });

    describe('unjustifiedBumps', () => {
        const versions: Record<string, string> = { '@jsprismarine/prismarine': '0.28.0', '@jsprismarine/nbt': '1.2.0' };
        const versionOf = (name: string): string | undefined => versions[name];
        const changeset = (bump: string, name: string, body: string): string =>
            `---\n'${name}': ${bump}\n---\n\n${body}\n`;

        it('flags a minor below 1.0.0 with no reason', () => {
            expect(unjustifiedBumps(changeset('minor', '@jsprismarine/prismarine', 'Add a thing.'), versionOf)).toEqual(
                ['@jsprismarine/prismarine']
            );
        });

        it('accepts a minor below 1.0.0 that names what it breaks or its milestone', () => {
            for (const reason of ['Breaks: the config file format.', 'Milestone: protocol 900.']) {
                expect(
                    unjustifiedBumps(changeset('minor', '@jsprismarine/prismarine', `Text.\n\n${reason}`), versionOf)
                ).toEqual([]);
            }
        });

        it('accepts a patch, and a minor from 1.0.0 on', () => {
            expect(unjustifiedBumps(changeset('patch', '@jsprismarine/prismarine', 'Fix.'), versionOf)).toEqual([]);
            expect(unjustifiedBumps(changeset('minor', '@jsprismarine/nbt', 'Add.'), versionOf)).toEqual([]);
        });

        it('flags a major from 1.0.0 on with no reason', () => {
            expect(unjustifiedBumps(changeset('major', '@jsprismarine/nbt', 'Remove.'), versionOf)).toEqual([
                '@jsprismarine/nbt'
            ]);
        });

        it('does not take a reason from the front matter', () => {
            expect(unjustifiedBumps(`---\n'@jsprismarine/prismarine': minor\n---\n\nNo reason.\n`, versionOf)).toEqual([
                '@jsprismarine/prismarine'
            ]);
        });
    });
});
