import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SharedByteRing from './SharedByteRing';
import WorkerPump, { PUMP_INTERVAL_MS } from './WorkerPump';

/** A pump over a real ring, and a writer that wakes it the way `WorkerServerSocket` does. */
const pumpOverRing = () => {
    const ring = new SharedByteRing(1024);
    const read: number[] = [];
    let passes = 0;
    let wakes = 0;
    /** Runs at the end of each pass, where another thread may write. */
    let afterPass = (_found: boolean): void => {};
    const pump = new WorkerPump(ring, () => {
        passes++;
        let found = false;
        for (let record = ring.tryRead(); record !== null; record = ring.tryRead()) {
            read.push(record[0]!);
            found = true;
        }
        afterPass(found);
        return found;
    });
    const write = (value: number) => {
        ring.tryWriteParts([Buffer.from([value])]);
        if (!ring.claimWake()) return;
        wakes++;
        pump.wake();
    };
    return {
        pump,
        read,
        write,
        passes: () => passes,
        wakes: () => wakes,
        onPass: (listener: (found: boolean) => void) => (afterPass = listener)
    };
};

describe('WorkerPump', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('costs a burst of writes one wake and leaves no timer behind', () => {
        const { read, write, passes, wakes } = pumpOverRing();

        for (let value = 0; value < 50; value++) {
            write(value);
            // The writer is still going when some of the passes run.
            if (value % 10 === 9) vi.advanceTimersByTime(PUMP_INTERVAL_MS);
        }
        vi.advanceTimersByTime(PUMP_INTERVAL_MS);

        expect(read).toEqual(Array.from({ length: 50 }, (_, value) => value));
        expect(wakes()).toBe(1);
        expect(vi.getTimerCount()).toBe(0);

        // Nobody writes, so nothing runs.
        const idle = passes();
        vi.advanceTimersByTime(1000 * PUMP_INTERVAL_MS);
        expect(passes()).toBe(idle);

        write(50);
        expect(read.at(-1)).toBe(50);
        expect(wakes()).toBe(2);
    });

    it('reads a record written between its last pass and handing the wake back', () => {
        const { read, write, wakes, onPass } = pumpOverRing();
        let late = false;
        onPass((found) => {
            if (found || late) return;
            late = true;
            write(2);
        });

        write(1);
        vi.advanceTimersByTime(PUMP_INTERVAL_MS);

        // Its writer found the wake claimed, so nothing but the pump itself could have seen it.
        expect(read).toEqual([1, 2]);
        expect(wakes()).toBe(1);
        vi.advanceTimersByTime(PUMP_INTERVAL_MS);
        expect(vi.getTimerCount()).toBe(0);
        write(3);
        expect(read).toEqual([1, 2, 3]);
        expect(wakes()).toBe(2);
    });

    it('runs again for work left undone, until it is done', () => {
        const ring = new SharedByteRing(64);
        let left = 3;
        const pump = new WorkerPump(ring, () => left-- > 0);

        pump.retry();
        pump.retry();
        expect(vi.getTimerCount()).toBe(1);
        vi.advanceTimersByTime(10 * PUMP_INTERVAL_MS);

        expect(left).toBeLessThan(0);
        expect(vi.getTimerCount()).toBe(0);

        pump.retry();
        pump.stop();
        expect(vi.getTimerCount()).toBe(0);
    });
});
