// @module-tag integration

/**
 * A Bedrock client at a loom, through the `ItemStackRequest` a retail client sends: it puts a banner
 * and a dye in the loom, names a pattern by Bedrock's short code, spends one of each and takes the
 * patterned banner. The loom's patterns read the Java vanilla datapack's tags, which only the
 * real-data job has.
 */
import { Vector3 } from '@jsprismarine/math';
import { ContainerUiId, ItemStackRequestActionType } from '@jsprismarine/protocol';
import type { ItemStackRequest, ItemStackRequestSlotInfo } from '@jsprismarine/protocol';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** A slot as a request names it: a slot of the player's inventory unless another container is named. */
const slot = (slotId: number, containerId = ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY): ItemStackRequestSlotInfo => ({
    container: { containerId, dynamicId: null },
    slotId,
    stackNetId: 0
});

/** Moves one item from the player's slot into one of the loom's. */
const placeIn = (requestId: number, from: number, containerId: number): ItemStackRequest => ({
    requestId,
    actions: [
        { type: ItemStackRequestActionType.PLACE, count: 1, source: slot(from), destination: slot(0, containerId) }
    ],
    filterStrings: [],
    filterStringCause: 0
});

describe('bedrock-loom', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let weaver: LoopbackPlayer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({ name: 'bedrock-loom' });
        weaver = await loopback.join('Weaver');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /** Sends the client's requests, in one `ItemStackRequest`. */
    const request = (...requests: ItemStackRequest[]) =>
        weaver.client.getSession().send(Object.assign(new ItemStackRequestPacket(), { requests }));

    /** The patterned banner request: the named pattern, its two consume steps, and the result to `to`. */
    const craftAndTake = (
        requestId: number,
        patternId: string,
        to: number,
        before: ItemStackRequest['actions'] = []
    ) => ({
        requestId,
        actions: [
            { type: ItemStackRequestActionType.CRAFTING_LOOM, patternId, repetitions: 1 },
            ...before,
            {
                type: ItemStackRequestActionType.CRAFTING_CONSUME_INPUT,
                count: 1,
                source: slot(0, ContainerUiId.LOOM_INPUT_CONTAINER)
            },
            {
                type: ItemStackRequestActionType.CRAFTING_CONSUME_INPUT,
                count: 1,
                source: slot(0, ContainerUiId.LOOM_DYE_CONTAINER)
            },
            {
                type: ItemStackRequestActionType.PLACE,
                count: 1,
                source: slot(0, ContainerUiId.CREATED_OUTPUT),
                destination: slot(to)
            }
        ],
        filterStrings: [],
        filterStringCause: 0
    });

    /**
     * Empties the player's inventory, gives it two banners in slot 0 and two red dyes in slot 1,
     * and opens a new loom at `x`, so each test starts from the same place.
     */
    const freshLoom = async (x: number) => {
        const session = weaver.session()!;
        const inventory = session.getPlayer().getInventory().container('inventory');
        await loopback.command('clear Weaver');
        expect((await loopback.command('give Weaver banner 2')).ran).toBe(true);
        expect((await loopback.command('give Weaver red_dye 2')).ran).toBe(true);
        await loopback.until(() => inventory.get(1) !== null, 'the banner and the dye never came');
        // Beside the player, since a screen works only within 8 blocks of its block.
        const feet = session.getPlayer().getPosition();
        const at = new Vector3(Math.floor(feet.getX()) + x - 4, Math.floor(feet.getY()), Math.floor(feet.getZ()) + 2);
        expect((await loopback.command(`setblock ${at.getX()} ${at.getY()} ${at.getZ()} loom`)).ran).toBe(true);
        const open = await session.openBlockContainer(at, 'minecraft:loom');
        if (open === undefined) throw new Error('the loom never opened');
        return { inventory, open };
    };

    it('puts the named pattern on a banner in the dye color, spending one banner and one dye', async () => {
        const { inventory, open } = await freshLoom(2);

        await request(
            placeIn(-1, 0, ContainerUiId.LOOM_INPUT_CONTAINER),
            placeIn(-3, 1, ContainerUiId.LOOM_DYE_CONTAINER),
            craftAndTake(-5, 'bs', 9)
        );

        await loopback.until(() => inventory.get(9) !== null, 'the patterned banner never reached the inventory');
        expect(inventory.get(9)?.getComponents()['minecraft:banner_patterns']).toEqual([
            { pattern: 'minecraft:stripe_bottom', color: 'red' }
        ]);
        expect(open.inputs.map((item) => item?.getAmount() ?? 0)).toEqual([0, 0, 0]);
        expect([inventory.get(0)?.getAmount(), inventory.get(1)?.getAmount()]).toEqual([1, 1]);
    });

    it('spends the banner and the dye itself for a request that names no consume steps, and refuses a pattern it does not offer', async () => {
        const { inventory, open } = await freshLoom(4);
        const take = (requestId: number, patternId: string): ItemStackRequest => ({
            requestId,
            actions: [
                { type: ItemStackRequestActionType.CRAFTING_LOOM, patternId, repetitions: 1 },
                {
                    type: ItemStackRequestActionType.PLACE,
                    count: 1,
                    source: slot(0, ContainerUiId.CREATED_OUTPUT),
                    destination: slot(10)
                }
            ],
            filterStrings: [],
            filterStringCause: 0
        });

        // The Flower Charge needs its pattern item, which the loom does not hold.
        await request(
            placeIn(-7, 0, ContainerUiId.LOOM_INPUT_CONTAINER),
            placeIn(-9, 1, ContainerUiId.LOOM_DYE_CONTAINER),
            take(-11, 'flo')
        );
        await loopback.until(() => open.inputs[1] !== null, 'the dye never went into the loom');
        expect(inventory.get(10)).toBeNull();

        await request(take(-13, 'ts'));
        await loopback.until(() => inventory.get(10) !== null, 'the patterned banner never reached the inventory');
        expect(inventory.get(10)?.getComponents()['minecraft:banner_patterns']).toEqual([
            { pattern: 'minecraft:stripe_top', color: 'red' }
        ]);
        expect(open.inputs.map((item) => item?.getAmount() ?? 0)).toEqual([0, 0, 0]);
    });

    it('refuses a craft whose banner is swapped for another before its consume step pays for it', async () => {
        const { inventory, open } = await freshLoom(6);
        // A banner with one pattern, made the honest way, then put back in the loom with a dye.
        await request(
            placeIn(-15, 0, ContainerUiId.LOOM_INPUT_CONTAINER),
            placeIn(-17, 1, ContainerUiId.LOOM_DYE_CONTAINER),
            craftAndTake(-19, 'bs', 9),
            placeIn(-21, 9, ContainerUiId.LOOM_INPUT_CONTAINER),
            placeIn(-23, 1, ContainerUiId.LOOM_DYE_CONTAINER)
        );
        await loopback.until(() => open.inputs[1] !== null, 'the second dye never went into the loom');
        const patterned = open.inputs[0]?.getComponents()['minecraft:banner_patterns'];
        expect(patterned).toEqual([{ pattern: 'minecraft:stripe_bottom', color: 'red' }]);

        // The patterned banner traded for the plain one, which the consume step then spends.
        const swap = {
            type: ItemStackRequestActionType.SWAP,
            source: slot(0, ContainerUiId.LOOM_INPUT_CONTAINER),
            destination: slot(0)
        };
        await request(craftAndTake(-25, 'ts', 10, [swap]));
        await loopback.tick(5);

        expect(inventory.get(10)).toBeNull();
        expect(open.inputs[0]?.getComponents()['minecraft:banner_patterns']).toEqual(patterned);
        expect(inventory.get(0)?.getComponents()['minecraft:banner_patterns']).toBeUndefined();
    });
});
