/**
 * The stack a middle click on an entity picks, as each of Java's entity classes names it in its
 * `getPickResult`: a mob's spawn egg, a boat's or a minecart's own item, an armor stand, a
 * painting, an end crystal, and a lead for a leash knot.
 *
 * The items that put an entity in the world are read from the item behavior families, so a
 * boat, a minecart or a stand is picked as the item that places it, with no table of its own.
 */
import { bedrockIdentifiersInFamilies, placedEntityOf } from '@jsprismarine/item-behaviors';

import type { ServerContent } from '../content/ServerContent';
import { boatItemOf } from '../entity/data/vehicleDamage';
import { itemOfDrop } from '../inventory/persistence';
import type { Item } from './Item';
import { spawnEggOf } from './spawnEggs';

/** The family whose items put an entity in the world. */
const ENTITY_PLACEMENT = new Set(['entity placement']);

/**
 * The item a leash knot is picked as.
 * @javaSource LeashFenceKnotEntity.getPickResult
 */
const LEASH_KNOT_PICKS: ReadonlyMap<string, string> = new Map([['minecraft:leash_knot', 'minecraft:lead']]);

let placingItems: ReadonlyMap<string, string> | undefined;

/**
 * The item that places each entity that one item places alone, by entity identifier. A boat is
 * left out: one entity stands for every wood, and its variant names the item.
 */
const placingItemsOf = (): ReadonlyMap<string, string> => {
    if (placingItems !== undefined) return placingItems;
    const items = new Map<string, string>();
    for (const item of bedrockIdentifiersInFamilies(ENTITY_PLACEMENT)) {
        const placed = placedEntityOf(item);
        if (placed.variant === undefined && !items.has(placed.entity)) items.set(placed.entity, item);
    }
    placingItems = items;
    return items;
};

/** The entity a pick reads: its identifier and the data it was spawned with. */
export interface PickedEntity {
    readonly identifier: string;
    readonly spawnData?: Readonly<Record<string, unknown>>;
}

/**
 * The stack a middle click on an entity picks, or undefined for one Java picks nothing of, such
 * as a player, an item or an arrow.
 * @param content - The server's content, which the stack is built over.
 * @param entity - The picked entity.
 * @javaSee Entity.getPickResult
 * @javaSee AbstractBoat.getPickResult
 * @javaSee ArmorStand.getPickResult
 * @javaSee Painting.getPickResult
 * @javaSee EndCrystal.getPickResult
 * @javaSee Mob.getPickResult
 */
export const entityPickOf = (content: ServerContent, { identifier, spawnData }: PickedEntity): Item | undefined => {
    const item =
        boatItemOf(identifier, spawnData?.['variant']) ??
        placingItemsOf().get(identifier) ??
        LEASH_KNOT_PICKS.get(identifier);
    if (item === undefined) return spawnEggOf(content, identifier);
    return itemOfDrop({ identifier: item, count: 1 }, content) ?? undefined;
};
