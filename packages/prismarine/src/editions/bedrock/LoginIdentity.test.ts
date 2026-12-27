import { generateKeyPairSync } from 'node:crypto';
import { UnsecuredJWT } from 'jose';
import { describe, expect, it } from 'vitest';

import { protocolVersion } from '@jsprismarine/protocol/bedrock/wire/versions/v2193';
import { parseLoginIdentity } from './LoginIdentity';

import type { Login } from '@jsprismarine/protocol/bedrock/packet/LoginPacket';

const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'secp384r1' });
const KEY = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
/** A token carrying the claims. The parser reads claims and checks no signature, so none is made. */
const sign = (claims: Record<string, unknown>): string => new UnsecuredJWT(claims).encode();

/** The client data every login carries, with only the fields this parser reads filled in. */
const clientData = (overrides: Record<string, unknown> = {}) =>
    sign({
        DeviceId: '00000000-0000-0000-0000-000000000000',
        DeviceOS: 7,
        DeviceModel: 'test',
        CurrentInputMode: 1,
        GuiScale: 0,
        ClientRandomId: 1,
        ServerAddress: 'localhost',
        LanguageCode: 'en_US',
        SelfSignedId: '11111111-2222-3333-4444-555555555555',
        ThirdPartyName: 'Steve',
        SkinId: 'test',
        SkinData: '',
        SkinImageWidth: 0,
        SkinImageHeight: 0,
        SkinResourcePatch: '',
        SkinGeometryData: '',
        SkinAnimationData: '',
        SkinColor: '#0',
        ArmSize: 'wide',
        PlayFabId: '',
        AnimatedImageData: [],
        CapeId: '',
        CapeData: '',
        CapeImageWidth: 0,
        CapeImageHeight: 0,
        PremiumSkin: false,
        PersonaSkin: false,
        CapeOnClassicSkin: false,
        PersonaPieces: [],
        PieceTintColors: [],
        ...overrides
    });

/** A Login body as the Protocol packet decodes it, without interpreting its JWT fields. */
const login = (chain: unknown, data: string): Login => ({
    protocolVersion,
    chainData: JSON.stringify(chain),
    clientData: data
});

/** The chain a 1.26.51 client sends when it is not signed in to Xbox Live. */
const selfSigned = () => ({
    Certificate: JSON.stringify({ chain: [''] }),
    AuthenticationType: 2,
    Token: sign({ cpk: KEY, xid: '', xname: 'Alex', leguuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })
});

describe('Login identity parsing', () => {
    it('reads identity from a legacy certificate chain', () => {
        const chain = {
            chain: [
                sign({
                    identityPublicKey: KEY,
                    extraData: {
                        XUID: '123',
                        identity: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
                        displayName: 'Alex'
                    }
                })
            ]
        };

        const identity = parseLoginIdentity(login(chain, clientData()));

        expect(identity.displayName).toBe('Alex');
        expect(identity.identity).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
        expect(identity.xuid).toBe('123');
    });

    it('reads identity from a multiplayer token', () => {
        const identity = parseLoginIdentity(login(selfSigned(), clientData()));

        expect(identity.displayName).toBe('Alex');
        expect(identity.identity).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    });

    it('falls back to client data when the chain and token do not name the player', () => {
        const chain = {
            Certificate: JSON.stringify({ chain: [''] }),
            AuthenticationType: 2,
            Token: sign({ cpk: KEY, xid: '', xname: '' })
        };

        const identity = parseLoginIdentity(login(chain, clientData()));

        expect(identity.displayName).toBe('Steve');
        expect(identity.identity).toBe('11111111-2222-3333-4444-555555555555');
    });

    it('derives a stable identity UUID from the XUID when the token has no uuid', () => {
        const chain = {
            Certificate: JSON.stringify({ chain: [''] }),
            AuthenticationType: 0,
            Token: sign({ cpk: KEY, xid: '2535428286950384', xname: 'Alex' })
        };

        const identity = parseLoginIdentity(login(chain, clientData()));
        const repeated = parseLoginIdentity(login(chain, clientData()));

        expect(identity.xuid).toBe('2535428286950384');
        expect(identity.displayName).toBe('Alex');
        expect(identity.identity).toMatch(/^[\da-f]{8}-[\da-f]{4}-3[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
        expect(repeated.identity).toBe(identity.identity);
        expect(identity.identity).not.toBe('11111111-2222-3333-4444-555555555555');
    });

    it('does not let an empty token erase identity from the certificate chain', () => {
        const chain = {
            Certificate: JSON.stringify({
                chain: [
                    sign({
                        identityPublicKey: KEY,
                        extraData: {
                            XUID: '123',
                            identity: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
                            displayName: 'Alex'
                        }
                    })
                ]
            }),
            AuthenticationType: 0,
            Token: sign({ cpk: KEY })
        };

        const identity = parseLoginIdentity(login(chain, clientData()));

        expect(identity.xuid).toBe('123');
        expect(identity.displayName).toBe('Alex');
    });

    it('reads the envelope authentication type and defaults the legacy shape to Xbox Live', () => {
        expect(parseLoginIdentity(login(selfSigned(), clientData())).authenticationType).toBe(2);

        const legacy = { chain: [sign({ identityPublicKey: KEY })] };
        expect(parseLoginIdentity(login(legacy, clientData())).authenticationType).toBe(0);
    });

    it('reads device and client fields alongside the skin', () => {
        const identity = parseLoginIdentity(login({ chain: [] }, clientData()));

        expect(identity.clientRandomId).toBe(1);
        expect(identity.serverAddress).toBe('localhost');
        expect(identity.languageCode).toBe('en_US');
        expect(identity.device.id).toBe('00000000-0000-0000-0000-000000000000');
        expect(identity.skin.getId()).toBe('test');
    });

    it('keeps the game version the client reports, and leaves out one that is missing or not a string', () => {
        expect(
            parseLoginIdentity(login({ chain: [] }, clientData({ GameVersion: '1.26.50' }))).device.gameVersion
        ).toBe('1.26.50');
        expect(parseLoginIdentity(login({ chain: [] }, clientData())).device.gameVersion).toBeUndefined();
        expect(
            parseLoginIdentity(login({ chain: [] }, clientData({ GameVersion: 7 }))).device.gameVersion
        ).toBeUndefined();
    });

    it('reads editor mode from client data', () => {
        expect(parseLoginIdentity(login({ chain: [] }, clientData({ IsEditorMode: true }))).editorMode).toBe(true);
        expect(
            parseLoginIdentity(login({ chain: [] }, clientData({ ClientEditorConnectionIntent: 1 }))).editorMode
        ).toBe(true);
        expect(parseLoginIdentity(login({ chain: [] }, clientData({ IsEditorMode: false }))).editorMode).toBe(false);
        expect(parseLoginIdentity(login({ chain: [] }, clientData())).editorMode).toBe(false);
    });
});
