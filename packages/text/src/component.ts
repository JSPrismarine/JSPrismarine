/**
 * The text the server shows, in the shape of Java Edition's text components, which can hold
 * everything Bedrock's `rawtext` can and clicks and hovers besides
 * ([ADR 0035](../../../docs/adr/0035-server-text-is-a-java-text-component.md)).
 */

/**
 * The colors both editions name, with the character their `§` code uses and their value.
 * The names and hex values come from `ChatFormatting` of the pinned Java release.
 */
export const TEXT_COLORS = {
    black: { code: '0', hex: '#000000' },
    dark_blue: { code: '1', hex: '#0000aa' },
    dark_green: { code: '2', hex: '#00aa00' },
    dark_aqua: { code: '3', hex: '#00aaaa' },
    dark_red: { code: '4', hex: '#aa0000' },
    dark_purple: { code: '5', hex: '#aa00aa' },
    gold: { code: '6', hex: '#ffaa00' },
    gray: { code: '7', hex: '#aaaaaa' },
    dark_gray: { code: '8', hex: '#555555' },
    blue: { code: '9', hex: '#5555ff' },
    green: { code: 'a', hex: '#55ff55' },
    aqua: { code: 'b', hex: '#55ffff' },
    red: { code: 'c', hex: '#ff5555' },
    light_purple: { code: 'd', hex: '#ff55ff' },
    yellow: { code: 'e', hex: '#ffff55' },
    white: { code: 'f', hex: '#ffffff' }
} as const satisfies Readonly<Record<string, { readonly code: string; readonly hex: `#${string}` }>>;

/** The name of a color both editions have. */
export type NamedTextColor = keyof typeof TEXT_COLORS;

/** A text's color: a name, or `#rrggbb`, which a Bedrock client sees as the nearest color it has. */
export type TextColor = NamedTextColor | `#${string}`;

/** What a click on a text does. A Bedrock client has no clicks and shows the text alone. */
export type ClickEvent =
    /** Asks the player to open a page. Only `http` and `https`. */
    | { readonly action: 'open_url'; readonly url: string }
    /** Runs a command as the player, with the player's own permissions. */
    | { readonly action: 'run_command'; readonly command: string }
    /** Puts text in the player's chat box, replacing what was there. */
    | { readonly action: 'suggest_command'; readonly command: string }
    | { readonly action: 'copy_to_clipboard'; readonly value: string };

/** What pointing at a text shows. A Bedrock client has no hover and shows the text alone. */
export interface HoverEvent {
    readonly action: 'show_text';
    readonly value: TextComponent;
}

/** How a text looks and what it answers to. The parts in `extra` inherit it. */
export interface TextStyle {
    readonly color?: TextColor;
    readonly bold?: boolean;
    readonly italic?: boolean;
    /** Java Edition only. */
    readonly underlined?: boolean;
    /** Java Edition only. */
    readonly strikethrough?: boolean;
    readonly obfuscated?: boolean;
    /** Text a shift-click adds to the chat box, on Java Edition. */
    readonly insertion?: string;
    readonly click_event?: ClickEvent;
    readonly hover_event?: HoverEvent;
}

/** Text shown as it is written. */
export interface LiteralText extends TextStyle {
    readonly text: string;
    /** The parts shown after it. */
    readonly extra?: readonly TextComponent[];
}

/** Text each client looks up in its own language. */
export interface TranslatedText extends TextStyle {
    readonly translate: string;
    /** What fills the translation's placeholders, in order. */
    readonly with?: readonly TextComponent[];
    /** What a Java client without the key formats instead. */
    readonly fallback?: string;
    /** The parts shown after it. */
    readonly extra?: readonly TextComponent[];
}

/** A text as Java Edition writes one: a bare string, literal text or a translation. */
export type TextComponent = string | LiteralText | TranslatedText;

/**
 * Shows components one after another, none inheriting another's style.
 * @param parts - The components, in order.
 * @returns One component. Bare strings join into a string.
 */
