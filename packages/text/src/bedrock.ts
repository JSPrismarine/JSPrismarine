/**
 * Conversion between text components and Bedrock's text: `§` codes, and the `rawtext` objects
 * `/tellraw` and the Script API's `RawMessage` take.
 *
 * Bedrock has no clicks, hovers, underline or strikethrough, and reads `§m` and `§n` as colors. A
 * format lasts until `§r` there, where a Java client ends it at the next color. The codes and their
 * colors follow https://minecraft.wiki/w/Formatting_codes.
 */
import type { TextColor, TextComponent, TextStyle, TranslatedText } from './component';
import { joinText, plainTextOf, TEXT_COLORS } from './component';

/** Bedrock's own colors, by the character of their code. */
const MATERIAL_COLORS = {
    g: '#efce16',
    h: '#d9ccb8',
    i: '#a9b4b7',
    j: '#8f727d',
    m: '#ee222c',
    n: '#c87363',
    p: '#ffbf1e',
    q: '#13a045',
    s: '#5fecff',
    t: '#577bff',
    u: '#b66cdd',
    v: '#ff6a00'
} as const satisfies Readonly<Record<string, `#${string}`>>;

/** Bedrock's formats, by the character of their code. */
const FORMATS = { k: 'obfuscated', l: 'bold', o: 'italic' } as const;

const COLOR_OF_CODE: ReadonlyMap<string, TextColor> = new Map<string, TextColor>([
    // `Object.entries` widens the names to strings; the table's own keys are the colors.
    ...(Object.keys(TEXT_COLORS) as (keyof typeof TEXT_COLORS)[]).map(
        (name) => [TEXT_COLORS[name].code, name] as const
    ),
    ...Object.entries(MATERIAL_COLORS)
]);

const FORMAT_OF_CODE: ReadonlyMap<string, (typeof FORMATS)[keyof typeof FORMATS]> = new Map(Object.entries(FORMATS));

