import { describe, expect, it } from 'vitest';

import { BlockCracks, crackStageOf } from './BlockCracks';

/** The progress per tick of a block that takes `ticks` to break, as a Bedrock start of cracks gives it. */
const perTick = (ticks: number) => Math.floor(65_535 / ticks);

describe('crackStageOf', () => {
    it("counts a tenth of the break per stage, the tick under way included, as Java's server does", () => {
        // A block of 20 ticks: two ticks a stage, the first tick already counted.
        expect([0, 1, 2, 3, 16, 17].map((ticks) => crackStageOf(perTick(20), ticks))).toEqual([0, 1, 1, 2, 8, 9]);
    });

    it('stays at the last stage for a block mined past its time, and at the first for one that never breaks', () => {
        expect(crackStageOf(perTick(20), 400)).toBe(9);
        expect(crackStageOf(0, 400)).toBe(0);
    });
});

describe('BlockCracks', () => {
    const at = { x: 1, y: -60, z: -2 };

    it('shows a stage when it changes, and nothing on the ticks between', () => {
        const cracks = new BlockCracks();
        cracks.started(at, perTick(20));

        const shown = Array.from({ length: 5 }, () => cracks.tick());
        expect(shown).toEqual([[{ ...at, stage: 0 }], [{ ...at, stage: 1 }], [], [{ ...at, stage: 2 }], []]);
    });

    it('clears the cracks once they stop, and only on a block a client was shown cracks on', () => {
        const cracks = new BlockCracks();
        cracks.started(at, perTick(20));
        cracks.tick();
        cracks.stopped(at);
        cracks.stopped({ x: 9, y: 9, z: 9 });

        expect(cracks.tick()).toEqual([{ ...at, stage: null }]);
        expect(cracks.tick()).toEqual([]);
    });

    it('starts over on a block mined again, and clears nothing it shows anew', () => {
        const cracks = new BlockCracks();
        cracks.started(at, perTick(20));
        cracks.tick();
        cracks.tick();
        cracks.stopped(at);
        cracks.started(at, perTick(20));

        expect(cracks.tick()).toEqual([{ ...at, stage: 0 }]);
    });
});
