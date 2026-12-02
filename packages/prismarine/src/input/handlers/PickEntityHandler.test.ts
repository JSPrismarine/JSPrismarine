import { describe, expect, it } from 'vitest';

import { vanillaItemDefinitions } from '@jsprismarine/items';
import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { Gametype } from '@jsprismarine/minecraft';

import { buildServerContent } from '../../content/ServerContent';
import type { ServerContent } from '../../content/ServerContent';
import { fixtureContentOptions, fixtureItemDefinitions } from '../../content/testing';
import type { DataEntity } from '../../entity/data/DataEntity';
import type { StoreActor } from '../../entity/data/storeActors';
import HumanInventory from '../../inventory/HumanInventory';
import { Item } from '../../item/Item';
import type PlayerSession from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { STEVE } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type { World } from '../../world/World';
import PickEntityHandler from './PickEntityHandler';

/** The items the scenes pick, besides the fixture's. */
const PICKED_ITEMS: ReadonlySet<string> = new Set([
    'minecraft:cow_spawn_egg',
    'minecraft:acacia_chest_boat',
    'minecraft:hopper_minecart',
    'minecraft:armor_stand',
    'minecraft:lead'
]);

/** The fixture content with the cow's spawn egg, whose item data names the fixture's cow, and the items that place entities. */
const content: ServerContent = buildServerContent(
    fixtureContentOptions({
        itemDefinitions: [
            ...fixtureItemDefinitions(),
            ...vanillaItemDefinitions().filter(({ identifier }) => PICKED_ITEMS.has(identifier))
        ]
    })
);

/**
 * A player in `gamemode` with its hand on hotbar slot 2, beside actor 12, a `type` standing
 * `distance` blocks away.
 */
const scene = (
    gamemode: Gametype,
    type = 'minecraft:cow',
    distance = 2,
    spawnData?: Readonly<Record<string, unknown>>
) => {
    const inventory = new HumanInventory();
    inventory.setHandSlot(2);
    const shown: string[] = [];
    const logged: string[] = [];
    const actor = stub<StoreActor>({
        entity: stub<DataEntity>({ identifier: type, ...(spawnData === undefined ? {} : { spawnData }) }),
        getPosition: () => new Vector3(distance, 0, 0)
    });
    const world = stub<World>({ getActor: (runtimeId) => (runtimeId === 12n ? actor : null) });
    const session = stub<PlayerSession>({
        identity: STEVE,
        getPlayer: () =>
            stubPlayerPort({ gamemode, getInventory: () => inventory, getPosition: () => new Vector3(0, 0, 0) }),
        getWorld: () => world,
        sendOwnSlot: async (container, slot) => void shown.push(`${container} ${slot}`),
        presenter: stub<SessionPresenter>({ showHeldSlot: async (slot) => void shown.push(`hand ${slot}`) })
    });
    const pick = async (target = 12n) => {
        const { context, settled } = inputContext(session, {
            services: { content },
            log: stub<Logger>({ verbose: (...message) => void logged.push(message[0] ?? '') })
        });
        new PickEntityHandler().handle({ kind: 'pickEntity', target, withData: false }, context);
        await settled();
    };
    const slots = inventory.container('inventory');
    const named = (slot: number) => slots.get(slot)?.getName() ?? null;
    return { inventory, slots, named, pick, shown, logged };
};

describe('PickEntityHandler', () => {
    it("gives a creative player the actor's spawn egg in a hotbar slot, and tells it its hand", async () => {
        const { inventory, named, pick, shown } = scene(Gametype.CREATIVE);

        await pick();

        expect([inventory.getHandSlot(), named(2)]).toEqual([2, 'minecraft:cow_spawn_egg']);
        expect(shown).toEqual(['inventory 2', 'hand 2']);
    });

    it('selects the egg a survival player carries, and gives one that carries none nothing', async () => {
        const carrying = scene(Gametype.SURVIVAL);
        carrying.slots.set(7, new Item({ name: 'minecraft:cow_spawn_egg', count: 3 }));
        const empty = scene(Gametype.SURVIVAL);

        await carrying.pick();
        await empty.pick();

        expect([carrying.inventory.getHandSlot(), carrying.shown]).toEqual([7, ['hand 7']]);
        expect([empty.inventory.getHandSlot(), empty.named(2), empty.shown]).toEqual([2, null, ['hand 2']]);
    });

    it.each([
        ['minecraft:chest_boat', { variant: 'acacia' }, 'minecraft:acacia_chest_boat'],
        ['minecraft:hopper_minecart', undefined, 'minecraft:hopper_minecart'],
        ['minecraft:armor_stand', undefined, 'minecraft:armor_stand'],
        ['minecraft:leash_knot', undefined, 'minecraft:lead']
    ])('picks a %s as the item Java names for it', async (type, spawnData, item) => {
        const { named, pick } = scene(Gametype.CREATIVE, type, 2, spawnData);

        await pick();

        expect(named(2)).toBe(item);
    });

    it('gives nothing for an actor no egg spawns', async () => {
        const { named, pick, shown } = scene(Gametype.CREATIVE, 'minecraft:item');

        await pick();

        expect([named(2), shown]).toEqual([null, []]);
    });

    it('drops a pick of an actor out of reach or not in the world', async () => {
        const far = scene(Gametype.SURVIVAL, 'minecraft:cow', 40);
        const missing = scene(Gametype.CREATIVE);

        await far.pick();
        await missing.pick(99n);

        expect([far.shown, missing.shown, missing.named(2)]).toEqual([[], [], null]);
        expect(far.logged).toEqual(['Dropped a pick of actor 12 from Steve: it is 40.0 away']);
        expect(missing.logged).toEqual(['Dropped a pick of actor 99 from Steve: it is not an entity here']);
    });
});
