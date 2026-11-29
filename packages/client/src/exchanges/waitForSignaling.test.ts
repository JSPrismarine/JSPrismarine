import { describe, expect, it } from 'vitest';

import { waitForSignaling } from './waitForSignaling';

const ADDRESS = { host: '127.0.0.1', port: 29152 };

/** What `fetch` throws when the port refuses the connection. */
const refused = () => new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });

/** A manual clock: `sleep` moves it forward instead of waiting. */
const fakeClock = () => {
    let time = 0;
    return { now: () => time, sleep: async (ms: number) => void (time += ms) };
};

describe('waitForSignaling', () => {
    it('retries a refused connection until the endpoint answers', async () => {
        let attempts = 0;
        const probe = async () => {
            attempts++;
            if (attempts < 4) throw refused();
        };
        await waitForSignaling(ADDRESS, { timeoutMs: 10_000, probe, ...fakeClock() });
        expect(attempts).toBe(4);
    });

    it('gives up with the last refusal once the time runs out', async () => {
        let attempts = 0;
        const probe = async () => {
            attempts++;
            throw refused();
        };
        await expect(
            waitForSignaling(ADDRESS, { timeoutMs: 1000, intervalMs: 250, probe, ...fakeClock() })
        ).rejects.toMatchObject({ cause: { code: 'ECONNREFUSED' } });
        // Attempts at 0, 250, 500, 750 and 1000 ms.
        expect(attempts).toBe(5);
    });

    it('does not retry any other failure', async () => {
        let attempts = 0;
        const probe = async () => {
            attempts++;
            throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
        };
        await expect(waitForSignaling(ADDRESS, { timeoutMs: 10_000, probe, ...fakeClock() })).rejects.toMatchObject({
            cause: { code: 'ENOTFOUND' }
        });
        expect(attempts).toBe(1);
    });
});
