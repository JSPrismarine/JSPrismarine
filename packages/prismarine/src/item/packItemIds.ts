/**
 * The numbers a content build's join payloads gave the items no captured table has: a pack's own
 * items and its blocks' items.
 *
 * A vanilla item's number comes from the protocol's table, and an {@link Item} looks it up by
 * name. A pack item has no row there. Its number is allocated when the join payloads are built,
 * per content build and per protocol, so a stack built from a name alone, as every stack read
 * back from a chest, a player record or a command is, can only learn it here. Without it such a
 * stack went to the client as 0, the empty slot, and a pack item put in a chest showed as air.
 */
import type { ServerContent } from '../content/ServerContent';

/** Each content build's pack item numbers, by protocol version, then by item name. */
const numbers = new WeakMap<ServerContent, Map<number, ReadonlyMap<string, number>>>();

/**
 * Records the numbers one protocol's join payloads gave a content build's pack items.
 *
 * @param content - The content build the payloads were built from.
 * @param protocolVersion - The protocol whose numbering the payloads use.
 * @param entries - The item registry rows that no captured table has.
 */
export const recordPackItemIds = (
    content: ServerContent,
    protocolVersion: number,
    entries: Iterable<{ readonly name: string; readonly runtimeId: number }>
): void => {
    let byVersion = numbers.get(content);
    if (byVersion === undefined) {
        byVersion = new Map();
        numbers.set(content, byVersion);
    }
    byVersion.set(protocolVersion, new Map(Array.from(entries, (entry) => [entry.name, entry.runtimeId] as const)));
};

/**
 * The number a pack item travels as under one protocol.
 *
 * @param content - The content build the stack belongs to.
 * @param protocolVersion - The protocol the stack is written for.
 * @param name - The item's identifier.
 * @returns The number, or undefined when the item is not a pack item of that build or the build
 *   has no payloads for the protocol yet.
 */
export const packItemIdOf = (
    content: ServerContent | undefined,
    protocolVersion: number,
    name: string
): number | undefined => (content === undefined ? undefined : numbers.get(content)?.get(protocolVersion)?.get(name));
