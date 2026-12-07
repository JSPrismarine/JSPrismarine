import type { Logger } from '@jsprismarine/logger';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { readPacketHeader, withSubClientIds } from '@jsprismarine/protocol/NetworkPacket';

import ClientConnection from './ClientConnection';
import type { encodePacketBatch } from './encodePacketBatch';
import { encodePacketsForCodec } from './encodePacketBatch';
import type { PacketBatchSendOptions, SignedLoginData } from './MinecraftSession';

/** How a sub client's connection ended. */
export type SubClientClose = 'left' | 'withPrimary';

/**
 * A split screen player: a second, third or fourth local player on another player's connection.
 *
 * A Bedrock client adds one with `SubClientLoginPacket` and stamps each packet the player sends
 * with its sub-client id. The server answers with the id in the sender bits of the header.
 * Protocols 2193, 2225 and 2259's pinned servers read a sub client's id from the header's target
 * bits (`targetSubClientId`) and stamp their answers in the sender bits (`senderSubClientId`).
 *
 * It is a connection of its own to everything above the network: it holds one player session,
 * keeps its own phase, and is what that session sends through. It owns no transport. Each packet
 * it sends is encoded here, given its sub-client id, and queued on the primary connection, which
 * batches, compresses, encrypts and frames it with its own packets, in the order they were sent.
 * @bdsSee sub-client-join
 */
export default class SubClientConnection extends ClientConnection {
    /** Whether the connection has ended, so it ends once. */
    private closed = false;

    /** Tail of the sends that wait for a batch still being encoded, and how many do. */
    private batchTail: Promise<void> = Promise.resolve();
    private waitingBatches = 0;

    /**
     * @param primary - The connection whose player added this one.
     * @param subClientId - The id, 1 to 3, the client stamps this player's packets with.
     * @param log - Where send failures are logged.
     * @param onClose - Told once when the connection ends: when the player left, or along with
     *   the primary connection.
     */
    public constructor(
        private readonly primary: ClientConnection,
        public readonly subClientId: number,
        private readonly log: Logger,
        private readonly onClose: (connection: SubClientConnection, how: SubClientClose) => void
    ) {
        super(primary.getTransportConnection(), log);
        // The primary negotiated these before its player joined; a sub client never does.
        this.codec = primary.codec;
        this.compressionAlgorithm = primary.compressionAlgorithm;
        this.compressionThreshold = primary.compressionThreshold;
        this.hasCompression = primary.hasCompression;
        this.phase = 'login';
    }

    /** The connection whose player added this one, which owns the transport. */
    public override getPrimary(): ClientConnection {
        return this.primary;
    }

    /**
     * Whether a split screen player's login may be taken as its account's. Nothing proves its
     * identity key: the pinned servers send a split screen player no encryption handshake, and a
     * transport that proves a key while connecting proved the primary's.
     *
     * From protocol 2225 the login's client data, signed by that key, names the PlayFab id of the
     * primary player it joins under (`PrimaryPlayFabId`). Mojang's protocol notes for 2225 say a
     * server refuses a split screen login whose binding is not the primary's on that connection,
     * with the new `SubClientLoginNotBound` reason. Only a signed login's binding means anything,
     * so this is asked only in online mode.
     *
     * That binding is what this accepts in place of the proof. A login recorded from somebody's
     * own join names no primary, so it is refused. One recorded from somebody's split screen
     * names that player's primary, whose PlayFab id is the primary client's own claim. Such a
     * login travels encrypted, so only the server it was sent to holds it. A login with no
     * binding, as every login before protocol 2225 is, is refused.
     * @param _identityPublicKey - The key the login names, which nothing here can prove.
     * @param login - The login's signed client data.
     */
    public override async provesIdentityKey(_identityPublicKey: string, login?: SignedLoginData): Promise<boolean> {
        const primary = login?.primaryPlayFabId ?? '';
        return primary !== '' && primary === this.primary.playFabId;
    }

