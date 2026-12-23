import { toBedrockText } from '@jsprismarine/text/bedrock';
import type { HoverEvent, TextComponent, TranslatedText } from '@jsprismarine/text/component';

import type { Chat } from './Chat';
import { ChatType } from './Chat';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import { ENGLISH } from '@jsprismarine/protocol/java/versions/newest';

/** The server's own words, which no client has a translation of. */
const OWN_TEXT = {
    'jsprismarine.disconnect.banned': 'You have been banned!',
    'jsprismarine.disconnect.banned.reason': 'You have been banned for reason: %s!',
    'jsprismarine.disconnect.not_invited': 'You are not invited to this server.',
    'jsprismarine.disconnect.server_full': 'Server is full!',
    'jsprismarine.disconnect.join_refused': 'You were not let into the world.',
    'jsprismarine.disconnect.java_not_taken': 'This server does not take Java Edition players yet.'
} as const satisfies Record<string, string>;

/**
 * English text for the translation keys the server sends.
 *
 * A translated chat carries a `%`-prefixed key and the names to fill it with, and every client
 * renders it in its own language. The console has no client, so it printed the key:
 * `%multiplayer.player.joined` where `filfat joined the game` was meant. This table is the English
 * for the keys the server itself emits: vanilla's, generated from the pinned Java release's
 * `en_us.json` by `dump:java-protocol`, and the server's own under `jsprismarine.` keys, such as
 * why a login is refused. Code names a {@link TranslationKey}, and each edition and the console
 * take the text from here.
 *
 * Templates use vanilla's placeholders: `%s` takes the next parameter, `%1$s` the first.
 */
const CONSOLE_TEXT = { ...ENGLISH, ...OWN_TEXT };

/** A key the server has English for. */
export type TranslationKey = keyof typeof CONSOLE_TEXT;

/** A release's English with the server's own words, by the release's English. */
const texts = new WeakMap<JavaProtocol['tables']['ENGLISH'], Readonly<Record<string, string>>>([
    [ENGLISH, CONSOLE_TEXT]
]);

/** A release's English with the server's own words. */
export const textsOf = (english: JavaProtocol['tables']['ENGLISH']): Readonly<Record<string, string>> => {
    const held = texts.get(english);
    if (held !== undefined) return held;
    const text = { ...english, ...OWN_TEXT };
    texts.set(english, text);
    return text;
};

/** Fills an English template with positional and plain `%s` placeholders in order. */
export const formatTemplate = (template: string, parameters: readonly string[]): string => {
    let next = 0;
    return template
        .replace(/%(\d+)\$s/g, (_, index: string) => parameters[Number(index) - 1] ?? '')
        .replace(/%s/g, () => parameters[next++] ?? '');
};

/**
 * Fills a translation key's English template with its parameters.
 *
 * Positional placeholders (`%1$s`) are filled first, then each plain `%s` takes the next
 * parameter in turn. A key without a template comes back as itself, followed by its parameters
 * in brackets, so the console still shows what was sent.
 * @param key - The translation key, with or without the leading `%`.
 * @param parameters - The values to fill the template with, in order.
 * @param english - The English of the Java release the server runs; the default release's when
 *   left out.
 * @example
 * ```typescript
 * translateForConsole('%multiplayer.player.joined', ['filfat']);
 * // => 'filfat joined the game'
 * ```
 */
export const translateForConsole = (
    key: string,
    parameters: readonly string[],
    english: JavaProtocol['tables']['ENGLISH'] = ENGLISH
): string => {
    const bareKey = key.startsWith('%') ? key.slice(1) : key;
    const text = textsOf(english);
    const template = Object.hasOwn(text, bareKey) ? text[bareKey] : undefined;

    if (template === undefined) {
        return parameters.length ? `${bareKey} [${parameters.join(', ')}]` : bareKey;
    }

    return formatTemplate(template, parameters);
};

/**
 * A known key's English, filled with its parameters: what the console prints, and what a client
 * that has no translation of the key is shown.
 * @param key - The key.
 * @param parameters - The values to fill the template with, in order.
 * @returns The text.
 */
export const englishOf = (key: TranslationKey, ...parameters: string[]): string => translateForConsole(key, parameters);

/**
 * The line the console should print for a chat.
 *
 * Translated chats are rendered through {@link translateForConsole}. A player's chat gets
 * `<name>` in front of it, as the client draws it from the packet's author. Everything else
 * is the message as written, color codes included. The chat itself is not changed, so players
 * still receive the key and parameters and translate them client-side.
 * @param chat - The chat.
 * @param english - The English of the Java release the server runs; the default release's when
 *   left out.
 * @returns The line.
 */
