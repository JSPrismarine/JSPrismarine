import { describe, expect, it } from 'vitest';

import NetworkBinaryStream from '../../NetworkBinaryStream';
import { STRUCTURE_MAX_BLOCKS } from '../wire/structureTypes';
import StructureTemplateDataResponsePacket, {
    StructureTemplateResponseType
} from './StructureTemplateDataResponsePacket';

const ENCODED_WITHOUT_TEMPLATE = Buffer.from([0x85, 0x01, 0x01, 0x73, 0x00, 0x02]);
const ENCODED_WITH_TEMPLATE = Buffer.from([0x85, 0x01, 0x01, 0x73, 0x01, 0x0a, 0x00, 0x00, 0x01]);

describe('StructureTemplateDataResponsePacket', () => {
    it('encodes a missing template as false with no NBT before the response type', () => {
        const data = {
            structureName: 's',
            structureTemplate: null,
            responseType: StructureTemplateResponseType.Query
        };

        expect(new StructureTemplateDataResponsePacket(data).serialize(new NetworkBinaryStream())).toEqual(
            ENCODED_WITHOUT_TEMPLATE
        );
    });

    it('decodes a missing template and consumes the whole buffer', () => {
        const stream = new NetworkBinaryStream(ENCODED_WITHOUT_TEMPLATE);
        const decoded = new StructureTemplateDataResponsePacket().deserialize(stream);

        expect(decoded.structureName).toBe('s');
        expect(decoded.structureTemplate).toBeNull();
        expect(decoded.responseType).toBe(StructureTemplateResponseType.Query);
        expect(stream.feof()).toBe(true);
    });

    it('reads an NBT compound and finds the response type after it', () => {
        const stream = new NetworkBinaryStream(ENCODED_WITH_TEMPLATE);
        const decoded = new StructureTemplateDataResponsePacket().deserialize(stream);

        expect(decoded.structureTemplate?.size()).toBe(0);
        expect(decoded.responseType).toBe(StructureTemplateResponseType.Export);
        expect(stream.feof()).toBe(true);
    });

    it('round trips an NBT compound to the same bytes', () => {
        const decoded = new StructureTemplateDataResponsePacket().deserialize(
            new NetworkBinaryStream(ENCODED_WITH_TEMPLATE)
        );

        expect(new StructureTemplateDataResponsePacket(decoded).serialize(new NetworkBinaryStream())).toEqual(
            ENCODED_WITH_TEMPLATE
        );
    });

    /**
     * A response carrying a structure template whose two `block_indices` layers each hold
     * `blocksPerLayer` indices, the way Bedrock writes a structure: index 0 in the first layer
     * and -1, no block, in the second. Each index is one varint byte.
     */
    const responseWithIndices = (blocksPerLayer: number): Buffer => {
        const stream = new NetworkBinaryStream();
        stream.write(Buffer.from([0x85, 0x01, 0x01, 0x73, 0x01]));
        stream.write(Buffer.from([0x0a, 0x00]));
        stream.writeByte(0x09);
        stream.writeUnsignedVarInt('block_indices'.length);
        stream.write(Buffer.from('block_indices'));
        stream.writeByte(0x09);
        stream.writeVarInt(2);
        for (const index of [0, -1]) {
            stream.writeByte(0x03);
            stream.writeVarInt(blocksPerLayer);
            stream.write(Buffer.alloc(blocksPerLayer, index === 0 ? 0x00 : 0x01));
        }
        stream.writeByte(0x00);
        stream.writeByte(StructureTemplateResponseType.Export);
        return stream.getBuffer();
    };

    it('decodes a structure of the largest size a structure block saves', () => {
        const stream = new NetworkBinaryStream(responseWithIndices(STRUCTURE_MAX_BLOCKS));
        const decoded = new StructureTemplateDataResponsePacket().deserialize(stream);

        const layers = [...(decoded.structureTemplate?.getList('block_indices', false) ?? [])];
        expect(layers.map((layer) => layer.size)).toEqual([STRUCTURE_MAX_BLOCKS, STRUCTURE_MAX_BLOCKS]);
        expect(decoded.responseType).toBe(StructureTemplateResponseType.Export);
        expect(stream.feof()).toBe(true);
    });

    it('refuses a structure past the allocation budget the largest one needs', () => {
        const stream = new NetworkBinaryStream(responseWithIndices(STRUCTURE_MAX_BLOCKS * 2));

        expect(() => new StructureTemplateDataResponsePacket().deserialize(stream)).toThrow(/reaching the set limit/);
    });
});
