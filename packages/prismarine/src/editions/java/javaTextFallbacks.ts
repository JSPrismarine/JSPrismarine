/**
 * Fallbacks for the translation keys an addon gives, which a Java client knows only from a pack it
 * may not have been offered: a client without the key formats the `fallback` instead.
 */
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';

/**
 * Java text with a fallback on each translation whose key an addon gives text for, its arguments'
 * translations, its parts and its hover included. A translation that already has one, or whose key no addon has, is kept
 * as it is.
 * @param text - The text.
 * @param addonTextOf - The text an addon gives a key, or undefined.
 * @returns The text with its fallbacks.
 */
export const withAddonFallbacks = (text: JavaText, addonTextOf: (key: string) => string | undefined): JavaText => {
    if (typeof text === 'string') return text;
    const extra = 'extra' in text ? text.extra : undefined;
    const hover = text.hover_event;
    const shared: Record<string, unknown> = {};
    if (extra !== undefined) shared.extra = extra.map((part) => withAddonFallbacks(part, addonTextOf));
    if (hover !== undefined) {
        shared.hover_event = {
            ...hover,
            value:
                hover.action === 'show_text'
                    ? withAddonFallbacks(hover.value as JavaText, addonTextOf)
                    : hover.action === 'show_entity'
                      ? { ...hover.value, name: withAddonFallbacks(hover.value.name as JavaText, addonTextOf) }
                      : hover.value
        };
    }
    if (!('translate' in text)) return { ...text, ...shared } as JavaText;
    const args = text.with?.map((argument) => withAddonFallbacks(argument, addonTextOf));
    const fallback = text.fallback ?? addonTextOf(text.translate);
    return {
        ...text,
        ...shared,
        ...(args === undefined ? {} : { with: args }),
        ...(fallback === undefined ? {} : { fallback })
    };
};
