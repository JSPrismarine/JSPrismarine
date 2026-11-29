import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { NEWEST_JAVA_RELEASE as RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { beforeAll, describe, expect, it } from 'vitest';

import { convertCustomContent, convertResourcePacks, javaTexturesOf } from './convert';
import type { BedrockResourcePack, JavaPackTarget } from './convert';
import { VANILLA_BLOCKSTATES } from './generated/vanillaBlockstates';
import { UNMATCHED_VANILLA_TEXTURES, VANILLA_TEXTURES } from './generated/vanillaTextures';
import { encodePng, isPng } from './image';
import { isRecord } from './isRecord';

const encoder = new TextEncoder();
const target: JavaPackTarget = { release: RELEASE.minecraftVersion, format: RELEASE.resourcePackFormat };

const png = (width = 1, height = 1): Uint8Array =>
    encodePng({ width, height, pixels: new Uint8Array(width * height * 4).fill(200) });

/** A one-pixel opaque red TGA, stored top row first. */
const tga = (): Uint8Array => {
    const bytes = new Uint8Array(18 + 4);
    bytes[2] = 2;
    bytes[12] = 1;
    bytes[14] = 1;
    bytes[16] = 32;
    bytes[17] = 8 | 0x20;
    bytes.set([0, 0, 255, 255], 18);
    return bytes;
};

const pack = (name: string, files: Record<string, Uint8Array | string | object>): BedrockResourcePack => ({
    name,
    files: new Map(
        Object.entries(files).map(([path, data]) => [
            path,
            data instanceof Uint8Array ? data : encoder.encode(typeof data === 'string' ? data : JSON.stringify(data))
        ])
    )
});

/** A pack's files that count how often each one is read. */
class ReadCountingFiles extends Map<string, Uint8Array> {
    private readonly reads = new Map<string, number>();

    public override get(path: string): Uint8Array | undefined {
        this.reads.set(path, this.readsOf(path) + 1);
        return super.get(path);
    }

    /** How often a file was read. */
    public readsOf(path: string): number {
        return this.reads.get(path) ?? 0;
    }
}

const text = (bytes: Uint8Array | undefined): unknown =>
    bytes === undefined ? undefined : JSON.parse(new TextDecoder().decode(bytes));

describe('convertResourcePacks', () => {
    const furniture = pack('Furniture', {
        'manifest.json': {},
        'pack_icon.png': png(),
        'textures/blocks/Chair Seat.tga': tga(),
        'textures/blocks/lamp.png': png(1, 2),
        'textures/blocks/lamp.tga': tga(),
        'textures/items/chair.png': png(),
        'textures/flipbook_textures.json':
            '// lenient\n[{ "flipbook_texture": "textures/blocks/lamp", "atlas_tile": "lamp", "ticks_per_frame": 4, "frames": [1, 0], "replicate": 2 }]',
        'textures/terrain_texture.json': {},
        'textures/blocks/lamp.texture_set.json': {},
        'texts/en_US.lang': 'tile.furniture:lamp.name=Lamp\nitem.furniture:chair.name=Chair',
        'texts/de_DE.lang': 'tile.furniture:lamp.name=Lampe',
        'sounds/sound_definitions.json': {
            format_version: '1.20.20',
            sound_definitions: {
                'furniture.creak': { category: 'block', sounds: ['sounds/furniture/Creak'] },
                'furniture.hum': { sounds: ['sounds/furniture/hum'] },
                'furniture.gone': { sounds: ['sounds/furniture/gone'] }
            }
        },
        'sounds/furniture/Creak.ogg': 'OggS creak',
        'sounds/furniture/hum.fsb': 'FSB hum',
        'font/glyph_E1.png': png(16, 16),
        'font/glyph_D8.png': png(16, 16),
        'animations/chair.animation.json': {},
        'particles/dust.json': {},
        'entity/chair.entity.json': {}
    });
    const overrides = pack('Overrides', {
        'manifest.json': {},
        'textures/blocks/lamp.png': png(3, 3),
        'texts/en_US.lang': 'tile.furniture:lamp.name=Better Lamp'
    });

    const converted = convertResourcePacks([overrides, furniture], target);

    it('declares the release format, names itself after the top pack and takes the highest icon in the stack', () => {
        expect(text(converted.files.get('pack.mcmeta'))).toEqual({
            pack: {
                description: 'Overrides',
                min_format: [...RELEASE.resourcePackFormat],
                max_format: [...RELEASE.resourcePackFormat]
            }
        });
        expect(converted.files.get('pack.png')).toEqual(furniture.files.get('pack_icon.png'));
    });

    it('writes every texture as a PNG under the bedrock namespace, the highest pack winning', () => {
        expect(Object.fromEntries(converted.textures)).toEqual({
            'textures/blocks/Chair Seat': 'bedrock:blocks/chair_seat',
            'textures/blocks/lamp': 'bedrock:blocks/lamp',
            'textures/items/chair': 'bedrock:items/chair'
        });
        const seat = converted.files.get('assets/bedrock/textures/blocks/chair_seat.png');
        expect(seat !== undefined && isPng(seat)).toBe(true);
        expect(converted.files.get('assets/bedrock/textures/blocks/lamp.png')).toEqual(png(3, 3));
        expect(text(converted.files.get('assets/minecraft/atlases/blocks.json'))).toEqual({
            sources: [{ type: 'directory', source: 'blocks', prefix: 'blocks/' }]
        });
        expect(converted.files.has('assets/minecraft/atlases/items.json')).toBe(true);
    });

    it('animates a flipbook texture, blending frames unless the flipbook turns it off', () => {
        expect(text(converted.files.get('assets/bedrock/textures/blocks/lamp.png.mcmeta'))).toEqual({
            animation: { frametime: 4, frames: [1, 0], interpolate: true }
        });
    });

    it('merges each locale, the highest pack winning a key', () => {
        expect(text(converted.files.get('assets/bedrock/lang/en_us.json'))).toEqual({
            'item.furniture:chair.name': 'Chair',
            'tile.furniture:lamp.name': 'Better Lamp'
        });
        expect(text(converted.files.get('assets/bedrock/lang/de_de.json'))).toEqual({
            'tile.furniture:lamp.name': 'Lampe'
        });
    });

    it('keeps the events whose sounds ship as Ogg Vorbis, with their files', () => {
        expect(text(converted.files.get('assets/bedrock/sounds.json'))).toEqual({
            'furniture.creak': { sounds: [{ name: 'bedrock:furniture/creak' }] }
        });
        expect(new TextDecoder().decode(converted.files.get('assets/bedrock/sounds/furniture/creak.ogg'))).toBe(
            'OggS creak'
        );
    });

    it('draws each glyph sheet over its code points, and leaves the surrogate range out', () => {
        const font = text(converted.files.get('assets/minecraft/font/default.json'));
        expect(font).toMatchObject({
            providers: [{ type: 'bitmap', file: 'bedrock:font/glyph_e1.png', ascent: 7, height: 8 }]
        });
        const chars = (font as { providers: { chars: string[] }[] }).providers[0]!.chars;
        expect(chars).toHaveLength(16);
        expect(chars[0]!.codePointAt(0)).toBe(0xe100);
        expect(chars[15]!.codePointAt(15)).toBe(0xe1ff);
        expect(converted.files.has('assets/bedrock/textures/font/glyph_d8.png')).toBe(false);
    });

    it('reports what converted, what a later step converts and what Java cannot show', () => {
        const [, report] = converted.report;
        expect(report!.converted).toEqual({
            textures: 3,
            vanillaOverrides: 0,
            animations: 1,
            languages: 2,
            sounds: 1,
            glyphSheets: 1,
            items: 0,
            blocks: 0
        });
        expect(report!.notes.map(({ path, outcome }) => `${outcome} ${path}`)).toEqual([
            'unsupported animations',
            'deferred entity',
            'lossy furniture.creak',
            'unreadable furniture.gone: sounds/furniture/gone',
            'unsupported furniture.hum: sounds/furniture/hum',
            'unsupported particles',
            'lossy textures/blocks/lamp',
            'unsupported textures/blocks/lamp.texture_set.json'
        ]);
    });

    it("retextures Java's own textures with a vanilla Bedrock texture, animation and all", () => {
        const stone = png(2, 2);
        const prismarine = png(1, 4);
        const vanilla = convertResourcePacks(
            [
                pack('Retextures', {
                    'textures/blocks/stone.png': stone,
                    'textures/blocks/prismarine_rough.png': prismarine,
                    'textures/blocks/border.png': png(),
                    'textures/flipbook_textures.json': [
                        {
                            flipbook_texture: 'textures/blocks/prismarine_rough',
                            atlas_tile: 'prismarine',
                            ticks_per_frame: 30
                        }
                    ]
                })
            ],
            target
        );
        const javaOf = (bedrock: string) => VANILLA_TEXTURES.get(bedrock) ?? [];

        expect(javaOf('textures/blocks/stone')).toEqual(['block/stone']);
        for (const java of javaOf('textures/blocks/stone'))
            expect(vanilla.files.get(`assets/minecraft/textures/${java}.png`)).toEqual(stone);
        for (const java of javaOf('textures/blocks/prismarine_rough')) {
            expect(vanilla.files.get(`assets/minecraft/textures/${java}.png`)).toEqual(prismarine);
            expect(text(vanilla.files.get(`assets/minecraft/textures/${java}.png.mcmeta`))).toEqual({
                animation: { frametime: 30, interpolate: true }
            });
        }
        const [report] = vanilla.report;
        expect(report!.converted.vanillaOverrides).toBe(
            javaOf('textures/blocks/stone').length + javaOf('textures/blocks/prismarine_rough').length
        );
        expect(UNMATCHED_VANILLA_TEXTURES.has('textures/blocks/border')).toBe(true);
        expect(report!.notes).toContainEqual(
            expect.objectContaining({ path: 'textures/blocks/border.png', outcome: 'unsupported' })
        );
    });

    it('gives the same files for the same stack', () => {
        const again = convertResourcePacks([overrides, furniture], target);
        expect([...again.files.keys()]).toEqual([...converted.files.keys()]);
        expect([...again.files.values()]).toEqual([...converted.files.values()]);
    });
});

/**
 * Mojang's vanilla resource pack from `bedrock-samples`, converted whole: the corpus every texture,
 * flipbook and language file of the converter answers to. It needs the cache that
 * `pnpm --filter @jsprismarine/bedrock-data run fetch:sources` populates, so it runs only with
 * JSP_VANILLA_RESOURCE_PACK set.
 */
const enabled = !!process.env.JSP_VANILLA_RESOURCE_PACK;
const cacheRoot = join(import.meta.dirname, '..', '..', '..', 'node_modules', '.cache', 'jsprismarine');

/** The vanilla resource pack folder of the newest `bedrock-samples` checkout. */
const vanillaResourcePack = (): string => {
    const root = join(cacheRoot, 'bedrock-samples');
    for (const version of readdirSync(root).sort().reverse()) {
        const unpacked = join(root, version, 'unpacked');
        if (!existsSync(unpacked)) continue;
        for (const checkout of readdirSync(unpacked)) {
            const folder = join(unpacked, checkout, 'resource_pack');
            if (existsSync(join(folder, 'textures'))) return folder;
        }
    }
    throw new Error(`no bedrock-samples checkout under ${root}; run the bedrock-data fetch:sources script`);
};

describe.skipIf(!enabled)('the vanilla Bedrock resource pack', { tags: ['real-data'] }, () => {
    const files = new Map<string, Uint8Array>();
    let converted: ReturnType<typeof convertResourcePacks>;

    // Reading the 3328 TGAs and converting them is the slow part, so it is set-up, not the test.
    beforeAll(() => {
        const folder = vanillaResourcePack();
        for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
            if (!entry.isFile()) continue;
            const path = relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/');
            if (path.startsWith('textures/') || path.startsWith('texts/') || path.startsWith('sounds/'))
                files.set(path, new Uint8Array(readFileSync(join(entry.parentPath, entry.name))));
        }
        converted = convertResourcePacks([{ name: 'vanilla', files }], target);
    });

    it('converts every texture, flipbook and language file with none unreadable', () => {
        const [report] = converted.report;
        // Vanilla's sound definitions name some files the pack does not ship, and one of its
        // `.png` files is a JPEG; nothing else may fail to read.
        const unreadable = report!.notes.filter(
            ({ outcome, reason }) =>
                outcome === 'unreadable' && !reason.includes('no pack holds') && !reason.includes('JPEG')
        );

        expect(unreadable).toEqual([]);
        const tgas = [...files.keys()].filter((path) => path.endsWith('.tga')).length;
        expect(report!.converted.textures).toBeGreaterThanOrEqual(tgas);
        expect(report!.converted.animations).toBeGreaterThan(0);
        expect(converted.files.has('assets/bedrock/lang/en_us.json')).toBe(true);
    });
});

