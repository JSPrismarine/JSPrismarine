/**
 * Converts a stack of Bedrock resource packs into one Java resource pack. The conversion is a pure
 * function of the packs and the target release: it reads no file and keeps no state, so the same
 * input always gives the same output, and a caller can cache the result by its inputs alone.
 *
 * This first slice converts what has a Java form on its own: the pack's description and icon,
 * every texture as PNG under the `bedrock` namespace with its flipbook animation, the language
 * files, the custom sounds that ship as Ogg Vorbis, and glyph fonts. What later slices convert,
 * and what no vanilla Java client can show, is listed in the report.
 */
import { parseLenientJson } from '@jsprismarine/packs/lenientJson';

import type { BlockGeometry } from './blockGeometry';
import { blockGeometriesIn, javaElementsOf, textureVariableOf } from './blockGeometry';
import { BORROWED_BLOCKS, propertiesOf, variantSpelling } from './borrowedBlocks';
import type { BorrowedBlockPool } from './borrowedBlocks';
import { VANILLA_BLOCKSTATES } from './generated/vanillaBlockstates';
import { UNMATCHED_VANILLA_TEXTURES, VANILLA_TEXTURES } from './generated/vanillaTextures';
import { decodeTga, encodePng, isPng } from './image';
import { isRecord } from './isRecord';
import { javaLocaleOf, parseLang } from './lang';
import { BEDROCK_NAMESPACE, javaPath, withoutExtension } from './resourceLocation';
import type { JavaSoundEvent } from './sounds';
import { convertSoundDefinitions } from './sounds';

/**
 * The version of what the conversion writes. It goes up whenever the same stack would convert to
 * other files, so a cache keyed by it never hands out a pack an older converter wrote.
 */
export const JAVA_PACK_CONVERTER_VERSION = 5;

/** One Bedrock resource pack: its files by their path inside it. */
export interface BedrockResourcePack {
    /** The pack's name, from its manifest, for the description and the report. */
    readonly name: string;
    readonly files: ReadonlyMap<string, Uint8Array>;
}

/** The Java release a conversion is for. */
export interface JavaPackTarget {
    /** The release id, such as `26.3`. */
    readonly release: string;
    /** The resource pack format its client reads, `[major, minor]`, which `pack.mcmeta` declares. */
    readonly format: readonly [number, number];
}

/**
 * A custom item the server sends Java clients as a vanilla base item that names its own model, and
 * which the pack draws.
 */
export interface JavaCustomItem {
    /** The model key the stack's `minecraft:item_model` names, such as `loopback:lamp`. */
    readonly model: string;
    /** The icon's short name in `textures/item_texture.json`, as the item's `minecraft:icon` gives it. */
    readonly icon?: string;
    /**
     * A block model the item draws as instead, such as `loopback:block/lamp`, for a block's item
     * with no icon of its own. An icon wins over it.
     */
    readonly block?: string;
}

/** The six faces of a cube, as Bedrock's material instances and Java's cube model name them. */
export const CUBE_FACES = ['up', 'down', 'north', 'south', 'east', 'west'] as const;

/** One of {@link CUBE_FACES}. */
export type CubeFace = (typeof CUBE_FACES)[number];

/** A custom block state drawn on a borrowed vanilla state. */
export interface JavaCustomBlockState {
    /** The borrowed state, as a blockstates variant spells it: `instrument=bass,note=3,powered=true`. */
    readonly variant: string;
    /** The block model it draws, such as `loopback:block/lamp`. */
    readonly model: string;
    /**
     * The texture short name in `textures/terrain_texture.json` each material instance draws, by
     * its name, with `*` for every instance the state does not name. A cube's faces are the
     * instances named after them; a geometry's faces name their own.
     */
    readonly materials: Readonly<Record<string, string>>;
    /** The Bedrock geometry it draws, such as `geometry.lamp`; a full cube when absent. */
    readonly geometry?: string;
    /** The geometry's bones the state hides, as its `bone_visibility` says. */
    readonly hiddenBones?: readonly string[];
    /** The rotation its `minecraft:transformation` turns it by, in degrees about x, y and z. */
    readonly rotation?: readonly [number, number, number];
    /** Where that rotation turns about, from the block's center, in blocks. */
    readonly rotationPivot?: readonly [number, number, number];
}

/**
 * A vanilla block whose states custom blocks borrow, one of {@link BORROWED_BLOCKS}: the pack's
 * `blockstates/` file for it draws each borrowed state as its custom block, and the states real
 * blocks are sent as with vanilla's models.
 */
export interface JavaBorrowedBlock {
    /** The vanilla block, such as `minecraft:note_block`. */
    readonly block: string;
    readonly states: readonly JavaCustomBlockState[];
}

/** What a conversion draws besides the packs' own assets. */
export interface JavaPackContent {
    /** The custom items, each of which gets an item model drawn from its icon. */
    readonly items?: readonly JavaCustomItem[];
    /** The vanilla blocks custom blocks borrow states of, each drawn by a `blockstates/` override. */
    readonly blocks?: readonly JavaBorrowedBlock[];
}

/** How a converted pack names itself in the client's pack list. */
export interface JavaPackMetadata {
    /**
     * The description `pack.mcmeta` gives, which the pack list shows. By default the top pack's
     * manifest name, then its manifest description on a second line.
     */
    readonly description?: string;
    /** The PNG the pack list shows; by default the highest `pack_icon.png` in the stack. */
    readonly icon?: Uint8Array;
}

