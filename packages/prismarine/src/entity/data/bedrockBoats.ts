/**
 * How a Bedrock client is shown a boat: turned a quarter from the yaw the server keeps, and
 * carrying its wood as a variant number.
 *
 * The server keeps a boat's yaw as Java does, the way its placer faced. The pinned Bedrock
 * Dedicated Servers of every protocol spawn a boat placed by a player facing yaw 0 with yaw and
 * body yaw 90 and head yaw 0, so a Bedrock client draws a boat 90 degrees round from Java's.
 *
 * @bdsSee place-boat-on-water
 */
import { legacy_item_aux_aliases } from '@jsprismarine/bedrock-data';

import { boatItemOf, isBreakableVehicle } from './vehicleDamage';

/** What a Bedrock client's boat yaw adds to Java's. */
const BEDROCK_BOAT_YAW_OFFSET = 90;

/**
 * The yaw a Bedrock client is sent for an entity: Java's plus a quarter turn for a boat or a
 * chest boat, and Java's unchanged for anything else.
 */
export const bedrockYawOf = (identifier: string, yaw: number): number =>
    isBreakableVehicle(identifier) ? yaw + BEDROCK_BOAT_YAW_OFFSET : yaw;

/**
 * The variant number a Bedrock boat of each wood carries, by its item, read off Bedrock's legacy
 * item table: `minecraft:boat` and `minecraft:chest_boat` with data `n` became the boat item of
 * wood `n`, and the entity's variant is that same `n`, as `boat.json`'s raft seats test for
 * variant 7, bamboo's.
 */
const VARIANT_BY_ITEM: ReadonlyMap<string, number> = new Map(
    ['minecraft:boat', 'minecraft:chest_boat'].flatMap((legacy) =>
        Object.entries(legacy_item_aux_aliases[legacy] ?? {}).map(([data, item]): [string, number] => [
            item,
            Number(data)
        ])
    )
);

/**
 * The `VARIANT` number a Bedrock client is shown for a boat or chest boat of a wood.
 * @param identifier - The Bedrock entity.
 * @param wood - The wood its placing item named, kept in its spawn data; oak when absent.
 * @returns The number, or undefined for an entity that is no boat.
 */
export const bedrockBoatVariantOf = (identifier: string, wood: unknown): number | undefined => {
    const item = boatItemOf(identifier, wood);
    return item === undefined ? undefined : VARIANT_BY_ITEM.get(item);
};

/**
 * A boat's component metadata facts with its wood as the variant, which no component declares:
 * Bedrock's engine sets a boat's variant from the item that placed it. The live projection and the
 * replica's fold both read it here, so a client is shown the same wood whichever one built its view.
 *
 * @param identifier - The Bedrock entity.
 * @param wood - The wood its placing item named, kept in its spawn data.
 * @param facts - What its components decide.
 * @bdsSee place-boat-on-water
 */
export const withBoatVariant = <F extends { readonly variant: unknown }>(
    identifier: string,
    wood: unknown,
    facts: F
): F => {
    const variant = facts.variant ?? bedrockBoatVariantOf(identifier, wood);
    return variant === facts.variant ? facts : { ...facts, variant };
};
