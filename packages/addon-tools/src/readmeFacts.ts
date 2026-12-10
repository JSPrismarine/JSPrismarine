/**
 * A docs-fact marker in a README: `<!-- fact:name -->value<!-- /fact -->`. The docs tooling
 * (`tools/docs/facts.mts`) fills each value from the code, and master's Regenerate workflow
 * commits the result after an addon's pack may already be published. A marker right after a
 * backtick is an example written in inline code, which the tooling leaves alone, so this does too.
 */
const FACT_MARKER = /(?<!`)<!-- fact:([\w.-]+) -->[\s\S]*?<!-- \/fact -->/g;

/**
 * A README's text with every docs-fact value emptied, keeping the markers. Two READMEs that differ
 * only in the values the docs tooling writes give the same text.
 */
export const withoutFactValues = (readme: string): string =>
    readme.replace(FACT_MARKER, (_whole, name: string) => `<!-- fact:${name} --><!-- /fact -->`);

/** Whether a README holds a docs-fact marker. */
export const hasFacts = (readme: Uint8Array): boolean => {
    const text = new TextDecoder().decode(readme);
    FACT_MARKER.lastIndex = 0;
    return FACT_MARKER.test(text);
};

/** Whether two README files are the same once their docs-fact values are emptied. */
export const sameReadmeOutsideFacts = (a: Uint8Array, b: Uint8Array): boolean => {
    const decoder = new TextDecoder();
    return withoutFactValues(decoder.decode(a)) === withoutFactValues(decoder.decode(b));
};

/**
 * Whether two sets of pack files hold the same contents, comparing `README.md` with
 * {@link sameReadmeOutsideFacts} and every other file byte for byte.
 */
export const samePackOutsideFacts = (
    a: ReadonlyMap<string, Uint8Array>,
    b: ReadonlyMap<string, Uint8Array>
): boolean => {
    if (a.size !== b.size) return false;
    for (const [file, bytes] of a) {
        const other = b.get(file);
        if (!other) return false;
        if (file === 'README.md' ? !sameReadmeOutsideFacts(bytes, other) : !Buffer.from(bytes).equals(other))
            return false;
    }
    return true;
};