describe('custom items', () => {
    const lamps = pack('Lamps', {
        'manifest.json': {},
        'textures/items/lamp.png': png(),
        'textures/loopback/chair_icon.tga': tga(),
        'textures/item_texture.json': {
            resource_pack_name: 'lamps',
            texture_data: {
                lamp: { textures: 'textures/items/lamp' },
                chair: { textures: ['textures/loopback/chair_icon.tga'] },
                ghost: { textures: 'textures/items/ghost' }
            }
        }
    });
    const items = [
        { model: 'loopback:lamp', icon: 'lamp' },
        { model: 'loopback:chair', icon: 'chair' },
        { model: 'loopback:ghost', icon: 'ghost' },
        { model: 'loopback:unnamed', icon: 'unnamed' }
    ];
    const converted = convertResourcePacks([lamps], target, { items });

    it("writes each item's definition and a flat model over its icon's texture", () => {
        expect(text(converted.files.get('assets/loopback/items/lamp.json'))).toEqual({
            model: { type: 'minecraft:model', model: 'loopback:item/lamp' }
        });
        expect(text(converted.files.get('assets/loopback/models/item/lamp.json'))).toEqual({
            parent: 'minecraft:item/generated',
            textures: { layer0: 'bedrock:items/lamp' }
        });
        expect(text(converted.files.get('assets/loopback/models/item/chair.json'))).toEqual({
            parent: 'minecraft:item/generated',
            textures: { layer0: 'bedrock:loopback/chair_icon' }
        });
    });

    it('stitches a texture outside the items folder into the item atlas by name', () => {
        expect(text(converted.files.get('assets/minecraft/atlases/items.json'))).toEqual({
            sources: [
                { type: 'directory', source: 'items', prefix: 'items/' },
                { type: 'single', resource: 'bedrock:loopback/chair_icon' }
            ]
        });
    });

    it('reports an item whose icon the stack does not name or hold, and writes nothing for it', () => {
        expect(converted.files.has('assets/loopback/items/ghost.json')).toBe(false);
        expect(converted.files.has('assets/loopback/items/unnamed.json')).toBe(false);
        const [report] = converted.report;
        expect(report?.converted.items).toBe(2);
        expect(report?.notes).toEqual(
            expect.arrayContaining([
                {
                    path: 'textures/item_texture.json',
                    outcome: 'unreadable',
                    reason: 'no item texture is named unnamed, the icon of loopback:unnamed'
                },
                {
                    path: 'textures/items/ghost',
                    outcome: 'unreadable',
                    reason: 'textures/items/ghost, the icon of loopback:ghost, is not a texture the stack holds'
                }
            ])
        );
    });

    it('takes an icon name from the highest pack that names it', () => {
        const override = pack('Override', {
            'manifest.json': {},
            'textures/items/lamp_lit.png': png(),
            'textures/item_texture.json': { texture_data: { lamp: { textures: 'textures/items/lamp_lit' } } }
        });
        const stacked = convertResourcePacks([override, lamps], target, { items: [items[0]!] });
        expect(text(stacked.files.get('assets/loopback/models/item/lamp.json'))).toMatchObject({
            textures: { layer0: 'bedrock:items/lamp_lit' }
        });
    });
});

