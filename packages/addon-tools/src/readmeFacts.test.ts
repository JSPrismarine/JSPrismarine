import { describe, expect, it } from 'vitest';

import { samePackOutsideFacts, sameReadmeOutsideFacts, withoutFactValues } from './readmeFacts';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('withoutFactValues', () => {
    it('empties each fact value and keeps its marker', () => {
        expect(withoutFactValues('Waits <!-- fact:a.b -->`20`<!-- /fact --> ticks.')).toBe(
            'Waits <!-- fact:a.b --><!-- /fact --> ticks.'
        );
    });

    it('empties a value that spans lines, such as a table', () => {
        const table = '<!-- fact:t -->\n| A | B |\n| --- | --- |\n| 1 | 2 |\n<!-- /fact -->';
        const aligned = '<!-- fact:t -->\n| A   | B   |\n| --- | --- |\n| 1   | 2   |\n<!-- /fact -->';

        expect(withoutFactValues(table)).toBe(withoutFactValues(aligned));
    });

    it('leaves a marker written as an inline code example alone', () => {
        const example = 'Write `<!-- fact:name -->value<!-- /fact -->`.';

        expect(withoutFactValues(example)).toBe(example);
    });
});

describe('sameReadmeOutsideFacts', () => {
    it('matches READMEs that differ only inside fact markers', () => {
        expect(
            sameReadmeOutsideFacts(bytes('<!-- fact:a -->1<!-- /fact --> x'), bytes('<!-- fact:a -->2<!-- /fact --> x'))
        ).toBe(true);
    });

    it('tells apart READMEs that differ outside the markers', () => {
        expect(
            sameReadmeOutsideFacts(bytes('<!-- fact:a -->1<!-- /fact --> x'), bytes('<!-- fact:a -->1<!-- /fact --> y'))
        ).toBe(false);
    });

    it('tells apart READMEs whose fact names differ', () => {
        expect(
            sameReadmeOutsideFacts(bytes('<!-- fact:a -->1<!-- /fact -->'), bytes('<!-- fact:b -->1<!-- /fact -->'))
        ).toBe(false);
    });
});

describe('samePackOutsideFacts', () => {
    const pack = (readme: string, script = 'say();') =>
        new Map([
            ['README.md', bytes(readme)],
            ['scripts/main.js', bytes(script)]
        ]);

    it('matches packs whose READMEs differ only in a fact value', () => {
        expect(
            samePackOutsideFacts(pack('<!-- fact:a -->1<!-- /fact -->'), pack('<!-- fact:a -->2<!-- /fact -->'))
        ).toBe(true);
    });

    it('tells apart packs whose other files differ', () => {
        expect(samePackOutsideFacts(pack('r'), pack('r', 'shout();'))).toBe(false);
    });

    it('tells apart packs with different files', () => {
        const extra = pack('r');
        extra.set('extra.txt', bytes(''));

        expect(samePackOutsideFacts(pack('r'), extra)).toBe(false);
    });

    it('compares a fact marker outside the README byte for byte', () => {
        const a = new Map([['notes.md', bytes('<!-- fact:a -->1<!-- /fact -->')]]);
        const b = new Map([['notes.md', bytes('<!-- fact:a -->2<!-- /fact -->')]]);

        expect(samePackOutsideFacts(a, b)).toBe(false);
    });
});
