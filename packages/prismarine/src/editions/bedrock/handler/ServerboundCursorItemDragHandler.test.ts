import { describe, expect, it } from 'vitest';

import type { Logger } from '@jsprismarine/logger';
import { sessionContext } from '../../../testing/handlerContext.test.helper';
import { stub } from '../../../testing/stub.test.helper';
import { STEVE } from '../../../testing/sessionIdentity.test.helper';
import type PlayerSession from '../../../player/PlayerSession';
import ServerboundCursorItemDragPacket from '@jsprismarine/protocol/bedrock/packet/ServerboundCursorItemDragPacket';
import ServerboundCursorItemDragHandler from './ServerboundCursorItemDragHandler';
import * as Handlers from '../Handlers';

describe('ServerboundCursorItemDragHandler', () => {
    it('is registered for the packet in the play phase', () => {
        const handler = Object.values(Handlers).find(
            (entry) => entry.PacketName === new ServerboundCursorItemDragPacket().getName()
        );
        expect(handler).toBe(ServerboundCursorItemDragHandler);
        expect(new ServerboundCursorItemDragHandler().phases).toContain('play');
    });

    it('accepts both ends of a drag without touching the session', () => {
        let logged = 0;
        const log = stub<Logger>({ debug: () => void logged++ });
        const session = stub<PlayerSession>({ identity: STEVE });
        const handler = new ServerboundCursorItemDragHandler();

        // `CursorItemDragState` is not exported from the protocol package: Start is 0, Stop is 1.
        for (const state of [0, 1]) {
            const packet = Object.assign(new ServerboundCursorItemDragPacket(), { state });
            expect(() => handler.handle(packet, sessionContext(session, { log }))).not.toThrow();
        }
        expect(logged).toBe(2);
    });
});
