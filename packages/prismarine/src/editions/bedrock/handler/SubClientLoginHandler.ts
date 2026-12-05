import type SubClientLoginPacket from '@jsprismarine/protocol/bedrock/packet/SubClientLoginPacket';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type { ConnectionContext, ConnectionHandler } from '../../../player/context/ConnectionContext';
import { accountOf } from '../../../player/context/ConnectionContext';
import LoginHandler from './LoginHandler';
import ResourcePackClientResponseHandler from './ResourcePackClientResponseHandler';

/**
 * A split screen player joining through the connection of a player who is already in.
 *
 * The dispatcher gives the player a connection of its own, keyed by the sub-client id in the
 * packet's header, before this runs, and this logs that connection in as `LoginHandler` logs in
 * a primary one: the same chain checks, the same refusals, the same one live player per account.
 *
 * What follows the login differs, as protocols 2193, 2225 and 2259's pinned servers have it.
 * There is no encryption handshake: the primary's connection already set that up. There is no
 * resource pack exchange either: `PlayStatus(LoginSuccess)` is followed by `StartGame` and the
 * rest of the join burst, which the primary's client gets once it has its packs.
 * @bdsSee sub-client-join
 */
export default class SubClientLoginHandler implements ConnectionHandler<SubClientLoginPacket> {
    public static PacketName = 'SubClientLoginPacket';
    public readonly phases = ['login'] as const;
    // Login I/O stays out of the tick (ADR 0014), as a primary login's does; the join burst
    // that follows it is an input.
    public readonly lane = 'connection';

    /** Starts the join burst. Its own instance: a split screen player never answers resource packs. */
    private readonly joins = new ResourcePackClientResponseHandler();

    /** Logs the split screen player in, and starts its join or refuses it. */
    public async handle(packet: SubClientLoginPacket, context: ConnectionContext): Promise<void> {
        const { connection, login: services } = context;
        const request = packet.getPacketData();
        if (request === null) throw new PrismarineNetworkErrors.SubClientLoginNotDecoded();

        // The request carries no protocol version; the player speaks the one its primary
        // negotiated, which the connection took over.
        const identity = await LoginHandler.identify(
            { protocolVersion: connection.codec.protocolVersion, ...request },
            context
        );
        if (identity === undefined) return;

        services.sessions.reserveIdentity(connection, services.links.resolve(accountOf(identity)));
        await LoginHandler.admit(identity, context, (_session, { login }) =>
            login.applyAsInput(connection, (input) => this.joins.beginJoin(input))
        );
    }
}
