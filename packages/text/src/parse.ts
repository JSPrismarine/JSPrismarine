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
    KeybindText,
    LiteralText,
    NbtText,
    ScoreText,
    SelectorText,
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

const numberOf = (value: unknown, path: string): number => {
    if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value))
        throw invalid(path, 'a whole number');
    return value;
};

const numberListOf = (value: unknown, path: string): readonly number[] => {
    if (!Array.isArray(value) || !value.every((item) => typeof item === 'number' && Number.isFinite(item)))
        throw invalid(path, 'a list of numbers');
    return value;
};

const booleanOf = (value: unknown, path: string): boolean => {
    if (typeof value !== 'boolean') throw invalid(path, 'true or false');
    return value;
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
        case 'minecraft:custom':
            onlyKnown(event, ['action', 'customAction', 'params'], path);
            const params =
                event.params === undefined
                    ? undefined
                    : (() => {
                          if (!Array.isArray(event.params)) throw invalid(`${path}.params`, 'a list of commands');
                          return event.params.map((p, i) => commandOf(p, `${path}.params[${i}]`));
                      })();
            return {
                action: event.action,
                customAction: stringOf(event.customAction, `${path}.customAction`),
                ...(params === undefined ? {} : { params })
            };
        case 'minecraft:show_dialog':
            onlyKnown(event, ['action', 'dialogId'], path);
            return { action: event.action, dialogId: stringOf(event.dialogId, `${path}.dialogId`) };
        default:
            throw invalid(
                `${path}.action`,
                'one of open_url, run_command, suggest_command, copy_to_clipboard, minecraft:custom, minecraft:show_dialog'
            );
    }
};

const hoverEventOf = (value: unknown, path: string, depth: number): HoverEvent => {
    const event = fieldsOf(value, path, 'an object with an action');
    switch (event.action) {
        case 'show_text':
            onlyKnown(event, ['action', 'value'], path);
            return { action: event.action, value: componentOf(event.value, `${path}.value`, depth + 1) };
        case 'show_item': {
            onlyKnown(event, ['action', 'value'], path);
            const item = fieldsOf(event.value, `${path}.value`, 'an item stack');
            const itemFields = ['id', 'count', 'tag'];
            const unknown = Object.keys(item).find((key) => item[key] !== undefined && !itemFields.includes(key));
            if (unknown !== undefined) throw invalid(`${path}.value.${unknown}`, 'one of id, count, tag');
            if (typeof item.id !== 'string') throw invalid(`${path}.value.id`, 'a string');
            return {
                action: event.action,
                value: {
                    id: item.id,
                    ...(item.count === undefined ? {} : { count: numberOf(item.count, `${path}.value.count`) }),
                    ...(item.tag === undefined
                        ? {}
                        : { tag: fieldsOf(item.tag, `${path}.value.tag`, 'an NBT compound') })
                }
            } satisfies HoverEvent;
        }
        case 'show_entity': {
            onlyKnown(event, ['action', 'value'], path);
            const entity = fieldsOf(event.value, `${path}.value`, 'an entity reference');
            const entityFields = ['type', 'id', 'name'];
            const unknown = Object.keys(entity).find((key) => entity[key] !== undefined && !entityFields.includes(key));
            if (unknown !== undefined) throw invalid(`${path}.value.${unknown}`, 'one of type, id, name');
            if (typeof entity.type !== 'string') throw invalid(`${path}.value.type`, 'a string');
            if (typeof entity.id !== 'string') throw invalid(`${path}.value.id`, 'a string');
            return {
                action: event.action,
                value: {
                    type: entity.type,
                    id: entity.id,
                    name: componentOf(entity.name, `${path}.value.name`, depth + 1)
                }
            };
        }
        default:
            throw invalid(`${path}.action`, 'one of show_text, show_item, show_entity');
    }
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

    // Content types: keybind, score, selector, nbt.
    if (fields.keybind !== undefined) {
        onlyKnown(fields, ['keybind', ...STYLE_FIELDS], path);
        return {
            keybind: stringOf(fields.keybind, `${path}.keybind`),
            ...styleOf(fields, path, depth),
            ...extra
        } satisfies KeybindText;
    }
    if (fields.score !== undefined) {
        onlyKnown(fields, ['score', ...STYLE_FIELDS], path);
        const score = fieldsOf(fields.score, `${path}.score`, 'a score reference');
        const scoreFields = ['name', 'objective', 'value'];
        const unknown = Object.keys(score).find((key) => score[key] !== undefined && !scoreFields.includes(key));
        if (unknown !== undefined) throw invalid(`${path}.score.${unknown}`, 'one of name, objective, value');
        if (typeof score.name !== 'string') throw invalid(`${path}.score.name`, 'a string');
        if (typeof score.objective !== 'string') throw invalid(`${path}.score.objective`, 'a string');
        return {
            score: {
                name: score.name,
                objective: score.objective,
                ...(score.value === undefined ? {} : { value: stringOf(score.value, `${path}.score.value`) })
            },
            ...styleOf(fields, path, depth),
            ...extra
        } satisfies ScoreText;
    }
    if (fields.selector !== undefined) {
        onlyKnown(fields, ['selector', ...STYLE_FIELDS], path);
        return {
            selector: stringOf(fields.selector, `${path}.selector`),
            ...styleOf(fields, path, depth),
            ...extra
        } satisfies SelectorText;
    }
    if (fields.nbt !== undefined) {
        onlyKnown(fields, ['nbt', ...STYLE_FIELDS], path);
        const nbt = fieldsOf(fields.nbt, `${path}.nbt`, 'an NBT reference');
        const nbtFields = ['block', 'entity', 'storage', 'path', 'interpret'];
        const unknown = Object.keys(nbt).find((key) => nbt[key] !== undefined && !nbtFields.includes(key));
        if (unknown !== undefined)
            throw invalid(`${path}.nbt.${unknown}`, 'one of block, entity, storage, path, interpret');
        if (typeof nbt.path !== 'string') throw invalid(`${path}.nbt.path`, 'a string');
        return {
            nbt: {
                ...(nbt.block === undefined ? {} : { block: numberListOf(nbt.block, `${path}.nbt.block`) }),
                ...(nbt.entity === undefined ? {} : { entity: stringOf(nbt.entity, `${path}.nbt.entity`) }),
                ...(nbt.storage === undefined ? {} : { storage: stringOf(nbt.storage, `${path}.nbt.storage`) }),
                path: nbt.path,
                ...(nbt.interpret === undefined ? {} : { interpret: booleanOf(nbt.interpret, `${path}.nbt.interpret`) })
            },
            ...styleOf(fields, path, depth),
            ...extra
        } satisfies NbtText;
    }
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