describe('custom blocks', () => {
    const furniture = pack('Furniture', {
        'manifest.json': {},
        'textures/blocks/lamp_side.png': png(),
        'textures/blocks/lamp_top.png': png(),
        'textures/furniture/crate.tga': tga(),
        'textures/terrain_texture.json': {
            texture_data: {
                lamp_side: { textures: 'textures/blocks/lamp_side' },
                lamp_top: { textures: ['textures/blocks/lamp_top'] },
                crate: { textures: { path: 'textures/furniture/crate' } }
            }
        }
    });
    const sides = (side: string, top: string) => ({ '*': side, up: top, down: top });
    const blocks = [
        {
            block: 'minecraft:note_block',
            states: [
                {
                    variant: 'instrument=harp,note=0,powered=true',
                    model: 'furniture:block/lamp',
                    materials: sides('lamp_side', 'lamp_top')
                },
                {
                    variant: 'instrument=harp,note=1,powered=false',
                    model: 'furniture:block/lamp',
                    materials: sides('lamp_side', 'lamp_top')
                },
                {
                    variant: 'instrument=harp,note=1,powered=true',
                    model: 'furniture:block/crate',
                    materials: sides('crate', 'missing')
                }
            ]
        }
    ];
    const converted = convertResourcePacks([furniture], target, {
        blocks,
        items: [{ model: 'furniture:lamp', block: 'furniture:block/lamp' }]
    });

    it("draws each borrowed state as its custom block and the real block's state as the vanilla model", () => {
        expect(text(converted.files.get('assets/minecraft/blockstates/note_block.json'))).toEqual({
            variants: {
                'instrument=harp,note=0,powered=false': { model: 'minecraft:block/note_block' },
                'instrument=harp,note=0,powered=true': { model: 'furniture:block/lamp' },
                'instrument=harp,note=1,powered=false': { model: 'furniture:block/lamp' },
                'instrument=harp,note=1,powered=true': { model: 'furniture:block/crate' }
            }
        });
    });

    it("writes each model once as a cube over its faces' textures", () => {
        expect(text(converted.files.get('assets/furniture/models/block/lamp.json'))).toEqual({
            parent: 'minecraft:block/cube',
            textures: {
                particle: 'bedrock:blocks/lamp_side',
                up: 'bedrock:blocks/lamp_top',
                down: 'bedrock:blocks/lamp_top',
                north: 'bedrock:blocks/lamp_side',
                south: 'bedrock:blocks/lamp_side',
                east: 'bedrock:blocks/lamp_side',
                west: 'bedrock:blocks/lamp_side'
            }
        });
        expect(converted.report[0]?.converted.blocks).toBe(2);
    });

    it('stitches a texture outside the blocks folder into the block atlas, and notes a texture it cannot find', () => {
        expect(text(converted.files.get('assets/minecraft/atlases/blocks.json'))).toEqual({
            sources: [
                { type: 'directory', source: 'blocks', prefix: 'blocks/' },
                { type: 'single', resource: 'bedrock:furniture/crate' }
            ]
        });
        expect(text(converted.files.get('assets/furniture/models/block/crate.json'))).toMatchObject({
            textures: { north: 'bedrock:furniture/crate' }
        });
        expect(converted.report[0]?.notes).toEqual(
            expect.arrayContaining([
                {
                    path: 'textures/terrain_texture.json',
                    outcome: 'unreadable',
                    reason: 'no block texture is named missing, the up material of furniture:block/crate'
                }
            ])
        );
    });

    it("draws a block's item with no icon as its block model", () => {
        expect(text(converted.files.get('assets/furniture/items/lamp.json'))).toEqual({
            model: { type: 'minecraft:model', model: 'furniture:block/lamp' }
        });
    });
});

