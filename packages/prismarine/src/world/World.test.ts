import { describe, expect, it, vi } from 'vitest';

import type { WorldChangeSink } from './WorldChangeSink';
import { World } from './World';
import { fakeLevel, testWorld } from '../testing/level';

/** A change sink that records every `timeChanged` call with the time it was told. */
const timeChangeSink = (): WorldChangeSink & { readonly times: readonly number[] } => {
    const times: number[] = [];
    const sink: WorldChangeSink = {
        tickSealed: vi.fn(),
        chunkEntered: vi.fn(),
        chunkLeft: vi.fn(),
        entityMoved: vi.fn(),
        timeChanged: (time: number) => void times.push(time),
        gameRuleChanged: vi.fn(),
        flushEntities: vi.fn(),
        reconcile: vi.fn(),
        flushOccurrences: vi.fn(),
        flushDepartures: vi.fn(),
        flushOwnerViews: vi.fn(),
        shownEntities: () => [],
        flushBlockChanges: vi.fn(),
        flushBlockEntities: vi.fn(),
        flushLight: vi.fn(),
        flushMovement: vi.fn()
    };
    return Object.assign(sink, { times });
};

describe('World.syncTime', () => {
    it('sends the day time once when syncTime is called twice with the same time', () => {
        const sink = timeChangeSink();
        const world = testWorld({ name: 'sync-time-test-world' });
        world.attachChangeSink(sink);

        expect(world).toBeInstanceOf(World);
        world.setDayTime(1_000);
        world.syncTime();
        world.syncTime();

        expect(sink.times).toEqual([1_000]);
    });

    it('sends the new day time when it changed since the last sync', () => {
        const sink = timeChangeSink();
        const world = testWorld({ name: 'sync-time-test-world' });
        world.attachChangeSink(sink);

        world.setDayTime(1_000);
        world.syncTime();
        world.setDayTime(2_000);
        world.syncTime();

        expect(sink.times).toEqual([1_000, 2_000]);
    });

    it('sends again when a command sets the same time in a later tick', () => {
        const sink = timeChangeSink();
        const level = fakeLevel({ ticks: 0 });
        const world = testWorld({ name: 'sync-time-test-world', level });
        world.attachChangeSink(sink);

        world.setDayTime(1_000);
        world.syncTime(); // tick 0, time 1000 -> sent
        level.setTicks(39); // a later tick, e.g. after the day has advanced
        world.setDayTime(1_000); // a command sets the time back to 1000
        world.syncTime(); // tick 39, time 1000 -> still sent, different tick

        expect(sink.times).toEqual([1_000, 1_000]);
    });

    it('sends again when the clock is paused and the same time is re-set in the same tick', () => {
        const sink = timeChangeSink();
        const level = fakeLevel({ ticks: 20 });
        const world = testWorld({ name: 'sync-time-test-world', level });
        world.attachChangeSink(sink);

        world.setDayTime(1_000);
        world.syncTime(); // tick 20, time 1000, advancing -> sent

        level.setDayTimePaused(true); // advancing flips to false, same tick, time stands still
        world.setDayTime(1_000); // a command re-sets the same time
        world.syncTime(); // tick 20, time 1000, advancing changed -> still sent

        expect(sink.times).toEqual([1_000, 1_000]);
    });
});