/** What happened to something a pack holds that did not convert as it is. */
export type ConversionOutcome =
    /** It converted, losing what the reason names. */
    | 'lossy'
    /** A later part of the conversion handles it; this one leaves it out. */
    | 'deferred'
    /** No vanilla Java client can show it. */
    | 'unsupported'
    /** It did not read. */
    | 'unreadable';

/** One note of the report. */
export interface ConversionNote {
    /** A path in the pack, or a sound event's name. */
    readonly path: string;
    readonly outcome: ConversionOutcome;
    readonly reason: string;
}

/** What one Bedrock pack gave the Java pack. */
export interface PackConversionReport {
    readonly pack: string;
    /** How many of each kind of asset converted. */
    readonly converted: {
        readonly textures: number;
        /** Java's own textures a vanilla Bedrock texture of the pack retextures. */
        readonly vanillaOverrides: number;
        readonly animations: number;
        readonly languages: number;
        readonly sounds: number;
        readonly glyphSheets: number;
        /** Custom items whose icon the pack holds, each drawn by a model. */
        readonly items: number;
        /** Custom block models drawn from textures the pack holds. */
        readonly blocks: number;
    };
    /** Everything else, in path order. */
    readonly notes: readonly ConversionNote[];
}

/** A converted pack. */
export interface ConvertedJavaPack {
    /** The Java pack's files by path, in path order, ready for `writeZip`. */
    readonly files: ReadonlyMap<string, Uint8Array>;
    /**
     * The Java texture each Bedrock texture became, by its Bedrock path without an extension:
     * `textures/blocks/stone` is `bedrock:blocks/stone`. A model a later step writes names these.
     */
    readonly textures: ReadonlyMap<string, string>;
    /** Per Bedrock pack, in stack order, top first. */
    readonly report: readonly PackConversionReport[];
}

/**
 * Top-level entries a later step of the conversion reads, and why this one leaves them out. Each
 * reason is the one the report gives.
 */
const DEFERRED: Readonly<Record<string, string>> = {
    'blocks.json': 'custom block appearance converts with custom blocks',
    models: 'geometry converts with custom blocks, items and entities',
    entity: 'client entities convert with custom entities',
    attachables: 'attachables convert with custom items',
    fogs: 'fog converts into biome registry data',
    'biomes_client.json': 'client biome data converts into biome registry data',
    biomes: 'client biome data converts into biome registry data'
};

/** Top-level entries no vanilla Java client can show. */
const UNSUPPORTED: Readonly<Record<string, string>> = {
    animations: 'Molang animations do not run on Java',
    animation_controllers: 'animation controllers do not run on Java',
    render_controllers: 'render controllers do not run on Java',
    particles: 'Java builds its particle types in',
    ui: 'Java has no JSON UI',
    materials: 'Java has no Bedrock materials',
    shaders: 'Bedrock shaders do not translate to Java',
    cameras: 'Java has no camera presets',
    atmospherics: 'Vibrant Visuals data has no Java form',
    color_grading: 'Vibrant Visuals data has no Java form',
    lighting: 'Vibrant Visuals data has no Java form',
    water: 'Vibrant Visuals data has no Java form',
    pbr: 'Vibrant Visuals data has no Java form',
    subpacks: 'Java has no subpacks; the default tier converts',
    'sounds.json': 'Java decides which sounds a block or mob plays; the server plays them'
};

/** Top-level entries this step converts, or that belong to every pack. */
const CONVERTED = new Set(['manifest.json', 'pack_icon.png', 'textures', 'texts', 'sounds', 'font']);

/** Files under `textures/` that are data for a later step rather than images. */
const TEXTURE_DATA: Readonly<Record<string, string>> = {
    'textures/terrain_texture.json': '',
    'textures/item_texture.json': '',
    'textures/flipbook_textures.json': ''
};

const TEXTURE = /^textures\/.+\.(png|tga)$/i;
const GLYPH_SHEET = /^font\/glyph_([0-9a-fA-F]{2})\.png$/;
const SOUND_DEFINITIONS = 'sounds/sound_definitions.json';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** JSON as the Java pack holds it: four-space indented and ending in a newline, so a pack diffs well. */
const json = (value: unknown): Uint8Array => encoder.encode(`${JSON.stringify(value, null, 4)}\n`);

/** A JSON file of a pack, read leniently, or undefined when it does not read. */
const readJson = (bytes: Uint8Array | undefined): unknown => {
    if (bytes === undefined) return undefined;
    try {
        return parseLenientJson(decoder.decode(bytes));
    } catch {
        return undefined;
    }
};

/** A report under construction. */
interface ReportBuilder {
    readonly pack: string;
    readonly converted: {
        textures: number;
        vanillaOverrides: number;
        animations: number;
        languages: number;
        sounds: number;
        glyphSheets: number;
        items: number;
        blocks: number;
    };
    readonly notes: ConversionNote[];
}

/** A report with nothing converted yet, for each pack of a stack. */
const emptyReports = (stack: readonly BedrockResourcePack[]): ReportBuilder[] =>
    stack.map(({ name }) => ({
        pack: name,
        converted: {
            textures: 0,
            vanillaOverrides: 0,
            animations: 0,
            languages: 0,
            sounds: 0,
            glyphSheets: 0,
            items: 0,
            blocks: 0
        },
        notes: []
    }));

