import { OfflineAuthProvider } from '@jsprismarine/auth';
import ItemStackResponsePacket from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import { Logger } from '@jsprismarine/logger';
import {
    ChangeDimensionPacket,
    DeathInfoPacket,
    DisconnectPacket,
    ItemRegistryPacket,
    LevelChunkPacket,
    MovePlayerPacket,
    NetworkChunkPublisherUpdatePacket,
    NetworkSettingsPacket,
    PlayStatusPacket,
    PlayerActionPacket,
    ResourcePackStackPacket,
    ResourcePacksInfoPacket,
    ServerToClientHandshakePacket,
    StartGamePacket,
    StopSoundPacket,
    TextPacket,
    UpdateEquipPacket,
    newestRelease,
    v2193,
    v2225
} from '@jsprismarine/protocol';
import ActorEventPacket from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';
import AnimatePacket from '@jsprismarine/protocol/bedrock/packet/AnimatePacket';
import BlockActorDataPacket from '@jsprismarine/protocol/bedrock/packet/BlockActorDataPacket';
import CameraAimAssistPacket from '@jsprismarine/protocol/bedrock/packet/CameraAimAssistPacket';
import EditorNetworkPacket from '@jsprismarine/protocol/bedrock/packet/EditorNetworkPacket';
import EmoteListPacket from '@jsprismarine/protocol/bedrock/packet/EmoteListPacket';
import EmotePacket from '@jsprismarine/protocol/bedrock/packet/EmotePacket';
import LevelEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelEventPacket';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import PlaySoundPacket from '@jsprismarine/protocol/bedrock/packet/PlaySoundPacket';
import SetActorLinkPacket from '@jsprismarine/protocol/bedrock/packet/SetActorLinkPacket';
import SetTimePacket from '@jsprismarine/protocol/bedrock/packet/SetTimePacket';
import SyncWorldClocksPacket from '@jsprismarine/protocol/bedrock/packet/SyncWorldClocksPacket';
import * as v2259 from '@jsprismarine/protocol/bedrock/wire/versions/v2259';
import { EventEmitter } from 'node:events';
import Credits, { ShowCreditsPacket } from './Credits';
import DataDrivenScreens from './DataDrivenScreens';
import DimensionChange from './DimensionChange';
import LatencyPing, { NetworkStackLatencyPacket } from './LatencyPing';
import LoginSequence from './login/LoginSequence';
import ClientPacketRegistry from './net/ClientPacketRegistry';
import ClientSession from './net/ClientSession';
import NetherNetTransport from './net/NetherNetTransport';
import { netherNetIdentityOf } from './net/netherNetIdentityOf';
import RakNetTransport from './net/RakNetTransport';
import SubClient from './SubClient';

import type { IAuthProvider } from '@jsprismarine/auth';
import type { ShowCreditsPayload, StartGame } from '@jsprismarine/protocol';
import type { ITransport, TransportStats } from './net/ITransport';
import type { PendingDimensionChange } from './DimensionChange';
import { ClientErrors } from '@jsprismarine/errors/client';

/**
 * The protocol version this client speaks unless it is told otherwise.
 *
 * One default, exactly as the server has one. A mismatch is refused by both ends with a
 * message that says which side is behind, which is the least a client owes somebody who
 * cannot connect.
 */
export const PROTOCOL_VERSION = newestRelease.protocolVersion;

/**
 * The Minecraft version string that goes with each protocol this client can speak, and the
 * Minecraft version to report when speaking each protocol.
 *
 * A server refuses a login whose protocol is not its own, so capturing data from a 1.26.60
 * server means speaking 2225 to it. Protocol packet classes use the selected version to read
 * version-gated fields.
 */
const PROTOCOLS = new Map([
    [v2193.protocolVersion, { minecraftVersion: '1.26.51' }],
    [v2225.protocolVersion, { minecraftVersion: '1.26.60' }],
    [v2259.protocolVersion, { minecraftVersion: v2259.minecraftVersions[0]! }]
]);

/** The Minecraft version this client reports when it speaks {@link PROTOCOL_VERSION}. */
export const MINECRAFT_VERSION: string = PROTOCOLS.get(PROTOCOL_VERSION)!.minecraftVersion;

export interface ClientOptions {
    readonly host: string;
    readonly port?: number;
    /** Defaults to an offline identity under this name. */
    readonly displayName?: string;
    readonly auth?: IAuthProvider;
    readonly logger?: Logger;
    /** Connect as a Bedrock Editor session. When supplying a custom {@link IAuthProvider},
     * include `editorMode` in that provider's `clientData`; this option only applies to the
     * default offline auth provider. */
    readonly editorMode?: boolean;
    /** Supply one for single player; omit it and the client dials over {@link ClientOptions.network}. */
    readonly transport?: ITransport;
    /**
     * Which transport to dial when no {@link ClientOptions.transport} is given: RakNet over UDP,
     * the default, or NetherNet, signaled over HTTP on the TCP side of the port.
     */
    readonly network?: 'raknet' | 'nethernet';
    readonly loginTimeoutMs?: number;
    /**
     * Which protocol to speak. Defaults to {@link PROTOCOL_VERSION}.
     *
     * A server admits one version and refuses every other, so this is only worth setting to
     * reach a server of a version this client does not default to - which is what the
     * Bedrock capture tool does when it records a newer server's data.
     *
     * @throws Error from the constructor when the version has no layout here.
     */
    readonly protocolVersion?: number;
    /**
     * Whether the client reports each data-driven screen the server closes as closed, as a
     * player's client does. True by default; a caller that scripts its own reports, such as the
     * scripting capture's client, turns it off.
     */
    readonly answersScreenCloses?: boolean;
}

