import type { LogLevel } from '@jsprismarine/logger';
import { parseTextComponent } from '@jsprismarine/text/parse';
import type { TextChunk } from '@opentui/core';
import { parseColor, StyledText, TextAttributes } from '@opentui/core';
import { columns, sliceColumns } from '../text';
import { styleTextComponent } from '../theme/component';
import type { TextClick } from '../theme/component';
import { LEVEL_TOKEN_WIDTH, levelToken, plainChunk, styleMinecraftText } from '../theme/styled';
import type { Theme } from '../theme/theme';
import { namespaceLabel } from './sourceLocation';
import type { StoredRecord } from './types';

/**
 * How the level column is drawn: `full` pads level names to the longest one, `short` uses the
 * one-letter tokens the UX design specifies below 100 columns.
 */
export type LevelStyle = 'full' | 'short';

/** Layout and styling inputs for {@link formatLogLine}. */
export interface LogLineOptions {
    /** Columns available for the row. */
    width: number;
    /** Wrap the message on word boundaries instead of truncating it with an ellipsis. */
    wrap: boolean;
    /** Show the fixed-width namespace column. */
    showNamespace: boolean;
    levelStyle: LevelStyle;
    /** Resolved theme for colors and `§` codes. */
    theme: Theme;
    /** Search query to mark inside the message, matched without regard to case. */
    highlight?: string;
    /** Number of adjacent identical records represented by this row. */
    repeatCount?: number;
}

/** A displayed row and its mapping to the original, unwrapped text, measured in code points. */
export interface FormattedLogLine extends StyledText {
    /** Complete plain text before wrapping. */
    sourceText: string;
    /** Range of original text displayed on this row. */
    sourceStart: number;
    sourceEnd: number;
    /** Visual indentation before the original text starts. */
    contentStart: number;
    /** Clickable ranges in {@link FormattedLogLine.sourceText} code points. */
    clicks: readonly TextClick[];
}

/** Characters in the namespace column, before the space that separates it from the message. */
export const NAMESPACE_WIDTH = 15;

const ELLIPSIS = '…';
const RULE = '─';

