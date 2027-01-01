/**
 * The handshake and the server list ping: what the client wants, then the server's description and
 * the pong.
 */
import { ClientIntent, Intention } from '@jsprismarine/protocol/java/packet/handshake';
import {
    PingRequest,
    PongResponse,
    STATUS_JSON_LIMIT,
    StatusRequest,
    StatusResponse
} from '@jsprismarine/protocol/java/packet/status';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import { JAVA_RELEASES } from '@jsprismarine/protocol/java/versions/javaReleases';

import { translated } from '../JavaConnection';
import type { JavaLoginOptions, JavaStatusSource } from '../JavaConnections';
import { refuseLogin } from './loginHandlers';
import type { JavaPacketHandler } from './JavaPacketHandler';
import { javaHandler } from './JavaPacketHandler';

/**
 * The JSON of `status` as a `Status Response` carries it.
 * @param status - The server's name, MOTD, counts and icon.
 * @param enforcesSecureChat - Whether chat must be signed.
 * @param newest - The newest release the server lets join, which the client's server list shows.
 * @param client - The IP address of the client that asked.
 * @returns The JSON.
 */
export const statusJson = (
    status: JavaStatusSource,
    enforcesSecureChat: boolean,
    newest: JavaProtocol,
    client: string
): string => {
    // Read once: each read for a client moves it on to the next MOTD of a rotation.
    const text = status.getMotd(client);
    const json = (favicon: string | undefined): string =>
        JSON.stringify({
            version: { name: newest.minecraftVersion, protocol: newest.protocolVersion },
            players: { max: status.getMaxPlayerCount(), online: status.getOnlinePlayerCount() },
            description: { text },
            // JSON leaves the key out while there is no icon, as a vanilla server does.
            favicon,
            enforcesSecureChat
        });
    const whole = json(status.getIcon());
    // A client hangs up on a longer response, so a long MOTD costs the icon and not the entry.
    return whole.length > STATUS_JSON_LIMIT ? json(undefined) : whole;
};

/** The releases a server lets join, newest first: its own, or every release this server speaks. */
const servedReleases = (options: JavaLoginOptions): readonly JavaProtocol[] => options.releases?.() ?? JAVA_RELEASES;

/** The handshake, the status request and the ping. */
export const STATUS_HANDLERS: readonly JavaPacketHandler[] = [
    javaHandler(Intention, async ({ protocolVersion, intent, serverAddress, serverPort }, { connection, services }) => {
        // A modded client appends its loader's marker after a NUL, and a trailing dot can end a
        // fully qualified name; neither is part of the address the client dialed.
        connection.address = { host: serverAddress.split('\0')[0]!.replace(/\.$/, ''), port: serverPort };
        if (intent === ClientIntent.Status) {
            connection.phase = 'status';
            return;
        }
        connection.phase = 'login';
        const releases = servedReleases(services.options);
        const release = releases.find((each) => each.protocolVersion === protocolVersion);
        if (release !== undefined) {
            connection.protocol = release;
            return;
        }
        // A snapshot's number has bit 30 set, so a release client of a preview server is older and
        // a snapshot client of a release server newer, whichever release each names.
        const newest = releases[0]!;
        const key =
            protocolVersion < newest.protocolVersion
                ? 'multiplayer.disconnect.outdated_client'
                : 'multiplayer.disconnect.outdated_server';
        await refuseLogin(connection, translated(key, newest.minecraftVersion));
    }),
    javaHandler(StatusRequest, (_request, { connection, services }) =>
        connection.send(StatusResponse, {
            json: statusJson(
                services.options.status,
                services.options.enforcesSecureChat(),
                servedReleases(services.options)[0]!,
                connection.transport.address.getAddress()
            )
        })
    ),
    javaHandler(PingRequest, async (ping, { connection }) => {
        connection.send(PongResponse, ping);
        // The ping is the last thing a server list asks, and a vanilla server hangs up after
        // answering it.
        await connection.close();
    })
];
