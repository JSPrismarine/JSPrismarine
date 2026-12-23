/**
 * One Java Edition connection: the release it speaks, where it is in the conversation, what its
 * login has agreed so far, and how a packet leaves by it.
 */
import { LevelChunkWithLight } from '@jsprismarine/protocol/java/chunk/levelChunk';
import type { ConfigurationClientInformation } from '@jsprismarine/protocol/java/packet/configuration';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { encodeJavaPacket } from '@jsprismarine/protocol/java/packet/JavaPacket';
import type { JavaSessionKeyPair, JavaSessionKeys } from '@jsprismarine/protocol/java/javaIdentity';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { compressFrame, compressFrameAsync } from '@jsprismarine/protocol/java/wire/compression';
import type { Logger } from '@jsprismarine/logger';

import type { TranslationKey } from '../../chat/ConsoleText';
import { errorMessage } from '../../utils/errorMessage';
import type { KeepAlive } from '../../player/KeepAlive';
import { RoundTripTime } from '../../player/KeepAlive';
import type PlayerSession from '../../player/PlayerSession';
import { ASYNC_PACKET_BATCH_THRESHOLD } from '../../network/encodePacketBatch';
import { JoinDiagnostics } from '../../network/JoinFailure';
import type { TransportConnection } from '../../network/transport/Transport';
import type { JavaResourcePackState, JavaServerAddress } from './javaResourcePack';
import type { JavaProfile } from './javaAuth';
import type { JavaChat } from './javaSecureChat';

/** Where a connection is in the conversation. */
export type JavaConnectionPhase = JavaPacketDefinition['phase'];

/**
 * A translated reason, as the login phase's JSON text component.
 * @param key - A key the server has English for, which the client translates itself.
 * @param args - What fills the key's placeholders.
 * @returns The JSON.
 */
export const translated = (key: TranslationKey, ...args: string[]): string =>
    JSON.stringify(args.length === 0 ? { translate: key } : { translate: key, with: args });

/**
 * Whether a compressed packet deflates on libuv's thread pool: every chunk, the largest and most
 * frequent packet, and any other above the size a Bedrock batch does. A smaller one costs less to
 * deflate at once than a trip through the pool.
 */
const deflatesOnPool = (definition: JavaPacketDefinition, packet: Buffer): boolean =>
    definition.name === LevelChunkWithLight.name || packet.byteLength > ASYNC_PACKET_BATCH_THRESHOLD;

/** One Java Edition connection and its state. */
export class JavaConnection {
    /**
     * The release the connection speaks. Until the handshake names one, the newest: the handshake
     * and the status phase have the same ids and layouts in every release.
     */
    public protocol: JavaProtocol = NEWEST_JAVA_RELEASE;
    public phase: JavaConnectionPhase = 'handshake';
    /** The threshold once `Set Compression` has gone, after which every frame is compressed. */
    public compression?: number;
    /**
     * A login waiting on the client: until 26.4, for its encryption response to the token; from
     * 26.4, for its key, then, once Mojang vouched for it, for `Options Applied`.
     */
    public pending?:
        | { readonly kind: 'rsa'; readonly name: string; readonly verifyToken: Buffer }
        | {
              readonly kind: 'key';
              readonly name: string;
              readonly salt: bigint;
              readonly keyPair: JavaSessionKeyPair;
          }
        | {
              readonly kind: 'options';
              readonly name: string;
              readonly keys: JavaSessionKeys;
              readonly profile: JavaProfile;
          };
    /**
     * The compression threshold a 26.4 login named in `Setup Compression`, which both sides turn
     * on once the client's `Login Acknowledged` arrives.
     */
    public pendingCompression?: number;
    public profile?: JavaProfile;
    /** Whether the server sent `Finish Configuration`, which the client's acknowledgement answers. */
    public configured?: boolean;
    /** The address and port the client dialed, as its handshake names them, which its pack's URL uses. */
    public address?: JavaServerAddress;
    /** The server's resource pack the client loaded, and the one it is answering. */
    public resourcePack?: JavaResourcePackState;
    /** Whether Mojang vouched for the profile, which makes the player a `java` subject rather than `offline`. */
    public verified?: boolean;
    /** The player's session, once they are in the world. */
    public session?: PlayerSession;
    /**
     * Where the last move put the player's feet, and its facing and footing, for the moves that
     * leave some of it out. Kept here rather than read off the player, whose earlier moves may
     * still wait in the input queue.
     */
    public pose?: { x: number; y: number; z: number; yaw: number; pitch: number; onGround: boolean };
    /** Whether the client confirmed a teleport since its last move, as Bedrock's `HandledTeleport` says. */
    public teleportHandled?: boolean;
    /** Whether the transport closed, after which nothing is started for the connection. */
    public closed = false;
    /** The pings that check the client is still there, from its configuration on. */
    public keepAlive?: KeepAlive;
    /**
     * The round trip time the keep-alives measure, kept across the configuration and play phases
     * as vanilla carries a player's latency from one to the other.
     */
    public readonly roundTrip = new RoundTripTime();
    /**
     * The view distance last asked of the session, which may not have applied yet: a request
     * waits for the input step, and a second one can arrive before it.
     */
    public viewDistance?: number;
    /** The client's settings, as it last sent them. */
    public information?: JavaPayload<typeof ConfigurationClientInformation>;
    /** The name of the client's mod loader or launcher, as its `minecraft:brand` message says, such as `vanilla`. */
    public brand?: string;
    /** The connection's secure chat, from its play phase on. */
    public chat?: JavaChat;
    /** Whether the client said it loaded the world around its player, which ends its join. */
    public loaded = false;
    /** Whether the server hung up, rather than the client. */
    public hungUp = false;
    /** Whether the client's own mining is stopped, while its player mines a borrowed block state. */
    public miningStopped?: boolean;
    /** The packets last sent to the client, and whether a failed join was reported. */
    public readonly joinDiagnostics = new JoinDiagnostics();
    /**
     * The tail of the frames waiting on a deflate, and how many there are. A client applies packets
     * in the order they arrive, so what is sent while a chunk deflates waits behind it.
     */
    private outbound: Promise<void> = Promise.resolve();
    private waiting = 0;

