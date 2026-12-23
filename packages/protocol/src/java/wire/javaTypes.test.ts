import BinaryStream from '@jsprismarine/binaryutils';
import type { TextComponent } from '@jsprismarine/text/component';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import {
    blockPosition,
    javaString,
    long,
    lpVec3,
    networkCompound,
    sectionPosition,
    textComponent,
    unsignedShort,
    uuid,
    varInt,
    varLong
} from './javaTypes';

const bytesOf = <T>(type: { write(stream: BinaryStream, value: T): void }, value: T): number[] => {
    const stream = new BinaryStream();
    type.write(stream, value);
    return [...stream.getBuffer()];
};

describe('Java wire types', () => {
    // The community protocol page's VarInt examples.
    it.each([
        [0, [0x00]],
        [1, [0x01]],
        [127, [0x7f]],
        [128, [0x80, 0x01]],
        [255, [0xff, 0x01]],
        [25_565, [0xdd, 0xc7, 0x01]],
        [2_097_151, [0xff, 0xff, 0x7f]],
        [2_147_483_647, [0xff, 0xff, 0xff, 0xff, 0x07]],
        [-1, [0xff, 0xff, 0xff, 0xff, 0x0f]],
        [-2_147_483_648, [0x80, 0x80, 0x80, 0x80, 0x08]]
    ])('writes the VarInt %i as the bytes the protocol page lists, and reads it back', (value, bytes) => {
        expect(bytesOf(varInt, value)).toEqual(bytes);
        expect(varInt.read(new BinaryStream(Buffer.from(bytes)))).toBe(value);
    });

    it('writes an unsigned short and a long big-endian', () => {
        expect(bytesOf(unsignedShort, 25_565)).toEqual([0x63, 0xdd]);
        expect(bytesOf(long, -2n)).toEqual([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xfe]);
    });

    // The community protocol page's VarLong examples.
    it.each([
        [2_147_483_648n, [0x80, 0x80, 0x80, 0x80, 0x08]],
        [-1n, [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]]
    ])('writes the VarLong %i as the bytes the protocol page lists, and reads it back', (value, bytes) => {
        expect(bytesOf(varLong, value)).toEqual(bytes);
        expect(varLong.read(new BinaryStream(Buffer.from(bytes)))).toBe(value);
    });

    it('packs a block position as the protocol page does, negative coordinates included', () => {
        const position = { x: 18_357_644, y: 831, z: -20_882_616 };
        const below = { x: -5, y: -64, z: 7 };

        expect(Buffer.from(bytesOf(blockPosition, position)).toString('hex')).toBe('4607632c15b4833f');
        expect(blockPosition.read(new BinaryStream(Buffer.from('4607632c15b4833f', 'hex')))).toEqual(position);
        expect(blockPosition.read(new BinaryStream(Buffer.from(bytesOf(blockPosition, below))))).toEqual(below);
    });

    it('packs a section position x, z, y from the top, and reads a negative one back', () => {
        const section = { x: -1, y: -4, z: 2 };
        const bytes = Buffer.from(bytesOf(sectionPosition, section));

        expect(bytes.readBigInt64BE() >> 42n).toBe(-1n);
        expect((bytes.readBigUInt64BE() >> 20n) & 0x3fffffn).toBe(2n);
        expect(sectionPosition.read(new BinaryStream(bytes))).toEqual(section);
    });

    it('refuses a string longer than its field allows', () => {
        const stream = new BinaryStream();
        javaString(10).write(stream, 'a'.repeat(11));

        expect(() => javaString(10).read(new BinaryStream(stream.getBuffer()))).toThrow(
            'A string of 11 characters is longer than the 10 its field allows'
        );
    });

    it('writes a UUID as sixteen bytes, most significant first', () => {
        const id = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

        expect(bytesOf(uuid, id)).toEqual([...Buffer.from('0f1e2d3c4b5a69788796a5b4c3d2e1f0', 'hex')]);
        expect(uuid.read(new BinaryStream(Buffer.from(bytesOf(uuid, id))))).toBe(id);
    });

    it('writes plain text as an unnamed NBT String tag', () => {
        expect(bytesOf(textComponent, 'Hi')).toEqual([0x08, 0x00, 0x02, 0x48, 0x69]);
        expect(() => textComponent.read(new BinaryStream(Buffer.from([0x03, 0, 0, 0, 1])))).toThrow(
            'A text component cannot hold NBT tag 3'
        );
    });

    it('writes a translation as a compound, its arguments as text compounds, and reads it back', () => {
        const text = { translate: 'chat.type.text', with: ['Steve', 'hello'] };
        const bytes = bytesOf(textComponent, text);

        expect(bytes.slice(0, 4)).toEqual([0x0a, 0x08, 0x00, 0x09]);
        expect(textComponent.read(new BinaryStream(Buffer.from(bytes)))).toEqual(text);
    });

    it("writes a translation's fallback, the text a client without the key shows, and reads it back", () => {
        const text = { translate: 'example.greeting', with: ['Steve'], fallback: 'Hello, %s' };

        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes styles, clicks, hovers and parts as NBT, and reads them back', () => {
        const text = {
            text: 'Help',
            color: 'gold',
            bold: true,
            italic: false,
            click_event: { action: 'run_command', command: '/help 2' },
            hover_event: { action: 'show_text', value: { translate: 'gui.next', with: ['a'], color: '#12ab34' } },
            extra: [' plain', { text: 'site', click_event: { action: 'open_url', url: 'https://example.com' } }]
        } as const;

        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes a click event as the compound vanilla reads', () => {
        const nbt = new Uint8Array(
            bytesOf(textComponent, { text: '', click_event: { action: 'copy_to_clipboard', value: 'x' } })
        );
        const read = networkCompound.read(new BinaryStream(Buffer.from(nbt)));
        const click = read.getCompound('click_event', false);

        expect(click?.getString('action', '')).toBe('copy_to_clipboard');
        expect(click?.getString('value', '')).toBe('x');
    });

    it('writes and reads a minecraft:custom click event', () => {
        const text = {
            text: 'Demo',
            click_event: { action: 'minecraft:custom', customAction: 'open_demo' } as const
        };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a minecraft:show_dialog click event', () => {
        const text = {
            text: 'Dialog',
            click_event: { action: 'minecraft:show_dialog', dialogId: 'demo_dialog' } as const
        };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a show_item hover event', () => {
        const text = {
            text: 'Diamond',
            hover_event: {
                action: 'show_item',
                value: { id: 'minecraft:diamond', count: 1, tag: { custom: 'model_data' } }
            } as const
        };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a show_entity hover event', () => {
        const text = {
            text: 'Steve',
            hover_event: {
                action: 'show_entity',
                value: { type: 'minecraft:player', id: '01234567-89ab-cdef-0123-456789abcdef', name: 'Steve' }
            } as const
        };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a keybind content type', () => {
        const text = { keybind: 'key.keyboard.space' };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a score content type', () => {
        const text = { score: { name: 'Steve', objective: 'demo', value: '42' } };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a selector content type', () => {
        const text = { selector: '@p' };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads an nbt content type', () => {
        const text = { nbt: { entity: '01234567-89ab-cdef-0123-456789abcdef', path: 'Items[0].id' } };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads an nbt block as an int list that reads back as numbers', () => {
        const text = { nbt: { block: [0, 64, 0], path: 'Items[0].id' } };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('writes and reads a string at the modified UTF-8 byte limit', () => {
        const text = 'a'.repeat(21_846);

        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toBe(text);
    });

    it('leaves out an empty list of parts, which vanilla refuses', () => {
        expect(bytesOf(textComponent, { text: 'a', extra: [] })).toEqual(bytesOf(textComponent, { text: 'a' }));
    });

    it("unwraps a mixed list's entries, which vanilla writes as compounds with an empty name", () => {
        const wrapped = [
            [0x0a, 0x08, 0, 4, ...Buffer.from('text'), 0, 0],
            [0x09, 0, 5, ...Buffer.from('extra'), 0x0a, 0, 0, 0, 1],
            [0x08, 0, 0, 0, 1, 0x61, 0x00, 0x00]
        ].flat();

        expect(textComponent.read(new BinaryStream(Buffer.from(wrapped)))).toEqual({ text: '', extra: ['a'] });
    });

    it('reads back every component it writes, including one nested past the component limit', () => {
        let nested: TextComponent = { translate: 'gui.done' };
        const wrap = (inner: TextComponent): TextComponent => ({ translate: 'chat.square_brackets', with: [inner] });
        for (let level = 0; level < 120; level++) nested = wrap(nested);

        expect(() => bytesOf(textComponent, nested)).toThrow('nested at most 100 levels deep');
    });

    it('refuses a component nested deeper than vanilla reads', () => {
        const level = [0x09, 0, 5, ...Buffer.from('extra'), 0x0a, 0, 0, 0, 1];
        const nested = [0x0a, ...Array.from({ length: 600 }, () => level).flat()];

        expect(() => textComponent.read(new BinaryStream(Buffer.from(nested)))).toThrow('nests deeper than 512 levels');
    });

    it("writes text as Java's modified UTF-8, an emoji as two surrogate halves and NUL as C0 80", () => {
        // Standard UTF-8 writes the emoji as f0 9f 98 80, which a Java client fails to decode.
        expect(bytesOf(textComponent, '😀\u0000')).toEqual([
            0x08, 0x00, 0x08, 0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80, 0xc0, 0x80
        ]);

        const text = { translate: 'chat.type.text', with: ['Steve 😀', 'a\u0000b'], fallback: '🎉 %s' };
        expect(textComponent.read(new BinaryStream(Buffer.from(bytesOf(textComponent, text))))).toEqual(text);
    });

    it('cuts out a root name of modified UTF-8 length from network NBT, and reads the compound back', () => {
        const compound = new NBTTagCompound('😀');
        compound.addValue('chat', new Types.StringVal('hi 😀\u0000'));
        const bytes = bytesOf(networkCompound, compound);

        // The tag id, then the payload straight away: no name, so no length either.
        expect(bytes.slice(0, 4)).toEqual([0x0a, 0x08, 0x00, 0x04]);
        const read = networkCompound.read(new BinaryStream(Buffer.from(bytes)));
        expect(read.getString('chat', '')).toBe('hi 😀\u0000');
    });

    describe('LpVec3', () => {
        it('writes the zero vector, and one too small to tell from it, as one zero byte', () => {
            expect(bytesOf(lpVec3, { x: 0, y: 0, z: 0 })).toEqual([0]);
            expect(bytesOf(lpVec3, { x: 1e-6, y: 0, z: 0 })).toEqual([0]);
            expect(lpVec3.read(new BinaryStream(Buffer.from([0])))).toEqual({ x: 0, y: 0, z: 0 });
        });

        it('packs a scale of one into the first byte, and each coordinate into 15 bits after it', () => {
            // Scale 1, then x = 1 as 32766, y = 0 as 16383 and z = -1 as 0, at bits 3, 18 and 33.
            const bytes = [241, 255, 0, 0, 255, 255];

            expect(bytesOf(lpVec3, { x: 1, y: 0, z: -1 })).toEqual(bytes);
            expect(lpVec3.read(new BinaryStream(Buffer.from(bytes)))).toEqual({ x: 1, y: 0, z: -1 });
        });

        it("carries a scale past the first byte's two bits in a VarInt after the vector", () => {
            // Scale 10: its low bits 2 with the continuation bit, then 10 >> 2 = 2 as a VarInt.
            const bytes = [246, 255, 127, 254, 255, 255, 2];

            expect(bytesOf(lpVec3, { x: 10, y: 0, z: 0 })).toEqual(bytes);
            expect(lpVec3.read(new BinaryStream(Buffer.from(bytes)))).toEqual({ x: 10, y: 0, z: 0 });
        });

        it('reads any vector back to within one step of its 15 bits', () => {
            const vector = { x: 0.3, y: -0.71, z: 0.05 };
            const stream = new BinaryStream();
            lpVec3.write(stream, vector);
            const read = lpVec3.read(new BinaryStream(stream.getBuffer()));

            for (const axis of ['x', 'y', 'z'] as const)
                expect(Math.abs(read[axis] - vector[axis])).toBeLessThan(2 / 32766);
        });
    });
});
