import { describe, expect, it } from 'vitest';

import { JavaChunkPace } from './javaChunkPace';

/** How many chunks the pace lets out in one tick, spending them as a session queues them. */
const takeTick = (pace: JavaChunkPace): number => {
    pace.tick();
    let taken = 0;
    while (pace.admits()) {
        pace.claim();
        taken += 1;
    }
    return taken;
};

describe('JavaChunkPace', () => {
    it('lets nine chunks out in the first tick, and none more until the client answers the batch', () => {
        const pace = new JavaChunkPace();

        expect(takeTick(pace)).toBe(9);
        pace.batchSent();
        expect(takeTick(pace)).toBe(0);
        expect(takeTick(pace)).toBe(0);
    });

    it('sends at the rate the client asks for once it answers, ten batches ahead at most', () => {
        const pace = new JavaChunkPace();
        takeTick(pace);
        pace.batchSent();
        pace.acknowledged(3);

        // The answer leaves one chunk owed, and each tick adds the rate up to a tick's worth.
        expect(takeTick(pace)).toBe(3);
        for (let batch = 1; batch < JavaChunkPace.MAX_UNACKNOWLEDGED_BATCHES; batch++) pace.batchSent();
        expect(takeTick(pace)).toBe(3);
        pace.batchSent();
        expect(takeTick(pace)).toBe(0);
    });

    it('sends a chunk every few ticks for a client that asks for less than one a tick', () => {
        const pace = new JavaChunkPace();
        takeTick(pace);
        pace.batchSent();
        pace.acknowledged(0.5);
        // The answer already set the quota to one.
        expect(takeTick(pace)).toBe(1);

        expect([takeTick(pace), takeTick(pace)]).toEqual([0, 1]);
    });

    it('keeps a rate past the bounds, or no rate at all, within them', () => {
        const pace = new JavaChunkPace();
        pace.acknowledged(Number.NaN);
        expect(takeTick(pace)).toBe(1);

        const fast = new JavaChunkPace();
        fast.acknowledged(1000);
        expect(takeTick(fast)).toBe(JavaChunkPace.MAX_CHUNKS_PER_TICK);
    });
});