describe('custom blocks of their own geometry', () => {
    const rug = pack('Rugs', {
        'manifest.json': {},
        'textures/blocks/rug.png': png(),
        'textures/terrain_texture.json': { texture_data: { rug: { textures: 'textures/blocks/rug' } } },
        'models/blocks/rug.geo.json': {
            format_version: '1.21.0',
            'minecraft:geometry': [
                {
                    description: { identifier: 'geometry.rug', texture_width: 16, texture_height: 16 },
                    bones: [
                        {
                            name: 'rug',
                            cubes: [
                                {
                                    origin: [-8, 0, -8],
                                    size: [16, 1, 16],
                                    uv: { up: { uv: [0, 0], uv_size: [16, 16], material_instance: 'top' } }
                                }
                            ]
                        }
                    ]
                }
            ]
        }
    });
    const converted = convertCustomContent([rug], target, {
        blocks: [
            {
                block: 'minecraft:tripwire',
                states: [
                    {
                        variant:
                            'attached=false,disarmed=true,east=false,north=false,powered=false,south=false,west=false',
                        model: 'rugs:block/rug',
                        materials: { '*': 'missing', top: 'rug' },
                        geometry: 'geometry.rug'
                    },
                    {
                        variant:
                            'attached=false,disarmed=true,east=false,north=true,powered=false,south=false,west=false',
                        model: 'rugs:block/fern',
                        materials: { '*': 'rug' },
                        geometry: 'minecraft:geometry.cross'
                    },
                    {
                        variant:
                            'attached=false,disarmed=true,east=false,north=false,powered=false,south=false,west=true',
                        model: 'rugs:block/hall',
                        materials: { top: 'rug' },
                        geometry: 'geometry.hall'
                    },
                    {
                        variant:
                            'attached=false,disarmed=true,east=false,north=false,powered=false,south=true,west=false',
                        model: 'rugs:block/runner',
                        materials: { top: 'rug' },
                        geometry: 'geometry.rug'
                    },
                    {
                        variant:
                            'attached=false,disarmed=true,east=true,north=false,powered=false,south=false,west=false',
                        model: 'rugs:block/mat',
                        materials: { '*': 'rug' },
                        rotation: [0, 90, 0],
                        rotationPivot: [0.5, 0, 0]
                    }
                ]
            }
        ]
    });

    it("draws a geometry's cubes as elements over the textures its faces name", () => {
        expect(text(converted.files.get('assets/rugs/models/block/rug.json'))).toEqual({
            textures: { particle: 'bedrock:blocks/rug', m_top: 'bedrock:blocks/rug' },
            elements: [{ from: [0, 0, 0], to: [16, 1, 16], faces: { up: { uv: [16, 16, 0, 0], texture: '#m_top' } } }]
        });
    });

    it("draws Bedrock's built-in cross as Java's", () => {
        expect(text(converted.files.get('assets/rugs/models/block/fern.json'))).toEqual({
            parent: 'minecraft:block/cross',
            textures: { particle: 'bedrock:blocks/rug', cross: 'bedrock:blocks/rug' }
        });
    });

    it("keeps vanilla's models for the states real tripwires are sent as, beside the borrowed ones", () => {
        const blockstates = text(converted.files.get('assets/minecraft/blockstates/tripwire.json'));
        const vanilla = VANILLA_BLOCKSTATES['minecraft:tripwire'];
        if (
            !isRecord(blockstates) ||
            !isRecord(blockstates.variants) ||
            !isRecord(vanilla) ||
            !isRecord(vanilla.variants)
        )
            return expect.unreachable('a blockstates file without variants');
        const { variants } = blockstates;
        const real = Object.keys(variants).filter((variant) => variant.includes('disarmed=false'));
        expect(real).toHaveLength(32);
        expect(real.every((variant) => variant.includes('powered=false'))).toBe(true);
        // Each keeps vanilla's model entry, attached or not.
        for (const [variant, model] of Object.entries(vanilla.variants)) {
            const props = Object.fromEntries(
                [...variant.split(','), 'disarmed=false', 'powered=false'].map((pair) => pair.split('='))
            );
            const spelled = Object.keys(props)
                .sort()
                .map((name) => `${name}=${props[name]}`)
                .join(',');
            expect(variants[spelled]).toEqual(model);
        }
        expect(
            variants['attached=false,disarmed=true,east=false,north=false,powered=false,south=false,west=false']
        ).toEqual({ model: 'rugs:block/rug' });
    });

    it('names no missing texture for a state that gives no `*`, whose faces name their own', () => {
        expect(JSON.stringify(converted.report[0]?.notes)).not.toContain('rugs:block/runner');
        expect(text(converted.files.get('assets/rugs/models/block/runner.json'))).toMatchObject({
            textures: { particle: 'bedrock:blocks/rug', m_top: 'bedrock:blocks/rug' }
        });
    });

    it('turns a cube about an offset pivot in its model, not its variant, which turns about the center', () => {
        const blockstates = text(converted.files.get('assets/minecraft/blockstates/tripwire.json'));
        const variants = isRecord(blockstates) && isRecord(blockstates.variants) ? blockstates.variants : {};
        expect(
            variants['attached=false,disarmed=true,east=true,north=false,powered=false,south=false,west=false']
        ).toEqual({
            model: 'rugs:block/mat'
        });
        expect(text(converted.files.get('assets/rugs/models/block/mat.json'))).toMatchObject({
            elements: [{ rotation: { y: 90 } }]
        });
    });

    it('notes a geometry the stack does not define, and draws its state as a plain cube', () => {
        expect(converted.report[0]?.notes).toEqual(
            expect.arrayContaining([
                {
                    path: 'models',
                    outcome: 'unreadable',
                    reason: 'no geometry is named geometry.hall, which rugs:block/hall draws'
                }
            ])
        );
        expect(text(converted.files.get('assets/rugs/models/block/hall.json'))).toMatchObject({
            parent: 'minecraft:block/cube'
        });
    });
});

