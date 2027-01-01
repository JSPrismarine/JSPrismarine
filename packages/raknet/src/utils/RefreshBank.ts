/** Which MOTD of a {@link MotdRotation} a client gets next: the one after its last, or any other one. */
export const MOTD_ORDERS = ['in-order', 'random'] as const;
/** One of {@link MOTD_ORDERS}. */
export type MotdOrder = (typeof MOTD_ORDERS)[number];

/** MOTDs a server list shows one at a time, each client getting another one every time it asks. */
export interface MotdRotation {
    /** The MOTDs, in the order `in-order` goes through them. */
    readonly motds: readonly string[];
    readonly order: MotdOrder;
}

/**
 * Whether two rotations show the same MOTDs in the same order.
 * @param a - A rotation, or undefined for none.
 * @param b - The rotation to compare it with.
 */
export const sameRotation = (a: MotdRotation | undefined, b: MotdRotation | undefined): boolean =>
    a === b ||
    (a !== undefined &&
        b !== undefined &&
        a.order === b.order &&
        a.motds.length === b.motds.length &&
        a.motds.every((motd, index) => motd === b.motds[index]));

/** How many clients a {@link RefreshBank} remembers unless told otherwise. */
export const DEFAULT_REFRESH_SLOTS = 1024;

/**
 * Remembers which MOTD each client was last shown, so its next refresh shows another one.
 *
 * Anyone can ask for a server list entry without logging in, and a UDP ping can forge the address
 * it came from, so the bank has a fixed number of slots. A new client in a full bank takes the slot
 * of the client that asked longest ago, which starts over at its next refresh. A flood of pings
 * therefore costs some clients their place in the rotation and never costs the server memory.
 */
export class RefreshBank {
    /** The index each client was last shown, the client that asked last at the end. */
    private readonly slots = new Map<string, number>();

    /**
     * @param capacity - The most clients remembered at once.
     * @param random - Gives a number from 0 up to 1, for the `random` order.
     */
    public constructor(
        private readonly capacity: number = DEFAULT_REFRESH_SLOTS,
        private readonly random: () => number = Math.random
    ) {}

    /** How many clients the bank remembers now. */
    public get size(): number {
        return this.slots.size;
    }

    /**
     * Counts one refresh of a client.
     * @param client - The client's IP address, without its port, which changes between refreshes.
     * @param rotation - The MOTDs to choose from.
     * @returns The index of the MOTD to show it. In the `random` order a client never gets the
     *   MOTD it was last shown while there is another.
     */
    public next(client: string, rotation: MotdRotation): number {
        const index = this.following(this.slots.get(client), rotation);
        // Taken out first, so the client moves to the end of the map's insertion order.
        this.slots.delete(client);
        if (this.slots.size >= this.capacity) {
            const oldest = this.slots.keys().next();
            if (oldest.done !== true) this.slots.delete(oldest.value);
        }
        this.slots.set(client, index);
        return index;
    }

    private following(last: number | undefined, { motds, order }: MotdRotation): number {
        const count = motds.length;
        if (count < 2) return 0;
        // A list that got shorter since leaves an index it no longer has.
        const known = last !== undefined && last < count ? last : undefined;
        if (order === 'in-order') return known === undefined ? 0 : (known + 1) % count;
        if (known === undefined) return Math.floor(this.random() * count);
        const other = Math.floor(this.random() * (count - 1));
        return other >= known ? other + 1 : other;
    }
}
