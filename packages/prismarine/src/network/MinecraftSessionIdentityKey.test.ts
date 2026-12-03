import { describe, expect, it } from 'vitest';

import type { Logger } from '@jsprismarine/logger';
import { stub } from '../testing/stub.test.helper';
import MinecraftSession from './MinecraftSession';
import type { TransportConnection } from './transport/Transport';

/** A session over a transport that encrypts the wire itself, as NetherNet does. */
const sessionOver = (provesKey?: TransportConnection['provesKey']) =>
    new MinecraftSession(
        stub<TransportConnection>({
            id: 1,
            capabilities: { encrypted: true, reliableOrdered: true, maxFrameSize: 1024 },
            sendFrame: () => {},
            close: () => {},
            ...(provesKey === undefined ? {} : { provesKey })
        }),
        stub<Logger>({ isEnabled: () => false })
    );

describe('network', () => {
    describe('MinecraftSession.provesIdentityKey', () => {
        it('takes the key the transport says the client proved, and refuses another', async () => {
            const session = sessionOver(async (key) => key === 'proven');

            expect(await session.provesIdentityKey('proven')).toBe(true);
            expect(await session.provesIdentityKey('recorded')).toBe(false);
        });

        it('takes a login from a client that had no way to prove a key, as on a LAN join', async () => {
            expect(await sessionOver(async () => undefined).provesIdentityKey('any')).toBe(true);
        });

        it('refuses a login over an encrypted transport that cannot check keys at all', async () => {
            expect(await sessionOver().provesIdentityKey('any')).toBe(false);
        });
    });
});
