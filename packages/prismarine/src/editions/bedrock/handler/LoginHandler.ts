import { DisconnectReason } from '@jsprismarine/minecraft';
import { PlayStatus, PlayStatusPacket } from '@jsprismarine/protocol';
import ServerToClientHandshakePacket from '@jsprismarine/protocol/bedrock/packet/ServerToClientHandshakePacket';
import { sessionEncryption } from '../SessionEncryption';
import type LoginPacket from '@jsprismarine/protocol/bedrock/packet/LoginPacket';
import type { Login } from '@jsprismarine/protocol/bedrock/packet/LoginPacket';
import ResourcePacksInfoPacket from '@jsprismarine/protocol/bedrock/packet/ResourcePacksInfoPacket';
import { identityFromXUID, parseLoginIdentity } from '../LoginIdentity';
import { verifyLogin } from '@jsprismarine/auth/server';
import { AuthErrors, LoginRefused } from '@jsprismarine/errors/auth';
import type { ConnectionContext, ConnectionHandler, LoginIdentity } from '../../../player/context/ConnectionContext';
import { accountOf } from '../../../player/context/ConnectionContext';
import { loginRefusalOf } from '../../../player/playerAdmission';
import { englishOf } from '../../../chat/ConsoleText';
import type { HandlerLog } from '../../../player/context/HandlerContext';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type { PlayerIdentity } from '../../../playerIdentity';
import type PlayerSession from '../../../player/PlayerSession';
import { replaceOtherLogins } from '../../../player/replaceOtherLogins';
import { packIdVersionOf } from '../../../resourcePacks/ServedResourcePacks';
import { loginSubject } from '../../../identity/Subject';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';

/**
 * Whether an identity reads as a uuid the way {@link accountOf} reads it, with or without hyphens.
 * @param identity - The identity a login names.
 */
const readsAsUuid = (identity: string): boolean => {
    if (!identity) return false;
    try {
        UUID.fromString(identity);
        return true;
    } catch {
        return false;
    }
};

export default class LoginHandler implements ConnectionHandler<LoginPacket> {
    public static PacketName = 'LoginPacket';
    public readonly phases = ['login'] as const;
    // Login I/O stays out of the tick (ADR 0014): the admission builds the player in front of its join.
    public readonly lane = 'connection';

    /**
     * Says what was refused and what the login actually carried.
     *
     * "Invalid identity" on its own is a dead end: a login can name a player in four places -
     * the certificate chain, the multiplayer token, a uuid derived from an XUID, and the
     * client data - and which of them a client uses depends on its version and on whether it
     * is signed in. Without this, a refusal says only that all four were empty, and finding
     * out which was supposed to be filled means guessing.
     */
    private static reportRefusal(protocolVersion: number, identity: LoginIdentity, log: HandlerLog, why: string): void {
        const found = [
            `protocol=${protocolVersion}`,
            `name=${identity.displayName || 'none'}`,
            `identity=${identity.identity || 'none'}`,
            `xuid=${identity.xuid || 'none'}`,
            `key=${identity.identityPublicKey ? 'yes' : 'no'}`
        ].join(' ');

        log.warn(`Refused a login: ${why}. The packet carried ${found}`);
    }

    /**
     * Turns a login into a player, or refuses it.
     *
     * A version mismatch and a full server are answered with the matching `PlayStatus`, which
     * is what the client renders as "outdated client", "outdated server" and "server full".
     * Everything else is a `Disconnect` whose `DisconnectReason` names the cause on the
     * client's disconnect screen, with the message shown.
     *
     * A login that names an identity key is answered with `ServerToClientHandshake` and
     * finishes in {@link LoginHandler.admit} once the client replies, encrypted unless the
     * transport already encrypts the wire.
     */
    public async handle(packet: LoginPacket, context: ConnectionContext): Promise<void> {
        const { connection, login: services } = context;
        const login = packet.getPacketData();
        if (login === null) throw new PrismarineNetworkErrors.LoginNotDecoded();

        // A failed status is followed by a disconnect, as the docs have it: the status picks
        // the client's "Outdated client" or "Outdated server" screen, and the disconnect
        // carries the matching reason and hangs up. Without it the connection stayed open.
        //
        // Not a second negotiation: the registry was consulted once, at
        // `RequestNetworkSettings`, and this only refuses a login that contradicts the codec
        // that negotiation assigned. A client that skips the negotiation never gets here:
        // its login does not decode under the handshake codec, and the login phase it would
        // be gated on is only entered by negotiating.
        if (login.protocolVersion !== connection.codec.protocolVersion) {
            const outdatedClient = login.protocolVersion < connection.codec.protocolVersion;
            const status = outdatedClient ? PlayStatus.LoginFailed_ClientOld : PlayStatus.LoginFailed_ServerOld;
            await connection.sendDataPacket(new PlayStatusPacket({ status }), true);
            await connection.disconnect(
                outdatedClient
                    ? `Outdated client! Please use ${connection.codec.minecraftVersions.at(-1)}`
                    : 'Outdated server!',
                false,
                outdatedClient ? DisconnectReason.OUTDATED_CLIENT : DisconnectReason.OUTDATED_SERVER
            );
            return;
        }

        const identity = await LoginHandler.identify(login, context);
        if (identity === undefined) return;

        // Before the handshake, so a later login of the same account finds this one while it
        // waits for the client's answer. A reservation replaces nobody; `admit` does that. A linked
        // account reserves the primary's, which a login on the other edition holds.
        services.sessions.reserveIdentity(connection, services.links.resolve(accountOf(identity)));

        // A login that names an identity key is answered with the encryption handshake, and the rest
        // of it waits for the client's reply. One that names none stays in plaintext.
        if (identity.identityPublicKey && (await LoginHandler.beginEncryption(identity, login, context))) {
            return;
        }

        await LoginHandler.admit(identity, context);
    }

