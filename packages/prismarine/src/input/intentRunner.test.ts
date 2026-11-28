import { describe, expect, it } from 'vitest';

import type ClientConnection from '../network/ClientConnection';
import type PacketHandlerRegistry from '../network/PacketHandlerRegistry';
import type PlayerSession from '../player/PlayerSession';
import type Server from '../Server';
import { STEVE } from '../testing/sessionIdentity.test.helper';
import { stub } from '../testing/stub.test.helper';
import { InputQueue } from './InputQueue';
import type { Intent, IntentKind } from './Intent';
import type { IntentHandlerRegistry } from './IntentHandlerRegistry';
import { intentRunnerOf } from './intentRunner';

/** A server whose intent handlers record each intent they apply. */
const recordingServer = (applied: IntentKind[]) => {
    const intents = stub<IntentHandlerRegistry>({
        handle: (intent: Intent<IntentKind>) => {
            applied.push(intent.kind);
            return undefined;
        }
    });
    const registry = stub<PacketHandlerRegistry>({ getIntentHandlers: () => intents });
    return stub<Server>({ getTick: () => 0, getPacketHandlerRegistry: () => registry });
};

describe('input/intentRunner', () => {
    it('drops an input-lane intent whose player left between its hold and the input step', async () => {
        const applied: IntentKind[] = [];
        const inputs = new InputQueue();
        const run = intentRunnerOf(recordingServer(applied), inputs, (error) => {
            throw error;
        });
        let present = true;
        const connection = stub<ClientConnection>();
        const session = stub<PlayerSession>({
            identity: STEVE,
            hasPlayer: () => present,
            getConnection: () => connection
        });

        const held = run(session, { kind: 'setSprinting', sprinting: true });
        present = false;
        inputs.admit();

        await expect(held).resolves.toBeUndefined();
        expect(applied).toEqual([]);
    });

    it('applies an input-lane intent whose player is still there', async () => {
        const applied: IntentKind[] = [];
        const inputs = new InputQueue();
        const run = intentRunnerOf(recordingServer(applied), inputs, (error) => {
            throw error;
        });
        const connection = stub<ClientConnection>();
        const session = stub<PlayerSession>({
            identity: STEVE,
            hasPlayer: () => true,
            getConnection: () => connection
        });

        const held = run(session, { kind: 'setSprinting', sprinting: true });
        inputs.admit();

        await held;
        expect(applied).toEqual(['setSprinting']);
    });
});
