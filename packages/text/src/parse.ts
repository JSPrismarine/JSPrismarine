/**
 * Checks a value from outside the server, such as an addon's component or one a client sent, before
 * a client is asked to read it.
 */
import { TextErrors } from '@jsprismarine/errors/text';

import { modifiedUtf8ByteLength } from '@jsprismarine/nbt/mutf8';

import { isAllowedChatCharacter } from './chatCharacters';
import type {
    ClickEvent,
    HoverEvent,
    LiteralText,
    TextColor,
    TextComponent,
    TextStyle,
    TranslatedText
} from './component';
import { TEXT_COLORS } from './component';

/** How deep components may nest, below the 512 levels a client's NBT reader takes. */
const MAX_DEPTH = 100;

/** The longest string that fits NBT's unsigned short byte length. */
const MAX_STRING_BYTES = 0xff_ff;

const HEX_COLOR = /^#[\da-f]{6}$/i;

/**
 * The characters `java.net.URI` reads without an escape, which is stricter than a browser's URL: a
 * client that cannot parse the link disconnects.
 */
const JAVA_URL =
    /^https?:\/\/(?:\[[\da-f:.]+\])?(?:[\w.~:/?@!$&'()*+,;=-]|%[\da-f]{2})+(?:#(?:[\w.~:/?@!$&'()*+,;=-]|%[\da-f]{2})*)?$/i;

type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const invalid = (path: string, expected: string): Error => new TextErrors.InvalidComponent({ path, expected });

const fieldsOf = (value: unknown, path: string, expected: string): Fields => {
    if (!isFields(value)) throw invalid(path, expected);
    return value;
};

/** Refuses a field the server would otherwise drop without a word. */
const onlyKnown = (value: Fields, known: readonly string[], path: string): void => {
    const unknown = Object.keys(value).find((key) => value[key] !== undefined && !known.includes(key));
    if (unknown !== undefined) throw invalid(`${path}.${unknown}`, `left out, since only ${known.join(', ')} are read`);
};

const stringOf = (value: unknown, path: string): string => {
    if (typeof value !== 'string' || modifiedUtf8ByteLength(value) > MAX_STRING_BYTES)
        throw invalid(path, `a string of at most ${MAX_STRING_BYTES} modified UTF-8 bytes`);
    return value;
};

/** @javaSee ExtraCodecs.CHAT_STRING */
const commandOf = (value: unknown, path: string): string => {
    const command = stringOf(value, path);
    if (![...command].every(isAllowedChatCharacter))
        throw invalid(path, 'text a player could type, without § or control characters');
    return command;
};

const urlOf = (value: unknown, path: string): string => {
    const url = stringOf(value, path);
    if (!JAVA_URL.test(url) || !URL.canParse(url))
        throw invalid(path, 'an http or https URL, with special characters percent-encoded');
    return url;
};

const isNamedColor = (value: string): value is keyof typeof TEXT_COLORS => Object.hasOwn(TEXT_COLORS, value);
const isHexColor = (value: string): value is `#${string}` => HEX_COLOR.test(value);

const colorOf = (value: unknown, path: string): TextColor => {
    if (typeof value === 'string' && (isNamedColor(value) || isHexColor(value))) return value;
    throw invalid(path, `#rrggbb or one of ${Object.keys(TEXT_COLORS).join(', ')}`);
};

const clickEventOf = (value: unknown, path: string): ClickEvent => {
    const event = fieldsOf(value, path, 'an object with an action');
    switch (event.action) {
        case 'open_url':
            onlyKnown(event, ['action', 'url'], path);
            return { action: event.action, url: urlOf(event.url, `${path}.url`) };
        case 'run_command':
        case 'suggest_command':
            onlyKnown(event, ['action', 'command'], path);
            return { action: event.action, command: commandOf(event.command, `${path}.command`) };
        case 'copy_to_clipboard':
            onlyKnown(event, ['action', 'value'], path);
            return { action: event.action, value: stringOf(event.value, `${path}.value`) };
        default:
            throw invalid(`${path}.action`, 'one of open_url, run_command, suggest_command, copy_to_clipboard');
    }
};

