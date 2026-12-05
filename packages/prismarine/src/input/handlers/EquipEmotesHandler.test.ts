import { describe, expect, it } from 'vitest';

import type { Logger } from '@jsprismarine/logger';
import SessionManager from '../../SessionManager';
import type { HandlerServices } from '../../player/context/HandlerContext';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { STEVE } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import EquipEmotesHandler from './EquipEmotesHandler';

/** A session with runtime id `runtimeId` whose presenter records the emote lists it is shown. */
const watcher = (runtimeId: bigint) => {
    const shown: { readonly runtimeId: bigint; readonly emotes: readonly string[] }[] = [];
    const presenter = stub<SessionPresenter>({
        showEquippedEmotes: async (owner, emotes) => void shown.push({ runtimeId: owner, emotes })
    });
    return { session: stub<PlayerSession>({ runtimeId, identity: STEVE, presenter }), shown };
};

/** The sender, runtime id 7, and two other players, on a server that has announced nothing. */
const setup = () => {
    const logged: string[] = [];
    const log = stub<Logger>({ debug: (...message) => void logged.push(String(message[0] ?? '')) });
    const sender = watcher(7n);
    const near = watcher(8n);
    const far = watcher(9n);
    const manager = new SessionManager();
    const { context, outputs } = inputContext(sender.session, {
        log,
        services: {
            sessions: stub<HandlerServices['sessions']>({
                getSessions: () => [sender.session, near.session, far.session],
                announceEmotes: (emotes) => manager.announceEmotes(emotes)
            })
        }
    });
    return { logged, context, outputs, sender, others: [near, far], manager };
};

describe('input/handlers/EquipEmotesHandler', () => {
    it('shows every other player only the pieces the server had not announced, never the sender', async () => {
        const { context, outputs, sender, others, manager, logged } = setup();
        manager.announceEmotes(['known']);

        new EquipEmotesHandler().handle({ kind: 'equipEmotes', emotes: ['known', 'new', 'new', 'other'] }, context);
        await Promise.all(outputs);

        for (const { shown } of others) expect(shown).toEqual([{ runtimeId: 7n, emotes: ['new', 'other'] }]);
        expect(sender.shown).toEqual([]);
        expect(logged).toEqual(['Steve equipped 4 emotes, 2 new']);
    });

    it('shows nobody a list whose every piece was announced before, or an empty one', () => {
        const { context, outputs, manager } = setup();
        manager.announceEmotes(['known']);

        new EquipEmotesHandler().handle({ kind: 'equipEmotes', emotes: ['known'] }, context);
        new EquipEmotesHandler().handle({ kind: 'equipEmotes', emotes: [] }, context);

        expect(outputs).toHaveLength(0);
    });
});