    /**
     * @param transport - The TCP connection the packets travel over.
     * @param log - Where a failure is logged.
     */
    public constructor(
        public readonly transport: TransportConnection,
        private readonly log: Pick<Logger, 'debug' | 'warn'>
    ) {}

    /**
     * Sends one packet, compressed once `Set Compression` has gone. The packet is encoded now; its
     * frame leaves behind every packet sent before it.
     * @returns Nothing when the frame left at once; otherwise a promise that settles once the frame
     *   is handed to the transport or dropped, and rejects when it could not be compressed. A
     *   failure closes the connection whether or not the caller waits.
     */
    public send<D extends JavaPacketDefinition>(definition: D, value: JavaPayload<D>): Promise<void> | void {
        const packet = encodeJavaPacket(this.protocol, definition, value);
        const threshold = this.compression;
        if (threshold !== undefined && deflatesOnPool(definition, packet)) {
            return this.sendQueued(async () => {
                // A chunk nobody can receive is not worth a deflate.
                if (!this.transport.open) return;
                this.sendFrame(definition, await compressFrameAsync(packet, threshold));
            });
        }
        const frame = threshold === undefined ? packet : compressFrame(packet, threshold);
        if (this.waiting > 0) return this.sendQueued(async () => this.sendFrame(definition, frame));
        this.sendFrame(definition, frame);
    }

    /** Sends behind the frames that wait, closing the connection if it fails. */
    private sendQueued(work: () => Promise<void>): Promise<void> {
        const sent = this.chain(work);
        this.queue(sent);
        return sent;
    }

    /** Hands a frame to the transport, which writes frames in the order it is given them. */
    private sendFrame(definition: JavaPacketDefinition, frame: Buffer): void {
        this.transport.sendFrame(frame);
        this.joinDiagnostics.sent.add(definition.name);
    }

    /** Runs work behind the frames that wait, keeping one failure from stopping the rest. */
    private chain(work: () => Promise<void>): Promise<void> {
        this.waiting += 1;
        const done = this.outbound.then(work).finally(() => {
            this.waiting -= 1;
        });
        this.outbound = done.catch(() => {});
        return done;
    }

    /** Hangs up, once what was sent before has gone, so a goodbye behind a chunk reaches the client. */
    public close(): Promise<void> {
        this.hungUp = true;
        const closeTransport = (): Promise<void> => Promise.resolve(this.transport.close());
        return this.waiting === 0 ? closeTransport() : this.chain(closeTransport);
    }

    /**
     * Logs a join that failed through the server's fault, with a link to report it, once per
     * connection. Nothing is reported for a server list ping, nor once the client loaded the world.
     * @param cause - What went wrong, as one sentence.
     * @param error - The error the server threw, when it threw one.
     * @returns Whether it was logged.
     */
    public reportJoinFailure(cause: string, error?: unknown): boolean {
        if (this.loaded || this.phase === 'handshake' || this.phase === 'status') return false;
        const address = this.transport.address.toToken();
        const name = this.profile?.name ?? this.pending?.name;
        return this.joinDiagnostics.report(this.log, name === undefined ? address : `${name} (${address})`, {
            edition: 'Java',
            minecraftVersions: [this.protocol.minecraftVersion],
            protocolVersion: this.protocol.protocolVersion,
            phase: this.phase,
            cause,
            ...(error === undefined ? {} : { error })
        });
    }

    /**
     * Lets an input the world applies later go on without the connection waiting for it, and
     * closes the connection if it fails, as a packet it could not read closes it.
     */
    public queue(applied: Promise<void>): void {
        void applied.catch((error: unknown) => this.failed(error));
    }

    /** Closes a connection whose queued work failed. */
    public async failed(error: unknown): Promise<void> {
        this.log.debug(`Java connection ${this.transport.id} failed in play: ${errorMessage(error)}`);
        this.reportJoinFailure('The server failed to apply what the client sent while it joined.', error);
        await this.close();
    }
}
