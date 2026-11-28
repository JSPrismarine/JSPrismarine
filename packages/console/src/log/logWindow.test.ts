import { describe, expect, it } from 'vitest';
import { LogWindow } from './logWindow';

const list = (count: number) => Array.from({ length: count }, (_, index) => index);

function windowOf(height: number, total: number): LogWindow {
    const window = new LogWindow(height);
    window.onReset(total);
    return window;
}

describe('LogWindow', () => {
    it('starts following with the newest rows at the bottom', () => {
        const window = windowOf(5, 12);
        expect(window.follow).toBe(true);
        expect(window.offset).toBe(7);
        expect(window.slice(list(12))).toEqual([7, 8, 9, 10, 11]);
    });

    it('shows everything from the top when the list fits', () => {
        const window = windowOf(5, 3);
        expect(window.offset).toBe(0);
        expect(window.slice(list(3))).toEqual([0, 1, 2]);
    });

    it('keeps the bottom in view while following', () => {
        const window = windowOf(5, 12);
        window.onAppended(3);
        expect(window.offset).toBe(10);
        expect(window.unread).toBe(0);
    });

    it('pauses follow when scrolling up and counts lines appended while paused', () => {
        const window = windowOf(5, 12);
        window.scrollBy(-2);
        expect(window.follow).toBe(false);
        expect(window.offset).toBe(5);

        window.onAppended(4);
        expect(window.offset).toBe(5);
        expect(window.unread).toBe(4);
        window.onAppended(1);
        expect(window.unread).toBe(5);
    });

    it('shifts the anchor when the list evicts rows from the front while paused', () => {
        const window = windowOf(5, 12);
        window.scrollBy(-3);
        window.onAppended(2, 2);
        expect(window.offset).toBe(2);
        expect(window.unread).toBe(2);
        expect(window.slice(list(12))).toEqual([2, 3, 4, 5, 6]);

        window.onAppended(0, 5);
        expect(window.offset).toBe(0);
    });

    it('keeps the total in step with evictions while following', () => {
        const window = windowOf(5, 12);
        window.onAppended(1, 1);
        expect(window.offset).toBe(7);
        expect(window.slice(list(12))).toEqual([7, 8, 9, 10, 11]);
    });

    it('resumes follow and clears unread when scrolling reaches the bottom', () => {
        const window = windowOf(5, 12);
        window.scrollBy(-3);
        window.onAppended(2);
        window.scrollBy(10);
        expect(window.offset).toBe(9);
        expect(window.follow).toBe(true);
        expect(window.unread).toBe(0);
    });

    it('does not scroll past the top', () => {
        const window = windowOf(5, 12);
        window.scrollBy(-100);
        expect(window.offset).toBe(0);
        expect(window.follow).toBe(false);
    });

    it('pages by one screen minus one row of overlap', () => {
        const window = windowOf(5, 30);
        window.pageUp();
        expect(window.offset).toBe(21);
        window.pageUp();
        expect(window.offset).toBe(17);
        window.pageDown();
        expect(window.offset).toBe(21);
        window.pageDown();
        expect(window.offset).toBe(25);
        expect(window.follow).toBe(true);
    });

    it('jumps to the top and pauses, and to the bottom and follows again', () => {
        const window = windowOf(5, 12);
        window.toTop();
        expect(window.offset).toBe(0);
        expect(window.follow).toBe(false);
        window.onAppended(2);
        expect(window.unread).toBe(2);

        window.toBottom();
        expect(window.offset).toBe(9);
        expect(window.follow).toBe(true);
        expect(window.unread).toBe(0);
    });

    it('keeps following when the list fits and lines are appended', () => {
        const window = windowOf(5, 2);
        window.scrollBy(-1);
        expect(window.follow).toBe(true);
        window.onAppended(1);
        expect(window.offset).toBe(0);
        expect(window.unread).toBe(0);
    });

    it('re-anchors to the bottom on resize while following', () => {
        const window = windowOf(5, 12);
        window.onResize(3);
        expect(window.height).toBe(3);
        expect(window.offset).toBe(9);
        expect(window.slice(list(12))).toEqual([9, 10, 11]);
    });

    it('keeps the top row when resizing while paused', () => {
        const window = windowOf(5, 12);
        window.scrollBy(-3);
        window.onResize(6);
        expect(window.offset).toBe(4);
        expect(window.follow).toBe(false);
        window.onResize(20);
        expect(window.offset).toBe(4);
        expect(window.follow).toBe(false);
    });

    it('clamps the offset when the list is rebuilt and clears unread', () => {
        const window = windowOf(5, 30);
        window.scrollBy(-10);
        window.onAppended(3);
        window.onReset(22);
        expect(window.offset).toBe(15);
        expect(window.follow).toBe(false);
        expect(window.unread).toBe(0);
    });

    it('scrolls to a given index, keeping it in view', () => {
        const window = windowOf(5, 30);
        window.scrollTo(10);
        expect(window.follow).toBe(false);
        expect(window.offset).toBe(10);
        window.scrollTo(29);
        expect(window.follow).toBe(true);
        window.scrollTo(0);
        expect(window.offset).toBe(0);
    });

    it('resumes follow after a shorter rebuild but preserves a paused resize anchor', () => {
        const rebuilt = windowOf(5, 30);
        rebuilt.scrollBy(-10);
        rebuilt.onAppended(2);
        rebuilt.onReset(4);
        expect(rebuilt.follow).toBe(true);
        expect(rebuilt.unread).toBe(0);
        rebuilt.onAppended(3);
        expect(rebuilt.slice(list(7))).toEqual([2, 3, 4, 5, 6]);

        const resized = windowOf(5, 12);
        resized.scrollBy(-1);
        resized.onAppended(1);
        resized.onResize(20);
        expect(resized.offset).toBe(6);
        expect(resized.follow).toBe(false);
        expect(resized.unread).toBe(1);
    });

    describe('items taller than one row', () => {
        /** A window over `total` items that each paint `rows` rows. */
        function tallWindow(height: number, total: number, rows: number | ((index: number) => number)): LogWindow {
            const window = new LogWindow(height, typeof rows === 'number' ? () => rows : rows);
            window.onReset(total);
            return window;
        }

        it("follows with the newest item's last row on the bottom edge", () => {
            const window = tallWindow(10, 20, 3);
            expect(window.follow).toBe(true);
            expect(window.offset).toBe(16);
            expect(window.rowOffset).toBe(2);
            expect(window.slice(list(20))).toEqual([16, 17, 18, 19]);
        });

        it('scrolls by painted rows, not by items', () => {
            const window = tallWindow(10, 20, 3);
            window.scrollBy(-3);
            expect(window.follow).toBe(false);
            expect(window.offset).toBe(15);
            expect(window.rowOffset).toBe(2);
            window.scrollBy(-1);
            expect(window.offset).toBe(15);
            expect(window.rowOffset).toBe(1);
            window.scrollBy(4);
            expect(window.follow).toBe(true);
            expect(window.offset).toBe(16);
            expect(window.rowOffset).toBe(2);
        });

        it('reaches every row from the bottom to the top one row at a time', () => {
            const window = tallWindow(4, 6, (index) => index + 1);
            const seen: string[] = [];
            for (let step = 0; step < 30; step += 1) {
                seen.push(`${window.offset}:${window.rowOffset}`);
                window.scrollBy(-1);
            }
            const tops = [...new Set(seen)];
            // 21 rows in all, four painted: the top edge visits rows 17 down to 0, each exactly once.
            expect(tops).toHaveLength(18);
            expect(tops.at(-1)).toBe('0:0');
        });

        it('pages by one screen minus one row of overlap', () => {
            const window = tallWindow(5, 10, 3);
            // 30 rows, five painted: the top edge moves from row 25 to row 21, the first row of item 7.
            window.pageUp();
            expect(window.offset).toBe(7);
            expect(window.rowOffset).toBe(0);
            window.pageDown();
            expect(window.follow).toBe(true);
        });

        it('scrolls an item into view with its last row on the bottom edge', () => {
            const window = tallWindow(10, 20, 3);
            window.toTop();
            window.scrollTo(6);
            expect(window.offset).toBe(3);
            expect(window.rowOffset).toBe(2);
            window.scrollTo(2);
            expect(window.offset).toBe(2);
            expect(window.rowOffset).toBe(0);
        });

        it('shows the first rows of an item taller than the window', () => {
            const window = tallWindow(4, 5, 10);
            window.toTop();
            window.scrollTo(3);
            expect(window.offset).toBe(3);
            expect(window.rowOffset).toBe(0);
        });

        it('keeps the bottom edge on the newest row when the items grow', () => {
            let rows = 1;
            const window = tallWindow(5, 12, () => rows);
            rows = 2;
            window.onRemeasure();
            expect(window.follow).toBe(true);
            expect(window.offset).toBe(9);
            expect(window.rowOffset).toBe(1);
        });

        it('keeps a paused window on the same item when the items shrink', () => {
            let rows = 3;
            const window = tallWindow(5, 12, () => rows);
            window.scrollBy(-11);
            expect(window.offset).toBe(6);
            expect(window.rowOffset).toBe(2);
            rows = 1;
            window.onRemeasure();
            expect(window.follow).toBe(false);
            expect(window.offset).toBe(6);
            expect(window.rowOffset).toBe(0);
        });
    });

    describe('clear', () => {
        it('hides every current row and shows later rows from the top', () => {
            const window = windowOf(5, 12);
            window.clear();
            expect(window.slice(list(12))).toEqual([]);
            expect(window.follow).toBe(true);

            window.onAppended(2);
            expect(window.slice(list(14))).toEqual([12, 13]);
            expect(window.unread).toBe(0);
        });

        it('does not scroll back into the cleared rows', () => {
            const window = windowOf(5, 12);
            window.clear();
            window.onAppended(3);
            window.scrollBy(-10);
            window.toTop();
            expect(window.offset).toBe(12);
            expect(window.follow).toBe(true);
        });

        it('shifts the cleared boundary when rows are evicted from the front', () => {
            const window = windowOf(5, 12);
            window.clear();
            window.onAppended(1, 4);
            expect(window.slice(list(9))).toEqual([8]);
        });

        it('shows everything again after the list is rebuilt', () => {
            const window = windowOf(5, 12);
            window.clear();
            window.onReset(12);
            expect(window.slice(list(12))).toEqual([7, 8, 9, 10, 11]);
        });
    });
});
