/**
 * Why a Bedrock player in play lost its connection when neither side said goodbye, read from when
 * the client last sent anything. A Bedrock client in play sends `PlayerAuthInput` every tick, so
 * a gap of seconds means the client stopped. That is what a phone does while the game is in the
 * background. The client's disconnect screen then shows a lost connection, the Terracotta code,
 * and the operator has nothing in the log to say why.
 *
 * The server logs a warning for each loss it can explain. When the server ended a connection the
 * client was still using, the fault is the server's, and the warning carries a link that opens a
 * GitHub issue.
 */
import type { Logger } from '@jsprismarine/logger';

import type { GitHubIssueReport } from '../diagnostics/GitHubIssueReport';
import { issueUrl } from '../diagnostics/GitHubIssueReport';
import { clientVersion, serverEnvironment, serverLines } from './JoinFailure';
import type { ServerEnvironment } from './JoinFailure';

/**
 * How long a client in play may go without sending before it counts as quiet, in milliseconds. At
 * twenty `PlayerAuthInput` packets a second, a live client is never near it.
 */
export const QUIET_MS = 5_000;

/**
 * How soon after a quiet spell ends a client may drop its connection for the drop to count as one
 * it made because it was away, in milliseconds.
 */
export const RETURNED_WITHIN_MS = 10_000;

/** Which side ended a connection on purpose, when one did. */
export type ConnectionEnd = 'server' | 'client';

/** A lost connection the server can explain. */
export type ConnectionLoss =
    /** The client stopped sending, and a timer on the server's side ended the connection. */
    | { readonly kind: 'quiet'; readonly quietMs: number }
    /** The client came back from a quiet spell and then dropped the connection itself. */
    | { readonly kind: 'droppedAfterReturn'; readonly awayMs: number; readonly sinceMs: number }
    /**
     * The server ended a connection the client was still using: `summary` for the issue title,
     * `cause` as one sentence.
     */
    | { readonly kind: 'serverFault'; readonly summary: string; readonly cause: string };

/**
 * NetherNet's reasons for a connection the server itself gave up on while the client could still
 * have been there: a send the WebRTC stack refused, or a segment the server could not reassemble.
 */
const SERVER_SIDE_REASONS = ['sendfailed', 'badsegment'];

/** Whether a transport's disconnect reason is one the server's side caused. */
const isServerSideReason = (reason: string): boolean =>
    SERVER_SIDE_REASONS.some((prefix) => reason === prefix || reason.startsWith(`${prefix}:`));

/** One connection's traffic from the client, as the loss is judged by. */
export class ConnectionActivity {
    private lastHeard: number;
    /** The last quiet spell that ended, and when it ended. */
    private lastQuiet: { readonly ms: number; readonly endedAt: number } | undefined;
    private keepAliveExpired = false;
    private end: ConnectionEnd | undefined;

    /** @param now - The time in milliseconds, on a clock that only moves forward. */
    public constructor(private readonly now: () => number = () => performance.now()) {
        this.lastHeard = now();
    }

    /** Takes a frame from the client. */
    public heard(): void {
        const now = this.now();
        const quietMs = now - this.lastHeard;
        if (quietMs >= QUIET_MS) this.lastQuiet = { ms: quietMs, endedAt: now };
        this.lastHeard = now;
    }

    /** Notes that the keep-alive gave up on the client, which the server then disconnects. */
    public keepAliveTimedOut(): void {
        this.keepAliveExpired = true;
    }

    /**
     * Notes the side that ends the connection on purpose: the server with a kick, the client with
     * a goodbye. The first one noted holds.
     */
    public endedBy(side: ConnectionEnd): void {
        this.end ??= side;
    }