export const joinText = (parts: readonly TextComponent[]): TextComponent => {
    const joined: TextComponent[] = [];
    for (const part of parts) {
        const last = joined.at(-1);
        if (part === '') continue;
        if (typeof part === 'string' && typeof last === 'string') joined[joined.length - 1] = last + part;
        else joined.push(part);
    }
    if (joined.length === 0) return '';
    return joined.length === 1 && joined[0] !== undefined ? joined[0] : { text: '', extra: joined };
};

/**
 * The words of a component without its style, for measuring and searching.
 * @param component - The component.
 * @param translate - The text of a translation. Its fallback or key when left out.
 */
export const plainTextOf = (
    component: TextComponent,
    translate: (text: TranslatedText) => string = ({ fallback, translate: key }) => fallback ?? key
): string => {
    if (typeof component === 'string') return component;
    const own = 'translate' in component ? translate(component) : component.text;
    return own + (component.extra ?? []).map((part) => plainTextOf(part, translate)).join('');
};

/** A literal text component. */
export const literal = (content: string): LiteralText => ({ text: content });

/**
 * A translated text component.
 * @param key - The translation key each client looks up.
 * @param args - The parts that fill the translation's placeholders, in order.
 */
export const translated = (key: string, ...args: readonly TextComponent[]): TranslatedText =>
    args.length === 0 ? { translate: key } : { translate: key, with: args };

/**
 * Applies a style to a component, merging it into the component's own style fields and into each
 * part of `extra`.
 * @param component - The component.
 * @param style - The style to apply.
 * @returns A copy with the style merged in.
 */
export const styled = (component: TextComponent, style: Partial<TextStyle>): TextComponent => {
    const applyStyle = (part: TextComponent): TextComponent => {
        if (typeof part === 'string') return part;
        const merged = { ...part, ...style };
        const next = {
            ...merged,
            ...(part.extra === undefined ? {} : { extra: part.extra.map(applyStyle) })
        };
        return next;
    };
    return applyStyle(typeof component === 'string' ? { text: component } : component);
};

/** One stretch of a component that shares a style, after translations are filled in. */
export interface TextRun {
    readonly text: string;
    readonly style: TextStyle;
}

const styleOf = (part: LiteralText | TranslatedText, inherited: TextStyle): TextStyle => ({
    ...inherited,
    ...(part.color === undefined ? {} : { color: part.color }),
    ...(part.bold === undefined ? {} : { bold: part.bold }),
    ...(part.italic === undefined ? {} : { italic: part.italic }),
    ...(part.underlined === undefined ? {} : { underlined: part.underlined }),
    ...(part.strikethrough === undefined ? {} : { strikethrough: part.strikethrough }),
    ...(part.obfuscated === undefined ? {} : { obfuscated: part.obfuscated }),
    ...(part.insertion === undefined ? {} : { insertion: part.insertion }),
    ...(part.click_event === undefined ? {} : { click_event: part.click_event }),
    ...(part.hover_event === undefined ? {} : { hover_event: part.hover_event })
});

/**
 * The runs of a component, each with the style it inherits. Empty runs are left out.
 * @param component - The component.
 * @param translate - The text of a translation. Its fallback or key when left out.
 */
export const textRuns = (
    component: TextComponent,
    translate: (text: TranslatedText) => string = ({ fallback, translate: key }) => fallback ?? key
): readonly TextRun[] => {
    const runs: TextRun[] = [];
    const walk = (part: TextComponent, inherited: TextStyle): void => {
        if (typeof part === 'string') {
            if (part !== '') runs.push({ text: part, style: inherited });
            return;
        }
        const style = styleOf(part, inherited);
        const own = 'translate' in part ? translate(part) : part.text;
        if (own !== '') runs.push({ text: own, style });
        for (const extra of part.extra ?? []) walk(extra, style);
    };
    walk(component, {});
    return runs;
};
