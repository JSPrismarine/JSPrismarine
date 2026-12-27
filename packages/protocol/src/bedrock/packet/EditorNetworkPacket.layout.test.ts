import BinaryStream from '@jsprismarine/binaryutils';
import { editorNetworkPacket, layoutAt } from '@jsprismarine/protocol';
import { describe, expect, it } from 'vitest';

/**
 * The bytes the declarative layout produces for a known payload. `rawVariantName` is UTF-8 text,
 * while `rawVariantData` is opaque binary (length-prefixed raw bytes), so the same character is
 * encoded as UTF-8 in the name and as a single Latin-1 byte in the payload.
 */
const bytes = Buffer.from('010768c3a96c6c6f310668e96c6c6f32', 'hex');
const payload = { routeToManager: true, rawVariantName: 'héllo1', rawVariantData: 'héllo2' };

describe.each([2193, 2225] as const)('the declarative EditorNetwork layout at protocol %i', (protocol) => {
    const layout = layoutAt(editorNetworkPacket, protocol);

    it('writes the bytes the hand-written serializer wrote', () => {
        const stream = new BinaryStream();
        layout.encode(stream, payload);

        expect(stream.getBuffer()).toEqual(bytes);
    });

    it('reads those bytes back', () => {
        expect(layout.decode(new BinaryStream(bytes))).toEqual(payload);
    });
});
