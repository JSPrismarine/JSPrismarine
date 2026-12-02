import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import BlockActorDataPacket from '@jsprismarine/protocol/bedrock/packet/BlockActorDataPacket';
import BlockPos from '@jsprismarine/protocol/bedrock/structure/BlockPos';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import BlockActorDataDecoder from './BlockActorDataDecoder';

/** A packet as a client sends it after writing a sign, with a color it has no say over. */
const packet = (id: string) => {
    const tags = new NBTTagCompound('');
    tags.addValue('id', new Types.StringVal(id));
    const front = new NBTTagCompound('FrontText');
    front.addValue('Text', new Types.StringVal('hello\nthere'));
    front.addValue('SignTextColor', new Types.NumberVal(0xffb02e26 | 0));
    tags.addValue('FrontText', front);
    return new BlockActorDataPacket({ blockPosition: new BlockPos(1, 64, 2), actorDataTags: tags });
};

describe('BlockActorDataDecoder', () => {
    it("decodes a sign's written text into an edit of both faces, and nothing else of the compound", () => {
        const { view } = decodeView();

        expect(new BlockActorDataDecoder().decode(packet('Sign'), view)).toStrictEqual([
            { kind: 'editSign', position: { x: 1, y: 64, z: 2 }, front: 'hello\nthere', back: '' }
        ]);
    });

    it('drops the compound of anything but a sign', () => {
        const { view, logged } = decodeView();

        expect(new BlockActorDataDecoder().decode(packet('Chest'), view)).toStrictEqual([]);
        expect(logged).toHaveLength(1);
    });
});
