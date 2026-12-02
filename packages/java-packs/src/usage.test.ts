import { describe, expect, it } from 'vitest';

import { changesJavaClients, drawsCustomContent, texturesDrawnBy } from './usage';

const encoder = new TextEncoder();
const files = (entries: Record<string, string>) =>
    new Map(Object.entries(entries).map(([path, text]) => [path, encoder.encode(text)]));

describe('texturesDrawnBy', () => {
    it("reads the Bedrock textures a pack's models and item definitions name", () => {
        const drawn = texturesDrawnBy(
            files({
                'assets/lamps/models/block/lamp.json': JSON.stringify({ textures: { all: 'bedrock:blocks/lamp' } }),
                'assets/lamps/models/item/lamp.json': JSON.stringify({ textures: { layer0: 'bedrock:items/lamp' } }),
                'assets/minecraft/atlases/blocks.json': JSON.stringify({ sources: [{ resource: 'bedrock:other' }] }),
                'assets/lamps/models/block/broken.json': '{'
            })
        );
        expect([...drawn].sort()).toEqual(['bedrock:blocks/lamp', 'bedrock:items/lamp']);
    });
});

describe('changesJavaClients', () => {
    it('takes a vanilla retexture or a font as a change', () => {
        expect(changesJavaClients(files({ 'assets/minecraft/textures/block/stone.png': '' }), new Set())).toBe(true);
        expect(changesJavaClients(files({ 'assets/minecraft/font/default.json': '{}' }), new Set())).toBe(true);
    });

    it('takes a texture of its own as a change only when a model draws it', () => {
        const pack = files({
            'pack.mcmeta': '{}',
            'assets/bedrock/textures/blocks/light.png': '',
            'assets/bedrock/lang/en_us.json': '{}',
            'assets/bedrock/sounds.json': '{}',
            'assets/minecraft/atlases/blocks.json': '{}'
        });
        expect(changesJavaClients(pack, new Set())).toBe(false);
        expect(changesJavaClients(pack, new Set(['bedrock:blocks/light']))).toBe(true);
    });
});

describe('drawsCustomContent', () => {
    it('takes a model, an item definition or block states as drawing, and translations as not', () => {
        const translations = { 'pack.mcmeta': '{}', 'assets/bedrock/lang/en_us.json': '{}' };
        expect(drawsCustomContent(files(translations))).toBe(false);
        for (const drawn of [
            'assets/lamps/models/block/lamp.json',
            'assets/lamps/items/lamp.json',
            'assets/minecraft/blockstates/note_block.json'
        ])
            expect(drawsCustomContent(files({ ...translations, [drawn]: '{}' }))).toBe(true);
    });
});
