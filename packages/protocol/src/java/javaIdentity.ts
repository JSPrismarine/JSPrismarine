/**
 * The identities both ends of a Java Edition login derive: the UUID an offline-mode server gives a
 * name, the server hash a client and a server each send Mojang's session server until 26.4, and the
 * keys a 26.4 login derives in its place.
 *
 * 26.4 replaced the RSA exchange. Each side holds an X25519 key pair. The server sends its public
 * key and a salt in `Key (login)`, the client answers with its own public key and an HMAC that
 * proves it derived the same keys, and each side turns the X25519 secret into two AES-128 stream
 * keys, one each way, and two HMAC keys with HKDF-SHA256. The server is side A and the client side
 * B. The AES/CFB8 ciphers start from IVs a `java.util.Random` seeded with the proof draws, and
 * Mojang's session server is asked about a digest of both public keys rather than the server hash.
 *
 * Each 26.4 step names the class it copies in prose rather than with `@javaSource`: the
 * transcription check resolves tags in the default release's jar, which has none of them, until
 * 26.4 becomes the default.
 */
import { createHash, createHmac, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import { hyphenatedUuid } from './wire/javaTypes';

/**
 * The UUID an offline-mode server gives a name: version 3, from the MD5 of `OfflinePlayer:<name>`,
 * as the vanilla server derives it.
 * @param name - The player's name.
 * @returns The hyphenated UUID.
 */
export const offlineUuid = (name: string): string => {
    const bytes = createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest();
    bytes[6] = (bytes[6]! & 0x0f) | 0x30;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    return hyphenatedUuid(bytes.toString('hex'));
};

/**
 * The server hash: the SHA-1 of the server id, the shared secret and the server's public key, as
 * a signed big-endian number in hexadecimal without leading zeros, `-` in front when negative.
 * @param serverId - The id the encryption request sent, empty for every modern server.
 * @param sharedSecret - The secret the client chose.
 * @param publicKey - The server's public key, as DER.
 * @returns The hash.
 */
export const serverHash = (serverId: string, sharedSecret: Buffer, publicKey: Buffer): string => {
    const digest = createHash('sha1').update(serverId, 'latin1').update(sharedSecret).update(publicKey).digest();
    const negative = (digest[0]! & 0x80) !== 0;
    if (negative) {
        // Two's complement: invert every byte, then add one.
        let carry = 1;
        for (let i = digest.byteLength - 1; i >= 0; i--) {
            const value = (~digest[i]! & 0xff) + carry;
            digest[i] = value & 0xff;
            carry = value >> 8;
        }
    }
    const hex = digest.toString('hex').replace(/^0+/, '');
    return negative ? `-${hex}` : hex;
};

/** The byte vanilla writes between the parts of a digest's input, `+`. */
const SEPARATOR = Buffer.from([43]);

/**
 * The HKDF salt vanilla appends to the session's own salt: three longs, big-endian.
 * Copied from `SessionKeyExchange.SALT` in 26.4.
 */
const SALT = Buffer.concat(
    [3_195_254_534_265_565_831n, 8_302_438_179_253_405_948n, 6_794_457_759_077_931_664n].map(longBytes)
);

/** A long as eight big-endian bytes. */
function longBytes(value: bigint): Buffer {
    const bytes = Buffer.alloc(8);
    bytes.writeBigInt64BE(BigInt.asIntN(64, value));
    return bytes;
}

/** One side of the exchange: its name in the derivation and its X25519 public key as X.509 DER. */
export interface JavaSessionPeer {
    /** The server's id from `Key (login)`, `server` on vanilla, or the player's name. */
    readonly name: string;
    readonly publicKey: Buffer;
}

/** What both sides agree before either derives a key. */
export interface JavaSessionInfo {
    /** The release's protocol number. */
    readonly protocolVersion: number;
    /** The salt `Key (login)` sent. */
    readonly salt: bigint;
    /** Whether the server asked the client to tell Mojang's session server it is joining. */
    readonly authenticationRequested: boolean;
}

/** An X25519 key pair, with its public key as the X.509 DER the wire carries. */
export interface JavaSessionKeyPair {
    readonly privateKey: KeyObject;
    readonly publicKey: Buffer;
}

/** The keys one login derived. */
export interface JavaSessionKeys {
    /** The AES-128 key the server encrypts with and the client decrypts with. */
    readonly serverToClient: Buffer;
    /** The AES-128 key the client encrypts with and the server decrypts with. */
    readonly clientToServer: Buffer;
    /** The HMAC the client sends in `Encryption Response`, which the server checks. */
    readonly integrityDigest: Buffer;
    /** What both sides send Mojang's session server as the server id. */
    readonly authenticationDigest: string;
    /** The IV the server's cipher starts from. */
    readonly serverToClientIv: Buffer;
    /** The IV the client's cipher starts from. */
    readonly clientToServerIv: Buffer;
}

/**
 * A fresh X25519 key pair.
 * @returns The pair.
 * As `SessionKeyExchange.createKeyPair` in 26.4 makes one.
 */
export const javaSessionKeyPair = (): JavaSessionKeyPair => {
    const { privateKey, publicKey } = generateKeyPairSync('x25519');
    return { privateKey, publicKey: publicKey.export({ type: 'spki', format: 'der' }) };
};

/**
 * Derives the login's keys, as either side does once it has the other's public key.
 * @param info - The protocol number, salt and authentication flag both sides agreed.
 * @param server - The server's name and public key.
 * @param client - The client's name and public key.
 * @param own - This side's private key, the server's or the client's.
 * @returns The keys.
 * @throws When the peer's key is not an X25519 key.
 * Copied from `SessionKeyExchange.createSessionKeys` and `SessionKeys` in 26.4.
 */
export const deriveJavaSessionKeys = (
    info: JavaSessionInfo,
    server: JavaSessionPeer,
    client: JavaSessionPeer,
    own: KeyObject
): JavaSessionKeys => {
    const ownPublic = createPublicKey(own).export({ type: 'spki', format: 'der' });
    const peerDer = ownPublic.equals(server.publicKey) ? client.publicKey : server.publicKey;
    const peer = createPublicKey({ key: peerDer, format: 'der', type: 'spki' });
    if (peer.asymmetricKeyType !== 'x25519') {
        throw new ProtocolWireErrors.JavaSessionKeyNotX25519({ type: String(peer.asymmetricKeyType) });
    }
    const secret = diffieHellman({ privateKey: own, publicKey: peer });
    const salt = Buffer.concat([longBytes(info.salt), SALT]);
    const names = `a=${server.name};b=${client.name}`;
    const connection = `${names};protocol=${info.protocolVersion}`;
    const derive = (label: string, length: number): Buffer =>
        Buffer.from(hkdfSync('sha256', secret, salt, Buffer.from(label, 'utf8'), length));
    const serverToClient = derive(`a_to_b;${connection}`, 16);
    const clientToServer = derive(`b_to_a;${connection}`, 16);
    const authentication = derive(`authenticate;${names}`, 32);
    const integrity = derive(`verify;${names}`, 32);

    const integrityDigest = createHmac('sha256', integrity)
        .update(intBytes(info.protocolVersion))
        .update(SEPARATOR)
        .update(longBytes(info.salt))
        .update(SEPARATOR)
        .update(Buffer.from([info.authenticationRequested ? 1 : 2]))
        .update(SEPARATOR)
        .update(peerDigestInput(server))
        .update(SEPARATOR)
        .update(peerDigestInput(client))
        .digest();
    const authenticationDigest = base32Hex(
        createHmac('sha256', authentication)
            .update(server.publicKey)
            .update(SEPARATOR)
            .update(client.publicKey)
            .digest()
            .subarray(0, 25)
    );
    const [serverToClientIv, clientToServerIv] = javaRandomIvs(integrityDigest);
    return {
        serverToClient,
        clientToServer,
        integrityDigest,
        authenticationDigest,
        serverToClientIv,
        clientToServerIv
    };
};

/** An int as four big-endian bytes. */
const intBytes = (value: number): Buffer => {
    const bytes = Buffer.alloc(4);
    bytes.writeInt32BE(value);
    return bytes;
};

/**
 * A peer's part of the integrity digest: its name, `+`, then its public key.
 * Copied from `PublicPeerInfo.addToDigest` in 26.4.
 */
const peerDigestInput = ({ name, publicKey }: JavaSessionPeer): Buffer =>
    Buffer.concat([Buffer.from(name, 'utf8'), SEPARATOR, publicKey]);

/** RFC 4648's extended hex alphabet, which Apache Commons' `Base32` with its hex table writes. */
const BASE32_HEX = '0123456789ABCDEFGHIJKLMNOPQRSTUV';

/**
 * Bytes as unpadded base32hex, five bits to a character. The digest is 25 bytes, a whole number
 * of 40-bit groups, so vanilla's encoder writes no padding either.
 */
const base32Hex = (bytes: Buffer): string => {
    let out = '';
    let bits = 0;
    let value = 0;
    for (const byte of bytes) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += BASE32_HEX[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) out += BASE32_HEX[(value << (5 - bits)) & 31];
    return out;
};

/** `java.util.Random`'s multiplier, increment and mask. */
const MULTIPLIER = 0x5_deec_e66dn;
const MASK = (1n << 48n) - 1n;

/**
 * The two IVs vanilla draws from a `java.util.Random` seeded with `Arrays.hashCode` of the
 * integrity digest: the server's first, then the client's.
 * @param digest - The integrity digest.
 * @returns The server-to-client IV, then the client-to-server one.
 * Copied from `StreamCryptoUtils$IVGenerator.generatePair` in 26.4.
 */
export const javaRandomIvs = (digest: Buffer): [Buffer, Buffer] => {
    // `Arrays.hashCode(byte[])`: 31 times the hash plus each signed byte, in 32 bits.
    let hash = 1;
    for (const byte of digest) hash = (Math.imul(31, hash) + ((byte << 24) >> 24)) | 0;
    let seed = (BigInt(hash) ^ MULTIPLIER) & MASK;
    const nextInt = (): number => {
        seed = (seed * MULTIPLIER + 0xbn) & MASK;
        return Number(BigInt.asIntN(32, seed >> 16n));
    };
    // `Random.nextBytes`: each int fills up to four bytes, low byte first.
    const nextBytes = (length: number): Buffer => {
        const bytes = Buffer.alloc(length);
        for (let i = 0; i < length;) {
            let random = nextInt();
            for (let n = Math.min(length - i, 4); n > 0; n--, random >>= 8) bytes[i++] = random & 0xff;
        }
        return bytes;
    };
    return [nextBytes(16), nextBytes(16)];
};