    /**
     * Who a login names, or undefined when it is refused, which disconnects its connection.
     *
     * With online mode on the account comes from the verified chain; a login that cannot be
     * verified, or names no player, is refused with a `Disconnect` whose reason says why.
     * @param login - The login's chain and client data, and the protocol it was sent under.
     * @param context - The connection the login arrived on, and what it reads.
     * @returns The identity, verified when online mode asks for it.
     */
    public static async identify(login: Login, context: ConnectionContext): Promise<LoginIdentity | undefined> {
        const { connection, log, config } = context;
        let identity = parseLoginIdentity(login);

        // With online mode on, the account comes from the signed token and nowhere else. The claims
        // parsed above are whatever the client wrote; they are replaced, not trusted, and a login
        // that cannot be verified is refused before anything about it is acted on.
        if (config.getOnlineMode()) {
            try {
                const verified = await verifyLogin(login);
                // A verified login only says the chain is real. Without Minecraft's encryption
                // handshake, nothing else shows this client holds the chain's key and is not
                // sending a login it recorded from somebody else. Protocol 2225's pinned Bedrock
                // Dedicated Server refuses such a login the same way (NotAuthenticated), so this is
                // not an extra check a retail client could fail. A LAN join proves no key and
                // passes; `provesIdentityKey` says why. A split screen player has no handshake of
                // its own, and its connection takes the signed binding to its primary instead.
                if (!(await connection.provesIdentityKey(verified.identityPublicKey, identity))) {
                    throw new AuthErrors.XboxLoginRequired({ cause: new AuthErrors.IdentityDoesNotProveLoginKey() });
                }
                identity = {
                    ...identity,
                    xuid: verified.xuid,
                    displayName: verified.displayName,
                    identity: verified.identity ?? identityFromXUID(verified.xuid),
                    identityPublicKey: verified.identityPublicKey,
                    verified: true
                };
            } catch (error: unknown) {
                if (!(error instanceof LoginRefused)) throw error;
                LoginHandler.reportRefusal(login.protocolVersion, identity, log, error.detail);
                await connection.disconnect(error.message, false, DisconnectReason.NOT_AUTHENTICATED);
                return undefined;
            }
        }

        // Kick the player if their username is invalid
        if (!identity.displayName) {
            LoginHandler.reportRefusal(login.protocolVersion, identity, log, 'no username');
            await connection.disconnect('Invalid username!', false, DisconnectReason.INVALID_PLAYER);
            return undefined;
        }

        // Rejected rather than replaced. A login carrying no identity used to be handed a
        // freshly generated uuid, which the client had never heard of - so the player went
        // into the player list under an id nothing on the other side could match. An identity
        // that is not a uuid, which an offline login's `SelfSignedId` can be, is refused the same
        // way rather than failing to parse once the account is built.
        if (!readsAsUuid(identity.identity)) {
            LoginHandler.reportRefusal(
                login.protocolVersion,
                identity,
                log,
                identity.identity ? 'an identity that is not a uuid' : 'no identity'
            );
            await connection.disconnect('Invalid identity!', false, DisconnectReason.INVALID_PLAYER);
            return undefined;
        }

        // Editor sessions can change the world in ways a normal player cannot, so only verified
        // operators may open one. The policy is checked after verification so the name and XUID
        // are the ones the account is admitted as.
        if (identity.editorMode) {
            if (!config.getEnableEditor()) {
                LoginHandler.reportRefusal(
                    login.protocolVersion,
                    identity,
                    log,
                    'editor mode requested but editor mode is disabled'
                );
                await connection.disconnect(
                    'Editor mode is disabled on this server.',
                    false,
                    DisconnectReason.NOT_ALLOWED
                );
                return undefined;
            }
            // In online mode, editor access requires a verified identity so operator authority is
            // bound to a real account. In offline mode, fall back to the operator/config gate.
            if (config.getOnlineMode() && !identity.verified) {
                LoginHandler.reportRefusal(
                    login.protocolVersion,
                    identity,
                    log,
                    'editor mode requested without verified operator identity'
                );
                await connection.disconnect(
                    'Only verified operators can connect in editor mode.',
                    false,
                    DisconnectReason.NOT_ALLOWED
                );
                return undefined;
            }
            if (
                !context.login.permissions.claimLegacy(accountOf(identity)) &&
                !context.login.permissions.isOp(
                    loginSubject({ verified: identity.verified, xuid: identity.xuid, name: identity.displayName })
                )
            ) {
                LoginHandler.reportRefusal(
                    login.protocolVersion,
                    identity,
                    log,
                    'editor mode requested without operator permission'
                );
                await connection.disconnect(
                    'Only operators can connect in editor mode.',
                    false,
                    DisconnectReason.NOT_ALLOWED
                );
                return undefined;
            }
        }

        // What a split screen player joining through this connection must name as its primary.
        connection.playFabId = identity.playFabId;
        connection.editorMode = identity.editorMode;
        return identity;
    }

