import { describe, expect, it } from 'vitest';

import { LightEngine } from './LightEngine';
import { TestBlockLightView, lightBlock } from './testing';

const GLOWSTONE = lightBlock({ lightEmission: 15 });
const STONE = lightBlock({ lightDampening: 15 });

const settle = (engine: LightEngine): void => {
    while (engine.flush(4096).queued > 0);
};

/** A 32-block world with a stone roof over part of chunk 0, 0 and glowstone under it. */
const litWorld = (hasSkyLight: boolean) => {
    const view = new TestBlockLightView({ minY: 0, maxY: 32, hasSkyLight });
    for (let x = 0; x < 10; x++) for (let z = 0; z < 12; z++) view.place(x, 20, z, STONE);
    view.place(4, 12, 5, GLOWSTONE);
    view.place(15, 3, 15, GLOWSTONE);
    const engine = new LightEngine(view);
    engine.onChunkLoaded(0, 0);
    settle(engine);
    return engine;
};

/** What the per-block reads give for one section, in the section read's order. */
const blockByBlock = (engine: LightEngine, layer: 'sky' | 'block', sectionY: number): number[] =>
    Array.from({ length: 4096 }, (_, i) => {
        const [x, y, z] = [i & 15, (sectionY << 4) + (i >> 8), (i >> 4) & 15];
        return layer === 'sky' ? engine.getSkyLight(x, y, z) : engine.getBlockLight(x, y, z);
    });

describe('LightEngine.getSectionLight', () => {
    for (const layer of ['sky', 'block'] as const) {
        it(`reads every ${layer} level the per-block reads give, section by section`, () => {
            const engine = litWorld(true);

            for (const sectionY of [0, 1]) {
                const expected = blockByBlock(engine, layer, sectionY);
                const levels = engine.getSectionLight(layer, 0, sectionY, 0);

                expect(expected.some((level) => level > 0)).toBe(true);
                expect(Array.from(levels ?? [])).toEqual(expected);
            }
        });
    }

    it('answers undefined for a section dark throughout', () => {
        const engine = litWorld(true);

        // Chunk 5, 5 was never announced, so the engine holds no light for it.
        expect(engine.getSectionLight('block', 5, 0, 5)).toBeUndefined();
        expect(engine.getSectionLight('sky', 0, 0, 0)).toBeDefined();
    });

    it('answers undefined for sky light in a dimension with no sky', () => {
        const engine = litWorld(false);

        expect(engine.getSectionLight('sky', 0, 1, 0)).toBeUndefined();
        expect(engine.getSectionLight('block', 0, 0, 0)).toBeDefined();
    });
});
