import { describe, expect, it } from 'vitest';

import { KeepAlive, RoundTripTime } from './KeepAlive';

/** A keep-alive on a timer the test fires by hand, recording what it does. */
const keepAlive = (intervalMs = 15_000, timeoutMs?: number) => {
    const did: string[] = [];
    let fire: (() => void) | undefined;
    let next = 0n;
    const pings = new KeepAlive({
        intervalMs,
        ...(timeoutMs === undefined ? {} : { timeoutMs }),
        ping: (id) => void did.push(`ping ${id}`),
        timedOut: () => void did.push('timed out'),
        idOf: () => ++next,
        timer: (run) => {
            fire = run;
            return () => {
                fire = undefined;
                did.push('stopped');
            };
        }
    });
    return { did, pings, tick: () => fire?.() };
};

describe('KeepAlive', () => {
    it('pings each interval while the client answers', () => {
        const { did, pings, tick } = keepAlive();

        pings.start();
        tick();
        pings.answered(1n);
        tick();

        expect(did).toEqual(['ping 1', 'ping 2']);
    });

    it('disconnects a client that leaves a ping unanswered until the next is due, and stops', () => {
        const { did, pings, tick } = keepAlive();

        pings.start();
        tick();
        tick();
        tick();

        expect(did).toEqual(['ping 1', 'stopped', 'timed out']);
    });

    it('waits out a longer timeout without pinging again, and keeps a client that answers within it', () => {
        const { did, pings, tick } = keepAlive(15_000, 45_000);

        pings.start();
        tick();
        tick();
        tick();
        pings.answered();
        tick();

        expect(did).toEqual(['ping 1', 'ping 2']);
    });

    it('disconnects a client that leaves a ping unanswered for a longer timeout', () => {
        const { did, pings, tick } = keepAlive(15_000, 45_000);

        pings.start();
        tick();
        tick();
        tick();
        expect(did).toEqual(['ping 1']);
        tick();

        expect(did).toEqual(['ping 1', 'stopped', 'timed out']);
    });

    it('rounds a timeout up to whole intervals, and treats one shorter than the interval as one', () => {
        const rounded = keepAlive(15_000, 20_000);
        rounded.pings.start();
        rounded.tick();
        rounded.tick();
        expect(rounded.did).toEqual(['ping 1']);
        rounded.tick();
        expect(rounded.did).toEqual(['ping 1', 'stopped', 'timed out']);

        const short = keepAlive(15_000, 1_000);
        short.pings.start();
        short.tick();
        short.tick();
        expect(short.did).toEqual(['ping 1', 'stopped', 'timed out']);
    });

    it('takes an answer only for the ping it names, or any answer when it names none', () => {
        const { did, pings, tick } = keepAlive();

        pings.start();
        tick();
        pings.answered(9n);
        tick();

        expect(did).toEqual(['ping 1', 'stopped', 'timed out']);

        const other = keepAlive();
        other.pings.start();
        other.tick();
        other.pings.answered();
        other.tick();

        expect(other.did).toEqual(['ping 1', 'ping 2']);
    });

    it('sends nothing for an interval of 0', () => {
        const { did, pings, tick } = keepAlive(0);

        pings.start();
        tick();

        expect(did).toEqual([]);
    });

    it('measures each answered ping and smooths the samples as vanilla Java does', () => {
        let clock = 1000;
        let fire: (() => void) | undefined;
        let next = 0n;
        const roundTrip = new RoundTripTime();
        const pings = new KeepAlive({
            intervalMs: 15_000,
            ping: () => {},
            timedOut: () => {},
            idOf: () => ++next,
            timer: (run) => {
                fire = run;
                return () => {};
            },
            roundTrip,
            now: () => clock
        });

        pings.start();
        expect(roundTrip.milliseconds()).toBeUndefined();
        fire?.();
        clock += 80;
        pings.answered(1n);
        expect(roundTrip.milliseconds()).toBe(80);

        fire?.();
        clock += 40;
        // An answer naming another ping is not a sample.
        pings.answered(7n);
        expect(roundTrip.milliseconds()).toBe(80);
        pings.answered(2n);
        expect(roundTrip.milliseconds()).toBe(70);
    });

    it('measures nothing from an answer that names no ping', () => {
        const roundTrip = new RoundTripTime();
        let fire: (() => void) | undefined;
        const pings = new KeepAlive({
            intervalMs: 15_000,
            ping: () => {},
            timedOut: () => {},
            timer: (run) => {
                fire = run;
                return () => {};
            },
            roundTrip,
            now: () => 0
        });

        pings.start();
        fire?.();
        pings.answered();

        expect(roundTrip.milliseconds()).toBeUndefined();
    });

    it('gives a client its whole timeout, and measures its answer, from when a waiting ping left', async () => {
        let clock = 1000;
        let fire: (() => void) | undefined;
        let next = 0n;
        const did: string[] = [];
        const leaving: PromiseWithResolvers<void>[] = [];
        const roundTrip = new RoundTripTime();
        const pings = new KeepAlive({
            intervalMs: 15_000,
            ping: (id) => {
                did.push(`ping ${id}`);
                const ping = Promise.withResolvers<void>();
                leaving.push(ping);
                return ping.promise;
            },
            timedOut: () => void did.push('timed out'),
            idOf: () => ++next,
            timer: (run) => {
                fire = run;
                return () => {
                    fire = undefined;
                };
            },
            roundTrip,
            now: () => clock
        });
        const leave = async (index: number) => {
            leaving[index]?.resolve();
            await leaving[index]?.promise;
        };

        pings.start();
        fire?.();
        // Two intervals pass while the ping waits behind a chunk, which the client cannot answer for.
        fire?.();
        fire?.();
        clock += 30_000;
        await leave(0);
        clock += 80;
        pings.answered(1n);
        expect([did, roundTrip.milliseconds()]).toEqual([['ping 1'], 80]);

        fire?.();
        await leave(1);
        // The rest of the interval it left in, then a whole one.
        fire?.();
        expect(did).toEqual(['ping 1', 'ping 2']);
        fire?.();
        expect(did).toEqual(['ping 1', 'ping 2', 'timed out']);
    });
});
