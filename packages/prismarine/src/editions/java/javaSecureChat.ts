/**
 * Secure chat for one Java connection: what the server has to keep so that a signed message one
 * Java player sends reaches the others with a signature their clients can check.
 *
 * A client signs each message over its chat session, its place in the session's chain and the
 * messages it had seen, which it names by acknowledging them out of the last 20 the server sent
 * it. The server resolves those acknowledgements into signatures with the {@link LastSeenValidator}
 * of the sender's connection, and every recipient names a signature by its place in the
 * {@link SignatureCache} its own client mirrors. The server checks no signature itself: each
 * client checks every message against the sender's session, as Mojang signed it.
 */
import type { JavaChatSession } from '@jsprismarine/protocol/java/packet/play';
import type { JavaPackedSignature } from '@jsprismarine/protocol/java/packet/play';

/** How many of the messages sent to a client it acknowledges at a time. */
export const LAST_SEEN_COUNT = 20;

/** How many signatures a client's cache holds. */
const CACHE_CAPACITY = 128;

/** How many messages a client may leave unacknowledged before it is out of step. */
export const MAX_PENDING = 4096;

/** A client's report of the messages it has seen. */
export interface LastSeenUpdate {
    /** How many messages its window moved past since its last report. */
    readonly offset: number;
    /** Which of the window's 20 messages it saw, as a 20-bit set in 3 bytes, bit 0 first. */
    readonly acknowledged: Uint8Array;
    /** A checksum of the signatures it saw, or 0 for none to check. */
    readonly checksum: number;
}

const sameSignature = (a: Uint8Array, b: Uint8Array): boolean => Buffer.compare(a, b) === 0;

/**
 * A signature's checksum, Java's `Arrays.hashCode` over its signed bytes.
 * @javaSource MessageSignature.checksum
 */
const signatureChecksum = (signature: Uint8Array): number => {
    let hash = 1;
    for (const byte of signature) hash = (Math.imul(31, hash) + ((byte << 24) >> 24)) | 0;
    return hash;
};

/**
 * The checksum a client reports of the signatures it saw, as an unsigned byte that is never 0.
 * @javaSource LastSeenMessages.computeChecksum
 */
export const lastSeenChecksum = (signatures: readonly Uint8Array[]): number => {
    let checksum = 1;
    for (const signature of signatures) checksum = (Math.imul(31, checksum) + signatureChecksum(signature)) | 0;
    const byte = checksum & 0xff;
    return byte === 0 ? 1 : byte;
};

/**
 * The messages the server sent one client, in the window the client acknowledges them from.
 * Each signed message sent to the client is pending until the client acknowledges it.
 */
export class LastSeenValidator {
    private readonly tracked: ({ readonly signature: Uint8Array; readonly pending: boolean } | null)[] = Array.from(
        { length: LAST_SEEN_COUNT },
        () => null
    );
    private lastPending: Uint8Array | null = null;

    /** @javaSource LastSeenMessagesValidator.addPending */
    public addPending(signature: Uint8Array): void {
        if (this.lastPending !== null && sameSignature(signature, this.lastPending)) return;
        this.tracked.push({ signature, pending: true });
        this.lastPending = signature;
    }

    /** How many messages the window and the pending ones hold. */
    public get trackedCount(): number {
        return this.tracked.length;
    }

    /**
     * Moves the window past messages the client has seen.
     * @returns Whether the client's offset fit what it was sent.
     * @javaSource LastSeenMessagesValidator.applyOffset
     */
    public applyOffset(offset: number): boolean {
        if (offset < 0 || offset > this.tracked.length - LAST_SEEN_COUNT) return false;
        this.tracked.splice(0, offset);
        return true;
    }

    /**
     * The signatures a client's report names, in window order, which its message was signed over.
     * @returns The signatures, or undefined when the report does not fit what the client was sent.
     * @javaSource LastSeenMessagesValidator.applyUpdate
     */
    public applyUpdate({ offset, acknowledged, checksum }: LastSeenUpdate): Uint8Array[] | undefined {
        if (!this.applyOffset(offset)) return undefined;
        const seen: Uint8Array[] = [];
        for (let i = 0; i < LAST_SEEN_COUNT; i++) {
            const isAcknowledged = (((acknowledged[i >> 3] ?? 0) >> (i & 7)) & 1) === 1;
            const message = this.tracked[i] ?? null;
            if (isAcknowledged) {
                // A message the client says it saw that it was never sent, or ignored before.
                if (message === null) return undefined;
                this.tracked[i] = { signature: message.signature, pending: false };
                seen.push(message.signature);
            } else {
                // A message the client saw before and now says it did not.
                if (message !== null && !message.pending) return undefined;
                this.tracked[i] = null;
            }
        }
        if (checksum !== 0 && checksum !== lastSeenChecksum(seen)) return undefined;
        return seen;
    }
}

/**
 * The signatures a client remembers, in the order it keeps them, by which a message names the
 * signatures its sender saw without sending each in full.
 */
export class SignatureCache {
    private readonly entries: (Uint8Array | null)[] = Array.from({ length: CACHE_CAPACITY }, () => null);

    /**
     * A signature as the client is told it: by its place in the cache, or in full.
     * @javaSource MessageSignature.pack
     */
    public pack(signature: Uint8Array): JavaPackedSignature {
        const id = this.entries.findIndex((entry) => entry !== null && sameSignature(entry, signature));
        return id < 0 ? { signature: Buffer.from(signature) } : { id };
    }

    /**
     * Remembers a message's signature and the ones it was signed over, as the client does when it
     * is shown the message.
     * @javaSource MessageSignatureCache.push(Lnet/minecraft/network/chat/SignedMessageBody;Lnet/minecraft/network/chat/MessageSignature;)V
     */
    public push(lastSeen: readonly Uint8Array[], signature: Uint8Array): void {
        const queue = [...lastSeen, signature];
        const incoming = [...queue];
        for (let i = 0; queue.length > 0 && i < this.entries.length; i++) {
            const entry = this.entries[i] ?? null;
            this.entries[i] = queue.pop()!;
            if (entry !== null && !incoming.some((each) => sameSignature(each, entry))) queue.unshift(entry);
        }
    }
}

/** A message signed in a chat session, as a recipient is shown it. */
export interface SignedLink {
    /** The sender's chat session. */
    readonly sessionId: string;
    /** The message's place in the session's chain, from 0. */
    readonly index: number;
}

/** One Java connection's secure chat. */
export class JavaChat {
    /** The chat session the client signs with, once it named one. */
    public session: JavaChatSession | undefined;
    /** The messages this client was sent, which its reports acknowledge. */
    public readonly lastSeen = new LastSeenValidator();
    /** The signatures this client remembers. */
    public readonly cache = new SignatureCache();
    /** How many player messages this client was sent. */
    public globalIndex = 0;
    /** The next message's place in this client's session chain. */
    private nextIndex = 0;

    /** @param enabled - Whether signed chat reaches other Java players signed. */
    public constructor(public readonly enabled: boolean) {}

    /**
     * Starts a new chain for a session the client named, as vanilla resets a player's chat state.
     * @javaSee ServerGamePacketListenerImpl.resetPlayerChatState
     */
    public startSession(session: JavaChatSession): void {
        this.session = session;
        this.nextIndex = 0;
    }

    /** The next link of this client's chain, for a message it signed, or undefined without a session. */
    public nextLink(): SignedLink | undefined {
        if (this.session === undefined) return undefined;
        return { sessionId: this.session.sessionId, index: this.nextIndex++ };
    }
}
