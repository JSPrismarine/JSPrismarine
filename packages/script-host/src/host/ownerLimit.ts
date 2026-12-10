import { ScriptHostErrors } from '@jsprismarine/errors/script-host';

/**
 * Counts what each owner holds of one kind, such as a pack's queued tasks, and refuses more than
 * `max`. The host keeps these outside the engine, where the watchdog's memory limit does not see
 * them, so the count is what bounds them.
 *
 * @typeParam Item - What is held; `ownerOf` names the owner of each.
 */
export class OwnerLimit<Item> {
    private readonly held = new Map<unknown, number>();

    /**
     * @param max - The most one owner may hold at once.
     * @param what - The kind, as the error names it, such as `queued tasks`.
     * @param ownerOf - The owner of an item.
     */
    public constructor(
        public readonly max: number,
        private readonly what: string,
        private readonly ownerOf: (item: Item) => unknown
    ) {}

    /** How many items an owner holds. */
    public count(owner: unknown): number {
        return this.held.get(owner) ?? 0;
    }

    /**
     * Counts one more item for its owner.
     * @throws {RangeError} When the owner already holds `max`.
     */
    public take(item: Item): void {
        const owner = this.ownerOf(item);
        const count = this.count(owner);
        if (count >= this.max) throw new ScriptHostErrors.PackQueueFull({ limit: this.max, what: this.what });
        this.held.set(owner, count + 1);
    }

    /** Counts one item less for its owner. */
    public give(item: Item): void {
        const owner = this.ownerOf(item);
        const count = this.count(owner) - 1;
        if (count > 0) this.held.set(owner, count);
        else this.held.delete(owner);
    }

    /** Forgets every count, for a runtime that drops everything it held. */
    public reset(): void {
        this.held.clear();
    }
}
