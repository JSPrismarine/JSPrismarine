import { describe, expect, it, vi } from 'vitest';

const { raiseAdvancement, advancementSubject } = vi.hoisted(() => ({
    raiseAdvancement: vi.fn(),
    advancementSubject: vi.fn(() => ({ id: 'player-subject' }))
}));

vi.mock('./raise', () => ({ raiseAdvancement }));
vi.mock('./subject', () => ({ advancementSubject }));

import { advancementBrewedPotion } from './triggers';
import type { AdvancementPlayer } from './triggers';
import { stub } from '../testing/stub.test.helper';
import type Server from '../Server';
import type { Item } from '../item/Item';

describe('advancementBrewedPotion', () => {
    it('raises brewed_potion with the taken potion stack', () => {
        raiseAdvancement.mockClear();
        advancementSubject.mockClear();

        const player = stub<AdvancementPlayer>({
            getServer: () =>
                stub<Server>({
                    getContent: () =>
                        ({ advancements: { listensFor: (t: string) => t === 'brewed_potion' } }) as unknown as ReturnType<
                            Server['getContent']
                        >
                })
        });
        const stack = { name: 'minecraft:potion', count: 1 };
        const potion = stub<Item>({
            asPredicateStack: () => stack
        });

        advancementBrewedPotion(player, potion);

        expect(advancementSubject).toHaveBeenCalledWith(player);
        expect(raiseAdvancement).toHaveBeenCalledWith(player, 'brewed_potion', {
            player: { id: 'player-subject' },
            potion: stack
        });
    });

    it('does nothing when no advancement listens for brewed_potion', () => {
        raiseAdvancement.mockClear();
        advancementSubject.mockClear();

        const player = stub<AdvancementPlayer>({
            getServer: () =>
                stub<Server>({
                    getContent: () =>
                        ({ advancements: { listensFor: () => false } }) as unknown as ReturnType<Server['getContent']>
                })
        });
        const potion = stub<Item>({
            asPredicateStack: () => ({ name: 'minecraft:potion' })
        });

        advancementBrewedPotion(player, potion);

        expect(advancementSubject).not.toHaveBeenCalled();
        expect(raiseAdvancement).not.toHaveBeenCalled();
    });
});
