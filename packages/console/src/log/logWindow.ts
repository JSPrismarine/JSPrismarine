/**
 * Scroll state for a fixed-height view over a growing list whose items may each paint several rows.
 *
 * The window tracks its position as the first painted item plus how many of that item's rows sit
 * above the top edge, whether it follows the newest row, and how many items arrived while it was
 * paused. Every scroll moves by painted rows, so an item taller than one row scrolls through
 * row by row instead of jumping. Callers feed it list changes through `onAppended` and `onReset`,
 * tell it how many rows each item paints through the `rowsAt` measure, call `onRemeasure` when
 * those counts change, and hand it the list in `slice` to pick the items to paint. It never holds
 * the list. `clear` hides every current item behind a floor the window cannot scroll above.
 */
export class LogWindow {
    private rows: number;
    private total = 0;
    private first = 0;
    /** Rows of the item at `first` hidden above the top edge. */
    private skip = 0;
    private following = true;
    private unreadCount = 0;
    /** Index of the oldest item the window may show; raised by `clear`, lowered by evictions. */
    private floor = 0;
    private readonly rowsAt: (index: number) => number;

    /**
     * @param height - Rows the window paints.
     * @param rowsAt - Rows the item at `index` paints. Defaults to one row per item. It is read
     *     only for indexes inside the list, and only near the position being worked out, so the
     *     caller can format items lazily.
     */
    public constructor(height: number, rowsAt: (index: number) => number = () => 1) {
        this.rows = Math.max(1, height);
        this.rowsAt = rowsAt;
    }

    /** Rows the window paints. */
    public get height(): number {
        return this.rows;
    }

    /** Index of the first painted item. */
    public get offset(): number {
        return this.first;
    }

    /** Rows of the first painted item that sit above the top edge; skip these when painting. */
    public get rowOffset(): number {
        return this.skip;
    }

    /** True while the window sticks to the newest row. */
    public get follow(): boolean {
        return this.following;
    }

    /** Items appended since follow was paused. Zero while following. */
    public get unread(): number {
        return this.unreadCount;
    }

    /** Scrolls by `rows` painted rows; negative scrolls toward older rows and pauses follow. */
    public scrollBy(rows: number): void {
        this.moveTo(this.advance(this.position, rows));
    }

    /** Scrolls one screen toward older rows, keeping one row of overlap. */
    public pageUp(): void {
        this.scrollBy(-Math.max(1, this.rows - 1));
    }

    /** Scrolls one screen toward newer rows, keeping one row of overlap. */
    public pageDown(): void {
        this.scrollBy(Math.max(1, this.rows - 1));
    }

    /**
     * Scrolls so the item at `index` is in view, moving as little as possible. An item taller than
     * the window shows its first rows. Follow resumes only when that reaches the bottom.
     */
    public scrollTo(index: number): void {
        if (this.total === 0) return;
        const target = Math.min(this.total - 1, Math.max(this.floor, index));
        if (target < this.first || (target === this.first && this.skip > 0)) {
            this.moveTo({ first: target, skip: 0 });
            return;
        }
        let bottom = -this.skip;
        for (let item = this.first; item <= target; item += 1) bottom += this.rowsAt(item);
        if (bottom <= this.rows) return;
        const tall = this.rowsAt(target) >= this.rows;
        this.moveTo(tall ? { first: target, skip: 0 } : this.endingAt(target));
    }

    /** Shows the oldest rows and pauses follow when there is more than one screen. */
    public toTop(): void {
        this.moveTo({ first: this.floor, skip: 0 });
    }

    /** Shows the newest rows and resumes follow. */
    public toBottom(): void {
        this.moveTo(this.bottom);
    }

    /**
     * Hides every item currently in the list and follows again, so only items appended later are
     * painted. The list itself is untouched; a rebuild (`onReset`) shows everything again.
     */
    public clear(): void {
        this.floor = this.total;
        this.moveTo(this.bottom);
    }

