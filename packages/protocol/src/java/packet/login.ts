/**
 * The login phase. Each packet takes its id from the release's generated table, where
 * `Disconnect (login)` has the same one in every release.
 *
 * 26.4 replaced the RSA exchange with an X25519 one and turned encryption and compression on with
 * `Apply Options` and the flags in `Login Success`, so a 26.3 login and a 26.4 login use different
 * packets around the same `Login Start`, `Login Success` and `Login Acknowledged`.
 */
import { gated } from '../../wire/define';
import type { WireType } from '../../wire/fieldTypes';
import { bool, byteArray, custom, int8, list, optional, record } from '../../wire/fieldTypes';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';
import { SINCE_26_4, UNTIL_26_4 } from '../wire/javaGates';
import { javaString, long, uuid, varInt } from '../wire/javaTypes';
import type { JavaPayload } from './JavaPacket';
import { defineJavaPacket } from './JavaPacket';

/** The largest X.509 public key either side sends in 26.4's key exchange, as vanilla bounds it. */
const MAX_KEY_BYTES = 384;

/** The length of the HMAC-SHA256 digest a 26.4 client proves its keys with. */
export const INTEGRITY_DIGEST_BYTES = 32;

/**
 * `ByteArray` with vanilla's bound on its length.
 * @param max - The most bytes it may hold.
 * @returns The type.
 */
const boundedByteArray = (max: number): WireType<Buffer> =>
    custom<Buffer>(
        `ByteArray(${max})`,
        (s, bytes) => byteArray.write(s, bytes),
        (s) => {
            const length = varInt.read(s);
            if (length > max)
                throw new ProtocolWireErrors.JavaByteArrayLength({ field: `ByteArray(${max})`, length, max });
            return s.read(length);
        }
    );

/**
 * A byte array of one length, with no length before it.
 * @param length - How many bytes it holds.
 * @returns The type.
 */
const fixedByteArray = (length: number): WireType<Buffer> =>
    custom<Buffer>(
        `byte[${length}]`,
        (s, bytes) => {
            if (bytes.byteLength !== length)
                throw new ProtocolWireErrors.JavaByteArrayLength({
                    field: `byte[${length}]`,
                    length: bytes.byteLength,
                    max: length
                });
            s.write(bytes);
        },
        (s) => s.read(length)
    );

/** The flags `Apply Options` and `Login Success` turn on, as vanilla's `ConnectionOptionsPacket` numbers them. */
export enum JavaConnectionOption {
    Encryption = 1,
    Compression = 2
}

/**
 * `Disconnect (login)` (clientbound): refuses a join, with the reason as a JSON text component.
 * @javaSource ClientboundLoginDisconnectPacket.STREAM_CODEC
 */
export const LoginDisconnect = defineJavaPacket('Disconnect (login)', 'login/clientbound/login_disconnect', {
    reason: javaString(262_144)
});

/**
 * `Login Start` (serverbound): the player's name, and the UUID the client believes is theirs.
 * @javaSource ServerboundHelloPacket.STREAM_CODEC
 */
export const LoginStart = defineJavaPacket('Login Start', 'login/serverbound/hello', {
    name: javaString(16),
    profileId: uuid
});

/**
 * `Encryption Request` (clientbound, until 26.4): the server's RSA public key, as DER, and a token
 * the client encrypts back with it. `shouldAuthenticate` tells the client to tell Mojang's session
 * server it is joining first.
 * @javaSource ClientboundHelloPacket.STREAM_CODEC
 */
export const EncryptionRequest = defineJavaPacket('Encryption Request', 'login/clientbound/hello', {
    serverId: javaString(20),
    publicKey: byteArray,
    verifyToken: byteArray,
    shouldAuthenticate: bool
});

/**
 * `Key` (clientbound, from 26.4): the salt both sides derive their keys with, the server's name in
 * the derivation, its X25519 public key as X.509 DER, and whether the client should tell Mojang's
 * session server it is joining first.
 * The layout of `ClientboundKeyPacket.STREAM_CODEC` in 26.4, which the default release's jar lacks.
 */
export const LoginKey = defineJavaPacket('Key (login)', 'login/clientbound/key', {
    salt: long,
    serverId: javaString(20),
    publicKey: boundedByteArray(MAX_KEY_BYTES),
    shouldAuthenticate: bool
});

/**
 * `Encryption Response` (serverbound). Until 26.4: the shared secret and the token, each encrypted
 * with the server's RSA key. From 26.4: the client's X25519 public key as X.509 DER, and the
 * HMAC-SHA256 digest that proves it derived the same keys as the server.
 * @javaSource ServerboundKeyPacket.STREAM_CODEC
 */
