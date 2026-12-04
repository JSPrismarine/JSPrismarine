import { describe, expect, it } from 'vitest';

import { LightEngine } from './LightEngine';
import type { LightSectionChanges } from './LightEngine';
import { TestBlockLightView, lightBlock } from './testing';

const AIR = lightBlock({});
const GLOWSTONE = lightBlock({ lightEmission: 15 });
const STONE = lightBlock({ lightDampening: 15 });

const settle = (engine: LightEngine): void => {
    while (engine.flush(4096).queued > 0);
};

/** A 48-block world, settled and with its changes taken, with a stone roof at y 40 over chunk 0, 0. */
const darkWorld = () => {
    const view = new TestBlockLightView({ minY: 0, maxY: 48, hasSkyLight: true });
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) view.place(x, 40, z, STONE);
    const engine = new LightEngine(view);
    engine.onChunkLoaded(0, 0);
    settle(engine);
    engine.takeChangedSections();
    return { view, engine };
};

/** Places a block, as the server tells the engine, and settles the light. */
const place = (
    view: TestBlockLightView,
    engine: LightEngine,
    at: { x: number; y: number; z: number },
    block: ReturnType<typeof lightBlock>
): void => {
    const previous = view.place(at.x, at.y, at.z, block);
    engine.onBlockChanged(at, previous, block);
    settle(engine);
};

/** The sections of chunk 0, 0 the changes name, by layer. */
const sectionsOf = (changes: readonly LightSectionChanges[]) => {
    const column = changes.find(({ chunkX, chunkZ }) => chunkX === 0 && chunkZ === 0);
    return { sky: [...(column?.sky ?? [])].sort(), block: [...(column?.block ?? [])].sort() };
};

describe('LightEngine.takeChangedSections', () => {
    it('names the sections a new light source lit, and only those', () => {
        const { view, engine } = darkWorld();

        place(view, engine, { x: 8, y: 20, z: 8 }, GLOWSTONE);

        // Glowstone at y 20 reaches 14 blocks: from y 6 in section 0 to y 34 in section 2.
        expect(sectionsOf(engine.takeChangedSections())).toEqual({ sky: [], block: [0, 1, 2] });
    });

    it('clears what it took', () => {
        const { view, engine } = darkWorld();
        place(view, engine, { x: 8, y: 20, z: 8 }, GLOWSTONE);
        engine.takeChangedSections();

        expect(engine.takeChangedSections()).toEqual([]);
    });

    it('names the sky sections a hole in the roof opened to the sky', () => {
        const { view, engine } = darkWorld();

        place(view, engine, { x: 8, y: 40, z: 8 }, AIR);

        expect(sectionsOf(engine.takeChangedSections()).sky).toEqual([0, 1, 2]);
    });

    it('names nothing for a change that leaves every level as it was', () => {
        const { view, engine } = darkWorld();

        // Stone deep under the roof, where it is already dark.
        place(view, engine, { x: 8, y: 2, z: 8 }, STONE);

        expect(engine.takeChangedSections()).toEqual([]);
    });
});
