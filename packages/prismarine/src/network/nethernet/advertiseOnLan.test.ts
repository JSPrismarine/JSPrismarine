import { describe, expect, it } from 'vitest';

import { decodeLanAdvertisement } from '@jsprismarine/nethernet';

import { ServerStatus } from '../ServerStatus';
import { advertiseOnLan, lanNonce } from './advertiseOnLan';

const serverStatus = () =>
    new ServerStatus({
        motd: 'Hello',
        levelName: 'JSPrismarine',
        onlinePlayers: 0,
        maxPlayers: 20,
        protocol: 2193,
        version: '1.26.51',
        gamemode: 'survival'
    });

describe('network/nethernet/advertiseOnLan', () => {
    it('answers each request with the status of the moment, negative counts and the next MOTD included', () => {
        const status = serverStatus();
        let answer: ((client: string) => Buffer) | undefined;
        advertiseOnLan({ setAdvertisement: (advertisement) => void (answer = advertisement) }, status, true, 'n');
        const ask = () => decodeLanAdvertisement(answer!('192.168.1.5'));

        expect(ask()).toMatchObject({ motd: 'Hello', levelName: 'JSPrismarine', playerCount: 0, nonce: 'n' });

        status.override(
            {},
            {
                motd: { motds: ['one', 'two'], order: 'in-order' },
                onlinePlayers: -2_147_483_648,
                maxPlayers: -1
            }
        );
        expect([ask(), ask()]).toMatchObject([
            { motd: 'one', playerCount: -2_147_483_648, maxPlayers: -1 },
            { motd: 'two' }
        ]);
    });

    it('makes nonces of up to 16 hex digits that differ between starts', () => {
        const nonces = new Set(Array.from({ length: 8 }, lanNonce));

        expect(nonces.size).toBe(8);
        for (const nonce of nonces) expect(nonce).toMatch(/^[0-9a-f]{1,16}$/);
    });
});
