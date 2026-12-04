import { createPrivateKey, createPublicKey } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { deriveJavaSessionKeys, javaSessionKeyPair, offlineUuid, serverHash } from './javaIdentity';

describe('offlineUuid', () => {
    it("gives a name the UUID vanilla's offline mode gives it", () => {
        expect(offlineUuid('Notch')).toBe('b50ad385-829d-3141-a216-7e7d7539ba7f');
    });
});

describe('serverHash', () => {
    // The protocol page's examples: the SHA-1 of each name, as Java's signed hex digest.
    it.each([
        ['Notch', '4ed1f46bbe04bc756bcb17c0c7ce3e4632f06a48'],
        ['jeb_', '-7c9d5b0044c130109a5d7b5fb5c317c02b4e28c1'],
        ['simon', '88e16a1019277b15d58faf0541e11910eb756f6']
    ])('hashes %s to %s', (name, hash) => {
        expect(serverHash(name, Buffer.alloc(0), Buffer.alloc(0))).toBe(hash);
    });
});

/** An X25519 private key whose 32 bytes are all `fill`, as PKCS #8. */
const fixedKey = (fill: number) =>
    createPrivateKey({
        key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), Buffer.alloc(32, fill)]),
        format: 'der',
        type: 'pkcs8'
    });

const publicDer = (fill: number): Buffer => createPublicKey(fixedKey(fill)).export({ type: 'spki', format: 'der' });

// The expected values are what 26.4 Release Candidate 1's own `SessionKeyExchange`, `SessionKeys`
// and `StreamCryptoUtils.IVGenerator` compute for these keys, run from its server jar.
const info = { protocolVersion: 1_073_742_176, salt: -1_234_567_890_123_456_789n, authenticationRequested: true };
const server = { name: 'server', publicKey: publicDer(1) };
const client = { name: 'Steve', publicKey: publicDer(2) };

describe('26.4 login keys', () => {
    it('derive what vanilla derives, from either side', () => {
        const fromServer = deriveJavaSessionKeys(info, server, client, fixedKey(1));
        const fromClient = deriveJavaSessionKeys(info, server, client, fixedKey(2));

        expect(fromServer).toEqual(fromClient);
        expect(fromServer.integrityDigest.toString('hex')).toBe(
            '5ff482bb81bd8fcee44ce8c2066fdcf446020fefe5080f3bb113a40455278776'
        );
        expect(fromServer.authenticationDigest).toBe('VOVL30FJSHVOL6QO6A0ILAS9TIS5BLSVFB3O62TF');
        expect(fromServer.serverToClient.toString('hex')).toBe('2e75630109b7988344070e143f6fa680');
        expect(fromServer.clientToServer.toString('hex')).toBe('18bfe6df17d248c5f54692773b609b66');
        expect(fromServer.serverToClientIv.toString('hex')).toBe('7889adac0bb9fe974ac7d20054e3740b');
        expect(fromServer.clientToServerIv.toString('hex')).toBe('31dc9778c482c74440b42b6941c8af8b');
    });

    it('differ when the names or the salt do', () => {
        const keys = deriveJavaSessionKeys(info, server, client, fixedKey(1));

        expect(
            deriveJavaSessionKeys(info, server, { ...client, name: 'Alex' }, fixedKey(1)).integrityDigest
        ).not.toEqual(keys.integrityDigest);
        expect(deriveJavaSessionKeys({ ...info, salt: 1n }, server, client, fixedKey(1)).serverToClient).not.toEqual(
            keys.serverToClient
        );
    });

    it('make a fresh pair whose public key is the X.509 DER the wire carries', () => {
        const { publicKey } = javaSessionKeyPair();

        expect(publicKey.byteLength).toBe(44);
        expect(createPublicKey({ key: publicKey, format: 'der', type: 'spki' }).asymmetricKeyType).toBe('x25519');
    });
});
