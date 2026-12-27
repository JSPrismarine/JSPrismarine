import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { Gametype } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import type { BlockEntityData } from '../../content/world/adapter';
import { buildServerContent } from '../../content/ServerContent';
import type { ServerContent } from '../../content/ServerContent';
import { fixtureContentOptions } from '../../content/testing';
import HumanInventory from '../../inventory/HumanInventory';
import { Item } from '../../item/Item';
import type PlayerSession from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { STEVE } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type { World } from '../../world/World';
import PickBlockHandler from './PickBlockHandler';

const content: ServerContent = buildServerContent(fixtureContentOptions());

/**
 * A player in `gamemode` with its hand on hotbar slot 2, two blocks from a stone block, or from
 * `block` holding the block entity record `data`.
 */
const scene = (gamemode: Gametype, block = 'minecraft:stone', data?: BlockEntityData) => {
    const inventory = new HumanInventory();
    inventory.setHandSlot(2);
    const shown: string[] = [];
    const world = stub<World>({
        loadedBlockAt: () => ({ name: block, states: {} }),
        getDimension: () => stub<ReturnType<World['getDimension']>>({ name: 'minecraft:overworld' }),
        getLevel: () => stub<ReturnType<World['getLevel']>>({ name: 'world' })
    });
    const blocks = stub<ReturnType<ServerContent['world']['blockWorld']['at']>>({ getBlockData: () => data });
    const services = {
        content: {
            ...content,
            world: { ...content.world, blockWorld: { ...content.world.blockWorld, at: () => blocks } }
        }
    };
    const session = stub<PlayerSession>({
        identity: STEVE,
        getPlayer: () => stubPlayerPort({ gamemode, getInventory: () => inventory }),
        getViewPosition: () => new Vector3(0, 1, 0),
        getWorld: () => world,
        sendOwnSlot: async (container, slot) => void shown.push(`${container} ${slot}`),
        presenter: stub<SessionPresenter>({ showHeldSlot: async (slot) => void shown.push(`hand ${slot}`) })
    });
    const pick = async (position = { x: 2, y: 1, z: 0 }, withData = false) => {
        const { context, settled } = inputContext(session, {
            services,
            log: stub<Logger>({ verbose: () => {} })
        });
        new PickBlockHandler().handle({ kind: 'pickBlock', position, withData }, context);
        await settled();
    };
    const slots = inventory.container('inventory');
    const named = (slot: number) => slots.get(slot)?.getName() ?? null;
    return { inventory, slots, named, pick, shown };
};

const stack = (name: string, count = 1) => new Item({ name, count });

describe('PickBlockHandler', () => {
    it('only selects a hotbar slot that already holds the block', async () => {
        const { inventory, slots, pick, shown } = scene(Gametype.SURVIVAL);
        slots.set(6, stack('minecraft:stone', 10));

        await pick();

        expect(inventory.getHandSlot()).toBe(6);
        expect(shown).toEqual(['hand 6']);
    });

    it('trades a stack from the main inventory into the first empty hotbar slot from the hand on', async () => {
        const { inventory, slots, named, pick, shown } = scene(Gametype.SURVIVAL);
        slots.set(2, stack('minecraft:dirt'));
        slots.set(20, stack('minecraft:stone', 5));

        await pick();

        expect([inventory.getHandSlot(), named(3), named(20)]).toEqual([3, 'minecraft:stone', null]);
        expect(shown).toEqual(['inventory 3', 'inventory 20', 'hand 3']);
    });

    it('gives a creative player the block, moving the stack it displaces to the first empty slot', async () => {
        const { inventory, slots, named, pick } = scene(Gametype.CREATIVE);
        for (let slot = 0; slot < 9; slot++) slots.set(slot, stack('minecraft:dirt'));

        await pick();

        expect([inventory.getHandSlot(), named(2), named(9)]).toEqual([2, 'minecraft:stone', 'minecraft:dirt']);
    });

    it('gives a survival player nothing it does not carry, and still tells it its hand', async () => {
        const { inventory, named, pick, shown } = scene(Gametype.SURVIVAL);

        await pick();

        expect([inventory.getHandSlot(), named(2)]).toEqual([2, null]);
        expect(shown).toEqual(['hand 2']);
    });

    it('gives a creative player who asks for the data a chest holding what the chest holds', async () => {
        const data = { items: [undefined, { identifier: 'minecraft:diamond', count: 5 }] };
        const withData = scene(Gametype.CREATIVE, 'minecraft:chest', data);
        const plain = scene(Gametype.CREATIVE, 'minecraft:chest', data);
        const survival = scene(Gametype.SURVIVAL, 'minecraft:chest', data);
        survival.slots.set(4, stack('minecraft:chest'));

        await withData.pick(undefined, true);
        await plain.pick();
        await survival.pick(undefined, true);

        const held = withData.slots.get(2);
        expect(held?.getName()).toBe('minecraft:chest');
        expect(held?.getContents().map((slot) => slot && [slot.getName(), slot.getAmount()])).toEqual([
            null,
            ['minecraft:diamond', 5]
        ]);
        expect(plain.slots.get(2)?.getContents()).toEqual([]);
        expect(survival.slots.get(4)?.getContents()).toEqual([]);
    });

    it('gives a creative player who asks for the data a block carrying its block entity data', async () => {
        const data = {
            sign: {
                waxed: true,
                front: { text: 'hello', color: 'black', glowing: false },
                back: { text: 'world', color: 'blue', glowing: true }
            }
        };
        const withData = scene(Gametype.CREATIVE, 'minecraft:chest', data);
        const plain = scene(Gametype.CREATIVE, 'minecraft:chest', data);
        const survival = scene(Gametype.SURVIVAL, 'minecraft:chest', data);
        survival.slots.set(4, stack('minecraft:chest'));

        await withData.pick(undefined, true);
        await plain.pick();
        await survival.pick(undefined, true);

        expect(withData.slots.get(2)?.getComponents()['minecraft:block_entity_data']).toEqual(data);
        expect(plain.slots.get(2)?.getComponents()['minecraft:block_entity_data']).toBeUndefined();
        expect(survival.slots.get(4)?.getComponents()['minecraft:block_entity_data']).toBeUndefined();
    });

    it('picks nothing out of reach, for a block with no item, or for a spectator', async () => {
        const far = scene(Gametype.CREATIVE);
        await far.pick({ x: 40, y: 1, z: 0 });
        const air = scene(Gametype.CREATIVE, 'minecraft:air');
        await air.pick();
        const spectator = scene(Gametype.SPECTATOR);
        await spectator.pick();

        expect([far.shown, air.shown, spectator.shown]).toEqual([[], [], []]);
    });
});