const hoverEventOf = (value: unknown, path: string, depth: number): HoverEvent => {
    const event = fieldsOf(value, path, 'an object with an action');
    if (event.action !== 'show_text') throw invalid(`${path}.action`, 'show_text');
    onlyKnown(event, ['action', 'value'], path);
    return { action: event.action, value: componentOf(event.value, `${path}.value`, depth + 1) };
};

const FLAGS = ['bold', 'italic', 'underlined', 'strikethrough', 'obfuscated'] as const;

const STYLE_FIELDS = ['color', ...FLAGS, 'insertion', 'click_event', 'hover_event'] as const;

const flagsOf = (value: Fields, path: string): Partial<Record<(typeof FLAGS)[number], boolean>> => {
    const flags: Partial<Record<(typeof FLAGS)[number], boolean>> = {};
    for (const flag of FLAGS) {
        const set = value[flag];
        if (set === undefined) continue;
        if (typeof set !== 'boolean') throw invalid(`${path}.${flag}`, 'true or false');
        flags[flag] = set;
    }
    return flags;
};

const styleOf = (value: Fields, path: string, depth: number): TextStyle => ({
    ...(value.color === undefined ? {} : { color: colorOf(value.color, `${path}.color`) }),
    ...flagsOf(value, path),
    ...(value.insertion === undefined ? {} : { insertion: stringOf(value.insertion, `${path}.insertion`) }),
    ...(value.click_event === undefined ? {} : { click_event: clickEventOf(value.click_event, `${path}.click_event`) }),
    ...(value.hover_event === undefined
        ? {}
        : { hover_event: hoverEventOf(value.hover_event, `${path}.hover_event`, depth) })
});

const listOf = (value: unknown, path: string, depth: number): readonly TextComponent[] => {
    if (!Array.isArray(value)) throw invalid(path, 'a list of text components');
    return value.map((part: unknown, index) => componentOf(part, `${path}[${index}]`, depth + 1));
};

const componentOf = (value: unknown, path: string, depth: number): TextComponent => {
    if (depth > MAX_DEPTH) throw invalid(path, `nested at most ${MAX_DEPTH} levels deep`);
    if (typeof value === 'string') return stringOf(value, path);
    const fields = fieldsOf(value, path, 'a string or an object with text or translate');
    const extra = fields.extra === undefined ? {} : { extra: listOf(fields.extra, `${path}.extra`, depth) };
    if (fields.translate !== undefined) {
        onlyKnown(fields, ['translate', 'with', 'fallback', 'extra', ...STYLE_FIELDS], path);
        return {
            translate: stringOf(fields.translate, `${path}.translate`),
            ...(fields.with === undefined ? {} : { with: listOf(fields.with, `${path}.with`, depth) }),
            ...(fields.fallback === undefined ? {} : { fallback: stringOf(fields.fallback, `${path}.fallback`) }),
            ...styleOf(fields, path, depth),
            ...extra
        } satisfies TranslatedText;
    }
    if (fields.text === undefined) throw invalid(path, 'a string or an object with text or translate');
    onlyKnown(fields, ['text', 'extra', ...STYLE_FIELDS], path);
    return {
        text: stringOf(fields.text, `${path}.text`),
        ...styleOf(fields, path, depth),
        ...extra
    } satisfies LiteralText;
};

/**
 * Reads a text component from plain data, such as parsed JSON.
 * @param value - The data.
 * @param path - What errors call the component.
 * @returns A copy holding only the fields a client reads.
 * @throws {TypeError} When a field is missing, unknown or one a Java client would refuse, naming the
 *   path to it.
 */
export const parseTextComponent = (value: unknown, path = 'component'): TextComponent => componentOf(value, path, 0);

/**
 * Reads a text component from a JSON string, such as one an addon holds or a client sent.
 * @param json - The JSON text.
 * @param path - What errors call the component.
 * @returns A copy holding only the fields a client reads.
 * @throws {TypeError} When the JSON is malformed or a field is missing, unknown or one a Java
 *   client would refuse, naming the path to it.
 */
export const parse = (json: string, path = 'component'): TextComponent => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(json);
    } catch {
        throw invalid(path, 'well-formed JSON');
    }
    return parseTextComponent(parsed, path);
};
