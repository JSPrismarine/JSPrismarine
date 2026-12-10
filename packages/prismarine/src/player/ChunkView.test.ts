import { describe, expect, it } from 'vitest';

import { ChunkView } from './ChunkView';

const everywhere = (): boolean => true;

/** A view whose client was sent the chunk at 0, 0, which is on its way and not settled yet. */
const sendingOrigin = (): ChunkView => {
    const view = new ChunkView();
    view.enqueue(0, 0);
    view.sender.next();
    return view;
};

/** A view whose client holds the chunk at 0, 0, with nothing queued. */
const holdingOrigin = (): ChunkView => {
    const view = sendingOrigin();
    view.settle(0, 0, true, everywhere);
    return view;
};

describe('ChunkView.resend', () => {
    it('queues a held chunk to be sent again, and counts it loading until it is', () => {
        const view = holdingOrigin();

        view.resend(0, 0);

        expect(view.sender.has(0, 0)).toBe(true);
        expect([view.holds(0, 0), view.isLoading()]).toEqual([false, true]);
    });

    it('adds nothing for a chunk still queued, which is read when it is taken off the queue', () => {
        const view = new ChunkView();
        view.enqueue(0, 0);

        view.resend(0, 0);

        expect(view.sender.size).toBe(1);
    });

    it('queues a chunk on its way again once the client keeps it, as it may predate the change', () => {
        const view = sendingOrigin();

        view.resend(0, 0);
        view.resend(0, 0);
        expect(view.sender.has(0, 0)).toBe(false);

        view.settle(0, 0, true, everywhere);

        expect(view.sender.size).toBe(1);
        expect([view.holds(0, 0), view.isLoading()]).toEqual([false, true]);
        view.sender.next();
        view.settle(0, 0, true, everywhere);
        expect([view.holds(0, 0), view.isLoading(), view.sender.size]).toEqual([true, false, 0]);
    });

    it('queues a chunk on its way that the client dropped once, as any dropped chunk in view is', () => {
        const view = sendingOrigin();

        view.resend(0, 0);
        view.settle(0, 0, false, everywhere);

        expect(view.sender.size).toBe(1);
        view.sender.next();
        view.settle(0, 0, true, everywhere);
        expect([view.holds(0, 0), view.sender.size]).toEqual([true, 0]);
    });

    it('leaves alone a chunk the client does not hold', () => {
        const view = holdingOrigin();

        view.resend(1, 0);

        expect([view.sender.has(1, 0), view.isLoading()]).toEqual([false, false]);
    });
});
