/**
 * The login: the player's name, Mojang's word for it when `online-mode` is on, then encryption,
 * compression and the profile the player joins with.
 *
 * Until 26.4 the client encrypts a shared secret with the server's RSA key, and `Set Compression`
 * turns compression on at once. From 26.4 both sides exchange X25519 keys, `Apply Options` turns
 * encryption on once Mojang has vouched for the player, and `Setup Compression` names a threshold
 * that `Login Success` turns on after the client acknowledges it.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';

import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type { JavaSessionKeyPair } from '@jsprismarine/protocol/java/javaIdentity';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    deriveJavaSessionKeys,
    javaSessionKeyPair,
    offlineUuid,
    serverHash
} from '@jsprismarine/protocol/java/javaIdentity';
import { javaPacketId, javaPacketIdIn } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    ApplyOptions,
    EncryptionRequest,
    EncryptionResponse,
    JavaConnectionOption,
    LoginAcknowledged,
    LoginDisconnect,
    LoginKey,
    LoginStart,
    LoginSuccess,
    OptionsApplied,
    SetCompression,
    SetupCompression
} from '@jsprismarine/protocol/java/packet/login';

import type { LoginRefusal } from '../../../player/playerAdmission';
import type { JavaProfile } from '../javaAuth';
import { decryptFromClient } from '../javaAuth';
import type { JavaConnection } from '../JavaConnection';
import { translated } from '../JavaConnection';
import { beginConfiguration } from './configurationHandlers';
import type { JavaContext, JavaPacketHandler } from './JavaPacketHandler';
import { javaHandler } from './JavaPacketHandler';

/** A player name the vanilla server accepts: one to sixteen letters, digits and underscores. */
const VALID_NAME = /^[A-Za-z0-9_]{1,16}$/;

/** The shared secret's length: an AES-128 key, which is what a Java client sends. */
const SHARED_SECRET_BYTES = 16;

/**
 * The name a 26.4 server gives itself in the key exchange, which both sides derive with.
 * @javaSee ServerLoginPacketListenerImpl.SERVER_NAME
 */
const SERVER_NAME = 'server';

/**
 * Whether a connection's release logs in the 26.4 way, with X25519 and `Apply Options`.
 * @param connection - The connection.
 * @returns True when its release has `Setup Compression`, which came with the new login.
 */
const logsInWithKeys = (connection: JavaConnection): boolean =>
    javaPacketIdIn(connection.protocol, SetupCompression) !== undefined;

/**
 * Ends a login with a reason the client shows.
 * @param connection - The connection logging in.
 * @param reason - The reason, as a JSON text component.
 */
export const refuseLogin = async (connection: JavaConnection, reason: string): Promise<void> => {
    connection.send(LoginDisconnect, { reason });
    await connection.close();
};

/**
 * The error for a packet that came at a point of the login it has no place in.
 * @param connection - The connection.
 * @param definition - The packet.
 * @returns The error.
 */
export const outOfTurn = (connection: JavaConnection, definition: JavaPacketDefinition): Error =>
    new PrismarineNetworkErrors.UnexpectedJavaPacket({
        packetId: javaPacketId(connection.protocol, definition),
        phase: connection.phase
    });

/**
 * A refusal in the words vanilla uses for it.
 * @param refusal - Why the login is turned away.
 * @returns The reason, as a JSON text component.
 */
export const javaRefusalReason = (refusal: LoginRefusal): string => {
    switch (refusal.kind) {
        case 'banned':
            return refusal.reason === ''
                ? translated('multiplayer.disconnect.banned')
                : translated('multiplayer.disconnect.banned.reason', refusal.reason);
        case 'notInvited':
            return translated('multiplayer.disconnect.not_whitelisted');
        case 'full':
            return translated('multiplayer.disconnect.server_full');
    }
};

/**
 * Lets the login in, as a Bedrock login is let in, then sends compression and the profile, which
 * ends the login on the server's side. Refused before compression, as vanilla refuses it.
 */
const finishLogin = async (
    { connection, services }: JavaContext,
    profile: JavaProfile,
    verified: boolean
): Promise<void> => {
    const refusal = await services.options.world?.players.refusalOf(profile, verified);
    if (refusal !== undefined) return refuseLogin(connection, javaRefusalReason(refusal));
    connection.verified = verified;
    // A threshold of 0 compresses nothing, as it does for Bedrock, so no `Set Compression` goes.
    const threshold = services.options.compressionThreshold();
    const keys = logsInWithKeys(connection);
    if (threshold > 0 && keys) {
        // Named now, turned on by `Login Success`'s flag once the client acknowledges it, as 26.4's
        // `ServerLoginPacketListenerImpl.verifyLoginAndFinishConnectionSetup` does.
        connection.send(SetupCompression, { threshold });
        connection.pendingCompression = threshold;
    } else if (threshold > 0) {
        connection.send(SetCompression, { threshold });
        connection.compression = threshold;
    }
    connection.profile = profile;
    connection.send(LoginSuccess, {
        uuid: profile.id,
        username: profile.name,
        properties: [...profile.properties],
        sessionId: services.sessionId,
        options: keys && threshold > 0 ? JavaConnectionOption.Compression : 0
    });
};

