/**
 * Whether a converted pack changes anything a Java client shows. A pack converted from an addon
 * holds every texture of the addon, but a Java client draws one of them only when a vanilla
 * texture is replaced, a font draws it, or a model of the custom content names it. A pack that
 * does none of that would only take a place in the client's pack list and a download.
 */
import { isRecord } from './isRecord';
import { BEDROCK_NAMESPACE } from './resourceLocation';

const decoder = new TextDecoder();

/** The prefix of a texture the conversion writes from a Bedrock pack. */
const BEDROCK_TEXTURES = `assets/${BEDROCK_NAMESPACE}/textures/`;

/** Every string a JSON value holds, at any depth. */
const stringsIn = function* (value: unknown): Generator<string> {
    if (typeof value === 'string') yield value;
    else if (Array.isArray(value)) for (const entry of value) yield* stringsIn(entry);
    else if (isRecord(value)) for (const entry of Object.values(value)) yield* stringsIn(entry);
};

/**
 * The Bedrock textures a pack's models and item definitions draw, such as `bedrock:blocks/lamp`,
 * which the packs they came from have to be loaded for.
 * @param files - The pack's files, by path.
 */
export const texturesDrawnBy = (files: ReadonlyMap<string, Uint8Array>): Set<string> => {
    const drawn = new Set<string>();
    for (const [path, bytes] of files) {
        if (!/^assets\/[^/]+\/(?:models|items)\/.+\.json$/.test(path)) continue;
        let parsed: unknown;
        try {
            parsed = JSON.parse(decoder.decode(bytes));
        } catch {
            continue;
        }
        for (const text of stringsIn(parsed)) if (text.startsWith(`${BEDROCK_NAMESPACE}:`)) drawn.add(text);
    }
    return drawn;
};

/**
 * Whether a custom content pack draws anything: a model, an item definition or a block's states.
 * Its translations alone do not count; they ride along when the pack is offered for its models.
 * @param files - The pack's files, by path.
 */
export const drawsCustomContent = (files: ReadonlyMap<string, Uint8Array>): boolean => {
    for (const path of files.keys()) if (/^assets\/[^/]+\/(?:models|items|blockstates)\//.test(path)) return true;
    return false;
};

/**
 * Whether a converted pack changes what a Java client shows: it replaces a vanilla texture or
 * font, or holds a texture another pack's model draws. Its own textures, animations, translations
 * and sounds, and the atlases that stitch them, change nothing by themselves: a translation the
 * server sends is in the custom content pack, and the server plays no pack sound to a Java client.
 * @param files - The pack's files, by path.
 * @param drawn - The textures the loaded packs' models draw, from {@link texturesDrawnBy}.
 */
export const changesJavaClients = (files: ReadonlyMap<string, Uint8Array>, drawn: ReadonlySet<string>): boolean => {
    for (const path of files.keys()) {
        if (path.startsWith('assets/minecraft/textures/') || path.startsWith('assets/minecraft/font/')) return true;
        if (!path.startsWith(BEDROCK_TEXTURES) || !path.endsWith('.png')) continue;
        if (drawn.has(`${BEDROCK_NAMESPACE}:${path.slice(BEDROCK_TEXTURES.length, -'.png'.length)}`)) return true;
    }
    return false;
};
