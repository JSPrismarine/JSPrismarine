import { describe, expect, it } from 'vitest';

import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type { World } from '../../world/World';
import SetLocaleHandler from './SetLocaleHandler';
import SetSkinPartsHandler from './SetSkinPartsHandler';

describe('SetSkinPartsHandler', () => {
    it('keeps the skin parts and shows them to every client that sees the player, its own included', () => {
        const player = stub<ReturnType<PlayerSession['getPlayer']>>({});
        const shown: string[] = [];
        const viewer = (name: string, sees: boolean) =>
            stub<PlayerSession>({
                tracks: (runtimeId) => sees && runtimeId === 7n,
                presenter: stub<PlayerSession['presenter']>({
                    showSkinParts: async (runtimeId, parts) => void shown.push(`${name} ${runtimeId} ${parts}`)
                })
            });
        const session = stub<PlayerSession>({
            runtimeId: 7n,
            hasPlayer: () => true,
            getPlayer: () => player,
            getWorld: () =>
                stub<World>({ getViewers: () => [viewer('own', true), viewer('near', true), viewer('far', false)] }),
            released: (sent) => void sent
        });

        new SetSkinPartsHandler().handle({ kind: 'setSkinParts', parts: 0x7e }, inputContext(session).context);

        expect(player.javaSkinParts).toBe(0x7e);
        expect(shown).toEqual(['own 7 126', 'near 7 126']);
    });

    it('does nothing for a player that left before the change applied', () => {
        const session = stub<PlayerSession>({ hasPlayer: () => false });

        expect(() =>
            new SetSkinPartsHandler().handle({ kind: 'setSkinParts', parts: 0x01 }, inputContext(session).context)
        ).not.toThrow();
    });
});

describe('SetLocaleHandler', () => {
    it("keeps the player's locale, which scripts read", () => {
        const player = stub<ReturnType<PlayerSession['getPlayer']>>({ locale: 'en_US' });
        const session = stub<PlayerSession>({ hasPlayer: () => true, getPlayer: () => player });

        new SetLocaleHandler().handle({ kind: 'setLocale', locale: 'sv_SE' }, inputContext(session).context);

        expect(player.locale).toBe('sv_SE');
    });
});