    /**
     * Records `count` new items at the end of the list and `evicted` items removed from its front.
     * A paused window shifts its offset so the same rows stay in view until it reaches the top.
     * The `rowsAt` measure must already describe the list after the change.
     */
    public onAppended(count: number, evicted = 0): void {
        this.total += count - evicted;
        this.floor = Math.max(0, this.floor - evicted);
        if (this.following) {
            this.setPosition(this.bottom);
        } else {
            if (evicted > this.first) this.skip = 0;
            this.setPosition(this.anchorClamp({ first: this.first - evicted, skip: this.skip }));
            this.unreadCount += count;
        }
    }

    /**
     * Replaces the list length after a rebuild, keeping the anchor where possible. A paused
     * window that the shorter list leaves at the end follows again.
     */
    public onReset(total: number): void {
        this.total = Math.max(0, total);
        this.unreadCount = 0;
        this.floor = 0;
        this.moveTo(this.following ? this.bottom : this.position);
    }

    /** Changes the number of painted rows while keeping a paused window on the same log row. */
    public onResize(height: number): void {
        this.rows = Math.max(1, height);
        this.onRemeasure();
    }

    /**
     * Re-reads the `rowsAt` measure after the items' row counts changed, as when wrapping is
     * toggled or the width changes. A following window stays on the bottom; a paused one stays on
     * the same item.
     */
    public onRemeasure(): void {
        this.setPosition(this.following ? this.bottom : this.anchorClamp(this.position));
    }

    /** Picks the items that cover the painted rows from the full list, starting at `offset`. */
    public slice<T>(records: readonly T[]): readonly T[] {
        const end = Math.min(this.total, records.length);
        let item = this.first;
        for (let painted = -this.skip; item < end && painted < this.rows; item += 1) painted += this.rowsAt(item);
        return records.slice(this.first, item);
    }

    private get position(): Position {
        return { first: this.first, skip: this.skip };
    }

    /** The position that shows the newest row on the bottom edge, or the floor when everything fits. */
    private get bottom(): Position {
        return this.total > this.floor ? this.endingAt(this.total - 1) : { first: this.floor, skip: 0 };
    }

    /** The position whose bottom edge is the last row of the item at `index`, never above the floor. */
    private endingAt(index: number): Position {
        let rows = 0;
        for (let item = index; item >= this.floor; item -= 1) {
            rows += this.rowsAt(item);
            if (rows >= this.rows) return { first: item, skip: rows - this.rows };
        }
        return { first: this.floor, skip: 0 };
    }

    /** Moves `from` by `rows` painted rows, stopping at the floor and the last item. */
    private advance(from: Position, rows: number): Position {
        let { first, skip } = from;
        skip += rows;
        while (skip < 0 && first > this.floor) {
            first -= 1;
            skip += this.rowsAt(first);
        }
        if (skip < 0) return { first: this.floor, skip: 0 };
        while (first < this.total - 1 && skip >= this.rowsAt(first)) {
            skip -= this.rowsAt(first);
            first += 1;
        }
        return { first, skip: first < this.total ? Math.min(skip, this.rowsAt(first) - 1) : 0 };
    }

    private clamp(position: Position): Position {
        if (position.first < this.floor) return { first: this.floor, skip: 0 };
        const bottom = this.bottom;
        return compare(position, bottom) > 0 ? bottom : position;
    }

    /**
     * Keeps a paused top row when the viewport grows beyond the rows after it, so the window may
     * sit below the bottom position without following.
     */
    private anchorClamp(position: Position): Position {
        if (position.first < this.floor) return { first: this.floor, skip: 0 };
        const last = Math.max(this.floor, this.total - 1);
        if (position.first > last) return { first: last, skip: 0 };
        const rows = position.first < this.total ? this.rowsAt(position.first) : 1;
        return { first: position.first, skip: Math.min(position.skip, Math.max(0, rows - 1)) };
    }

    private setPosition(position: Position): void {
        this.first = position.first;
        this.skip = position.skip;
    }

    private moveTo(position: Position): void {
        const clamped = this.clamp(position);
        this.setPosition(clamped);
        this.following = compare(clamped, this.bottom) === 0;
        if (this.following) this.unreadCount = 0;
    }
}

/** A window position: the first painted item and how many of its rows sit above the top edge. */
interface Position {
    first: number;
    skip: number;
}

function compare(left: Position, right: Position): number {
    return left.first - right.first || left.skip - right.skip;
}
