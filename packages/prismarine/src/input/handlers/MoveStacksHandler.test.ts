import { describe, expect, it } from 'vitest';

import CraftingInput from '../../crafting/CraftingInput';
import HumanInventory from '../../inventory/HumanInventory';
import type { StackAnswer, StackRequest, StackSlot } from '../../inventory/stackRequest';
import { Item } from '../../item/Item';
import type { HandlerLog } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type { World } from '../../world/World';
import MoveStacksHandler from './MoveStacksHandler';

/** A slot of the player's main inventory, labeled as a client numbering it from 100 would. */
const inventorySlot = (index: number): StackSlot => ({
    store: 'inventory',
    index,
    label: { container: 1, slot: 100 + index }
});

/** The cursor. */
const cursor: StackSlot = { store: 'cursor', index: 0, label: { container: 2, slot: 0 } };

/** A player with stone in slot 0, whose presenter keeps the answers it is shown. */
const scene = () => {
    const inventory = new HumanInventory();
    inventory.container('inventory').set(0, new Item({ name: 'minecraft:stone', count: 10 }));
    const shown: { answer: StackAnswer; counts: (number | null)[] }[][] = [];
    const session = stub<PlayerSession>({
        getPlayer: () => stubPlayerPort({ getInventory: () => inventory, getCraftingInput: () => new CraftingInput() }),
        getOpenBlockContainer: () => undefined,
        getWorld: () => stub<World>({ dropFromPlayer: async () => {} }),
        presenter: stub<SessionPresenter>({
            answerStackRequests: () => {
                const answers: { answer: StackAnswer; counts: (number | null)[] }[] = [];
                return {
                    // Read now, as the contract asks: the counts are the request's own.
                    add: (answer) =>
                        void answers.push({
                            answer,
                            counts: answer.slots.map(({ item }) => item?.getAmount() ?? null)
                        }),
                    show: async () => void shown.push(answers)
                };
            }
        })
    });
    const run = async (requests: StackRequest[]) => {
        const { context, settled } = inputContext(session, { log: stub<HandlerLog>({ debug: () => {} }) });
        new MoveStacksHandler().handle({ kind: 'moveStacks', requests, names: { station: [], grid: 0 } }, context);
        await settled();
    };
    return { inventory, shown, run };
};

describe('MoveStacksHandler', () => {
    it('applies each request all or nothing and shows every answer at once, in order', async () => {
        const { inventory, shown, run } = scene();

        await run([
            {
                id: -1,
                steps: [
                    { kind: 'move', from: inventorySlot(0), to: cursor, count: 4 },
                    { kind: 'refuse', reason: 'a step the decoder could not read' }
                ]
            },
            { id: -3, steps: [{ kind: 'move', from: inventorySlot(0), to: inventorySlot(5), count: 3 }] }
        ]);

        // The first request's move was put back; the second's stands.
        expect(inventory.container('cursor').get(0)).toBeNull();
        expect(inventory.container('inventory').get(0)?.getAmount()).toBe(7);
        expect(inventory.container('inventory').get(5)?.getAmount()).toBe(3);

        expect(shown).toHaveLength(1);
        expect(shown[0]?.map(({ answer }) => [answer.id, answer.accepted])).toEqual([
            [-1, false],
            [-3, true]
        ]);
        // Each slot under the name the request gave it, in the order the request touched them.
        expect(shown[0]?.[1]?.answer.slots.map(({ label }) => label)).toEqual([
            { container: 1, slot: 100 },
            { container: 1, slot: 105 }
        ]);
        expect(shown[0]?.[1]?.counts).toEqual([7, 3]);
    });

    it('refuses a step that moves what is not there, and changes nothing', async () => {
        const { inventory, shown, run } = scene();

        await run([{ id: -5, steps: [{ kind: 'move', from: inventorySlot(1), to: cursor }] }]);

        expect(inventory.container('inventory').get(0)?.getAmount()).toBe(10);
        expect(shown[0]?.map(({ answer }) => answer.accepted)).toEqual([false]);
    });
});