describe('pack metadata', () => {
    const described = pack('Lamps', {
        'manifest.json': { header: { name: 'Lamps', description: 'Lamps for every room' } },
        'pack_icon.png': png(2, 2)
    });

    it("gives the top pack's manifest name and description, or the description and icon it is given", () => {
        expect(text(convertResourcePacks([described], target).files.get('pack.mcmeta'))).toMatchObject({
            pack: { description: 'Lamps\nLamps for every room' }
        });
        const icon = png(3, 3);
        const merged = convertResourcePacks([described], target, {}, { description: 'Furniture', icon });
        expect(text(merged.files.get('pack.mcmeta'))).toMatchObject({ pack: { description: 'Furniture' } });
        expect(merged.files.get('pack.png')).toEqual(icon);
    });
});

describe('the custom content pack translations', () => {
    it("holds every pack's translations, a higher pack's winning", () => {
        const top = pack('Top', { 'manifest.json': {}, 'texts/en_US.lang': 'a=top\nb=top' });
        const bottom = pack('Bottom', { 'manifest.json': {}, 'texts/en_US.lang': 'a=bottom\nc=bottom' });
        const converted = convertCustomContent([top, bottom], target, {});
        expect(text(converted.files.get('assets/bedrock/lang/en_us.json'))).toEqual({
            a: 'top',
            b: 'top',
            c: 'bottom'
        });
    });
});