const translateComponentOf =
    (english: JavaProtocol['tables']['ENGLISH']) =>
    (text: { translate: string; with?: readonly TextComponent[]; fallback?: string }): string => {
        const bareKey = text.translate.startsWith('%') ? text.translate.slice(1) : text.translate;
        const table = textsOf(english);
        const template = Object.hasOwn(table, bareKey) ? table[bareKey] : text.fallback;
        const translate = translateComponentOf(english);
        const params = (text.with ?? []).map((part) => toBedrockText(part, translate));
        if (template === undefined) return params.length ? `${bareKey} [${params.join(', ')}]` : bareKey;
        return formatTemplate(template, params);
    };

const resolveHoverEvent = (hover: HoverEvent, translate: (text: TranslatedText) => string): HoverEvent => {
    if (hover.action === 'show_text')
        return { action: hover.action, value: resolveConsoleComponent(hover.value, translate) };
    if (hover.action === 'show_entity')
        return {
            action: hover.action,
            value: { ...hover.value, name: resolveConsoleComponent(hover.value.name, translate) }
        };
    return hover;
};

const resolveConsoleComponent = (
    component: TextComponent,
    translate: (text: TranslatedText) => string
): TextComponent => {
    if (typeof component === 'string') return component;
    if ('translate' in component) {
        const extra = component.extra?.map((part) => resolveConsoleComponent(part, translate));
        return {
            text: translate(component),
            ...(component.color === undefined ? {} : { color: component.color }),
            ...(component.bold === undefined ? {} : { bold: component.bold }),
            ...(component.italic === undefined ? {} : { italic: component.italic }),
            ...(component.underlined === undefined ? {} : { underlined: component.underlined }),
            ...(component.strikethrough === undefined ? {} : { strikethrough: component.strikethrough }),
            ...(component.obfuscated === undefined ? {} : { obfuscated: component.obfuscated }),
            ...(component.insertion === undefined ? {} : { insertion: component.insertion }),
            ...(component.click_event === undefined ? {} : { click_event: component.click_event }),
            ...(component.hover_event === undefined
                ? {}
                : { hover_event: resolveHoverEvent(component.hover_event, translate) }),
            ...(extra === undefined ? {} : { extra })
        };
    }
    if ('text' in component) {
        const extra = component.extra?.map((part) => resolveConsoleComponent(part, translate));
        return {
            ...component,
            ...(component.hover_event === undefined
                ? {}
                : { hover_event: resolveHoverEvent(component.hover_event, translate) }),
            ...(extra === undefined ? {} : { extra })
        };
    }
    return component;
};

/**
 * The line the console should print for a chat.
 *
 * Translated chats are rendered through {@link translateForConsole}. A player's chat gets
 * `<name>` in front of it, as the client draws it from the packet's author. Everything else
 * is the message as written, color codes included. The chat itself is not changed, so players
 * still receive the key and parameters and translate them client-side.
 * @param chat - The chat.
 * @param english - The English of the Java release the server runs; the default release's when
 *   left out.
 * @returns The line.
 */
export const consoleTextOf = (chat: Chat, english: JavaProtocol['tables']['ENGLISH'] = ENGLISH): string => {
    const component = chat.getComponent();
    if (component !== undefined) {
        const rendered = toBedrockText(component, translateComponentOf(english));
        if (chat.getType() === ChatType.CHAT) return `<${chat.getSender().getName()}> ${rendered}`;
        return rendered;
    }

    if (chat.getType() === ChatType.TRANSLATION || chat.isNeedsTranslation()) {
        return translateForConsole(chat.getMessage(), chat.getParameters(), english);
    }

    if (chat.getType() === ChatType.CHAT) {
        return `<${chat.getSender().getName()}> ${chat.getMessage()}`;
    }

    return chat.getMessage();
};

/**
 * The component the terminal UI clicks, with translations filled in and a player's name in front
 * of chat. Undefined when the chat is only a string.
 * @param chat - The chat.
 * @param english - The English of the Java release the server runs.
 */
export const consoleComponentOf = (
    chat: Chat,
    english: JavaProtocol['tables']['ENGLISH'] = ENGLISH
): TextComponent | undefined => {
    const component = chat.getComponent();
    if (component === undefined) return undefined;
    const resolved = resolveConsoleComponent(component, translateComponentOf(english));
    if (chat.getType() === ChatType.CHAT) {
        return { text: `<${chat.getSender().getName()}> `, extra: [resolved] };
    }
    return resolved;
};
