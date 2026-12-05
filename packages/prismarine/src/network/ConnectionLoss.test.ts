import { describe, expect, it } from 'vitest';

import { ISSUES_URL, issueBody } from '../diagnostics/GitHubIssueReport';
import type { LostClient } from './ConnectionLoss';
import {
    ConnectionActivity,
    QUIET_MS,
    RETURNED_WITHIN_MS,
    connectionLossReport,
    warnConnectionLoss
} from './ConnectionLoss';
import type { ServerEnvironment } from './JoinFailure';

/** A connection's activity on a clock the test moves by hand. */
const activity = () => {
    let now = 1_000;
    const tracked = new ConnectionActivity(() => now);
    return { tracked, wait: (ms: number) => void (now += ms) };
};

const CLIENT: LostClient = {
    who: 'Steve (192.0.2.1:19132)',
    minecraftVersions: ['1.26.60'],
    protocolVersion: 2225,
    platform: 'IOS',
    transport: 'nethernet'
};

const ENVIRONMENT: ServerEnvironment = {
    version: '0.21.0',
    build: 'nightly',
    os: 'Darwin 25.0.0 (darwin arm64)',
    runtime: 'Node.js v26.4.0'
};

describe('ConnectionActivity', () => {
    it('explains a client that went quiet until the transport gave up, as a phone in the background does', () => {
        const { tracked, wait } = activity();
        tracked.heard();
        wait(12_600);

        expect(tracked.lossOf('disconnected')).toStrictEqual({ kind: 'quiet', quietMs: 12_600 });
    });

    it('explains nothing for a client that was sending until the connection closed', () => {
        const { tracked, wait } = activity();
        for (let tick = 0; tick < 100; tick++) {
            wait(50);
            tracked.heard();
        }

        expect(tracked.lossOf('disconnected')).toBeUndefined();
    });

    it('explains a client that came back from a quiet spell and then dropped the connection itself', () => {
        const { tracked, wait } = activity();
        wait(20_000);
        tracked.heard();
        wait(2_000);
        tracked.heard();

        expect(tracked.lossOf('disconnected')).toStrictEqual({
            kind: 'droppedAfterReturn',
            awayMs: 20_000,
            sinceMs: 2_000
        });
    });

    it('stops tying a drop to a quiet spell that ended long before it', () => {
        const { tracked, wait } = activity();
        wait(QUIET_MS);
        tracked.heard();
        for (let elapsed = 0; elapsed <= RETURNED_WITHIN_MS; elapsed += 1_000) {
            wait(1_000);
            tracked.heard();
        }

        expect(tracked.lossOf('disconnected')).toBeUndefined();
    });

    it('explains nothing once either side ended the connection on purpose', () => {
        for (const side of ['server', 'client'] as const) {
            const { tracked, wait } = activity();
            wait(30_000);
            tracked.endedBy(side);

            expect(tracked.lossOf('disconnected')).toBeUndefined();
        }
    });

    it('blames the client for a keep-alive it left unanswered while quiet, and the server for one it sent through', () => {
        const quiet = activity();
        quiet.wait(45_000);
        quiet.tracked.keepAliveTimedOut();
        quiet.tracked.endedBy('server');
        expect(quiet.tracked.lossOf('client disconnect')).toStrictEqual({ kind: 'quiet', quietMs: 45_000 });

        const sending = activity();
        sending.wait(45_000);
        sending.tracked.heard();
        sending.tracked.keepAliveTimedOut();
        sending.tracked.endedBy('server');
        expect(sending.tracked.lossOf('client disconnect')).toMatchObject({ kind: 'serverFault' });
    });

    it("blames the server for a NetherNet close its own side caused, whatever the client's traffic", () => {
        for (const reason of [
            'sendfailed',
            'badsegment:A NetherNet message on the unreliable channel must be one segment'
        ]) {
            const { tracked } = activity();
            tracked.heard();

            expect(tracked.lossOf(reason)).toMatchObject({ kind: 'serverFault' });
        }
        // The client falling behind on what it reads is not a server fault.
        const { tracked, wait } = activity();
        wait(QUIET_MS);
        expect(tracked.lossOf('sendbacklog')).toMatchObject({ kind: 'quiet' });
    });
});

describe('warnConnectionLoss', () => {
    /** The warnings logged for one loss. */
    const warned = (...args: Parameters<typeof warnConnectionLoss> extends [unknown, ...infer Rest] ? Rest : never) => {
        const lines: string[] = [];
        warnConnectionLoss({ warn: (message: string) => void lines.push(message) }, ...args);
        return lines;
    };

    it("warns about a loss on the client's side once, naming the player, with no link to report it", () => {
        for (const loss of [
            { kind: 'quiet', quietMs: 12_600 },
            { kind: 'droppedAfterReturn', awayMs: 20_000, sinceMs: 2_000 }
        ] as const) {
            const lines = warned(CLIENT, loss, 'disconnected');

            expect(lines).toHaveLength(1);
            expect(lines[0]).toContain(CLIENT.who);
            expect(lines[0]).not.toContain(ISSUES_URL);
        }
    });

    it('links a loss the server caused to a new issue', () => {
        const lines = warned(CLIENT, { kind: 'serverFault', summary: 'it broke', cause: 'It broke.' }, 'sendfailed');

        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain(`${ISSUES_URL}/new?`);
    });
});

describe('connectionLossReport', () => {
    it("describes the client and the server, and leaves out the player's name and address", () => {
        const report = connectionLossReport(
            CLIENT,
            { summary: 'it broke', cause: 'It broke.' },
            'sendfailed',
            ENVIRONMENT
        );

        expect(report.labels).toEqual(['Bug', 'Networking']);
        expect(report.title).toContain('it broke');
        const body = issueBody(report);
        expect(body).toContain('- Version: 1.26.60 (protocol 2225)');
        expect(body).toContain('- Platform: IOS');
        expect(body).toContain('- Transport: nethernet');
        expect(body).toContain('sendfailed');
        expect(body).toContain('- JSPrismarine: 0.21.0 (nightly)');
        expect(`${report.title}\n${body}`).not.toContain('Steve');
        expect(`${report.title}\n${body}`).not.toContain('192.0.2.1');
    });
});