describe('the custom content pack', () => {
    const lamps = pack('Lamps', {
        'manifest.json': {},
        'textures/items/lamp.png': png(),
        'textures/lamps/shade.tga': tga(),
        'textures/item_texture.json': { texture_data: { lamp: { textures: 'textures/items/lamp' } } },
        'textures/terrain_texture.json': { texture_data: { shade: { textures: 'textures/lamps/shade' } } }
    });
    const content = {
        items: [{ model: 'lamps:lamp', icon: 'lamp' }],
        blocks: [
            {
                block: 'minecraft:note_block',
                states: [
                    {
                        variant: 'instrument=harp,note=0,powered=true',
                        model: 'lamps:block/shade',
                        materials: { '*': 'shade' }
                    }
                ]
            }
        ]
    };

    it('names every texture as the conversion writes it, from the file names alone', () => {
        expect(javaTexturesOf([lamps])).toEqual(
            new Map([
                ['textures/items/lamp', 'bedrock:items/lamp'],
                ['textures/lamps/shade', 'bedrock:lamps/shade']
            ])
        );
    });

    it("holds the custom items' and blocks' files, drawn from textures the addons' packs hold", () => {
        const converted = convertCustomContent([lamps], target, content);
        expect([...converted.files.keys()]).toEqual([
            'assets/lamps/items/lamp.json',
            'assets/lamps/models/block/shade.json',
            'assets/lamps/models/item/lamp.json',
            'assets/minecraft/atlases/blocks.json',
            'assets/minecraft/blockstates/note_block.json',
            'pack.mcmeta'
        ]);
        expect(text(converted.files.get('assets/minecraft/atlases/blocks.json'))).toEqual({
            sources: [{ type: 'single', resource: 'bedrock:lamps/shade' }]
        });
        expect(converted.report[0]?.converted).toMatchObject({ items: 1, blocks: 1, textures: 0 });
    });

    it('reads the texture names file once, however many states draw from it', () => {
        const reads = (states: number): number => {
            const files = new ReadCountingFiles(lamps.files);
            const counted: BedrockResourcePack = { name: lamps.name, files };
            convertCustomContent([counted], target, {
                blocks: [
                    {
                        block: 'minecraft:note_block',
                        states: Array.from({ length: states }, (_, note) => ({
                            variant: `instrument=harp,note=${note},powered=true`,
                            model: `lamps:block/shade_${note}`,
                            materials: { '*': 'shade' }
                        }))
                    }
                ]
            });
            return files.readsOf('textures/terrain_texture.json');
        };
        expect([reads(1), reads(20)]).toEqual([1, 1]);
    });
});
