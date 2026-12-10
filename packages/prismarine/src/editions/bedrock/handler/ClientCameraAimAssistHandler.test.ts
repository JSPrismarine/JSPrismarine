import { describe, expect, it } from 'vitest';

import type { Logger } from '@jsprismarine/logger';
import { sessionContext } from '../../../testing/handlerContext.test.helper';
import { stub } from '../../../testing/stub.test.helper';
import type PlayerSession from '../../../player/PlayerSession';
import ClientCameraAimAssistPacket, {
    ClientCameraAimAssistAction
} from '@jsprismarine/protocol/bedrock/packet/ClientCameraAimAssistPacket';
import CameraAimAssistPacket, {
    CameraAimAssistAction
} from '@jsprismarine/protocol/bedrock/packet/CameraAimAssistPacket';
import PacketHandlerRegistry from '../../../network/PacketHandlerRegistry';
import { aimAssistAllowed, DEFAULT_AIM_ASSIST, setAimAssist } from '../aimAssist';
import ClientCameraAimAssistHandler from './ClientCameraAimAssistHandler';

describe('ClientCameraAimAssistPacket', () => {
    it('resolves to a handler in the registry', async () => {
        const registry = new PacketHandlerRegistry({
            getLogger: () => stub<Logger>({ debug: () => {}, verbose: () => {} })
        });
        await registry.enable();

        expect(registry.getHandler('ClientCameraAimAssistPacket')).toBeInstanceOf(ClientCameraAimAssistHandler);
    });

    /** A session that keeps what it is sent. */
    const sessionWith = (sent: unknown[]): PlayerSession =>
        stub<PlayerSession>({
            send: async (packet) => {
                sent.push(packet);
            },
            released: () => {}
        });

    const report = (session: PlayerSession, action: ClientCameraAimAssistAction, allowAimAssist: boolean): void =>
        new ClientCameraAimAssistHandler().handle(
            new ClientCameraAimAssistPacket({ cameraPresetId: 'minecraft:third_person', action, allowAimAssist }),
            sessionContext(session)
        );

    it('records whether the client allows aim assist and sends nothing for a set report', () => {
        const sent: unknown[] = [];
        const session = sessionWith(sent);

        report(session, ClientCameraAimAssistAction.SET_FROM_CAMERA_PRESET, true);

        expect(aimAssistAllowed(session)).toBe(true);
        expect(sent).toEqual([]);
    });

    it('answers a clear report with the player’s settings when the client allows aim assist', () => {
        const sent: unknown[] = [];
        const session = sessionWith(sent);
        setAimAssist(session, DEFAULT_AIM_ASSIST);

        report(session, ClientCameraAimAssistAction.CLEAR, true);

        const [answer] = sent;
        expect(answer).toBeInstanceOf(CameraAimAssistPacket);
        if (!(answer instanceof CameraAimAssistPacket)) return;
        expect(answer.getPacketData()?.action).toBe(CameraAimAssistAction.SET);
        expect(answer.getPacketData()?.presetId).toBe(DEFAULT_AIM_ASSIST.presetId);
    });

    it('answers a clear report with a clear when the client disallows aim assist', () => {
        const sent: unknown[] = [];
        const session = sessionWith(sent);
        setAimAssist(session, DEFAULT_AIM_ASSIST);

        report(session, ClientCameraAimAssistAction.CLEAR, false);

        const [answer] = sent;
        expect(answer).toBeInstanceOf(CameraAimAssistPacket);
        if (!(answer instanceof CameraAimAssistPacket)) return;
        expect(answer.getPacketData()?.action).toBe(CameraAimAssistAction.CLEAR);
        expect(aimAssistAllowed(session)).toBe(false);
    });
});
