import { describe, expect, it } from 'vitest';

import { changesJavaClients, texturesDrawnBy } from './usage';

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
