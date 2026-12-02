/**
 * The spawn egg of each entity type, read from the items' data rather than a table: an egg is
 * the item whose `minecraft:entity_data` names the type.
 */
import { entityData } from '@jsprismarine/items';

import type { ServerContent } from '../content/ServerContent';
import { runtimeEntityIdentifierOf } from '../entity/identifierMapping';
import { itemOfDrop } from '../inventory/persistence';
import { isRecord } from '../utils/isRecord';
import type { Item } from './Item';

/** Each content set's eggs, item identifier by entity identifier, built on first use. */
const EGGS = new WeakMap<ServerContent, ReadonlyMap<string, string>>();

/**
 * The egg item of each entity type a content set loads. Where two items name one type, as two
 * Java types that share a Bedrock one do, the first in the item table is the one.
 */
const eggsOf = (content: ServerContent): ReadonlyMap<string, string> => {
    const cached = EGGS.get(content);
    if (cached !== undefined) return cached;
    const eggs = new Map<string, string>();
    for (const [item, type] of content.items.types) {
        const data = type.params(entityData);
        if (!isRecord(data) || typeof data.id !== 'string') continue;
        const entity = runtimeEntityIdentifierOf(data.id, content);
        if (entity !== undefined && !eggs.has(entity)) eggs.set(entity, item);
    }
    EGGS.set(content, eggs);
    return eggs;
};

/**
 * One spawn egg of an entity type, or undefined for a type no item spawns, such as a player, an
 * item or an arrow.
 * @param content - The server's content, which the stack is built over.
 * @param entity - The entity's identifier, as the world holds it.
 * @javaSource SpawnEggItem.byId
 */
export const spawnEggOf = (content: ServerContent, entity: string): Item | undefined => {
    const item = eggsOf(content).get(entity);
    return item === undefined ? undefined : (itemOfDrop({ identifier: item, count: 1 }, content) ?? undefined);
};
