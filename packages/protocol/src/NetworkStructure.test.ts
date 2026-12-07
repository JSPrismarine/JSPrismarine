import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it } from 'vitest';

import NetworkBinaryStream from './NetworkBinaryStream';
import BlockPos from './bedrock/structure/BlockPos';
import SerializedAbilityLayer from './bedrock/structure/SerializedAbilityLayer';
import SubChunkPos from './bedrock/structure/SubChunkPos';
import Vec3 from './bedrock/structure/Vec3';

describe('NetworkStructure.deserialize', () => {
    it('returns a real instance of the calling class', () => {
        const stream = new NetworkBinaryStream();
        new Vec3(1, 2, 3).serialize(stream);

        const vec = Vec3.deserialize(new NetworkBinaryStream(stream.getBuffer()));

        expect(vec).toBeInstanceOf(Vec3);
        expect(vec).toEqual(new Vec3(1, 2, 3));
    });

    it('dispatches to the subclass encoding', () => {
        const stream = new NetworkBinaryStream();
        new BlockPos(-4, 64, 12).serialize(stream);

        const pos = BlockPos.deserialize(new NetworkBinaryStream(stream.getBuffer()));

        expect(pos).toBeInstanceOf(BlockPos);
        expect(pos).toEqual(new BlockPos(-4, 64, 12));
    });

    it('returns an instance that can serialize itself again', () => {
        const stream = new NetworkBinaryStream();
        new SerializedAbilityLayer(1, 2, 3, 0.05, 1, 0.1).serialize(stream);

        const layer = SerializedAbilityLayer.deserialize(new NetworkBinaryStream(stream.getBuffer()));
        const again = new NetworkBinaryStream();
        layer.serialize(again);

        expect(layer).toBeInstanceOf(SerializedAbilityLayer);
        expect(again.getBuffer()).toEqual(stream.getBuffer());
    });

    it('reads a plain BinaryStream into a structure that declares one', () => {
        const stream = new BinaryStream();
        new SubChunkPos(-3, 4, 100).serialize(stream);

        const pos = SubChunkPos.deserialize(new BinaryStream(stream.getBuffer()));

        expect(pos).toEqual(new SubChunkPos(-3, 4, 100));
    });

    it('takes only the stream the structure reads', () => {
        // Never called: the directive is the assertion, and typecheck fails if it goes unused.
        const readPlainStreamAsVec3 = (stream: BinaryStream): Vec3 =>
            // @ts-expect-error Vec3 reads through NetworkBinaryStream, so a plain stream is refused.
            Vec3.deserialize(stream);

        expect(readPlainStreamAsVec3).toBeTypeOf('function');
    });
});