/**
 * A Minecraft: Bedrock Edition client, with no interface attached to it.
 *
 * Everything the game needs and nothing it needs a screen for, which is what lets the same
 * object serve the windowed client, the headless one and each of the several hundred
 * connections a load test opens. It owns a transport, a session and a login; what it
 * deliberately does not own is a renderer, an input device or a main loop.
 *
 * @example
 * ```typescript
 * const client = new Client({ host: '127.0.0.1', displayName: 'Steve' });
 * await client.connect();
 * client.on('text', (message) => console.log(message));
 * ```
 */
export default class Client extends EventEmitter {
    private readonly logger: Logger;
    private readonly auth: IAuthProvider;
    private readonly registry: ClientPacketRegistry;
    private readonly transport: ITransport;
    private readonly session: ClientSession;
    private readonly dimensionChange: DimensionChange;
    private readonly credits: Credits;
    private readonly screens: DataDrivenScreens;

    /** The protocol this client speaks, resolved from the options. */
    private readonly protocolVersion: number;

    private login: LoginSequence | null = null;
    private startGame: StartGame | null = null;
    private connected = false;
    /** True once `connect` dialed the transport, so there is a socket for `disconnect` to release. */
    private dialed = false;

    public constructor(private readonly options: ClientOptions) {
        super();

        this.logger = options.logger ?? new Logger();

        this.protocolVersion = options.protocolVersion ?? PROTOCOL_VERSION;
        const protocol = PROTOCOLS.get(this.protocolVersion);
        if (protocol === undefined) {
            throw new ClientErrors.UnsupportedProtocol({
                protocols: [...PROTOCOLS.keys()].join(' and '),
                protocolVersion: this.protocolVersion
            });
        }

        this.registry = new ClientPacketRegistry(this.protocolVersion);

        this.auth =
            options.auth ??
            new OfflineAuthProvider({
                displayName: options.displayName ?? 'Player',
                // A server checks the version a client reports against the protocol it
                // announced, so the two have to be set together.
                clientData: { gameVersion: protocol.minecraftVersion, editorMode: options.editorMode }
            });

        this.registry.registerAll([
            NetworkSettingsPacket,
            PlayStatusPacket,
            ServerToClientHandshakePacket,
            DisconnectPacket,
            ItemRegistryPacket,
            ResourcePacksInfoPacket,
            ResourcePackStackPacket,
            StartGamePacket,
            TextPacket,
            EditorNetworkPacket,
            // The death screen's copy of the cause, which nothing here reads but a listener may.
            DeathInfoPacket,
            // The dimension change sequence, in the order the server sends it, and the
            // teleport that ends it.
            ChangeDimensionPacket,
            StopSoundPacket,
            NetworkChunkPublisherUpdatePacket,
            PlayerActionPacket,
            LevelChunkPacket,
            MovePlayerPacket,
            // The end credits a first exit through the End's portal starts.
            ShowCreditsPacket,
            // The server's keep-alive ping.
            NetworkStackLatencyPacket,
            // The sounds and world events a server plays, which a listener may read.
            LevelSoundEventPacket,
            PlaySoundPacket,
            LevelEventPacket,
            // A block entity's tags, such as the slots a crafter has turned off, which a listener may read.
            BlockActorDataPacket,
            // The clock, by either packet a server keeps it with, and what an entity does where
            // everybody sees it, such as getting out of bed.
            SetTimePacket,
            SyncWorldClocksPacket,
            AnimatePacket,
            ActorEventPacket,
            // Who rides what: a mount or a dismount, which a listener may read.
            SetActorLinkPacket,
            // A mount's inventory screen, which a Bedrock server opens with this instead of `ContainerOpen`.
            UpdateEquipPacket,
            // The emotes another player has equipped, which a listener may read.
            EmoteListPacket,
            // An emote a player plays, which a listener may read.
            EmotePacket,
            // The aim assist a server sets or clears for the player, which a listener may read.
            CameraAimAssistPacket,
            // The server's answer to each item stack request, which a listener may read.
            ItemStackResponsePacket,
            // A behavior pack's data-driven `@minecraft/server-ui` screens.
            ...DataDrivenScreens.PACKETS
        ]);

        const dial = { host: options.host, port: options.port ?? 19132, timeoutMs: options.loginTimeoutMs };
        this.transport =
            options.transport ??
            (options.network === 'nethernet'
                ? // A signed-in provider's offer carries its token; an offline one's signs its own.
                  new NetherNetTransport({ ...dial, identity: () => netherNetIdentityOf(this.auth) })
                : new RakNetTransport(this.logger, dial));

        this.session = new ClientSession(this.transport, this.registry, this.logger);

        this.transport.on('close', (reason) => {
            this.connected = false;
            this.login?.onTransportClosed(reason);
            this.emit('disconnect', reason);
        });

        this.session.on('packet', (packet) => this.emit('packet', packet));

        // Answers the server's `ChangeDimension` for the life of the connection; the login
        // never sees one, so this is not part of `LoginSequence`.
        this.dimensionChange = new DimensionChange(this.session, () => this.startGame?.runtimeEntityId ?? 0n);
        this.dimensionChange.on('end', (change: PendingDimensionChange) => this.emit('dimensionChange', change));

        // Answers the server's `ShowCredits Start`, which arrives once per save on the first
        // exit through the End's portal; the `ChangeDimension` it releases goes through the
        // responder above.
        this.credits = new Credits(this.session, () => this.startGame?.runtimeEntityId ?? 0n);
        this.credits.on('finished', (credits: ShowCreditsPayload) => this.emit('credits', credits));

        // Follows the data-driven screens a behavior pack shows, and answers the server closing one.
        this.screens = new DataDrivenScreens(this.session, this.protocolVersion, options.answersScreenCloses ?? true);

        // Answers the server's keep-alive pings, so a server that drops a silent client keeps
        // this one.
        new LatencyPing(this.session);
    }

