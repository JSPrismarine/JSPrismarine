import { describe, expect, it } from 'vitest';

import { JavaChat, LAST_SEEN_COUNT, LastSeenValidator, SignatureCache, lastSeenChecksum } from './javaSecureChat';

/** A signature of 256 bytes, each `fill`. */
const sig = (fill: number): Buffer => Buffer.alloc(256, fill);

/** The 3-byte set acknowledging the window's slots named. */
const slots = (...indices: number[]): Buffer => {
    const set = Buffer.alloc(3);
    for (const index of indices) set[index >> 3]! |= 1 << (index & 7);
    return set;
};

describe('lastSeenChecksum', () => {
    it("is Java's hash of the signatures' hashes, as an unsigned byte that is never 0", () => {
        // Arrays.hashCode of 256 bytes of 1 is 31^256 + Σ31^i, and the list hash 31 + that.
        const one = sig(1);
        let hash = 1;
        for (let i = 0; i < 256; i++) hash = (Math.imul(31, hash) + 1) | 0;
        expect(lastSeenChecksum([one])).toBe(((Math.imul(31, 1) + hash) | 0) & 0xff || 1);
        expect(lastSeenChecksum([])).toBe(1);
    });
});

describe('LastSeenValidator', () => {
    it('resolves a report into the signatures the client saw, in window order', () => {
        const validator = new LastSeenValidator();
        validator.addPending(sig(1));
        validator.addPending(sig(2));
        // The client's window holds the 20 newest: the two sent are at its end.
        const seen = validator.applyUpdate({
            offset: 2,
            acknowledged: slots(LAST_SEEN_COUNT - 2, LAST_SEEN_COUNT - 1),
            checksum: lastSeenChecksum([sig(1), sig(2)])
        });
        expect(seen).toEqual([sig(1), sig(2)]);
    });

    it('turns down a report that names a message the client was not sent, or a wrong checksum', () => {
        const validator = new LastSeenValidator();
        expect(validator.applyUpdate({ offset: 0, acknowledged: slots(0), checksum: 0 })).toBeUndefined();

        const other = new LastSeenValidator();
        other.addPending(sig(1));
        expect(other.applyUpdate({ offset: 1, acknowledged: slots(LAST_SEEN_COUNT - 1), checksum: 7 })).toBeUndefined();
    });

    it('moves its window only as far as the client was sent', () => {
        const validator = new LastSeenValidator();
        validator.addPending(sig(1));
        expect(validator.applyOffset(2)).toBe(false);
        expect(validator.applyOffset(1)).toBe(true);
        expect(validator.trackedCount).toBe(LAST_SEEN_COUNT);
    });

    it('tracks a signature sent twice in a row once', () => {
        const validator = new LastSeenValidator();
        validator.addPending(sig(1));
        validator.addPending(sig(1));
        expect(validator.trackedCount).toBe(LAST_SEEN_COUNT + 1);
    });
});

describe('SignatureCache', () => {
    it('names a signature by its place once the client remembers it, newest first', () => {
        const cache = new SignatureCache();
        expect(cache.pack(sig(1))).toEqual({ signature: sig(1) });

        cache.push([sig(1)], sig(2));

        expect(cache.pack(sig(2))).toEqual({ id: 0 });
        expect(cache.pack(sig(1))).toEqual({ id: 1 });
        cache.push([], sig(3));
        expect(cache.pack(sig(3))).toEqual({ id: 0 });
        expect(cache.pack(sig(2))).toEqual({ id: 1 });
        expect(cache.pack(sig(1))).toEqual({ id: 2 });
    });
});

describe('JavaChat', () => {
    it('numbers a session chain from 0, and starts again for a new session', () => {
        const chat = new JavaChat(true);
        expect(chat.nextLink()).toBeUndefined();
        const session = { sessionId: 'a', expiresAt: 1n, publicKey: Buffer.alloc(1), keySignature: Buffer.alloc(1) };
        chat.startSession(session);
        expect(chat.nextLink()).toEqual({ sessionId: 'a', index: 0 });
        expect(chat.nextLink()).toEqual({ sessionId: 'a', index: 1 });
        chat.startSession({ ...session, sessionId: 'b' });
        expect(chat.nextLink()).toEqual({ sessionId: 'b', index: 0 });
    });
});