    /**
     * Judges the loss, once the transport reports the connection closed.
     * @param reason - The reason the transport gives.
     * @returns What the loss was, or undefined for a close one side meant, or one this cannot
     *   explain.
     */
    public lossOf(reason: string): ConnectionLoss | undefined {
        const now = this.now();
        const quietMs = now - this.lastHeard;
        if (this.keepAliveExpired) {
            if (quietMs >= QUIET_MS) return { kind: 'quiet', quietMs };
            return {
                kind: 'serverFault',
                summary: 'the keep-alive disconnected a client that was still sending',
                cause: `The keep-alive disconnected a client that was still sending: it had sent something ${seconds(quietMs)} before, but answered none of the server's pings.`
            };
        }
        if (this.end !== undefined) return undefined;
        if (isServerSideReason(reason)) {
            return {
                kind: 'serverFault',
                summary: `NetherNet ended a live connection with ${reason.split(':')[0]}`,
                cause: `The server's NetherNet transport ended the connection with reason ${reason}, ${seconds(quietMs)} after the client last sent something.`
            };
        }
        if (quietMs >= QUIET_MS) return { kind: 'quiet', quietMs };
        const quiet = this.lastQuiet;
        if (quiet !== undefined && now - quiet.endedAt <= RETURNED_WITHIN_MS) {
            return { kind: 'droppedAfterReturn', awayMs: quiet.ms, sinceMs: now - quiet.endedAt };
        }
        return undefined;
    }
}

/** A duration for a log line, such as `12.6 s`. */
const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

/** The client a loss happened to, as its warning and its report describe it. */
export interface LostClient {
    /** The player's name and address, for the log line only. */
    readonly who: string;
    readonly minecraftVersions: readonly string[];
    readonly protocolVersion: number;
    /** The device the client runs on, when its login said. */
    readonly platform?: string;
    /** The transport the client connected over, such as `raknet` or `nethernet`. */
    readonly transport: string;
}

/**
 * The issue a loss the server caused files. It leaves out the player's name and address, since
 * the operator posts it in public.
 * @param client - The client.
 * @param fault - What went wrong.
 * @param reason - The reason the transport gave.
 * @param environment - Where the server runs, this server by default.
 * @returns The report.
 */
export const connectionLossReport = (
    client: LostClient,
    { summary, cause }: Pick<Extract<ConnectionLoss, { kind: 'serverFault' }>, 'summary' | 'cause'>,
    reason: string,
    environment: ServerEnvironment = serverEnvironment()
): GitHubIssueReport => {
    const lines = [
        '- Edition: Bedrock',
        `- Version: ${clientVersion(client)}`,
        ...(client.platform === undefined ? [] : [`- Platform: ${client.platform}`]),
        `- Transport: ${client.transport}`,
        `- Transport's disconnect reason: ${reason}`
    ];
    const version = client.minecraftVersions.at(-1) ?? `protocol ${client.protocolVersion}`;
    return {
        title: `Bug: Bedrock ${version} player lost their connection: ${summary}`,
        labels: ['Bug', 'Networking'],
        sections: [
            { heading: 'What happened', text: cause },
            { heading: 'Client', text: lines.join('\n') },
            { heading: 'Server', text: serverLines(environment).join('\n') },
            {
                heading: 'Steps to reproduce',
                text: 'Describe what the player was doing when they were disconnected, and attach your `config.json` if you changed it.'
            }
        ]
    };
};

/**
 * Logs a loss as a warning: what the client did, and, for one the server caused, a link that
 * opens a GitHub issue about it.
 * @param log - Where it is logged.
 * @param client - The client.
 * @param loss - The loss.
 * @param reason - The reason the transport gave.
 */
export const warnConnectionLoss = (
    log: Pick<Logger, 'warn'>,
    client: LostClient,
    loss: ConnectionLoss,
    reason: string
): void => {
    switch (loss.kind) {
        case 'quiet':
            log.warn(
                `${client.who} lost their connection after their client sent nothing for ${seconds(loss.quietMs)} ` +
                    `(${client.transport}: ${reason}). The client stopped, as a phone stops a game it puts in the ` +
                    'background or a device does when its network drops, and the server gave up waiting for it.'
            );
            return;
        case 'droppedAfterReturn':
            log.warn(
                `${client.who}'s client dropped its connection ${seconds(loss.sinceMs)} after it came back from ` +
                    `${seconds(loss.awayMs)} without sending (${client.transport}: ${reason}). The server still had the ` +
                    'connection open, so the client gave up on it, as one can after the game was in the background.'
            );
            return;
        case 'serverFault': {
            const url = issueUrl(connectionLossReport(client, loss, reason));
            log.warn(
                `${client.who} was disconnected because of a server error: ${loss.cause} ` +
                    'Please report it, so it can be fixed. This link opens a GitHub issue with the details filled in, ' +
                    `which you can read over before you submit it:\n${url}`
            );
            return;
        }
    }
};