const channelsOf = (hex: string): readonly number[] =>
    [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

const PALETTE: readonly { readonly code: string; readonly channels: readonly number[] }[] = [
    ...Object.values(TEXT_COLORS).map(({ code, hex }) => ({ code, channels: channelsOf(hex) })),
    ...Object.entries(MATERIAL_COLORS).map(([code, hex]) => ({ code, channels: channelsOf(hex) }))
];

/** The code of the color nearest to the one given, by squared distance in RGB. */
const codeOfColor = (color: TextColor): string => {
    for (const [name, { code }] of Object.entries(TEXT_COLORS)) if (name === color) return code;
    const wanted = channelsOf(color);
    let nearest = { code: 'f', distance: Number.POSITIVE_INFINITY };
    for (const { code, channels } of PALETTE) {
        const distance = channels.reduce((sum, channel, index) => sum + (channel - (wanted[index] ?? 0)) ** 2, 0);
        if (distance < nearest.distance) nearest = { code, distance };
    }
    return nearest.code;
};

/** One part of a Bedrock `RawMessage`. */
export type RawMessagePart =
    | { readonly text: string }
    | { readonly translate: string; readonly with?: RawMessage }
    | { readonly score: { readonly name: string; readonly objective: string; readonly value?: string } }
    | { readonly selector: string }
    | RawMessage;

/** Bedrock's text object, as `/tellraw` and the Script API's `sendMessage` take it. */
export interface RawMessage {
    readonly rawtext: readonly RawMessagePart[];
}

/** A component's text or translation with the style it inherits, none nested in another. */
type Run =
    | { readonly style: TextStyle; readonly text: string }
    | { readonly style: TextStyle; readonly translated: TranslatedText }
    | {
          readonly style: TextStyle;
          readonly score: { readonly name: string; readonly objective: string; readonly value?: string };
      }
    | { readonly style: TextStyle; readonly selector: string }
    | { readonly style: TextStyle; readonly content: string };

const runsOf = (component: TextComponent, inherited: TextStyle = {}): readonly Run[] => {
    if (typeof component === 'string') return component === '' ? [] : [{ style: inherited, text: component }];
    const style = { ...inherited, ...component };
    if ('keybind' in component) return [{ style, content: component.keybind }];
    if ('score' in component) return [{ style, score: component.score }];
    if ('selector' in component) return [{ style, selector: component.selector }];
    if ('nbt' in component) return [{ style, content: component.nbt.path }];
    const own: readonly Run[] =
        'translate' in component
            ? [{ style, translated: component }]
            : component.text === ''
              ? []
              : [{ style, text: component.text }];
    return [...own, ...(component.extra ?? []).flatMap((part) => runsOf(part, style))];
};

/** Writes the codes that take a line from the style before a run to the run's own. */
class CodeWriter {
    private color: string | undefined;
    private formats = '';
    /** Whether text already written holds codes of its own, so the style in effect is unknown. */
    private unknown = false;

    public codesFor(style: TextStyle): string {
        const color = style.color === undefined ? undefined : codeOfColor(style.color);
        const formats = Object.entries(FORMATS)
            .filter(([, format]) => style[format] === true)
            .map(([code]) => `§${code}`)
            .join('');
        if (!this.unknown && color === this.color && formats === this.formats) return '';
        // Editions disagree on whether a color ends a format, so any change around a format resets first.
        const reset = this.unknown || this.formats !== '' || (this.color !== undefined && color === undefined);
        this.color = color;
        this.formats = formats;
        this.unknown = false;
        return `${reset ? '§r' : ''}${color === undefined ? '' : `§${color}`}${formats}`;
    }

    public wrote(text: string): void {
        if (text.includes('§')) this.unknown = true;
    }
}

/**
 * A component as one line with `§` codes, for a Bedrock client's plain chat and the console. Clicks,
 * hovers and the styles Bedrock lacks are left out, and a hex color becomes the nearest code.
 * @param component - The component.
 * @param translate - The text of a translation. Its fallback or key when left out.
 */
export const toBedrockText = (component: TextComponent, translate?: (text: TranslatedText) => string): string => {
    if (typeof component === 'string') return component;
    const codes = new CodeWriter();
    let line = '';
    for (const run of runsOf(component)) {
        const text =
            'text' in run
                ? run.text
                : 'translated' in run
                  ? plainTextOf({ ...run.translated, extra: [] }, translate)
                  : 'score' in run
                    ? (run.score.value ?? `${run.score.name} ${run.score.objective}`)
                    : 'selector' in run
                      ? run.selector
                      : run.content;
        line += codes.codesFor(run.style) + text;
        codes.wrote(text);
    }
    return line;
};

/**
 * A component as a Bedrock `RawMessage`, whose translations each client still reads in its own
 * language. It loses what {@link toBedrockText} loses, and a translation's fallback, which Bedrock
 * has no field for.
 * @param component - The component.
 */
export const toRawMessage = (component: TextComponent): RawMessage => {
    const codes = new CodeWriter();
    const parts: RawMessagePart[] = [];
    let text = '';
    const flush = () => {
        if (text !== '') parts.push({ text });
        text = '';
    };
    for (const run of runsOf(component)) {
        text += codes.codesFor(run.style);
        if ('text' in run) {
            text += run.text;
            codes.wrote(run.text);
            continue;
        }
        if ('translated' in run) {
            flush();
            const { translate, with: args = [] } = run.translated;
            parts.push(args.length === 0 ? { translate } : { translate, with: { rawtext: args.map(partOf) } });
            for (const argument of args) codes.wrote(toBedrockText(argument));
            continue;
        }
        if ('score' in run) {
            flush();
            parts.push({
                score: {
                    name: run.score.name,
                    objective: run.score.objective,
                    ...(run.score.value === undefined ? {} : { value: run.score.value })
                }
            });
            continue;
        }
        if ('selector' in run) {
            flush();
            parts.push({ selector: run.selector });
            continue;
        }
        flush();
        text += run.content;
        codes.wrote(run.content);
    }
    flush();
    return { rawtext: parts };
};

/** A component as the one part an argument takes: the part itself, or a `rawtext` of several. */
const partOf = (component: TextComponent): RawMessagePart => {
    const message = toRawMessage(component);
    const [only] = message.rawtext;
    if (only === undefined) return { text: '' };
    return message.rawtext.length === 1 ? only : message;
};

/** Reads `§` codes as a Bedrock client does, keeping the style from one text to the next. */
class CodeReader {
    private style: TextStyle;

    /** @param defaultColor - The color to use for `§r` when an enclosing style sets one, which a child inherits otherwise. */
    public constructor(
        style: TextStyle = {},
        private readonly defaultColor?: TextColor
    ) {
        this.style = style;
    }

    /** The style in effect for a nested text. */
    public current(): TextStyle {
        return this.style;
    }

    /** The text's parts, split where the style changes. A code Bedrock does not have stays in the text. */
    public read(text: string): readonly TextComponent[] {
        const parts: TextComponent[] = [];
        let pending = '';
        const flush = () => {
            if (pending !== '') parts.push(this.styled({ text: pending }));
            pending = '';
        };
        for (const piece of text.split(/(§.)/su)) {
            if (!this.isCode(piece)) {
                pending += piece;
                continue;
            }
            flush();
            this.apply(piece.slice(1).toLowerCase());
        }
        flush();
        return parts;
    }

    /** The component in the style read so far, or a bare string when there is none. */
    public styled(component: { readonly text: string } | TranslatedText): TextComponent {
        if (Object.keys(this.style).length > 0) return { ...component, ...this.style };
        return 'text' in component ? component.text : component;
    }

    private isCode(piece: string): boolean {
        const code = piece.slice(1).toLowerCase();
        return piece.startsWith('§') && (code === 'r' || COLOR_OF_CODE.has(code) || FORMAT_OF_CODE.has(code));
    }

    private apply(code: string): void {
        const color = COLOR_OF_CODE.get(code);
        const format = FORMAT_OF_CODE.get(code);
        if (color !== undefined) this.style = { ...this.style, color };
        else if (format !== undefined) this.style = { ...this.style, [format]: true };
        else if (this.defaultColor === undefined) this.style = {};
        else {
            // A `§r` reset clears the inherited colors and formats, which Java would otherwise inherit.
            const cleared: { color: TextColor } & Partial<Record<(typeof FORMATS)[keyof typeof FORMATS], false>> = {
                color: this.defaultColor
            };
            for (const [, format] of Object.entries(FORMATS)) {
                if (this.style[format] !== undefined) cleared[format] = false;
            }
            this.style = cleared;
        }
    }
}

/**
 * Text with Bedrock's `§` codes as a component. A format lasts past a color, as on Bedrock, and
 * Bedrock's own colors become hex ones.
 * @param text - The text.
 * @returns The component, a bare string when the text holds no codes.
 */
export const fromBedrockText = (text: string): TextComponent => joinText(new CodeReader().read(text));

const isFields = (value: unknown): value is Readonly<Record<string, unknown>> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** A key as Java reads it. Bedrock writes a placeholder in a key's own text with a second `%`. */
const javaKeyOf = (key: string): string => key.replaceAll('%%s', '%s').replaceAll(/%%(\d)/g, '%$1$$s');

const argumentsOf = (value: unknown, enclosing: TextStyle): readonly TextComponent[] => {
    // Java's children inherit their parent's style, so a string argument with no code of its own
    // carries the enclosing style and a `§r` carries an explicit default color.
    const child = () => new CodeReader(enclosing, enclosing.color === undefined ? undefined : 'white');
    if (Array.isArray(value))
        return value.map((argument: unknown) => (typeof argument === 'string' ? joinText(child().read(argument)) : ''));
    const parts = isFields(value) ? value.rawtext : undefined;
    return Array.isArray(parts) ? parts.map((part: unknown) => joinText(readPart(part, child()))) : [];
};

const readPart = (part: unknown, codes: CodeReader): readonly TextComponent[] => {
    if (typeof part === 'string') return codes.read(part);
    if (!isFields(part)) return [];
    // The order Bedrock Dedicated Server reads a part with several of these in.
    if (Array.isArray(part.rawtext)) return part.rawtext.flatMap((child: unknown) => readPart(child, codes));
    if (typeof part.translate === 'string') {
        const args = argumentsOf(part.with, codes.current());
        const translate = javaKeyOf(part.translate);
        return [codes.styled(args.length === 0 ? { translate } : { translate, with: args })];
    }
    return typeof part.text === 'string' ? codes.read(part.text) : [];
};

/**
 * A Bedrock `RawMessage`, or a string with `§` codes, as a component. A part only the world can
 * fill in, a score or a selector, shows nothing.
 * @param message - The message as plain data, such as parsed JSON.
 */
export const fromRawMessage = (message: unknown): TextComponent => joinText(readPart(message, new CodeReader()));