    /** Sends nothing: the primary's pings check the client the two players share. */
    public override startKeepAlive(): void {}

    /** Encodes a packet with this player's sub-client id and queues it on the primary. */
    public override async sendDataPacket(packet: NetworkPacket<unknown>, comp = true, direct = false): Promise<void> {
        const encoded = this.encode([packet]);
        if (encoded === undefined) return;
        await this.inOrder(() => this.primary.sendEncoded(encoded.packets, encoded.buffers, comp, direct));
    }

    /**
     * Queues packets with this player's sub-client id, without waiting for them to be framed. The
     * fragment cache options are ignored: a cached fragment holds a header another player's copy
     * wrote.
     */
    public override sendPackets(
        packets: readonly NetworkPacket<unknown>[],
        { direct = true, compressed = true }: PacketBatchSendOptions = {}
    ): void {
        const encoded = this.encode(packets);
        if (encoded === undefined) return;
        void this.inOrder(() => this.primary.sendEncoded(encoded.packets, encoded.buffers, compressed, direct)).catch(
            (error: unknown) => this.log.error(error)
        );
    }

    /**
     * Sends packets as one batch deflated on libuv's pool, as a primary's
     * {@link ClientConnection.sendPacketsAsync} does for the terrain it sends.
     */
    public override async sendPacketsAsync(
        packets: readonly NetworkPacket<unknown>[],
        { direct = true, compressed = true }: PacketBatchSendOptions = {}
    ): Promise<void> {
        const encoded = this.encode(packets);
        if (encoded === undefined) return;
        await this.inOrder(() =>
            this.primary.sendEncodedAsync(encoded.packets, encoded.buffers, { direct, compressed })
        );
    }

    /**
     * Sends the packets of a batch encoded for several players. The batch's bytes carry no
     * sub-client id, so the packets are batched again from their own bytes, each given this
     * player's id.
     */
    public override async sendSharedBatch(
        _content: Buffer,
        packets: readonly NetworkPacket<unknown>[],
        direct = false,
        packetBuffers?: readonly Buffer[]
    ): Promise<void> {
        await this.inOrder(() => this.sendStamped(packets, packetBuffers, direct));
    }

    /**
     * As {@link SubClientConnection.sendSharedBatch}, since the cached compression carries no
     * sub-client id, but deflated on libuv's pool: this is how chunks are sent.
     */
    public override async sendSharedCompressedBatchAsync(
        _content: Buffer,
        packets: readonly NetworkPacket<unknown>[],
        direct = false,
        packetBuffers?: readonly Buffer[]
    ): Promise<void> {
        await this.inOrder(() =>
            this.primary.sendEncodedAsync(packets, this.stamp(this.buffersOf(packets, packetBuffers)), {
                direct,
                compressed: this.hasCompression
            })
        );
    }

    /**
     * Sends a shared batch whose encoding has not finished, as
     * {@link SubClientConnection.sendSharedBatch} sends a finished one, in the order it was asked for.
     */
    public override async sendSharedBatchAsync(
        batchPromise: Promise<ReturnType<typeof encodePacketBatch>>,
        failedPacket: NetworkPacket<unknown>
    ): Promise<void> {
        this.waitingBatches++;
        let sent: Promise<void> = Promise.resolve();
        // Queued in the order it was asked for, as the primary's own shared sends are, so a
        // packet sent while this batch compresses does not overtake it.
        const queued = this.batchTail
            .then(async () => {
                let batch: ReturnType<typeof encodePacketBatch>;
                try {
                    batch = await batchPromise;
                } catch (error: unknown) {
                    this.log.error(error);
                    this.log.warn(`Packet §b${failedPacket.getName()}§r to a split screen player failed`);
                    return;
                }
                sent = this.sendStamped(batch.packets, batch.packetBuffers, false);
            })
            .finally(() => this.waitingBatches--);
        this.batchTail = queued.catch(() => {});
        await queued;
        await sent;
    }