    /**
     * Sends `ServerToClientHandshake` and turns encryption on, leaving the login to finish when
     * the client answers.
     *
     * On a transport that encrypts the wire itself the handshake still goes out but encryption
     * stays off. That is what protocol 2193's pinned Bedrock Dedicated Server does over NetherNet,
     * where DTLS covers the data channel: it sends the handshake and the client answers in the
     * clear.
     *
     * The key comes from the identity key the login chain names. That key is only as trustworthy
     * as the chain, which this server does not verify yet, so the session is protected from
     * somebody watching the wire and not from somebody rewriting the login.
     * @returns Whether the handshake is under way; false means the login was refused.
     */
    private static async beginEncryption(
        identity: LoginIdentity,
        login: NonNullable<ReturnType<LoginPacket['getPacketData']>>,
        context: ConnectionContext
    ): Promise<boolean> {
        const { connection, log } = context;
        let handshake: Awaited<ReturnType<ReturnType<typeof sessionEncryption>['begin']>>;
        try {
            handshake = await sessionEncryption().begin(identity.identityPublicKey!);
        } catch (error: unknown) {
            LoginHandler.reportRefusal(login.protocolVersion, identity, log, 'unusable identity key');
            log.debug(String(error));
            await connection.disconnect('Invalid identity!', false, DisconnectReason.INVALID_PLAYER);
            return true;
        }

        connection.resumeLogin = () => LoginHandler.admit(identity, context);
        connection.phase = 'encryption';
        // The last frame in the clear: the client turns encryption on when it reads this.
        await connection.sendDataPacket(new ServerToClientHandshakePacket({ jwt: handshake.jwt }), true);
        if (!connection.transportCapabilities.encrypted) connection.startEncryption(handshake.codec);
        return true;
    }

    /**
     * The part of a login after the client is known and, when it can be, the session encrypted.
     *
     * One live player per account: a login that is let in replaces every other connection
     * holding the same account, whatever phase that one is in (#2951). It used to look only at
     * players who had finished joining, so a second login during the first one's join let both
     * in under one UUID. A connection still joining is replaced once its join settles, through
     * the same kick a joined player gets, so its record is saved before this login reads it.
     * @param identity - Who the login names.
     * @param context - The connection logging in, and what it reads.
     * @param enter - What follows `PlayStatus(LoginSuccess)`: the resource pack exchange unless given.
     */
    public static async admit(
        identity: LoginIdentity,
        context: ConnectionContext,
        enter: (session: PlayerSession, context: ConnectionContext) => Promise<void> = LoginHandler.offerResourcePacks
    ): Promise<void> {
        const { connection, config, login } = context;
        const sessions = login.sessions;
        // A later login of the same account replaced this one while it waited for the handshake.
        if (!sessions.holdsIdentity(connection)) return;

        // Refused before the account is claimed: a login turned away here never touches the
        // session it named, which is the whole of the impersonation this used to allow.
        if (!identity.xuid && config.getOnlineMode()) {
            await connection.disconnect('Server is in online-mode!', false, DisconnectReason.NOT_AUTHENTICATED);
            return;
        }

        const account = accountOf(identity);
        const refusal = await loginRefusalOf(login, account, config.getMaxPlayers());
        switch (refusal?.kind) {
            case 'banned':
                await connection.disconnect(
                    refusal.reason === ''
                        ? englishOf('jsprismarine.disconnect.banned')
                        : englishOf('jsprismarine.disconnect.banned.reason', refusal.reason),
                    false,
                    DisconnectReason.NOT_ALLOWED
                );
                return;
            case 'notInvited':
                await connection.disconnect(
                    englishOf('jsprismarine.disconnect.not_invited'),
                    false,
                    DisconnectReason.NOT_ALLOWED
                );
                return;
            case 'full':
                // The client renders this status as "server full", so the player learns why
                // without the server building a player it would only tear down again. The
                // disconnect that follows carries `ServerFull` and hangs up.
                await connection.sendDataPacket(
                    new PlayStatusPacket({ status: PlayStatus.LoginFailed_ServerFullSubClient }),
                    true
                );
                await connection.disconnect(
                    englishOf('jsprismarine.disconnect.server_full'),
                    false,
                    DisconnectReason.SERVER_FULL
                );
                return;
        }

        let settle!: () => void;
        const joined = new Promise<void>((resolve) => {
            settle = resolve;
        });
        try {
            const resolved = login.links.resolve(account);
            await replaceOtherLogins(login, connection, resolved, joined);
            await LoginHandler.join(identity, resolved, context, enter);
        } finally {
            settle();
        }
    }

