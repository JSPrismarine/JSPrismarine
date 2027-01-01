/**
 * What a server list shows of the server, whichever transport a client asks over: RakNet's
 * unconnected pong, NetherNet's join status and LAN advertisement, the query protocol and Java
 * Edition's status response. Every transport reads this one status, so a change shows on all of
 * them at once.
 */

import type { MotdRotation } from '@jsprismarine/raknet';
import { RefreshBank, sameRotation } from '@jsprismarine/raknet';

/** The fields of the status that an owner, such as a behavior pack, may change. */
export interface ServerListFields {
    /** The MOTD, the first line a server list shows. */
    readonly motd: string;
    /**
     * The second name: the server name RakNet's pong carries after the counts, and NetherNet's
     * level name. The software name until something changes it, as other third-party servers
     * fill it.
     */
    readonly levelName: string;
    /** How many players the list says are online. */
    readonly onlinePlayers: number;
    /** How many players the list says may be online at once. */
    readonly maxPlayers: number;
    /**
     * The icon as a PNG data URL (`serverIcon.ts`), or undefined for none. Java Edition's
     * multiplayer screen is the only list that shows one.
     */
    readonly icon?: string | undefined;
}

/** Everything the status holds: the fields an owner may change, and what only the server sets. */
export interface ServerStatusSnapshot extends ServerListFields {
    /** The Bedrock protocol version the server advertises. */
    readonly protocol: number;
    /** The Minecraft Bedrock release the server advertises. */
    readonly version: string;
    /** The default game mode, as the config names it. */
    readonly gamemode: string;
    /**
     * The MOTDs each client gets in turn, one per refresh, when an owner set some. `motd` is then
     * the first of them, for what asks for no client in particular.
     */
    readonly rotation?: MotdRotation;
}

/** What an owner changes: the fields, where the MOTD may also be a rotation. */
export type ServerListChanges = Partial<Omit<ServerListFields, 'motd'> & { readonly motd: string | MotdRotation }>;

/** A status with its MOTD changed: a text takes a rotation out, and a rotation shows its first MOTD. */
const withMotd = (
    { rotation: _rotation, ...status }: ServerStatusSnapshot,
    motd: string | MotdRotation
): ServerStatusSnapshot =>
    typeof motd === 'string' ? { ...status, motd } : { ...status, motd: motd.motds[0] ?? status.motd, rotation: motd };

/** Whether two snapshots show the same thing. */
const same = (a: ServerStatusSnapshot, b: ServerStatusSnapshot): boolean =>
    a.motd === b.motd &&
    sameRotation(a.rotation, b.rotation) &&
    a.levelName === b.levelName &&
    a.onlinePlayers === b.onlinePlayers &&
    a.maxPlayers === b.maxPlayers &&
    a.icon === b.icon &&
    a.protocol === b.protocol &&
    a.version === b.version &&
    a.gamemode === b.gamemode;

/**
 * The server's status: what the server itself says, the base, under the changes owners layered
 * on it. Each owner keeps its own changes, and where two owners change one field the one that
 * changed it last shows. Clearing an owner's changes shows what is under them again.
 */
export class ServerStatus {
    private base: ServerStatusSnapshot;
    /** Each owner's changes, the owner that changed something last at the end. */
    private readonly overrides = new Map<object, ServerListChanges>();
    /** The MOTD that shows over every owner's, or undefined while none is pinned. */
    private pinned: string | undefined;
    private shown: ServerStatusSnapshot;
    private readonly listeners = new Set<(status: ServerStatusSnapshot) => void>();

    /** @param base - What the server says before any owner changes it. */
    public constructor(base: ServerStatusSnapshot) {
        this.base = base;
        this.shown = base;
    }

    /** What a server list shows now. */
    public current(): ServerStatusSnapshot {
        return this.shown;
    }

    /**
     * Makes a reader of the status for one transport. Each read is one refresh of the client that
     * asks, and carries that client's next MOTD while there is a rotation. Every transport has a
     * reader of its own, so a client that asks over two of them for one refresh does not skip a MOTD.
     * @returns The reader, which takes the client's IP address.
     */
    public perClient(): (client: string) => ServerStatusSnapshot {
        const refreshes = new RefreshBank();
        return (client) => {
            const { rotation } = this.shown;
            if (rotation === undefined) return this.shown;
            return { ...this.shown, motd: rotation.motds[refreshes.next(client, rotation)] ?? this.shown.motd };
        };
    }

    /** The MOTD shown now. */
    public getMotd(): string {
        return this.shown.motd;
    }

    /** The online player count shown now. */
    public getOnlinePlayerCount(): number {
        return this.shown.onlinePlayers;
    }

    /** The player limit shown now. */
    public getMaxPlayerCount(): number {
        return this.shown.maxPlayers;
    }

    /** The icon shown now, as a PNG data URL, or undefined when there is none. */
    public getIcon(): string | undefined {
        return this.shown.icon;
    }

    /**
     * Changes what the server itself says, such as the online count as players come and go. An
     * owner's change of the same field still shows over it.
     * @param fields - The new values; a field left out keeps its value.
     */
    public setBase(fields: Partial<ServerStatusSnapshot>): void {
        this.base = { ...this.base, ...fields };
        this.refresh();
    }

    /**
     * Layers an owner's changes over the status. They merge with the owner's earlier ones, and
     * the owner's changes then show over every other owner's.
     * @param owner - Whoever makes the change, which {@link ServerStatus.clear} names again.
     * @param fields - The new values; a field left out keeps the owner's earlier value, or none.
     */
    public override(owner: object, fields: ServerListChanges): void {
        const earlier = this.overrides.get(owner);
        this.overrides.delete(owner);
        this.overrides.set(owner, { ...earlier, ...fields });
        this.refresh();
    }

    /**
     * Takes every change an owner made back, so what is under them shows again.
     * @param owner - The owner {@link ServerStatus.override} was given.
     */
    public clear(owner: object): void {
        if (this.overrides.delete(owner)) this.refresh();
    }

    /**
     * Shows one MOTD over every owner's, whichever of them changes the status later, until it is
     * taken out. It belongs to no owner, so it stays when the scripts that pinned it stop.
     * @param motd - The MOTD, or undefined to take the pinned one out.
     */
    public pinMotd(motd: string | undefined): void {
        this.pinned = motd;
        this.refresh();
    }

    /** The MOTD {@link ServerStatus.pinMotd} shows, or undefined while none is pinned. */
    public getPinnedMotd(): string | undefined {
        return this.pinned;
    }

    /**
     * Hears of each change of what a server list shows.
     * @param listener - Called with the new status after each change.
     * @returns A function that stops listening.
     */
    public onChange(listener: (status: ServerStatusSnapshot) => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private refresh(): void {
        let next = this.base;
        for (const { motd, ...fields } of this.overrides.values()) {
            next = { ...next, ...fields };
            if (motd !== undefined) next = withMotd(next, motd);
        }
        if (this.pinned !== undefined) next = withMotd(next, this.pinned);
        if (same(next, this.shown)) return;
        this.shown = next;
        for (const listener of [...this.listeners]) listener(next);
    }
}
