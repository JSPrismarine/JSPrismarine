import { describe, expect, it } from 'vitest';

import { vanillaItemDefinitions } from '@jsprismarine/items';
import { Gametype } from '@jsprismarine/minecraft';

import { buildServerContent } from '../../content/ServerContent';
import type { ServerContent } from '../../content/ServerContent';
import { fixtureContentOptions, fixtureItemDefinitions } from '../../content/testing';
import HumanInventory from '../../inventory/HumanInventory';
import { Item } from '../../item/Item';
import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { STEVE } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import StabHandler from './StabHandler';

/** The fixture content with the iron spear, whose item data makes it a piercing weapon. */
const content: ServerContent = buildServerContent(
    fixtureContentOptions({
        itemDefinitions: [
            ...fixtureItemDefinitions(),
            ...vanillaItemDefinitions().filter(({ identifier }) => identifier === 'minecraft:iron_spear')
        ]
    })
);

/**
 * Stabs as a player in `gamemode` holding `held`, and returns whether the handler went on to look
 * for the player's body, which only a stab with a piercing weapon does.
 */
const stabWith = (held: string | null, gamemode = Gametype.SURVIVAL): boolean => {
    const inventory = new HumanInventory();
    if (held !== null) inventory.setEquipment('mainhand', new Item({ name: held, count: 1 }));
    let looked = false;
    const session = stub<PlayerSession>({
        identity: STEVE,
        getPlayer: () => stubPlayerPort({ gamemode, getInventory: () => inventory }),
        getActor: () => {
            looked = true;
            return undefined;
        }
    });
    const { context } = inputContext(session, { services: { content } });
    new StabHandler().handle({ kind: 'stab' }, context);
    return looked;
};

describe('StabHandler', () => {
    it('stabs with a piercing weapon in the main hand', () => {
        expect(stabWith('minecraft:iron_spear')).toBe(true);
        expect(stabWith('minecraft:iron_spear', Gametype.CREATIVE)).toBe(true);
    });

    it('does nothing with a hand that holds no piercing weapon, or for a spectator', () => {
        expect(stabWith('minecraft:stone')).toBe(false);
        expect(stabWith(null)).toBe(false);
        expect(stabWith('minecraft:iron_spear', Gametype.SPECTATOR)).toBe(false);
    });
});
