import { randomBytes } from 'node:crypto';

import { encodeLanAdvertisement, lanAdvertisementOf } from '@jsprismarine/nethernet';

import type { ServerStatus } from '../ServerStatus';
import { netherNetStatusOf } from './netherNetStatusOf';

/** Where the advertisement goes: the NetherNet server, which answers discovery requests with it. */
export interface LanAdvertisementTarget {
    setAdvertisement(advertisement: (client: string) => Buffer): void;
}

/** A nonce like the one Bedrock Dedicated Server advertises: 64 random bits in hex. */
export const lanNonce = (): string => randomBytes(8).readBigUInt64BE().toString(16);

/**
 * Answers LAN discovery with the server status as it is when a client asks, and with that client's
 * next MOTD when the MOTDs rotate.
 * @param target - The NetherNet server answering discovery.
 * @param status - The status every transport advertises.
 * @param onlineMode - Whether the server requires Xbox Live sign-in.
 * @param nonce - This server start's token.
 */
export const advertiseOnLan = (
    target: LanAdvertisementTarget,
    status: Pick<ServerStatus, 'perClient'>,
    onlineMode: boolean,
    nonce: string = lanNonce()
): void => {
    const statusFor = status.perClient();
    target.setAdvertisement((client) =>
        encodeLanAdvertisement(lanAdvertisementOf(netherNetStatusOf(statusFor(client)), onlineMode, nonce))
    );
};
