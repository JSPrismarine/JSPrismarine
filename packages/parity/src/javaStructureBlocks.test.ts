import { describe, expect, it } from 'vitest';

import { isFullChunk } from './javaStructureBlocks.ts';

describe('isFullChunk', () => {
    it("reads a chunk's status under the key either release writes it", () => {
        // 26.4 writes `status`, 26.3 wrote `Status`.
        expect(isFullChunk({ status: 'minecraft:full' })).toBe(true);
        expect(isFullChunk({ Status: 'minecraft:full' })).toBe(true);
    });

    it('skips a chunk that is not fully generated, or carries no status', () => {
        expect(isFullChunk({ status: 'minecraft:features' })).toBe(false);
        expect(isFullChunk({ Status: 'minecraft:carvers' })).toBe(false);
        expect(isFullChunk({})).toBe(false);
    });
});
