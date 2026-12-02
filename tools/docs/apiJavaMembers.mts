/**
 * Keeps a Java constructor or static initializer named in a doc comment from reading as HTML.
 *
 * A `@javaSource` or `@javaSee` tag names a constructor `Class.<init>` and a static initializer
 * `Class.<clinit>`, which is how the pinned jar spells them. TypeDoc writes a tag's text into the
 * API reference as it is, and VitePress compiles every page as a Vue template, which takes
 * `<init>` for an element that is never closed and fails the whole build. Outside a code span the
 * brackets are written as entities, which a reader sees as the same text.
 */

/** The jar's names for a constructor and a static initializer. */
const JAVA_SPECIAL_MEMBER = /<(init|clinit)>/g;

/**
 * One page of the API reference, with each `<init>` and `<clinit>` outside a code span or a
 * fenced block written as entities. A page with none comes back unchanged.
 */
export const escapeJavaMembers = (page: string): string => {
    let fenced = false;
    return page
        .split('\n')
        .map((line) => {
            if (line.trimStart().startsWith('```')) {
                fenced = !fenced;
                return line;
            }
            if (fenced) return line;
            // Even pieces lie outside backtick code spans, odd pieces inside them.
            return line
                .split('`')
                .map((piece, index) => (index % 2 === 0 ? piece.replace(JAVA_SPECIAL_MEMBER, '&lt;$1&gt;') : piece))
                .join('`');
        })
        .join('\n');
};
