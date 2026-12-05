import EmoteListPacket from '@jsprismarine/protocol/bedrock/packet/EmoteListPacket';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import EmoteListDecoder, { MAX_EQUIPPED_EMOTES } from './EmoteListDecoder';

const WAVE = '4c8ae710-df2e-47cd-814d-cc7bf21a3d67';

/** An emote piece id of its own for each index. */
const emoteId = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;

const list = (runtimeId: bigint, ids: readonly string[]) =>
    new EmoteListPacket({ runtimeId, emoteIds: ids.map((id) => UUID.fromString(id)) });

describe('EmoteListDecoder', () => {
    it("decodes the sender's own list into its pieces' uuids, in the client's order", () => {
        const { view, logged } = decodeView({ name: 'Steve' });

        expect(new EmoteListDecoder().decode(list(7n, [emoteId(2), WAVE, emoteId(2)]), view)).toStrictEqual([
            { kind: 'equipEmotes', emotes: [emoteId(2), WAVE, emoteId(2)] }
        ]);
        expect(logged).toEqual([]);
    });

    it('decodes an empty list, which unequips everything', () => {
        const { view } = decodeView();

        expect(new EmoteListDecoder().decode(list(7n, []), view)).toStrictEqual([{ kind: 'equipEmotes', emotes: [] }]);
    });

    it('drops a list naming another runtime id at debug level', () => {
        const { view, logged } = decodeView({ name: 'Steve' });

        expect(new EmoteListDecoder().decode(list(999n, [WAVE]), view)).toEqual([]);
        expect(logged).toEqual(['Steve sent an EmoteList for runtime id 999, dropped']);
    });

    it('takes the longest list a client may send and drops one longer, repeats counted', () => {
        const { view, logged } = decodeView({ name: 'Steve' });
        const longest = Array.from({ length: MAX_EQUIPPED_EMOTES }, (_, index) => emoteId(index));

        expect(new EmoteListDecoder().decode(list(7n, longest), view)).toStrictEqual([
            { kind: 'equipEmotes', emotes: longest }
        ]);
        const repeated = Array.from({ length: MAX_EQUIPPED_EMOTES + 1 }, () => WAVE);
        expect(new EmoteListDecoder().decode(list(7n, repeated), view)).toEqual([]);
        expect(logged).toEqual([`Steve sent an EmoteList of ${MAX_EQUIPPED_EMOTES + 1} emotes, dropped`]);
    });
});
