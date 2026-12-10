import type { SupervisorEvent, SupervisorState } from '@jsprismarine/console-protocol';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FATAL_STOP_DEADLINE_MS, handleFatalErrors } from './fatal';

beforeEach(() => {
    // Root Vitest reuses workers without module isolation, and flush() needs a real timer.
    vi.useRealTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

type FatalEvents = { uncaughtException: [Error]; unhandledRejection: [unknown] };

// Fatal handling chains only promise callbacks, so drain those directly without depending on
// a timer that another shared Vitest worker may have replaced.
const flush = async () => {
    for (let turn = 0; turn < 5; turn++) await Promise.resolve();
};

/** A supervisor double: `stop` and `forceStop` are recorded, and the test reports the child's exit. */
const fakeSupervisor = (initial: SupervisorState) => {
    const listeners = new Set<(event: SupervisorEvent) => void>();
    const supervisor = {
        state: initial,
        stop: vi.fn(),
        forceStop: vi.fn(),
        onEvent: (listener: (event: SupervisorEvent) => void) => {
            listeners.add(listener);
            return () => void listeners.delete(listener);
        }
    };
    /** What the supervisor reports once the child has exited after a stop. */
    const childExited = () => {
        supervisor.state = 'stopped';
        for (const listener of listeners) {
            listener({ type: 'supervisor.state', state: 'stopped', code: 0, signal: null, generation: 1 });
        }
    };
    return { supervisor, childExited, listenerCount: () => listeners.size };
};

const setup = (close = vi.fn(async () => {}), state: SupervisorState = 'running') => {
    const source = new EventEmitter<FatalEvents>();
    const { supervisor, childExited, listenerCount } = fakeSupervisor(state);
    const exit = vi.fn<(code: number) => void>();
    const stderr = vi.fn<(text: string) => void>();
    const off = handleFatalErrors({ supervisor, ui: { close }, exit, stderr }, source);
    return { source, supervisor, childExited, listenerCount, exit, stderr, close, off };
};

describe('handleFatalErrors', () => {
    it('stops the child gracefully, reports the error, and exits 1 once the child has exited', async () => {
        const t = setup();

        t.source.emit('uncaughtException', new Error('boom'));
        expect(t.supervisor.stop).toHaveBeenCalledTimes(1);
        expect(t.supervisor.forceStop).not.toHaveBeenCalled();
        await flush();

        expect(t.close).toHaveBeenCalledTimes(1);
        expect(t.stderr.mock.calls[0]?.[0]).toMatch(/Error: boom/);
        // The child is still saving its world.
        expect(t.exit).not.toHaveBeenCalled();

        t.childExited();
        await flush();
        expect(t.exit.mock.calls).toEqual([[1]]);
        expect(t.supervisor.forceStop).not.toHaveBeenCalled();
    });

    it('kills the child when it has not exited by the deadline', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const t = setup();

        t.source.emit('uncaughtException', new Error('boom'));
        await flush();
        vi.advanceTimersByTime(FATAL_STOP_DEADLINE_MS - 1);
        expect(t.supervisor.forceStop).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(t.supervisor.forceStop).toHaveBeenCalledTimes(1);

        t.childExited();
        await flush();
        expect(t.exit.mock.calls).toEqual([[1]]);
    });

    it('clears the deadline once the child has exited', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const t = setup();

        t.source.emit('uncaughtException', new Error('boom'));
        t.childExited();
        await flush();
        vi.advanceTimersByTime(FATAL_STOP_DEADLINE_MS);

        expect(t.supervisor.forceStop).not.toHaveBeenCalled();
    });

    it('exits at once when no child is running', async () => {
        const t = setup(undefined, 'waiting');

        t.source.emit('uncaughtException', new Error('boom'));
        await flush();

        expect(t.supervisor.stop).not.toHaveBeenCalled();
        expect(t.exit.mock.calls).toEqual([[1]]);
    });

    it('treats an unhandled rejection the same way, even one that is not an Error', async () => {
        const t = setup();

        t.source.emit('unhandledRejection', 'denied');
        t.childExited();
        await flush();

        expect(t.supervisor.stop).toHaveBeenCalledTimes(1);
        expect(t.stderr.mock.calls[0]?.[0]).toContain('denied');
        expect(t.exit).toHaveBeenCalledWith(1);
    });

    it('still exits when closing the UI fails', async () => {
        const t = setup(
            vi.fn(async () => {
                throw new Error('renderer already destroyed');
            })
        );

        t.source.emit('uncaughtException', new Error('boom'));
        t.childExited();
        await flush();

        expect(t.exit).toHaveBeenCalledWith(1);
    });

    it('acts once and can be removed', async () => {
        const t = setup();

        t.source.emit('uncaughtException', new Error('first'));
        t.source.emit('uncaughtException', new Error('second'));
        t.childExited();
        await flush();
        expect(t.supervisor.stop).toHaveBeenCalledTimes(1);
        expect(t.exit).toHaveBeenCalledTimes(1);

        t.off();
        expect(t.source.listenerCount('uncaughtException')).toBe(0);
        expect(t.source.listenerCount('unhandledRejection')).toBe(0);
    });
});
