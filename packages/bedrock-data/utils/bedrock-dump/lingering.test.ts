import { describe, expect, it } from 'vitest';

import { timeWaitOn, waitForPortToClear } from './lingering.ts';

const HEADER =
    '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode';

// 29152 is 0x71E0. Rows: a TIME_WAIT on the port, a LISTEN on it, a TIME_WAIT on another port.
const TCP = [
    HEADER,
    '   0: 0100007F:71E0 0100007F:A1B2 06 00000000:00000000 03:00000F9A 00000000     0        0 0',
    '   1: 00000000:71E0 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1001        0 1',
    '   2: 0100007F:A1B2 0100007F:71E0 06 00000000:00000000 03:00000F9A 00000000     0        0 0'
].join('\n');

const TCP6 = [
    HEADER,
    '   0: 0000000000000000FFFF00000100007F:71E0 0000000000000000FFFF00000100007F:C001 06 00000000:00000000 03:00000F9A 00000000     0        0 0'
].join('\n');

describe('lingering connections', () => {
    it('counts only the TIME_WAIT sockets whose local port is the one asked about', () => {
        expect(timeWaitOn(TCP, 29152)).toBe(1);
        expect(timeWaitOn(TCP6, 29152)).toBe(1);
        expect(timeWaitOn(TCP, 19132)).toBe(0);
    });

    it('waits until none linger, and reports how many there were', async () => {
        const counts = [2, 1, 0];
        const slept: number[] = [];
        const first = await waitForPortToClear(29152, {
            timeoutMs: 60_000,
            count: async () => counts.shift(),
            sleep: async (ms) => {
                slept.push(ms);
            },
            now: () => 0
        });
        expect(first).toBe(2);
        expect(slept).toHaveLength(2);
    });

    it('fails when they outlast the timeout, and does not wait where they cannot be counted', async () => {
        let clock = 0;
        await expect(
            waitForPortToClear(29152, {
                timeoutMs: 1000,
                count: async () => 1,
                sleep: async (ms) => {
                    clock += ms;
                },
                now: () => clock
            })
        ).rejects.toThrow(/linger in TIME_WAIT on port 29152/);
        expect(await waitForPortToClear(29152, { timeoutMs: 1000, count: async () => undefined })).toBeUndefined();
    });
});
