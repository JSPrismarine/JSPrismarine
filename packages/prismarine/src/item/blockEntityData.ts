import type { BlockEntityData } from '../content/world/adapter';
import type { Item } from './Item';

/**
 * The item component that carries a block entity's portable data, as Java's
 * `minecraft:block_entity_data`.
 *
 * @javaSee ServerGamePacketListenerImpl.addBlockDataToItem
 */
export const BLOCK_ENTITY_DATA_COMPONENT = 'minecraft:block_entity_data';

/** Fields that belong to the block's position or runtime state, not to the data a carried stack keeps. */
const EXCLUDED_FIELDS: ReadonlySet<string> = new Set(['items', 'capacity', 'pairedWith', 'pistonArm']);

/**
 * The block entity data that can travel on a stack: everything but the container slots, which the
 * stack carries as its contents, and the position or runtime fields that only make sense where the
 * block stands.
 */
export const portableBlockEntityData = (data: BlockEntityData | undefined): BlockEntityData | undefined => {
    if (data === undefined) return undefined;

    const portable: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
        if (EXCLUDED_FIELDS.has(key) || value === undefined) continue;
        portable[key] = value;
    }

    return Object.keys(portable).length > 0 ? (portable as BlockEntityData) : undefined;
};

/** The portable block entity data carried by a stack, or undefined when it carries none. */
export const blockEntityDataOfItem = (item: Item): BlockEntityData | undefined => {
    const value = item.getComponents()[BLOCK_ENTITY_DATA_COMPONENT];
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
    return portableBlockEntityData(value as BlockEntityData);
};

/** A copy of `item` carrying `data` as its block entity data, or `item` when there is nothing to carry. */
export const withBlockEntityData = (item: Item, data: BlockEntityData | undefined): Item => {
    const portable = portableBlockEntityData(data);
    return portable === undefined ? item : item.withComponents({ [BLOCK_ENTITY_DATA_COMPONENT]: portable });
};
