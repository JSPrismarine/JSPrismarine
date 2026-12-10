import { once } from 'node:events';
import { describe, expect, it } from 'vitest';

import { DEFAULT_MAX_BUFFERED_BYTES } from './Connection';
import type { Connection } from './Connection';
import { NetherNetClient } from './NetherNetClient';
import { NetherNetServer } from './NetherNetServer';
import { SignalType } from './protocol/Signal';
import { loadDriver, nativeAvailable } from './testing/nativeDriver.test.helper';
import type { PeerConfig } from './WebRtcDriver';

const LOOPBACK: PeerConfig = { bindAddress: '127.0.0.1' };
const MESSAGE_BYTES = 10_000;
/**
 * The most a run sends while waiting for the channel to report bytes it holds back. Kept well
 * under the connection's own send backlog limit, past which it would close for that instead.
 */
const MAX_SEND_BYTES = DEFAULT_MAX_BUFFERED_BYTES / 4;
/** How much more a run sends once the channel holds bytes back, so it still holds some at the close. */
const MESSAGES_AFTER_BUFFERED = 100;

describe.skipIf(!nativeAvailable())('closing a NetherNet connection', async () => {
    const driver = await loadDriver();

    /**
     * Sends from the server until the reliable channel holds bytes it has not handed to the
     * network yet, then a burst more, and closes at once, as a kick does. Counts what the
     * client got. `buffered` is false when the channel never held anything back within
     * {@link MAX_SEND_BYTES}, so the run checked nothing.
     */
    const sendThenClose = async (): Promise<{ sent: number; received: number; buffered: boolean }> => {
        const server = new NetherNetServer({ driver, peerConfig: () => LOOPBACK });
        const opened = once(server, 'openConnection') as Promise<[Connection]>;
        const client: NetherNetClient = new NetherNetClient({
            driver,
            peerConfig: LOOPBACK,
            signal: (signal) => {
                if (signal.type === SignalType.ConnectRequest)
                    void server.handleOffer(signal, (reply) => client.handleSignal(reply));
            }
        });
        let received = 0;
        client.on('encapsulated', (message: Buffer) => {
            received += message.byteLength;
        });
        const disconnected = once(client, 'disconnect');
        await client.connect();
        const [connection] = await opened;
        const payload = Buffer.alloc(MESSAGE_BYTES, 1);

        // All in one turn of the event loop, so nothing the client reads frees the channel
        // between the sends; the channel holds bytes back once the transport's window is full.
        let sent = 0;
        while (sent < MAX_SEND_BYTES && (connection.reliable?.bufferedAmount ?? 0) === 0) {
            connection.send(payload);
            sent += MESSAGE_BYTES;
        }
        const buffered = (connection.reliable?.bufferedAmount ?? 0) > 0;
        for (let index = 0; buffered && index < MESSAGES_AFTER_BUFFERED; index++) {
            connection.send(payload);
            sent += MESSAGE_BYTES;
        }
        // No drain: the channels, then the peer connection, at once.
        connection.close('Kicked');
        await disconnected;
        server.close();
        return { sent, received, buffered };
    };

    it('delivers every byte sent before a close, with nothing waited for', async (context) => {
        const runs = [];
        for (let run = 0; run < 3; run++) runs.push(await sendThenClose());

        // A run whose channel never held bytes back closed an idle connection, which is not
        // what this checks.
        if (!runs.some((run) => run.buffered)) context.skip();
        for (const run of runs) expect(run.received).toBe(run.sent);
    }, 120_000);
});
