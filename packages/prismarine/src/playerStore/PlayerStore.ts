/**
 * The player store: JSON entries a pack keeps about a player, the same in every level
 * ([ADR 0033](../../../../docs/adr/0033-packs-keep-player-data-server-wide.md)).
 *
 * Entries are filed by pack, by the header UUID of the pack whose scripts wrote them, then by
 * player, by the key their saved record is filed under (`playerKeyOf`, after account links
 * resolve). The store holds each value as the JSON text the pack wrote, so a size is a byte count
 * of what is kept and a read hands out a fresh copy. Writes change memory; {@link PlayerStore.save}
 * writes the packs whose entries changed, on the server's save cycle.
 */
import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';

/** The most one entry, its key and its value as UTF-8 JSON, may take. */
export const PLAYER_STORE_ENTRY_BYTES = 32 * 1024;

/** The most one pack's entries for one player may take together, counted as {@link PLAYER_STORE_ENTRY_BYTES} counts. */
export const PLAYER_STORE_PACK_BYTES = 256 * 1024;

/** The pack whose scripts call the store: its header UUID, which files its entries, and its name. */
export interface StorePack {
    readonly uuid: string;
    readonly name: string;
}

/** One pack's entries as they are saved: the JSON text of each value, by player key, then by entry key. */
export interface StoredPack {
    /** The header UUID, in lower case. */
    readonly uuid: string;
    /** The header name when the entries were last written. */
    readonly name: string;
    readonly players: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** Where the entries are kept between runs. */
export interface PlayerStoreFiles {
    load(): Promise<StoredPack[]>;
    save(pack: StoredPack): Promise<void>;
}

/** One pack's entries in memory. */
interface PackEntries {
    name: string;
    readonly players: Map<string, Map<string, string>>;
}

const bytesOf = (key: string, json: string): number => Buffer.byteLength(key) + Buffer.byteLength(json);

/** The server's player store. */
export class PlayerStore {
    private readonly packs = new Map<string, PackEntries>();
    /** The packs, by UUID, whose entries changed since they were last written. */
    private readonly dirty = new Set<string>();
    /** Whether the files were read. */
    private loaded = false;
    /** The save running, which the next waits for. */
    private saving: Promise<void> = Promise.resolve();

    /** @param files - Where the entries are kept. */
    public constructor(private readonly files: PlayerStoreFiles) {}

    /**
     * Reads the entries kept from the last run, once. The server owns the files, so after the
     * first read the entries in memory are the newer ones: a kernel restart, as on `/reload`,
     * calls this again, and reading the files then would drop entries a failed save left unwritten.
     */
    public async load(): Promise<void> {
        if (this.loaded) return;
        for (const stored of await this.files.load()) {
            const players = new Map(
                Object.entries(stored.players).map(([player, entries]) => [player, new Map(Object.entries(entries))])
            );
            this.packs.set(stored.uuid.toLowerCase(), { name: stored.name, players });
        }
        // Only a read that finished counts: after a failed one, a retried start reads again, and a
        // save would otherwise rewrite each pack's file without the entries it held.
        this.loaded = true;
    }

    /** The JSON text of an entry, or undefined when the pack keeps none under the key for the player. */
    public get(pack: StorePack, player: string, key: string): string | undefined {
        return this.packs.get(pack.uuid.toLowerCase())?.players.get(player)?.get(key);
    }

    /** The keys the pack keeps for the player. Their order is not kept across a restart. */
    public keys(pack: StorePack, player: string): string[] {
        return [...(this.packs.get(pack.uuid.toLowerCase())?.players.get(player)?.keys() ?? [])];
    }

    /**
     * Keeps a value under a key, replacing the one there. The caller has checked that `json` is
     * JSON text.
     * @throws PlayerStoreEntryTooLarge when the key and value take more than {@link PLAYER_STORE_ENTRY_BYTES}.
     * @throws PlayerStorePackFull when the pack's entries for the player would take more than
     *   {@link PLAYER_STORE_PACK_BYTES}. Nothing is written when either is thrown.
     */
    public set(pack: StorePack, player: string, key: string, json: string): void {
        const bytes = bytesOf(key, json);
        if (bytes > PLAYER_STORE_ENTRY_BYTES) {
            throw new PrismarineServerErrors.PlayerStoreEntryTooLarge({ key, bytes, limit: PLAYER_STORE_ENTRY_BYTES });
        }
        const uuid = pack.uuid.toLowerCase();
        const entries = this.packs.get(uuid)?.players.get(player);
        let total = bytes;
        for (const [other, value] of entries ?? []) if (other !== key) total += bytesOf(other, value);
        if (total > PLAYER_STORE_PACK_BYTES) {
            throw new PrismarineServerErrors.PlayerStorePackFull({ key, bytes: total, limit: PLAYER_STORE_PACK_BYTES });
        }
        let stored = this.packs.get(uuid);
        if (stored === undefined) this.packs.set(uuid, (stored = { name: pack.name, players: new Map() }));
        stored.name = pack.name;
        let kept = stored.players.get(player);
        if (kept === undefined) stored.players.set(player, (kept = new Map()));
        kept.set(key, json);
        this.dirty.add(uuid);
    }

    /** Removes an entry. @returns Whether there was one. */
    public delete(pack: StorePack, player: string, key: string): boolean {
        const uuid = pack.uuid.toLowerCase();
        const stored = this.packs.get(uuid);
        const kept = stored?.players.get(player);
        if (stored === undefined || kept === undefined || !kept.delete(key)) return false;
        if (kept.size === 0) stored.players.delete(player);
        this.dirty.add(uuid);
        return true;
    }

    /**
     * Writes every pack whose entries changed since it was last written, after the save before
     * this one. A pack whose write fails is written again by the next save.
     * @throws The first write's error, once every pack has been tried.
     */
    public save(): Promise<void> {
        const run = this.saving.then(() => this.writeDirty());
        // The next save waits for this one whether it failed or not.
        this.saving = run.catch(() => {});
        return run;
    }

    private async writeDirty(): Promise<void> {
        const written = [...this.dirty];
        this.dirty.clear();
        let failure: { readonly error: unknown } | undefined;
        for (const uuid of written) {
            const stored = this.packs.get(uuid);
            if (stored === undefined) continue;
            // Taken now, before the write awaits, so a write made meanwhile lands in the next save.
            const snapshot: StoredPack = {
                uuid,
                name: stored.name,
                players: Object.fromEntries(
                    [...stored.players].map(([player, entries]) => [player, Object.fromEntries(entries)])
                )
            };
            try {
                await this.files.save(snapshot);
            } catch (error) {
                this.dirty.add(uuid);
                failure ??= { error };
            }
        }
        if (failure !== undefined) throw failure.error;
    }
}