    /** Flushes the primary's queue, which holds this player's packets. */
    public override async flushOutboundPackets(): Promise<void> {
        await this.primary.flushOutboundPackets();
    }

    /** Whether the primary has framed everything, this player's packets included. */
    public override isOutboundSettled(): boolean {
        return this.primary.isOutboundSettled();
    }

    /** Resolves once the primary has framed everything, this player's packets included. */
    public override async settleOutbound(): Promise<void> {
        await this.primary.settleOutbound();
    }

    /** Whether a shared batch this player was sent is still being encoded, so not yet queued. */
    public hasWaitingBatches(): boolean {
        return this.waitingBatches > 0;
    }

    /** Resolves once every shared batch this player was sent so far is queued on the primary. */
    public async settleBatches(): Promise<void> {
        await this.batchTail;
    }

    /** Ends this player's part of the connection; the transport stays open for the primary's. */
    public override forceDisconnect(): void {
        this.end('left');
    }

    /**
     * Takes this player out along with the primary's, which is leaving. Its client is going, so
     * it is sent nothing.
     */
    public closeWithPrimary(): void {
        this.closePlayerSession();
        this.end('withPrimary');
    }

    private end(how: SubClientClose): void {
        if (this.closed) return;
        this.closed = true;
        this.primary.detachSubClient(this);
        this.onClose(this, how);
    }

    /**
     * Encodes packets for the codec the primary negotiated and gives each this player's
     * sub-client id.
     * @returns The packets and their bytes, or undefined when one did not encode, which is logged.
     */
    private encode(
        packets: readonly NetworkPacket<unknown>[]
    ): { packets: readonly NetworkPacket<unknown>[]; buffers: Buffer[] } | undefined {
        try {
            const encoded = encodePacketsForCodec(packets, this.codec);
            return { packets: encoded.packets, buffers: this.stamp(encoded.buffers) };
        } catch (error: unknown) {
            this.log.error(error);
            this.log.warn(`Packet §b${packets[0]?.getName() ?? 'batch'}§r to a split screen player failed to encode`);
            return undefined;
        }
    }

    /** Queues packets encoded for another player, from their bytes or encoded again. */
    private sendStamped(
        packets: readonly NetworkPacket<unknown>[],
        packetBuffers: readonly Buffer[] | undefined,
        direct: boolean
    ): Promise<void> {
        return this.primary.sendEncoded(
            packets,
            this.stamp(this.buffersOf(packets, packetBuffers)),
            this.hasCompression,
            direct
        );
    }

    /** The bytes of packets encoded for another player, or the packets encoded again. */
    private buffersOf(
        packets: readonly NetworkPacket<unknown>[],
        packetBuffers: readonly Buffer[] | undefined
    ): readonly Buffer[] {
        return packetBuffers ?? packets.map((packet) => packet.encodeTransient(this.codec.context));
    }

    /**
     * Gives each packet this player's sub-client id in the sender bits. The target bits stay as
     * the packet was encoded: the pinned servers name a split screen player there on the
     * `AddPlayer` that shows it, whoever the packet is for.
     * @bdsSee sub-client-join
     */
    private stamp(buffers: readonly Buffer[]): Buffer[] {
        return buffers.map((buffer) =>
            withSubClientIds(buffer, {
                senderSubClientId: this.subClientId,
                targetSubClientId: readPacketHeader(buffer).targetSubClientId
            })
        );
    }

    /** Queues a send now, or behind a shared batch that is still being encoded. */
    private inOrder(queue: () => Promise<void>): Promise<void> {
        if (this.waitingBatches === 0) return queue();
        let sent: Promise<void> = Promise.resolve();
        const queued = this.batchTail.then(() => {
            sent = queue();
        });
        this.batchTail = queued.catch(() => {});
        return queued.then(() => sent);
    }
}