    /**
     * Connects, logs in, and resolves once the server has spawned us.
     *
     * One call rather than `connect` then `login`, because there is nothing useful a caller
     * can do between the two: every packet before the spawn belongs to the handshake.
     */
    public async connect(): Promise<StartGame> {
        if (this.connected) throw new ClientErrors.AlreadyConnected();

        this.dialed = true;
        await this.transport.connect();
        this.connected = true;

        this.login = new LoginSequence(this.session, this.auth, {
            protocolVersion: this.protocolVersion,
            serverAddress: `${this.options.host}:${this.options.port ?? 19132}`,
            timeoutMs: this.options.loginTimeoutMs
        });

        try {
            const { startGame } = await this.login.run();
            this.startGame = startGame;
            this.emit('spawn', startGame);
            return startGame;
        } catch (error: unknown) {
            // The transport is torn down on a failed login rather than left open: a socket
            // that got as far as RakNet but no further is not something a caller can retry
            // on, and leaving it would keep the process alive.
            this.transport.close('login failed');
            throw error;
        }
    }

    /**
     * Closes the connection and releases the transport.
     *
     * Runs whether or not the client still counts as connected: a server that ended the connection
     * leaves the transport's socket bound and its RakNet ticker running until the transport is
     * closed, and both transports' `close` is safe to call again. A client that never dialed has
     * nothing to release.
     */
    public disconnect(reason = 'client disconnect'): void {
        this.connected = false;
        if (!this.dialed) return;

        this.transport.close(reason);
    }

    public isConnected(): boolean {
        return this.connected;
    }

    /** Null until the login completes. */
    public getStartGame(): StartGame | null {
        return this.startGame;
    }

    public getSession(): ClientSession {
        return this.session;
    }

    public getRegistry(): ClientPacketRegistry {
        return this.registry;
    }

    /** The dimension change responder, which also knows whether one is in progress. */
    public getDimensionChange(): DimensionChange {
        return this.dimensionChange;
    }

    /** The end credits responder, which answers the server's `ShowCredits Start`. */
    public getCredits(): Credits {
        return this.credits;
    }

    /** The data-driven `@minecraft/server-ui` screens the server has open, and the player's answers to them. */
    public getScreens(): DataDrivenScreens {
        return this.screens;
    }

    public getStats(): TransportStats {
        return this.transport.getStats();
    }

    public async getIdentity() {
        return this.auth.getIdentity();
    }

    /**
     * A split screen player on this client's connection, which {@link SubClient.connect} logs in
     * once this client has joined.
     * @param options - The player's sub-client id, 1 to 3, and who it is: an offline identity
     *   under `displayName` unless `auth` is given.
     * @param options.subClientId - The id its packets are stamped with.
     * @param options.displayName - The name of the offline identity it logs in with.
     * @param options.auth - Signs its login, in place of an offline identity.
     * @returns The player, not yet logged in.
     */
    public subClient({
        subClientId,
        displayName = 'Player',
        auth
    }: {
        readonly subClientId: number;
        readonly displayName?: string;
        readonly auth?: IAuthProvider;
    }): SubClient {
        return new SubClient(this.session, {
            subClientId,
            auth:
                auth ??
                new OfflineAuthProvider({
                    displayName,
                    clientData: { gameVersion: PROTOCOLS.get(this.protocolVersion)!.minecraftVersion }
                }),
            protocolVersion: this.protocolVersion,
            serverAddress: `${this.options.host}:${this.options.port ?? 19132}`,
            ...(this.options.loginTimeoutMs === undefined ? {} : { timeoutMs: this.options.loginTimeoutMs })
        });
    }
}
