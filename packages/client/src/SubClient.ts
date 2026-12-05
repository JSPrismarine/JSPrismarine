import {
    DisconnectPacket,
    PlayStatus,
    PlayStatusPacket,
    RequestChunkRadiusPacket,
    SetLocalPlayerAsInitializedPacket,
    StartGamePacket
} from '@jsprismarine/protocol';
import SubClientLoginPacket from '@jsprismarine/protocol/bedrock/packet/SubClientLoginPacket';
import { ClientErrors } from '@jsprismarine/errors/client';
import { DisconnectReason } from '@jsprismarine/minecraft';
import { EventEmitter } from 'node:events';

import type { IAuthProvider } from '@jsprismarine/auth';
import type { NetworkPacket, StartGame } from '@jsprismarine/protocol';
import type { DecodedPacket } from './net/ClientPacketRegistry';
import type ClientSession from './net/ClientSession';

/** How long a split screen player's join may take before it fails. */
const DEFAULT_TIMEOUT_MS = 30_000;

/** How much world the split screen player asks for, in chunks, as the primary's login does. */
const VIEW_DISTANCE = 8;

/** The highest sub-client id the two bits of a packet header hold. */
const MAX_SUB_CLIENT_ID = 3;

/** Who a split screen player is, and what its login reports. */
export interface SubClientOptions {
    /** The id, 1 to 3, the player's packets are stamped with. */
    readonly subClientId: number;
    /** Signs the player's login. */
    readonly auth: IAuthProvider;
    /** The protocol the primary connection speaks. */
    readonly protocolVersion: number;
    /** `host:port`, as the client reports having dialled it. */
    readonly serverAddress: string;
    readonly timeoutMs?: number;
}

/**
 * A split screen player: a second, third or fourth local player sharing a client's connection,
 * as a console adds one.
 *
 * It logs in with `SubClientLoginPacket` once the connection's own player is in, and from then on
 * every packet it sends carries its sub-client id in the header's target bits. The server's
 * packets for it carry the id in the sender bits, and reach its `packet` event instead of the
 * client's. The join has no handshake and no resource pack exchange: the server follows
 * `PlayStatus(LoginSuccess)` with `StartGame`, as protocols 2193, 2225 and 2259's pinned servers do.
 *
 * @example
 * ```typescript
 * const client = new Client({ host: '127.0.0.1', displayName: 'Steve' });
 * await client.connect();
 * const alex = client.subClient({ subClientId: 1, displayName: 'Alex' });
 * await alex.connect();
 * ```
 */
export default class SubClient extends EventEmitter {
    private startGame: StartGame | null = null;
    private readonly listener = (decoded: DecodedPacket): void => {
        if (decoded.packet.senderSubClientId === this.options.subClientId) this.emit('packet', decoded);
    };

    /**
     * @param session - The primary connection's session, which the player's packets travel on.
     * @param options - Who the player is and what its login reports.
     * @throws Error when the sub-client id is not 1, 2 or 3.
     */
    public constructor(
        private readonly session: ClientSession,
        private readonly options: SubClientOptions
    ) {
        super();
        const { subClientId } = options;
        if (!Number.isInteger(subClientId) || subClientId < 1 || subClientId > MAX_SUB_CLIENT_ID) {
            throw new ClientErrors.SubClientIdOutOfRange({ subClientId });
        }
        session.on('subClientPacket', this.listener);
    }

    /** The id the player's packets are stamped with. */
    public get subClientId(): number {
        return this.options.subClientId;
    }

    /** Null until the server has spawned the player. */
    public getStartGame(): StartGame | null {
        return this.startGame;
    }

    /**
     * Logs the player in and resolves once the server has spawned it.
     * @returns The `StartGame` the server described the player's world with.
     * @throws Error when the server refuses or disconnects the player, or the join times out.
     */
    public async connect(): Promise<StartGame> {
        const credentials = await this.options.auth.createLoginCredentials({
            serverAddress: this.options.serverAddress,
            protocolVersion: this.options.protocolVersion
        });

        let startGame: StartGame | null = null;
        let onPacket: (decoded: DecodedPacket) => void = () => {};
        let timer: NodeJS.Timeout | undefined;
        const joined = new Promise<StartGame>((resolve, reject) => {
            timer = setTimeout(
                () => reject(new ClientErrors.LoginTimedOut({ stage: 'SUB_CLIENT' })),
                this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS
            );
            timer.unref();
            onPacket = ({ packet }) => {
                if (packet instanceof StartGamePacket) {
                    startGame = packet.getPacketData();
                    // As the primary's login does: the server announces the spawn once the
                    // client has said how much world it wants.
                    void this.send(
                        new RequestChunkRadiusPacket({ radius: VIEW_DISTANCE, maxRadius: VIEW_DISTANCE })
                    ).catch(reject);
                } else if (packet instanceof PlayStatusPacket) {
                    const status = packet.getPacketData()?.status;
                    if (status === PlayStatus.LoginSuccess) return;
                    if (status !== PlayStatus.PlayerSpawn) {
                        reject(new ClientErrors.LoginRefused({ status: status ?? 'none' }));
                        return;
                    }
                    const spawned = startGame;
                    if (spawned === null) {
                        reject(new ClientErrors.SpawnedWithoutStartGame());
                        return;
                    }
                    this.send(new SetLocalPlayerAsInitializedPacket({ runtimeEntityId: spawned.runtimeEntityId })).then(
                        () => resolve(spawned),
                        reject
                    );
                } else if (packet instanceof DisconnectPacket) {
                    const reason = packet.getPacketData()?.messages.message;
                    reject(
                        reason
                            ? new ClientErrors.DisconnectedByServer({ reason })
                            : new ClientErrors.DisconnectedByServerWithoutReason()
                    );
                }
            };
            this.on('packet', onPacket);
        });

        try {
            await this.send(
                new SubClientLoginPacket({ chainData: credentials.chainData, clientData: credentials.clientData })
            );
            this.startGame = await joined;
            return this.startGame;
        } finally {
            clearTimeout(timer);
            this.off('packet', onPacket);
        }
    }

    /**
     * Sends a packet as this player: stamped with its sub-client id, on the primary's connection.
     * @param packet - A packet carrying its typed payload, or a field packet with its fields set.
     */
    public async send(packet: NetworkPacket<any>): Promise<void> {
        packet.targetSubClientId = this.options.subClientId;
        await this.session.send(packet);
    }

    /**
     * Takes the player out of the game, as a console does when the player leaves split screen.
     * The primary's connection stays open.
     */
    public async disconnect(): Promise<void> {
        this.session.off('subClientPacket', this.listener);
        await this.send(
            new DisconnectPacket({
                reason: DisconnectReason.DISCONNECTED,
                messages: { skipMessage: true, message: '', filteredMessage: '' }
            })
        );
    }
}
