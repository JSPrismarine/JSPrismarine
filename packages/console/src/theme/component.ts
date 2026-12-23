import type { ColorInput, TextChunk } from '@opentui/core';
import { parseColor, TextAttributes } from '@opentui/core';
import type { ClickEvent, NamedTextColor, TextColor, TextComponent, TextStyle } from '@jsprismarine/text/component';
import { plainTextOf, TEXT_COLORS, textRuns } from '@jsprismarine/text/component';

import type { Theme } from './theme';

/** One clickable stretch of a log message, measured in code points of the message text. */
export interface TextClick {
    readonly start: number;
    readonly end: number;
    readonly click?: ClickEvent;
    readonly insertion?: string;
    readonly hover?: string;
}

/** Styled chunks of a component, plus the clickable ranges in the joined text. */
export interface StyledComponent {
    readonly chunks: TextChunk[];
    readonly clicks: readonly TextClick[];
}

const chunk = (text: string, fg: ColorInput, attributes: number, link?: { url: string }): TextChunk => ({
    __isChunk: true,
    text,
    fg: parseColor(fg),
    attributes,
    ...(link === undefined ? {} : { link })
});

const isNamedColor = (color: TextColor): color is NamedTextColor => Object.hasOwn(TEXT_COLORS, color);

const colorOf = (color: TextColor | undefined, theme: Theme): ColorInput => {
    if (color === undefined) return theme.text;
    if (color.startsWith('#')) return color;
    if (!isNamedColor(color)) return theme.text;
    return theme.chat[TEXT_COLORS[color].code];
};

const attributesOf = (style: TextStyle): number => {
    let attributes: number = TextAttributes.NONE;
    if (style.bold === true) attributes |= TextAttributes.BOLD;
    if (style.italic === true) attributes |= TextAttributes.ITALIC;
    if (style.underlined === true || style.click_event !== undefined) attributes |= TextAttributes.UNDERLINE;
    if (style.strikethrough === true) attributes |= TextAttributes.STRIKETHROUGH;
    return attributes;
};

const hoverOf = (style: TextStyle): string | undefined => {
    if (style.hover_event?.action !== 'show_text') return undefined;
    const text = plainTextOf(style.hover_event.value);
    return text === '' ? undefined : text;
};

/**
 * Converts a Java text component into styled chunks the log pane can paint.
 *
 * Named colors use the theme's chat palette. A clickable run is underlined. `open_url` also
 * becomes an OSC 8 hyperlink. Click ranges are measured in code points of the joined text.
 */
export function styleTextComponent(component: TextComponent, theme: Theme): StyledComponent {
    const chunks: TextChunk[] = [];
    const clicks: TextClick[] = [];
    let cursor = 0;
    for (const run of textRuns(component)) {
        const start = cursor;
        const end = start + [...run.text].length;
        cursor = end;
        const click = run.style.click_event;
        const link = click?.action === 'open_url' ? { url: click.url } : undefined;
        chunks.push(chunk(run.text, colorOf(run.style.color, theme), attributesOf(run.style), link));
        if (click !== undefined || run.style.insertion !== undefined) {
            clicks.push({
                start,
                end,
                ...(click === undefined ? {} : { click }),
                ...(run.style.insertion === undefined ? {} : { insertion: run.style.insertion }),
                ...(hoverOf(run.style) === undefined ? {} : { hover: hoverOf(run.style) })
            });
        }
    }
    return { chunks, clicks };
}

/**
 * The clickable stretch that covers `column` in the message, if any.
 * @param clicks - Ranges from {@link styleTextComponent}.
 * @param column - Code point offset in the message text.
 */
export function clickAt(clicks: readonly TextClick[], column: number): TextClick | undefined {
    return clicks.find((click) => column >= click.start && column < click.end);
}