/** Formats a timestamp in milliseconds as `HH:mm:ss` local time. */
export function formatTime(at: number): string {
    const date = new Date(at);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Formats one stored record as the rows a log pane paints.
 *
 * Log records get a time column, a level token in the level's color, an optional namespace
 * column, and the message with `§` codes mapped through the theme. Separators render as a rule
 * across the width with the generation appended to the reason; raw child output is muted and
 * prefixed by its stream; dropped notices show the store's message in the warning color. With
 * `wrap` off each line of the message is one row and a long one ends in an ellipsis; with it
 * on, long lines wrap. Rows after the first are indented to the message column. Repeated log and raw records can add a
 * muted count after the message. Widths are measured in code points.
 */
export function formatLogLine(record: StoredRecord, options: LogLineOptions): FormattedLogLine[] {
    const width = Math.max(1, options.width);
    switch (record.kind) {
        case 'separator':
            return [mappedRow(separatorRow(record, width, options.theme))];
        case 'raw':
            return layout(
                [
                    plainChunk(`${formatTime(record.at)} `, options.theme, 'textMuted'),
                    plainChunk(`${record.stream.padEnd(levelWidth(options))} `, options.theme, 'textMuted')
                ],
                [plainChunk(record.message, options.theme, 'textMuted')],
                width,
                options,
                repeatSuffix(options)
            );
        case 'dropped':
            return layout(
                [plainChunk(`${formatTime(record.at)} `, options.theme, 'textMuted')],
                [plainChunk(record.message, options.theme, 'warning', TextAttributes.BOLD)],
                width,
                options
            );
        case 'log': {
            const token = levelToken(record.level, options.theme);
            const prefix: TextChunk[] = [
                plainChunk(`${formatTime(record.at)} `, options.theme, 'textMuted'),
                { ...token, text: `${levelText(record.level, options)} ` }
            ];
            if (options.showNamespace) {
                const namespace = fitText(namespaceLabel(record.namespace), NAMESPACE_WIDTH);
                prefix.push(plainChunk(`${namespace} `, options.theme, 'textMuted'));
            }
            const styled = styleLogMessage(record, options.theme);
            let message = styled.chunks;
            if (options.highlight) message = highlightChunks(message, options.highlight, options.theme);
            return layout(prefix, message, width, options, repeatSuffix(options), styled.clicks);
        }
    }
}

function repeatSuffix(options: LogLineOptions): TextChunk[] {
    const count = options.repeatCount;
    return count !== undefined && count > 1 ? [plainChunk(` (x${count})`, options.theme, 'textMuted')] : [];
}

function levelWidth(options: LogLineOptions): number {
    return options.levelStyle === 'full' ? LEVEL_TOKEN_WIDTH : 1;
}

function levelText(level: LogLevel, options: LogLineOptions): string {
    const upper = level.toUpperCase();
    return options.levelStyle === 'full' ? upper.padEnd(LEVEL_TOKEN_WIDTH) : upper.charAt(0);
}

function fitText(text: string, width: number): string {
    const used = columns(text);
    if (used <= width) return text + ' '.repeat(width - used);
    return `${sliceColumns(text, 0, Math.max(0, width - 1))}${ELLIPSIS}`;
}

function separatorRow(record: StoredRecord, width: number, theme: Theme): StyledText {
    const label = ` ${formatTime(record.at)} ${record.message} (generation ${record.generation}) `;
    const lead = RULE.repeat(3);
    const tail = RULE.repeat(Math.max(3, width - columns(lead) - columns(label)));
    const row = fitText(`${lead}${label}${tail}`, width);
    return new StyledText([plainChunk(row, theme, 'textMuted')]);
}

function styleLogMessage(record: StoredRecord, theme: Theme): { chunks: TextChunk[]; clicks: readonly TextClick[] } {
    if (record.kind === 'log' && record.component !== undefined) {
        try {
            return styleTextComponent(parseTextComponent(record.component), theme);
        } catch {
            // A component the parser refuses still has a printable `message`.
        }
    }
    return { chunks: styleMinecraftText(record.message, theme).chunks, clicks: [] };
}

function layout(
    prefix: TextChunk[],
    message: TextChunk[],
    width: number,
    options: LogLineOptions,
    suffix: TextChunk[] = [],
    clicks: readonly TextClick[] = []
): FormattedLogLine[] {
    const prefixWidth = chunkColumns(prefix);
    const available = width - prefixWidth;
    if (available < 1) {
        return [mappedRow(new StyledText(sliceChunks(prefix, 0, width)))];
    }
    message = linkChunks(message);
    const sourceMessage = message.map((chunk) => chunk.text).join('');
    const sourceText = prefix.map((chunk) => chunk.text).join('') + sourceMessage;
    const sourceMessageWidth = columns(sourceMessage);
    message = [...message, ...suffix];
    const points = [...message.map((chunk) => chunk.text).join('')];
    return messageRanges(points, available, options.wrap).map(([start, end, hang], index) => {
        // Without wrap a row that does not fit ends in an ellipsis one column early.
        const cut = !options.wrap && end - start > available ? start + available - 1 : end;
        const body = sliceChunks(message, start, cut);
        if (cut < end) body.push(plainChunk(ELLIPSIS, options.theme, 'textMuted'));
        const contentStart = index === 0 ? 0 : prefixWidth + hang;
        const indent = plainChunk(' '.repeat(contentStart), options.theme);
        return Object.assign(new StyledText([...(index === 0 ? prefix : [indent]), ...body]), {
            sourceText,
            sourceStart: index === 0 ? 0 : prefixWidth + Math.min(start, sourceMessageWidth),
            sourceEnd: prefixWidth + Math.min(cut, sourceMessageWidth),
            contentStart,
            clicks: clicks.map((click) => ({
                ...click,
                start: prefixWidth + click.start,
                end: prefixWidth + click.end
            }))
        });
    });
}

/**
 * The `[start, end, hang)` code point ranges of the rows a message takes: a row per line of the
 * message, each line wrapped to `width` columns when `wrap` is on. The newlines themselves fall
 * between ranges, so each row's text stays one line. `hang` is the extra indent of a wrapped
 * row: the leading spaces of its line, so the tail of a stack frame lines up under its `at`.
 */
function messageRanges(points: readonly string[], width: number, wrap: boolean): [number, number, number][] {
    const ranges: [number, number, number][] = [];
    let lineStart = 0;
    for (let index = 0; index <= points.length; index += 1) {
        if (index < points.length && points[index] !== '\n') continue;
        if (!wrap) ranges.push([lineStart, index, 0]);
        else {
            const line = points.slice(lineStart, index);
            let lead = 0;
            while (line[lead] === ' ') lead += 1;
            // A deep indent would leave the wrapped rows too narrow to read; those hang flush.
            const hang = lead * 2 < width ? lead : 0;
            wrapRanges(line, width, width - hang).forEach(([start, end], row) => {
                ranges.push([lineStart + start, lineStart + end, row === 0 ? 0 : hang]);
            });
        }
        lineStart = index + 1;
    }
    return ranges;
}

function mappedRow(row: StyledText): FormattedLogLine {
    const sourceText = row.chunks.map((chunk) => chunk.text).join('');
    return Object.assign(row, {
        sourceText,
        sourceStart: 0,
        sourceEnd: columns(sourceText),
        contentStart: 0,
        clicks: []
    });
}

function linkChunks(chunks: TextChunk[]): TextChunk[] {
    const text = chunks.map((chunk) => chunk.text).join('');
    const result: TextChunk[] = [];
    let cursor = 0;
    // Include inspector and DevTools schemes, which terminal URL detection often misses.
    for (const match of text.matchAll(/\b(?:https?|wss?|devtools):\/\/[^\s<>"']+/g)) {
        const start = columns(text.slice(0, match.index));
        const end = start + columns(match[0]);
        result.push(...sliceChunks(chunks, cursor, start));
        result.push(...sliceChunks(chunks, start, end).map((chunk) => ({ ...chunk, link: { url: match[0] } })));
        cursor = end;
    }
    result.push(...sliceChunks(chunks, cursor, columns(text)));
    return result;
}

/**
 * Splits code points into `[start, end)` ranges, breaking at spaces: the first range is at most
 * `width` columns and the rest at most `restWidth`.
 */
function wrapRanges(points: readonly string[], width: number, restWidth = width): [number, number][] {
    const ranges: [number, number][] = [];
    let start = 0;
    while (points.length - start > (ranges.length === 0 ? width : restWidth)) {
        const limit = start + (ranges.length === 0 ? width : restWidth);
        const space = points.lastIndexOf(' ', limit);
        if (space > start) {
            ranges.push([start, space]);
            start = space + 1;
        } else {
            ranges.push([start, limit]);
            start = limit;
        }
    }
    // A break on the line's last space leaves nothing after it; that is not a row of its own.
    if (start < points.length || ranges.length === 0) ranges.push([start, points.length]);
    return ranges;
}

function chunkColumns(chunks: readonly TextChunk[]): number {
    return chunks.reduce((sum, chunk) => sum + columns(chunk.text), 0);
}

/** The chunks covering columns `[start, end)` of the joined text, cut at the edges. */
function sliceChunks(chunks: readonly TextChunk[], start: number, end: number): TextChunk[] {
    const result: TextChunk[] = [];
    let position = 0;
    for (const chunk of chunks) {
        const chunkStart = position;
        const chunkEnd = position + columns(chunk.text);
        position = chunkEnd;
        if (chunkEnd <= start || chunkStart >= end) continue;
        const text = sliceColumns(chunk.text, Math.max(0, start - chunkStart), Math.min(chunkEnd, end) - chunkStart);
        if (text.length > 0) result.push({ ...chunk, text });
    }
    return result;
}

function highlightChunks(chunks: readonly TextChunk[], query: string, theme: Theme): TextChunk[] {
    const needle = query.toLowerCase();
    const selection = parseColor(theme.selection);
    const result: TextChunk[] = [];
    for (const chunk of chunks) {
        const lower = chunk.text.toLowerCase();
        let cursor = 0;
        let hit = lower.indexOf(needle);
        while (hit !== -1) {
            if (hit > cursor) result.push({ ...chunk, text: chunk.text.slice(cursor, hit) });
            result.push({ ...chunk, text: chunk.text.slice(hit, hit + needle.length), bg: selection });
            cursor = hit + needle.length;
            hit = lower.indexOf(needle, cursor);
        }
        if (cursor < chunk.text.length) result.push({ ...chunk, text: chunk.text.slice(cursor) });
    }
    return result;
}