const noteInto = (report: ReportBuilder, path: string, outcome: ConversionOutcome, reason: string) =>
    report.notes.push({ path, outcome, reason });

/** A converted pack's files in path order and its reports with their notes in path order. */
const finished = (
    files: ReadonlyMap<string, Uint8Array>,
    textures: ReadonlyMap<string, string>,
    reports: readonly ReportBuilder[]
): ConvertedJavaPack => ({
    files: new Map([...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    textures,
    report: reports.map(({ pack, converted, notes }) => ({
        pack,
        converted,
        notes: [...notes].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    }))
});

/** `pack.mcmeta` for a release, with a description. */
const packMeta = (target: JavaPackTarget, description: string): Uint8Array =>
    json({ pack: { description, min_format: [...target.format], max_format: [...target.format] } });

/** The description a stack's top pack gives itself: its manifest name, then its manifest description. */
const manifestDescription = (stack: readonly BedrockResourcePack[]): string => {
    const [top] = stack;
    if (top === undefined) return 'Converted from no Bedrock packs';
    const manifest = readJson(top.files.get('manifest.json'));
    const header = isRecord(manifest) && isRecord(manifest.header) ? manifest.header : undefined;
    const description = typeof header?.description === 'string' ? header.description.trim() : '';
    return description === '' ? top.name : `${top.name}\n${description}`;
};

/**
 * Converts a stack of Bedrock resource packs, top first, into one Java resource pack for a release.
 * A file the stack holds more than once comes from the highest pack that holds it, as Bedrock
 * resolves it, and so does a language key, a sound event and an item texture name.
 * @param stack - The packs, top first.
 * @param target - The Java release.
 * @param content - The custom items and blocks the pack draws, which a server that sends one pack
 *   per addon draws in {@link convertCustomContent}'s pack instead.
 * @param metadata - How the pack names itself in the pack list.
 */
export const convertResourcePacks = (
    stack: readonly BedrockResourcePack[],
    target: JavaPackTarget,
    content: JavaPackContent = {},
    metadata: JavaPackMetadata = {}
): ConvertedJavaPack => {
    const files = new Map<string, Uint8Array>();
    const textures = new Map<string, string>();
    const reports = emptyReports(stack);
    const note = noteInto;

    // Bottom first, so a higher pack's file replaces a lower one's.
    const bottomFirst = stack.map((pack, index) => ({ pack, report: reports[index]! })).reverse();

    for (const { pack, report } of bottomFirst) {
        noteTopLevel(pack, report, note);
        convertTextures(pack, report, files, textures, note);
    }
    // After every texture, so a flipbook in one pack animates a texture another pack supplies.
    for (const { pack, report } of bottomFirst) convertFlipbooks(pack, report, files, textures, note);
    convertLanguages(bottomFirst, files);
    convertSounds(stack, bottomFirst, files, note);
    convertGlyphSheets(bottomFirst, files);
    const itemTextures = convertCustomItems(stack, reports, content.items ?? [], files, textures, note);
    const blockTextures = convertCustomBlocks(stack, reports, content.blocks ?? [], files, textures, note);
    writeAtlases(textures, { blocks: blockTextures, items: itemTextures }, files);

    const icon =
        metadata.icon ??
        stack
            .map(({ files: packFiles }) => packFiles.get('pack_icon.png'))
            .find((png) => isPng(png ?? new Uint8Array()));
    if (icon !== undefined) files.set('pack.png', icon);
    files.set('pack.mcmeta', packMeta(target, metadata.description ?? manifestDescription(stack)));
    return finished(files, textures, reports);
};

/**
 * The Java texture each Bedrock texture of a stack becomes, as {@link convertResourcePacks} names
 * it, read from the packs' file names alone, so a pack converted on its own, or read back from a
 * cache, can be drawn from by another.
 * @param stack - The packs, top first.
 */
export const javaTexturesOf = (stack: readonly BedrockResourcePack[]): Map<string, string> => {
    const textures = new Map<string, string>();
    for (const { files } of stack)
        for (const path of files.keys()) {
            if (!TEXTURE.test(path)) continue;
            const texture = withoutExtension(path);
            if (!textures.has(texture))
                textures.set(texture, `${BEDROCK_NAMESPACE}:${javaPath(texture.slice('textures/'.length))}`);
        }
    return textures;
};

/**
 * Converts what custom content draws into one pack of its own, for a server that sends one Java
 * pack per addon: each custom item's definition and model, each borrowed block's `blockstates/`
 * file and model, the atlas entries for textures they draw from outside the folders the addons'
 * packs stitch, and every pack's translations, a higher pack's winning, so an addon's pack is
 * needed only for what it draws. The models name textures the addons' own packs hold, which Java
 * resolves across every loaded pack, and the stack resolves texture short names as Bedrock would.
 * @param stack - Every pack, top first.
 * @param target - The Java release.
 * @param content - The custom items and blocks.
 * @param description - What the pack list says the pack is.
 * @returns The pack, whose report holds a row for each pack of the stack.
 */
export const convertCustomContent = (
    stack: readonly BedrockResourcePack[],
    target: JavaPackTarget,
    content: JavaPackContent,
    description = "Custom items, blocks and translations from the server's addons"
): ConvertedJavaPack => {
    const files = new Map<string, Uint8Array>();
    const textures = javaTexturesOf(stack);
    const reports = emptyReports(stack);
    convertLanguages(stack.map((pack, index) => ({ pack, report: reports[index]! })).reverse(), files);
    const itemTextures = convertCustomItems(stack, reports, content.items ?? [], files, textures, noteInto);
    const blockTextures = convertCustomBlocks(stack, reports, content.blocks ?? [], files, textures, noteInto);
    // Only the textures outside the stitched folders: each addon's pack lists its own folders.
    writeAtlases(new Map(), { blocks: blockTextures, items: itemTextures }, files);
    files.set('pack.mcmeta', packMeta(target, description));
    return finished(files, textures, reports);
};

type Note = (report: ReportBuilder, path: string, outcome: ConversionOutcome, reason: string) => void;

/** Notes each top-level entry of a pack that this step does not convert. */
const noteTopLevel = (pack: BedrockResourcePack, report: ReportBuilder, note: Note): void => {
    const roots = new Set([...pack.files.keys()].map((path) => path.split('/')[0]!));
    for (const root of [...roots].sort()) {
        if (CONVERTED.has(root)) continue;
        const deferred = DEFERRED[root];
        const unsupported = UNSUPPORTED[root];
        if (deferred !== undefined) note(report, root, 'deferred', deferred);
        else if (unsupported !== undefined) note(report, root, 'unsupported', unsupported);
        else note(report, root, 'unsupported', 'it is not part of a resource pack Java reads');
    }
};

/**
 * Writes every PNG and TGA texture as a PNG under `assets/bedrock/textures/`, at its Bedrock path
 * inside `textures/`. A path that holds both a PNG and a TGA takes the PNG.
 */
const convertTextures = (
    pack: BedrockResourcePack,
    report: ReportBuilder,
    files: Map<string, Uint8Array>,
    textures: Map<string, string>,
    note: Note
): void => {
    const byTexture = new Map<string, string>();
    for (const path of [...pack.files.keys()].sort()) {
        if (path.startsWith('textures/') && path.endsWith('.texture_set.json')) {
            note(report, path, 'unsupported', 'Vibrant Visuals texture sets have no Java form');
            continue;
        }
        const data = TEXTURE_DATA[path];
        if (data !== undefined) {
            if (data !== '') note(report, path, 'deferred', data);
            continue;
        }
        if (!TEXTURE.test(path)) {
            if (path.startsWith('textures/')) note(report, path, 'unsupported', 'it is not a PNG or TGA texture');
            continue;
        }
        const texture = withoutExtension(path);
        const chosen = byTexture.get(texture);
        if (chosen === undefined || /\.tga$/i.test(chosen)) byTexture.set(texture, path);
    }
    for (const [texture, path] of byTexture) {
        const bytes = pack.files.get(path)!;
        let png: Uint8Array;
        if (/\.png$/i.test(path)) {
            if (!isPng(bytes)) {
                // Mojang's own pack names a JPEG `.png`, which Bedrock reads and Java does not.
                const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
                note(
                    report,
                    path,
                    'unreadable',
                    jpeg ? 'it is a JPEG file, which Java does not read' : 'it is not a PNG file'
                );
                continue;
            }
            png = bytes;
        } else {
            const image = decodeTga(bytes);
            if (!image.ok) {
                note(report, path, 'unreadable', `the TGA does not read: ${image.reason}`);
                continue;
            }
            png = encodePng(image);
        }
        const location = javaPath(texture.slice('textures/'.length));
        files.set(`assets/${BEDROCK_NAMESPACE}/textures/${location}.png`, png);
        textures.set(texture, `${BEDROCK_NAMESPACE}:${location}`);
        report.converted.textures++;
        // A vanilla texture retextures Java's own, which the client reads in place of its built-in
        // one with the pack's animation, or none: Java takes a texture's .mcmeta from the pack
        // its image comes from.
        for (const vanilla of VANILLA_TEXTURES.get(texture) ?? []) {
            files.set(`assets/minecraft/textures/${vanilla}.png`, png);
            report.converted.vanillaOverrides++;
        }
        if (UNMATCHED_VANILLA_TEXTURES.has(texture))
            note(
                report,
                path,
                'unsupported',
                'no Java texture is this vanilla Bedrock texture: the block or item is Bedrock-only, or its layout differs'
            );
    }
};

/**
 * Writes each flipbook as the `.png.mcmeta` animation of its texture: `ticks_per_frame` is the
 * frame time, `frames` the frame order, and `blend_frames`, which Bedrock turns on unless a
 * flipbook turns it off, Java's `interpolate`.
 */
const convertFlipbooks = (
    pack: BedrockResourcePack,
    report: ReportBuilder,
    files: Map<string, Uint8Array>,
    textures: ReadonlyMap<string, string>,
    note: Note
): void => {
    const path = 'textures/flipbook_textures.json';
    if (!pack.files.has(path)) return;
    const value = readJson(pack.files.get(path));
    if (!Array.isArray(value)) {
        note(report, path, 'unreadable', 'it is not a JSON list of flipbooks');
        return;
    }
    for (const entry of value) {
        if (!isRecord(entry) || typeof entry.flipbook_texture !== 'string') continue;
        const texture = textures.get(entry.flipbook_texture);
        if (texture === undefined) {
            note(report, entry.flipbook_texture, 'unreadable', 'its flipbook names a texture no pack holds');
            continue;
        }
        const frames = Array.isArray(entry.frames)
            ? entry.frames.filter(
                  (frame: unknown) => typeof frame === 'number' && Number.isInteger(frame) && frame >= 0
              )
            : undefined;
        if (entry.replicate !== undefined && entry.replicate !== 1)
            note(report, entry.flipbook_texture, 'lossy', 'Java does not replicate an animated texture across tiles');
        const location = texture.slice(`${BEDROCK_NAMESPACE}:`.length);
        const animation = json({
            animation: {
                frametime:
                    typeof entry.ticks_per_frame === 'number' ? Math.max(1, Math.round(entry.ticks_per_frame)) : 1,
                ...(frames === undefined || frames.length === 0 ? {} : { frames }),
                interpolate: entry.blend_frames !== false
            }
        });
        files.set(`assets/${BEDROCK_NAMESPACE}/textures/${location}.png.mcmeta`, animation);
        for (const vanilla of VANILLA_TEXTURES.get(entry.flipbook_texture) ?? [])
            files.set(`assets/minecraft/textures/${vanilla}.png.mcmeta`, animation);
        report.converted.animations++;
    }
};

/** Writes each locale's keys, a higher pack's value winning, as `assets/bedrock/lang/<locale>.json`. */
const convertLanguages = (
    bottomFirst: readonly { readonly pack: BedrockResourcePack; readonly report: ReportBuilder }[],
    files: Map<string, Uint8Array>
): void => {
    const locales = new Map<string, Map<string, string>>();
    for (const { pack, report } of bottomFirst) {
        for (const [path, bytes] of [...pack.files].sort(([a], [b]) => (a < b ? -1 : 1))) {
            const locale = javaLocaleOf(path);
            if (locale === undefined) continue;
            const keys = locales.get(locale) ?? new Map<string, string>();
            for (const [key, text] of parseLang(decoder.decode(bytes))) keys.set(key, text);
            locales.set(locale, keys);
            report.converted.languages++;
        }
    }
    for (const [locale, keys] of locales) {
        files.set(
            `assets/${BEDROCK_NAMESPACE}/lang/${locale}.json`,
            json(Object.fromEntries([...keys].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))
        );
    }
};

/**
 * Writes `assets/bedrock/sounds.json` from every pack's sound definitions, a higher pack's event
 * winning, with each Ogg Vorbis file the events play. A file the stack holds only as WAV or FSB,
 * which Java cannot play, is left out with its sound, and an event left with no sound is dropped.
 */
const convertSounds = (
    stack: readonly BedrockResourcePack[],
    bottomFirst: readonly { readonly pack: BedrockResourcePack; readonly report: ReportBuilder }[],
    files: Map<string, Uint8Array>,
    note: Note
): void => {
    const events = new Map<string, { readonly event: JavaSoundEvent; readonly report: ReportBuilder }>();
    // The Bedrock path each Java sound file came from, whose case the Java path no longer keeps.
    const bedrockOf = new Map<string, string>();
    for (const { pack, report } of bottomFirst) {
        if (!pack.files.has(SOUND_DEFINITIONS)) continue;
        const value = readJson(pack.files.get(SOUND_DEFINITIONS));
        if (value === undefined) {
            note(report, SOUND_DEFINITIONS, 'unreadable', 'it is not JSON');
            continue;
        }
        const converted = convertSoundDefinitions(value);
        for (const name of converted.lossy)
            note(report, name, 'lossy', 'Java keeps one distance for a sound and no category');
        for (const [name, event] of converted.events) events.set(name, { event, report });
        for (const { bedrock, java } of converted.files) bedrockOf.set(java, bedrock);
    }

    /** The highest pack's file at a Bedrock path with an extension. */
    const find = (path: string, extension: string): Uint8Array | undefined => {
        for (const pack of stack) {
            const bytes = pack.files.get(`${path}.${extension}`);
            if (bytes !== undefined) return bytes;
        }
        return undefined;
    };

    const written = new Map<string, Uint8Array>();
    const sounds: Record<string, JavaSoundEvent> = {};
    for (const [name, { event, report }] of [...events].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        const kept = event.sounds.filter((sound) => {
            const java = sound.name.slice(`${BEDROCK_NAMESPACE}:`.length);
            const bedrock = bedrockOf.get(java) ?? `sounds/${java}`;
            if (written.has(java)) return true;
            const ogg = find(bedrock, 'ogg');
            if (ogg !== undefined) {
                written.set(java, ogg);
                return true;
            }
            const other =
                find(bedrock, 'wav') !== undefined ? 'WAV' : find(bedrock, 'fsb') !== undefined ? 'FSB' : undefined;
            note(
                report,
                `${name}: ${bedrock}`,
                other === undefined ? 'unreadable' : 'unsupported',
                other === undefined
                    ? 'no pack holds the sound file'
                    : `Java plays Ogg Vorbis only, and the file is ${other}`
            );
            return false;
        });
        if (kept.length === 0) continue;
        sounds[name] = { sounds: kept };
        report.converted.sounds++;
    }
    for (const [java, bytes] of written) files.set(`assets/${BEDROCK_NAMESPACE}/sounds/${java}.ogg`, bytes);
    if (Object.keys(sounds).length > 0) files.set(`assets/${BEDROCK_NAMESPACE}/sounds.json`, json(sounds));
};

/**
 * Writes each glyph sheet, `font/glyph_XX.png`, as a bitmap font provider for the default font:
 * sheet `XX` draws code points `0xXX00` to `0xXXFF`, sixteen to a row. Sheets in the surrogate
 * range name no characters and are left out.
 */
const convertGlyphSheets = (
    bottomFirst: readonly { readonly pack: BedrockResourcePack; readonly report: ReportBuilder }[],
    files: Map<string, Uint8Array>
): void => {
    const sheets = new Map<number, Uint8Array>();
    const owners = new Map<number, ReportBuilder>();
    for (const { pack, report } of bottomFirst) {
        for (const [path, bytes] of pack.files) {
            const match = GLYPH_SHEET.exec(path);
            if (match === null || !isPng(bytes)) continue;
            const page = Number.parseInt(match[1]!, 16);
            if (page >= 0xd8 && page <= 0xdf) continue;
            sheets.set(page, bytes);
            owners.set(page, report);
        }
    }
    if (sheets.size === 0) return;
    const providers = [...sheets.keys()]
        .sort((a, b) => a - b)
        .map((page) => {
            const name = `glyph_${page.toString(16).padStart(2, '0')}`;
            files.set(`assets/${BEDROCK_NAMESPACE}/textures/font/${name}.png`, sheets.get(page)!);
            owners.get(page)!.converted.glyphSheets++;
            return {
                type: 'bitmap',
                file: `${BEDROCK_NAMESPACE}:font/${name}.png`,
                ascent: 7,
                height: 8,
                chars: Array.from({ length: 16 }, (_, row) =>
                    String.fromCharCode(...Array.from({ length: 16 }, (_, column) => (page << 8) | (row * 16 + column)))
                )
            };
        });
    files.set('assets/minecraft/font/default.json', json({ providers }));
};

/**
 * Adds the converted block and item textures to the block and item atlases. Java stitches only the
 * folders an atlas lists, and the converted textures keep Bedrock's folder names, so each folder
 * the conversion wrote joins its atlas, and a texture a custom block or item model draws from
 * another folder joins its atlas by name.
 */
const writeAtlases = (
    textures: ReadonlyMap<string, string>,
    drawn: { readonly blocks: readonly string[]; readonly items: readonly string[] },
    files: Map<string, Uint8Array>
): void => {
    const folders = new Set(
        [...textures.values()].map((texture) => texture.slice(`${BEDROCK_NAMESPACE}:`.length).split('/')[0]!)
    );
    for (const [atlas, folder] of [
        ['blocks', 'blocks'],
        ['items', 'items']
    ] as const) {
        const singles = [...new Set(drawn[atlas])]
            .filter((texture) => !texture.startsWith(`${BEDROCK_NAMESPACE}:${folder}/`))
            .sort()
            .map((resource) => ({ type: 'single', resource }));
        if (!folders.has(folder) && singles.length === 0) continue;
        files.set(
            `assets/minecraft/atlases/${atlas}.json`,
            json({
                sources: [
                    ...(folders.has(folder) ? [{ type: 'directory', source: folder, prefix: `${folder}/` }] : []),
                    ...singles
                ]
            })
        );
    }
};

/**
 * A lookup of the texture path a short name in a texture names file gives,
 * `textures/item_texture.json` or `textures/terrain_texture.json`, from the highest pack that
 * names it: a string, the first of a list, or an object's `path`. Each pack's file is read once,
 * on the first lookup that reaches it, however many names are looked up.
 */
const textureNames = (
    stack: readonly BedrockResourcePack[],
    file: string
): ((name: string) => { readonly pack: number; readonly texture: string } | undefined) => {
    const read = new Map<number, Record<string, unknown> | undefined>();
    const namesOf = (pack: number): Record<string, unknown> | undefined => {
        if (read.has(pack)) return read.get(pack);
        const data = readJson(stack[pack]!.files.get(file));
        const names = isRecord(data) && isRecord(data.texture_data) ? data.texture_data : undefined;
        read.set(pack, names);
        return names;
    };
    return (name) => {
        for (const pack of stack.keys()) {
            const names = namesOf(pack);
            const entry = names !== undefined && Object.hasOwn(names, name) ? names[name] : undefined;
            const textures = isRecord(entry) ? entry.textures : undefined;
            const first = Array.isArray(textures) ? textures[0] : textures;
            const texture = isRecord(first) ? first.path : first;
            if (typeof texture === 'string') return { pack, texture: withoutExtension(texture) };
        }
        return undefined;
    };
};

const ITEM_TEXTURES = 'textures/item_texture.json';
const TERRAIN_TEXTURES = 'textures/terrain_texture.json';

/** A model key as the namespace and path of its files. */
const modelLocation = (model: string): { readonly namespace: string; readonly path: string } => {
    const colon = model.indexOf(':');
    return colon === -1
        ? { namespace: 'minecraft', path: javaPath(model) }
        : { namespace: javaPath(model.slice(0, colon)), path: javaPath(model.slice(colon + 1)) };
};

/**
 * Writes each custom item's `items/` definition and its model: a flat item model over its icon's
 * texture, as vanilla draws an item from one sprite, or the block model of a block's item. An item
 * whose icon the stack does not hold is noted against the top pack, and the client draws its stack
 * as a missing model.
 * @returns The textures the models draw.
 */
const convertCustomItems = (
    stack: readonly BedrockResourcePack[],
    reports: readonly ReportBuilder[],
    items: readonly JavaCustomItem[],
    files: Map<string, Uint8Array>,
    textures: ReadonlyMap<string, string>,
    note: Note
): string[] => {
    const used: string[] = [];
    const textureNamed = textureNames(stack, ITEM_TEXTURES);
    for (const { model, icon, block } of [...items].sort((a, b) =>
        a.model < b.model ? -1 : a.model > b.model ? 1 : 0
    )) {
        const { namespace, path } = modelLocation(model);
        const definition = (drawn: string) =>
            files.set(
                `assets/${namespace}/items/${path}.json`,
                json({ model: { type: 'minecraft:model', model: drawn } })
            );
        if (icon === undefined) {
            if (block !== undefined) definition(block);
            continue;
        }
        const found = textureNamed(icon);
        const texture = found === undefined ? undefined : textures.get(found.texture);
        if (found === undefined || texture === undefined) {
            const top = reports[found?.pack ?? 0];
            if (top !== undefined)
                note(
                    top,
                    found?.texture ?? ITEM_TEXTURES,
                    'unreadable',
                    found === undefined
                        ? `no item texture is named ${icon}, the icon of ${model}`
                        : `${found.texture}, the icon of ${model}, is not a texture the stack holds`
                );
            if (block !== undefined) definition(block);
            continue;
        }
        definition(`${namespace}:item/${path}`);
        files.set(
            `assets/${namespace}/models/item/${path}.json`,
            json({ parent: 'minecraft:item/generated', textures: { layer0: texture } })
        );
        used.push(texture);
        reports[found.pack]!.converted.items++;
    }
    return used;
};

/**
 * The variants a borrowed block's real blocks draw with: vanilla's own, each spelled out with the
 * values {@link BorrowedBlockPool.real} fixes, so no lent state matches one.
 * @param pool - The borrowed block.
 * @returns Each variant's vanilla model entry, by its full spelling.
 */
export const realVariantsOf = (pool: BorrowedBlockPool): Record<string, unknown> => {
    const blockstates = VANILLA_BLOCKSTATES[pool.block];
    const variants = isRecord(blockstates) && isRecord(blockstates.variants) ? blockstates.variants : {};
    const real: Record<string, unknown> = {};
    for (const [variant, model] of Object.entries(variants))
        real[variantSpelling({ ...propertiesOf(variant), ...pool.real })] = model;
    return real;
};

/** Every block geometry the stack defines under `models/`, the highest pack's for an identifier. */
const blockGeometriesOf = (
    stack: readonly BedrockResourcePack[]
): Map<string, { geometry: BlockGeometry; pack: number }> => {
    const geometries = new Map<string, { geometry: BlockGeometry; pack: number }>();
    for (const [pack, { files }] of [...stack.entries()].reverse()) {
        for (const [path, bytes] of files) {
            if (!path.startsWith('models/') || !path.endsWith('.json')) continue;
            for (const [identifier, geometry] of blockGeometriesIn(readJson(bytes)))
                geometries.set(identifier, { geometry, pack });
        }
    }
    return geometries;
};

/** A turn of a whole number of quarter turns about y alone, which a variant's `y` draws, in Java's degrees. */
const quarterTurnOf = (rotation: readonly [number, number, number] | undefined): number | undefined => {
    if (rotation === undefined) return 0;
    const [x, y, z] = rotation;
    if (x !== 0 || z !== 0 || y % 90 !== 0) return undefined;
    // Bedrock turns counterclockwise seen from above, as a right-handed turn about y does, and a
    // variant's `y` clockwise.
    return ((-y % 360) + 360) % 360;
};

/**
 * Writes each borrowed block's `blockstates/` file and the model of each custom block state on
 * it: a cube over its faces' textures, or its geometry's cubes as elements. The file lists the
 * states real blocks are sent as with vanilla's models, and each borrowed state with its custom
 * model; the server sends no other state of the block. A texture or a geometry the stack does not
 * name or hold is noted against the top pack, and draws as a missing texture or a plain cube.
 * @returns The textures the models draw.
 */
const convertCustomBlocks = (
    stack: readonly BedrockResourcePack[],
    reports: readonly ReportBuilder[],
    blocks: readonly JavaBorrowedBlock[],
    files: Map<string, Uint8Array>,
    textures: ReadonlyMap<string, string>,
    note: Note
): string[] => {
    const used: string[] = [];
    const written = new Set<string>();
    // Indexed on the first state that names a geometry, so a conversion that draws none reads no model.
    let geometries: ReturnType<typeof blockGeometriesOf> | undefined;
    const geometryNamed = (identifier: string) => (geometries ??= blockGeometriesOf(stack)).get(identifier);
    const top = reports[0];
    const textureNamed = textureNames(stack, TERRAIN_TEXTURES);
    /** The texture short name a state gives a material instance: its own, or the state's `*`. */
    const materialOf = (state: JavaCustomBlockState, material: string): string | undefined =>
        Object.hasOwn(state.materials, material)
            ? state.materials[material]
            : Object.hasOwn(state.materials, '*')
              ? state.materials['*']
              : undefined;
    /** The Java texture a material instance draws, noted against the pack that lacks it. */
    const textureOf = (state: JavaCustomBlockState, material: string): string | undefined => {
        const name = materialOf(state, material) ?? '';
        const found = textureNamed(name);
        const texture = found === undefined ? undefined : textures.get(found.texture);
        if (found === undefined || texture === undefined) {
            const report = reports[found?.pack ?? 0];
            if (report !== undefined)
                note(
                    report,
                    found?.texture ?? TERRAIN_TEXTURES,
                    'unreadable',
                    found === undefined
                        ? `no block texture is named ${name}, the ${material} material of ${state.model}`
                        : `${found.texture}, the ${material} material of ${state.model}, is not a texture the stack holds`
                );
            return undefined;
        }
        used.push(texture);
        return texture;
    };
    for (const { block, states } of [...blocks].sort((a, b) => (a.block < b.block ? -1 : a.block > b.block ? 1 : 0))) {
        const pool = BORROWED_BLOCKS.find((borrowed) => borrowed.block === block);
        const variants: Record<string, unknown> = pool === undefined ? {} : realVariantsOf(pool);
        for (const state of [...states].sort((a, b) => (a.variant < b.variant ? -1 : a.variant > b.variant ? 1 : 0))) {
            // Bedrock's built-in cross, two crossed planes like a flower, is Java's own.
            if (state.geometry === CROSS_GEOMETRY) {
                variants[state.variant] = { model: state.model };
                if (written.has(state.model)) continue;
                written.add(state.model);
                const { namespace, path } = modelLocation(state.model);
                const cross = textureOf(state, 'cross');
                files.set(
                    `assets/${namespace}/models/${path}.json`,
                    json({
                        parent: 'minecraft:block/cross',
                        textures: cross === undefined ? {} : { particle: cross, cross }
                    })
                );
                if (cross !== undefined) reports[0]!.converted.blocks++;
                continue;
            }
            const geometry = state.geometry === undefined ? undefined : geometryNamed(state.geometry);
            if (state.geometry !== undefined && geometry === undefined && top !== undefined)
                note(top, 'models', 'unreadable', `no geometry is named ${state.geometry}, which ${state.model} draws`);
            // A cube turned a quarter at a time about its center turns in its variant; anything else,
            // a turn about another pivot included, turns in its model.
            const quarter =
                geometry === undefined && state.rotationPivot === undefined ? quarterTurnOf(state.rotation) : undefined;
            variants[state.variant] = {
                model: state.model,
                ...(quarter === undefined || quarter === 0 ? {} : { y: quarter })
            };
            if (written.has(state.model)) continue;
            written.add(state.model);
            const { namespace, path } = modelLocation(state.model);
            const modelFile = `assets/${namespace}/models/${path}.json`;
            if (geometry === undefined && quarter !== undefined) {
                const faces: Partial<Record<CubeFace, string>> = {};
                for (const face of CUBE_FACES) {
                    const texture = textureOf(state, face);
                    if (texture !== undefined) faces[face] = texture;
                }
                files.set(
                    modelFile,
                    json({
                        parent: 'minecraft:block/cube',
                        textures: { ...(faces.north === undefined ? {} : { particle: faces.north }), ...faces }
                    })
                );
                if (Object.keys(faces).length > 0) reports[0]!.converted.blocks++;
                continue;
            }
            const converted = javaElementsOf(geometry?.geometry ?? FULL_CUBE, {
                hiddenBones: new Set(state.hiddenBones ?? []),
                ...(state.rotation === undefined ? {} : { rotation: state.rotation }),
                ...(state.rotationPivot === undefined ? {} : { rotationPivot: state.rotationPivot })
            });
            const report = reports[geometry?.pack ?? 0];
            if (report !== undefined && converted.outside > 0)
                note(
                    report,
                    'models',
                    'lossy',
                    `${converted.outside} cubes of ${state.geometry} reach past what a Java model holds`
                );
            if (report !== undefined && converted.unmapped > 0)
                note(report, 'models', 'lossy', `${converted.unmapped} faces of ${state.geometry} give no UV corner`);
            const modelTextures: Record<string, string> = {};
            for (const material of [...converted.materials].sort()) {
                const texture = textureOf(state, material);
                if (texture !== undefined) modelTextures[textureVariableOf(material)] = texture;
            }
            // The state's `*` texture, when it names one, else the first its faces draw.
            const particle =
                (Object.hasOwn(state.materials, '*') ? textureOf(state, '*') : undefined) ??
                Object.values(modelTextures)[0];
            files.set(
                modelFile,
                json({
                    textures: { ...(particle === undefined ? {} : { particle }), ...modelTextures },
                    elements: converted.elements
                })
            );
            if (report !== undefined) report.converted.blocks++;
        }
        const { namespace, path } = modelLocation(block);
        files.set(`assets/${namespace}/blockstates/${path}.json`, json({ variants }));
    }
    return used;
};

/** Bedrock's built-in cross geometry, which Java's `block/cross` draws. */
const CROSS_GEOMETRY = 'minecraft:geometry.cross';

/** A full cube as a geometry, whose faces are the instances named after them. */
const FULL_CUBE: BlockGeometry = {
    textureWidth: 16,
    textureHeight: 16,
    bones: [
        {
            name: 'block',
            parent: undefined,
            pivot: [0, 0, 0],
            rotation: [0, 0, 0],
            mirror: false,
            inflate: undefined,
            cubes: [
                {
                    origin: [-8, 0, -8],
                    size: [16, 16, 16],
                    uv: Object.fromEntries(
                        CUBE_FACES.map((face) => [
                            face,
                            {
                                uv: face === 'up' || face === 'down' ? [16, 16] : [0, 0],
                                uv_size: face === 'up' || face === 'down' ? [-16, -16] : [16, 16]
                            }
                        ])
                    )
                }
            ]
        }
    ]
};
