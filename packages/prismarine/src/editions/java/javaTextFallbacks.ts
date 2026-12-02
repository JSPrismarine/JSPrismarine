/**
 * Fallbacks for the translation keys an addon gives, which a Java client knows only from a pack it
 * may not have been offered: a client without the key formats the `fallback` instead.
 */
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';

/**
 * Java text with a fallback on each translation whose key an addon gives text for, its arguments'
 * translations included. A translation that already has one, or whose key no addon has, is kept
 * as it is.
 * @param text - The text.
 * @param addonTextOf - The text an addon gives a key, or undefined.
 * @returns The text with its fallbacks.
 */
export const withAddonFallbacks = (text: JavaText, addonTextOf: (key: string) => string | undefined): JavaText => {
    if (typeof text === 'string') return text;
    const args = text.with?.map((argument) => withAddonFallbacks(argument, addonTextOf));
    const fallback = text.fallback ?? addonTextOf(text.translate);
    return {
        translate: text.translate,
        ...(args === undefined ? {} : { with: args }),
        ...(fallback === undefined ? {} : { fallback })
    };
};
