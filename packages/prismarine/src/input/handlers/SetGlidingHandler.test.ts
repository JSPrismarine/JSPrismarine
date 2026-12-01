import { describe, expect, it } from 'vitest';

import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stub } from '../../testing/stub.test.helper';
import SetGlidingHandler from './SetGlidingHandler';

describe('SetGlidingHandler', () => {
    it('sets the glide through the session, handing its sends to the step', async () => {
        const glides: boolean[] = [];
        const session = stub<PlayerSession>({ setGliding: async (gliding) => void glides.push(gliding) });
        const { context, outputs, settled } = inputContext(session);

        new SetGlidingHandler().handle({ kind: 'setGliding', gliding: true }, context);
        await settled();

        expect(glides).toEqual([true]);
        expect(outputs).toHaveLength(1);
    });
});
