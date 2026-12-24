import { describe, expect, it } from 'vitest';

import { LightSection, SECTION_SIZE, SECTION_VOLUME } from './LightSection';

describe('LightSection', () => {
    it('reads back a level written at local coordinates', () => {
        const section = new LightSection();

        section.set(3, 7, 11, 13);

        expect(section.get(3, 7, 11)).toBe(13);
    });

    it('starts every cell at zero', () => {
        const section = new LightSection();

        expect(section.get(0, 0, 0)).toBe(0);
        expect(section.get(15, 15, 15)).toBe(0);
        expect(section.isEmpty()).toBe(true);
    });

    it('tracks when the last lit cell goes dark', () => {
        const section = new LightSection();

        section.set(0, 0, 0, 15);
        section.set(0, 1, 0, 1);
        expect(section.isEmpty()).toBe(false);

        section.set(0, 0, 0, 0);
        expect(section.isEmpty()).toBe(false);
        section.set(0, 1, 0, 0);
        expect(section.isEmpty()).toBe(true);
    });

    it('keeps the two levels that share a byte independent', () => {
        const section = new LightSection();

        section.set(0, 0, 0, 15);
        section.set(0, 1, 0, 1);

        expect(section.get(0, 0, 0)).toBe(15);
        expect(section.get(0, 1, 0)).toBe(1);

        section.set(0, 0, 0, 2);

        expect(section.get(0, 0, 0)).toBe(2);
        expect(section.get(0, 1, 0)).toBe(1);
    });

    it('holds every cell of the section without aliasing', () => {
        const section = new LightSection();

        for (let x = 0; x < SECTION_SIZE; x++) {
            for (let y = 0; y < SECTION_SIZE; y++) {
                for (let z = 0; z < SECTION_SIZE; z++) {
                    section.set(x, y, z, (x + y + z) % 16);
                }
            }
        }

        for (let x = 0; x < SECTION_SIZE; x++) {
            for (let y = 0; y < SECTION_SIZE; y++) {
                for (let z = 0; z < SECTION_SIZE; z++) {
                    expect(section.get(x, y, z)).toBe((x + y + z) % 16);
                }
            }
        }
    });

    it('names the directions in which a cell has a darker neighbor', () => {
        const section = new LightSection();
        for (let index = 0; index < SECTION_VOLUME; index++) {
            section.set(index >> 8, index & 15, (index >> 4) & 15, Math.imul(index, 0x9e3779b1) >>> 28);
        }
        const steps = [
            [-1, 0, 0],
            [1, 0, 0],
            [0, 0, -1],
            [0, 0, 1],
            [0, -1, 0],
            [0, 1, 0]
        ] as const;
        // A neighbor in another section counts as darker, whatever that section holds.
        const inside = (at: number): boolean => at >= 0 && at < SECTION_SIZE;

        for (let index = 0; index < SECTION_VOLUME; index++) {
            const x = index >> 8;
            const y = index & 15;
            const z = (index >> 4) & 15;
            const level = index % 16;
            const darker = steps.map(([dx, dy, dz]) => {
                if (!inside(x + dx) || !inside(y + dy) || !inside(z + dz)) return true;
                return section.get(x + dx, y + dy, z + dz) < level;
            });

            const answer = section.darkerAround(index, level);

            expect(steps.map((_, direction) => (answer & (1 << direction)) !== 0)).toEqual(darker);
        }
    });

    it('packs two levels per byte', () => {
        expect(SECTION_VOLUME).toBe(4096);
        expect(new LightSection().byteLength).toBe(SECTION_VOLUME / 2);
    });

    it('rejects a level outside 0 to 15', () => {
        const section = new LightSection();

        expect(() => section.set(0, 0, 0, 16)).toThrow(RangeError);
        expect(() => section.set(0, 0, 0, -1)).toThrow(RangeError);
    });

    it('rejects coordinates outside the section', () => {
        const section = new LightSection();

        expect(() => section.set(16, 0, 0, 1)).toThrow(RangeError);
        expect(() => section.get(0, -1, 0)).toThrow(RangeError);
    });
});

describe('LightSection.fromBytes', () => {
    it('knows how many of the levels it was given are lit', () => {
        const source = new LightSection();
        const cells = [0, 1, 2, 15, 16, 255, 256, 2047, 2048, 4095];
        for (const [at, index] of cells.entries()) source.set(index >> 8, index & 15, (index >> 4) & 15, (at % 15) + 1);

        const copy = LightSection.fromBytes(source.toBytes());
        for (const index of cells) {
            expect(copy.isEmpty()).toBe(false);
            copy.set(index >> 8, index & 15, (index >> 4) & 15, 0);
        }
        expect(copy.isEmpty()).toBe(true);
        expect(LightSection.fromBytes(new Uint8Array(2048)).isEmpty()).toBe(true);
        expect(source.isEmpty()).toBe(false);
    });
});