/**
 * Checks a 26.4 client's key against the integrity digest it sent, as 26.4's
 * `ServerLoginPacketListenerImpl.handleKey` does, asks Mojang's session server
 * about the digest of both keys, and asks the client to turn encryption on.
 * @param response - The client's key and digest.
 * @param pending - The login's salt and the server's key pair.
 * @param context - The connection and the server's services.
 * @javaSee ServerLoginPacketListenerImpl.handleKey
 */
const answerKey = async (
    { publicKey, signature }: JavaPayload<typeof EncryptionResponse>,
    pending: { readonly name: string; readonly salt: bigint; readonly keyPair: JavaSessionKeyPair },
    context: JavaContext
): Promise<void> => {
    const { connection, services } = context;
    connection.pending = undefined;
    const keys = deriveJavaSessionKeys(
        { protocolVersion: connection.protocol.protocolVersion, salt: pending.salt, authenticationRequested: true },
        { name: SERVER_NAME, publicKey: pending.keyPair.publicKey },
        { name: pending.name, publicKey },
        pending.keyPair.privateKey
    );
    if (!timingSafeEqual(keys.integrityDigest, signature)) {
        throw new PrismarineNetworkErrors.JavaVerifyTokenMismatch();
    }
    const profile = await services.askSessionServer(pending.name, keys.authenticationDigest);
    if (profile === undefined) {
        return refuseLogin(connection, translated('multiplayer.disconnect.unverified_username'));
    }
    connection.pending = { kind: 'options', name: pending.name, keys, profile };
    connection.send(ApplyOptions, { options: JavaConnectionOption.Encryption });
};

/** The login's serverbound packets, each at its point of the login. */
export const LOGIN_HANDLERS: readonly JavaPacketHandler[] = [
    javaHandler(LoginStart, async ({ name }, context) => {
        const { connection, services } = context;
        if (connection.pending !== undefined || connection.profile !== undefined)
            throw outOfTurn(connection, LoginStart);
        if (!VALID_NAME.test(name)) {
            return refuseLogin(connection, translated('multiplayer.disconnect.invalid_player_data'));
        }
        if (!services.options.onlineMode()) {
            return finishLogin(context, { id: offlineUuid(name), name, properties: [] }, false);
        }
        if (logsInWithKeys(connection)) {
            // A fresh key pair each login, where 26.4's `ServerLoginPacketListenerImpl.handleHello`
            // keeps one for a while and salts each.
            // @javaSee ServerLoginPacketListenerImpl.handleHello
            const keyPair = javaSessionKeyPair();
            const salt = randomBytes(8).readBigInt64BE();
            connection.pending = { kind: 'key', name, salt, keyPair };
            connection.send(LoginKey, {
                salt,
                serverId: SERVER_NAME,
                publicKey: keyPair.publicKey,
                shouldAuthenticate: true
            });
            return;
        }
        const verifyToken = randomBytes(4);
        connection.pending = { kind: 'rsa', name, verifyToken };
        connection.send(EncryptionRequest, {
            serverId: '',
            publicKey: services.key.publicDer,
            verifyToken,
            shouldAuthenticate: true
        });
    }),

    javaHandler(EncryptionResponse, async (response, context) => {
        const { connection, services } = context;
        const pending = connection.pending;
        if (pending?.kind === 'key') return answerKey(response, pending!, context);
        if (pending?.kind !== 'rsa') throw outOfTurn(connection, EncryptionResponse);
        connection.pending = undefined;
        const { privateKey, publicDer } = services.key;
        const token = decryptFromClient(privateKey, response.verifyToken, pending.verifyToken.byteLength);
        if (!timingSafeEqual(token, pending.verifyToken)) {
            throw new PrismarineNetworkErrors.JavaVerifyTokenMismatch();
        }
        const secret = decryptFromClient(privateKey, response.sharedSecret, SHARED_SECRET_BYTES);
        connection.transport.encrypt!(secret);

        const profile = await services.askSessionServer(pending.name, serverHash('', secret, publicDer));
        if (profile === undefined) {
            return refuseLogin(connection, translated('multiplayer.disconnect.unverified_username'));
        }
        await finishLogin(context, profile, true);
    }),

    javaHandler(OptionsApplied, async (_applied, context) => {
        const { connection } = context;
        const pending = connection.pending;
        if (pending?.kind !== 'options') throw outOfTurn(connection, OptionsApplied);
        connection.pending = undefined;
        // What the client sends from here on is encrypted, as what the server sends is, as 26.4's
        // `ServerLoginPacketListenerImpl.applyConnectionOptions` turns it on.
        const { keys } = pending;
        connection.transport.encryptWith!({
            outKey: keys.serverToClient,
            outIv: keys.serverToClientIv,
            inKey: keys.clientToServer,
            inIv: keys.clientToServerIv
        });
        await finishLogin(context, pending.profile, true);
    }),

    javaHandler(LoginAcknowledged, (_acknowledged, context) => {
        const { connection } = context;
        if (connection.profile === undefined || connection.pending !== undefined) {
            throw outOfTurn(connection, LoginAcknowledged);
        }
        // The acknowledgment came uncompressed; everything after it is compressed both ways, as
        // 26.4's `ServerLoginPacketListenerImpl.handleLoginAcknowledgement` turns it on.
        // @javaSee ServerLoginPacketListenerImpl.handleLoginAcknowledgement
        if (connection.pendingCompression !== undefined) {
            connection.compression = connection.pendingCompression;
            connection.pendingCompression = undefined;
        }
        connection.phase = 'configuration';
        beginConfiguration(context);
    })
];
