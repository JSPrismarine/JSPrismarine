/**
 * Bedrock's `rawtext` objects as the Java text they read, for the commands that send one and for
 * the text of a script's form.
 */
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';

import { fromRawMessage } from '@jsprismarine/text/bedrock';

import { isRecord } from '../../utils/isRecord';

/**
 * A `rawtext` object, as `/tellraw` and `/titleraw` send it, as the Java text it reads: its parts'
 * text joined. Text that is not such an object is shown as written.
 * @param raw - The object as JSON, a command's argument, which is parsed for its text and never run.
 * @returns The text.
 */
export const javaRawTextOf = (raw: string): JavaText => {
    try {
        // A command's argument, parsed for its text and never run.
        const parsed: unknown = JSON.parse(raw);
        const text = javaRawTextValueOf(parsed);
        if (text !== undefined) return text;
    } catch {
        // Not JSON after all; it is shown as written.
    }
    return raw;
};

/**
 * A `rawtext` object as a line of chat, with the colors and formats its `§` codes have on Bedrock.
 * Text that is not such an object is shown as written.
 * @param raw - The object as JSON, a command's argument, which is parsed for its text and never run.
 * @returns The text.
 */
export const javaRawMessageOf = (raw: string): JavaText => {
    try {
        // A command's argument, parsed for its text and never run.
        const parsed: unknown = JSON.parse(raw);
        if (isRecord(parsed) && Array.isArray(parsed.rawtext)) return fromRawMessage(parsed);
    } catch {
        // Not JSON after all; it is shown as written.
    }
    return raw;
};

/**
 * A `rawtext` object already parsed, such as the text of a script's form, as the Java text it
 * reads: its parts' text joined.
 * @param value - The parsed value.
 * @returns The text, or undefined when the value is no `rawtext` object.
 */
export const javaRawTextValueOf = (value: unknown): JavaText | undefined => {
    const parts = rawtextPartsOf(value);
    return parts === undefined ? undefined : joinedTextOf(parts);
};

/** The parts of a `rawtext` object as Java text, or undefined when the value is no such object. */
const rawtextPartsOf = (value: unknown): JavaText[] | undefined => {
    const rawtext = isRecord(value) ? value.rawtext : undefined;
    return Array.isArray(rawtext) ? rawtext.map(rawtextPartOf) : undefined;
};

/**
 * One `rawtext` part as Java text: its text, or its translation with the arguments `with` gives,
 * as a list of strings or as a `rawtext` object of its own. A part this server cannot fill, such
 * as a selector or a score, shows nothing.
 */
const rawtextPartOf = (part: unknown): JavaText => {
    if (!isRecord(part)) return '';
    if (typeof part.text === 'string') return part.text;
    if (typeof part.translate !== 'string') return '';
    const args = Array.isArray(part.with)
        ? part.with.map((argument: unknown) => (typeof argument === 'string' ? argument : ''))
        : rawtextPartsOf(part.with);
    return args === undefined || args.length === 0
        ? { translate: part.translate }
        : { translate: part.translate, with: args };
};

/**
 * Parts shown one after another. Plain text joins into one string; a translation among them goes
 * as a translation of `%s` repeated, whose key a client does not know and so formats as written.
 */
const joinedTextOf = (parts: readonly JavaText[]): JavaText => {
    if (parts.every((part) => typeof part === 'string')) return parts.join('');
    const [only] = parts;
    if (parts.length === 1 && only !== undefined) return only;
    return { translate: '%s'.repeat(parts.length), with: [...parts] };
};
