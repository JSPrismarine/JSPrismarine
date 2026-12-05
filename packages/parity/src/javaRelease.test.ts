import { javaPreviewRelease, javaServerCacheFolder } from '@jsprismarine/bedrock-data/sources';
import { describe, expect, it } from 'vitest';

import { parityJavaRelease } from './javaRelease.ts';

describe('parityJavaRelease', () => {
    it('plays the default release when the variable is unset or empty', () => {
        expect(parityJavaRelease(undefined)).toBe(javaServerCacheFolder);
        expect(parityJavaRelease('  ')).toBe(javaServerCacheFolder);
    });

    it.skipIf(javaPreviewRelease === undefined)('plays the pinned release the variable names', () => {
        expect(parityJavaRelease(javaPreviewRelease)).toBe(javaPreviewRelease);
    });

    it('refuses a release sources.json does not pin', () => {
        expect(() => parityJavaRelease('1.0-not-pinned')).toThrow(/does not pin/);
    });
});