    /** Builds the player for a login that holds its account, tells the client, and lets it in. */
    private static async join(
        identity: LoginIdentity,
        account: PlayerIdentity,
        context: ConnectionContext,
        enter: (session: PlayerSession, context: ConnectionContext) => Promise<void>
    ): Promise<void> {
        const { connection, login } = context;
        // Nothing but PlayStatus and ResourcePacksInfo leaves here; the rest waits for
        // `ResourcePackClientResponseHandler`.
        const session = await login.players.prepare(connection, account, {
            dress: (player) => {
                player.skin = identity.skin;
                player.device = identity.device;
                if (identity.languageCode !== undefined && identity.languageCode !== '') {
                    player.locale = identity.languageCode;
                }
            }
        });
        if (session === null) return;

        // The login became a player session, so the resource pack exchange owns the
        // connection from here.
        connection.phase = 'resourcePacks';

        await connection.sendDataPacket(new PlayStatusPacket({ status: PlayStatus.LoginSuccess }), true);
        await enter(session, context);
    }

    /** Offers the installed addons' resource packs, which the client answers before it joins a world. */
    private static async offerResourcePacks(
        session: PlayerSession,
        { connection, login, config, log }: ConnectionContext
    ): Promise<void> {
        // The installed addons' resource packs, which the client downloads now unless it has
        // them. A build that fails offers none, so the player still joins, unless the packs are
        // required: joining without them then is what `texturepack-required` forbids.
        // Read with the packs, before the await, so both describe the same installed addons.
        const addonPacks = login.resourcePacks.hasAddonPacks();
        let packs: Awaited<ReturnType<typeof login.resourcePacks.packs>>;
        try {
            packs = await login.resourcePacks.packs();
        } catch (error: unknown) {
            log.error(error);
            if (config.getTexturepackRequired()) {
                await session.kick(
                    'The server could not prepare the resource packs it requires',
                    DisconnectReason.RESOURCE_PACK_PROBLEM
                );
                return;
            }
            packs = [];
        }
        const subpacks = await login.resourcePacks.subpacks(packs);
        // Every field as protocol 2225's pinned Bedrock Dedicated Server fills it, but the content
        // key, which BDS takes only from Marketplace entitlements and this server reads beside the
        // pack.
        await connection.sendDataPacket(
            new ResourcePacksInfoPacket({
                resourcePackRequired: packs.length > 0 && config.getTexturepackRequired(),
                // A resource pack that depends on an addon's behavior pack, which never reaches the
                // client, is applied only when the client is told it is an addon pack; otherwise
                // its textures were missing.
                hasAddonPacks: addonPacks,
                // BDS sends false here and on every entry, for a resource pack with a `scripts`
                // folder and for a world whose behavior packs run scripts.
                hasScripts: false,
                forceDisableVibrantVisuals: config.getDisableClientVibrantVisuals(),
                // No world template, which BDS sends as an all-zero UUID at version 0.0.0, with
                // packs or without.
                worldTemplate: { uuidMostSignificant: 0n, uuidLeastSignificant: 0n, version: '0.0.0' },
                resourcePackEntries: packs.map((pack) => ({
                    id: packIdVersionOf(pack.uuid, pack.version),
                    sizeBytes: BigInt(pack.bytes.byteLength),
                    contentKey: pack.contentKey,
                    subPackName: subpacks.get(pack.resourceName) ?? '',
                    contentIdentity: pack.contentIdentity,
                    hasScripts: false,
                    isAddonPack: pack.addon,
                    isRayTracingCapable: pack.rayTracing,
                    // BDS reads it from a cdn_config.json; this server delivers every pack in chunks.
                    cdnUrl: ''
                }))
            }),
            true
        );
    }
}
