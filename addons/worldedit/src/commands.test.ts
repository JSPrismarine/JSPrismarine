import { describe, expect, it } from 'vitest';

import { readArguments, usageOf } from './commands.ts';

describe('a command line', () => {
    it('takes flags anywhere, joined or apart, and keeps a negative number an argument', () => {
        expect(readArguments('//stack', ['-a', '3', '-s', 'up'])).toEqual({
            values: ['3', 'up'],
            flags: new Set(['a', 's'])
        });
        expect(readArguments('//paste', ['-ao'])).toEqual({ values: [], flags: new Set(['a', 'o']) });
        expect(readArguments('//expand', ['-5', 'up'])?.values).toEqual(['-5', 'up']);
    });

    it('is refused with a flag the command lacks, or too few or too many arguments', () => {
        expect(readArguments('//paste', ['-z'])).toBeUndefined();
        expect(readArguments('//set', [])).toBeUndefined();
        expect(readArguments('//set', ['stone', 'dirt'])).toBeUndefined();
    });

    it('is written as WorldEdit writes it', () => {
        expect(usageOf('//expand')).toBe('//expand <amount> [reverseAmount] [direction]');
        expect(usageOf('//stack')).toBe('//stack [-as] [count] [offset]');
    });
});