export const EncryptionResponse = defineJavaPacket('Encryption Response', 'login/serverbound/key', {
    sharedSecret: gated(UNTIL_26_4, byteArray, Buffer.alloc(0)),
    verifyToken: gated(UNTIL_26_4, byteArray, Buffer.alloc(0)),
    publicKey: gated(SINCE_26_4, boundedByteArray(MAX_KEY_BYTES), Buffer.alloc(0)),
    signature: gated(SINCE_26_4, fixedByteArray(INTEGRITY_DIGEST_BYTES), Buffer.alloc(INTEGRITY_DIGEST_BYTES))
});

/**
 * An `Encryption Response` until 26.4, with the fields from 26.4 on left at what a 26.3 read gives.
 * @param sharedSecret - The secret, encrypted with the server's RSA key.
 * @param verifyToken - The token, encrypted the same way.
 * @returns The payload.
 */
export const rsaEncryptionResponse = (
    sharedSecret: Buffer,
    verifyToken: Buffer
): JavaPayload<typeof EncryptionResponse> => ({
    sharedSecret,
    verifyToken,
    publicKey: Buffer.alloc(0),
    signature: Buffer.alloc(INTEGRITY_DIGEST_BYTES)
});

/**
 * An `Encryption Response` from 26.4 on, with the fields until 26.4 left at what a 26.4 read gives.
 * @param publicKey - The client's X25519 public key, as X.509 DER.
 * @param signature - The integrity digest.
 * @returns The payload.
 */
export const keyEncryptionResponse = (
    publicKey: Buffer,
    signature: Buffer
): JavaPayload<typeof EncryptionResponse> => ({
    sharedSecret: Buffer.alloc(0),
    verifyToken: Buffer.alloc(0),
    publicKey,
    signature
});

/**
 * `Apply Options` (clientbound, from 26.4): the options the client turns on before it answers with
 * `Options Applied`, as {@link JavaConnectionOption} flags. Vanilla sends it with encryption alone.
 * The layout of `ClientboundApplyOptionsPacket.STREAM_CODEC` in 26.4, which the default release's jar lacks.
 */
export const ApplyOptions = defineJavaPacket('Apply Options', 'login/clientbound/apply_options', {
    options: int8
});

/**
 * `Options Applied` (serverbound, from 26.4): the client turned on what `Apply Options` asked, and
 * the server turns it on for what it reads next.
 * The layout of `ServerboundOptionsAppliedPacket.STREAM_CODEC` in 26.4, which the default release's jar lacks.
 */
export const OptionsApplied = defineJavaPacket('Options Applied', 'login/serverbound/options_applied', {});

/**
 * `Set Compression` (clientbound, until 26.4): the smallest packet compressed from here on, or a
 * negative number for none.
 * @javaSource ClientboundLoginCompressionPacket.STREAM_CODEC
 */
export const SetCompression = defineJavaPacket('Set Compression', 'login/clientbound/login_compression', {
    threshold: varInt
});

/**
 * `Setup Compression` (clientbound, from 26.4): the threshold compression will use. Unlike 26.3's
 * `Set Compression` it turns nothing on: `Login Success` carries the compression flag, and both
 * sides compress from the client's `Login Acknowledged` on.
 * The layout of `ClientboundSetupCompressionPacket.STREAM_CODEC` in 26.4, which the default release's jar lacks.
 */
export const SetupCompression = defineJavaPacket('Setup Compression', 'login/clientbound/setup_compression', {
    threshold: varInt
});

/** One property of a game profile, such as its skin textures, with Mojang's signature when it has one. */
export const profileProperty = record({
    name: javaString(64),
    value: javaString(32_767),
    signature: optional(javaString(1024))
});

/**
 * `Login Success` (clientbound): the profile the player joins with, then the server's session id,
 * one UUID for as long as the server runs, which 26.3 added. From 26.4 the {@link JavaConnectionOption}
 * flags both sides turn on once the client acknowledges it follow: compression, when the server
 * sent `Setup Compression`.
 * @javaSource ClientboundLoginFinishedPacket.STREAM_CODEC
 */
export const LoginSuccess = defineJavaPacket('Login Success', 'login/clientbound/login_finished', {
    uuid,
    username: javaString(16),
    properties: list(profileProperty),
    sessionId: uuid,
    options: gated(SINCE_26_4, int8, 0)
});

/**
 * `Login Acknowledged` (serverbound): the client has switched to the configuration phase.
 * @javaSource ServerboundLoginAcknowledgedPacket.STREAM_CODEC
 */
export const LoginAcknowledged = defineJavaPacket('Login Acknowledged', 'login/serverbound/login_acknowledged', {});
