/**
 * What each session may download of the resource packs: the packs its `SendPacks` response named,
 * and the chunks of each it has already been sent. Every chunk of a pack goes out once, so a
 * client cannot make the server send the same 256 KiB again for each small request it repeats.
 */
import type PlayerSession from '../../player/PlayerSession';
import type { ServedResourcePack } from '../../resourcePacks/ServedResourcePacks';

/** By session, the packs it asked for and the indexes of the chunks of each it was sent. */
const downloads = new WeakMap<PlayerSession, Map<ServedResourcePack, Set<number>>>();

/**
 * Lets a session download the packs its `SendPacks` response named. A pack it already asked for
 * keeps the chunks it was sent.
 * @param session - The session that asked.
 * @param packs - The packs it named.
 */
export const allowPackDownloads = (session: PlayerSession, packs: readonly ServedResourcePack[]): void => {
    let allowed = downloads.get(session);
    if (allowed === undefined) {
        allowed = new Map();
        downloads.set(session, allowed);
    }
    for (const pack of packs) if (!allowed.has(pack)) allowed.set(pack, new Set());
};

/**
 * Records that a session is sent one chunk of a pack.
 * @param session - The session asking.
 * @param pack - The pack the chunk is of.
 * @param index - The chunk's index, already checked against the pack's chunk count.
 * @returns False when the session never asked for the pack or was already sent the chunk.
 */
export const takePackChunk = (session: PlayerSession, pack: ServedResourcePack, index: number): boolean => {
    const sent = downloads.get(session)?.get(pack);
    if (sent === undefined || sent.has(index)) return false;
    sent.add(index);
    return true;
};
