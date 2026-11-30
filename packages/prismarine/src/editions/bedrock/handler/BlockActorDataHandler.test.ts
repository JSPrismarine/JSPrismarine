import type { Logger } from '@jsprismarine/logger';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import BlockActorDataPacket from '@jsprismarine/protocol/bedrock/packet/BlockActorDataPacket';
import BlockPos from '@jsprismarine/protocol/bedrock/structure/BlockPos';
import { describe, expect, it, vi } from 'vitest';

import type { HandlerServices } from '../../../player/context/HandlerContext';
import type PlayerSession from '../../../player/PlayerSession';
import { inputContext } from '../../../testing/handlerContext.test.helper';
import { STEVE } from '../../../testing/sessionIdentity.test.helper';
import { stub } from '../../../testing/stub.test.helper';
import BlockActorDataHandler from './BlockActorDataHandler';

/** A packet as a client sends it after writing a sign, with a color it has no say over. */
const packet = (id: string) => {
    const tags = new NBTTagCompound('');
    tags.addValue('id', new Types.StringVal(id));
    const front = new NBTTagCompound('FrontText');
    front.addValue('Text', new Types.StringVal('hello\nthere'));
    front.addValue('SignTextColor', new Types.NumberVal(0xffb02e26 | 0));
    tags.addValue('FrontText', front);
    const sent = new BlockActorDataPacket();
    // Stands in for the decode a received packet went through.
    Object.assign(sent, { packetData: { blockPosition: new BlockPos(1, 64, 2), actorDataTags: tags } });
    return sent;
};

const setup = () => {
    const handle = vi.fn();
    const verbose = vi.fn();
    const { context } = inputContext(stub<PlayerSession>({ identity: STEVE }), {
        log: stub<Logger>({ verbose }),
        services: { intents: stub<HandlerServices['intents']>({ handle }) }
    });
    return { handle, verbose, context };
};

describe('BlockActorDataHandler', () => {
    it("hands a sign's written text on as an edit, and nothing else of the compound", () => {
        const { handle, context } = setup();

        new BlockActorDataHandler().handle(packet('Sign'), context);

        expect(handle).toHaveBeenCalledExactlyOnceWith(
            { kind: 'editSign', position: { x: 1, y: 64, z: 2 }, front: 'hello\nthere', back: '' },
            context
        );
    });

    it('drops the compound of anything but a sign', () => {
        const { handle, verbose, context } = setup();

        new BlockActorDataHandler().handle(packet('Chest'), context);

        expect(handle).not.toHaveBeenCalled();
        expect(verbose).toHaveBeenCalledOnce();
    });
});
