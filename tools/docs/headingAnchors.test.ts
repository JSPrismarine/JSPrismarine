import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const theme = path.join(import.meta.dirname, 'site', '.vitepress', 'theme');

/** Every `.vue` file under the theme, by its path from the theme folder. */
const vueFiles = (dir = theme): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return vueFiles(file);
        return entry.name.endsWith('.vue') ? [path.relative(theme, file)] : [];
    });

/**
 * Each `<h2>` a component draws, with whether it carries a `#` and whether the line before it gives a
 * reason it has none, `<!-- no-anchor: … -->`.
 */
const headings = (file: string) => {
    const source = readFileSync(path.join(theme, file), 'utf8');
    return [...source.matchAll(/<h2[\s>][\s\S]*?<\/h2>/g)].map((match) => {
        const before = source.slice(0, match.index).trimEnd().split('\n').at(-1) ?? '';
        return {
            heading: match[0].replace(/\s+/g, ' ').slice(0, 80),
            anchored: /<HeadingAnchor\b|class="header-anchor"/.test(match[0]),
            excused: /<!-- no-anchor: \S.*-->\s*$/.test(before)
        };
    });
};

describe('component headings', () => {
    it('each carry a # that copies their link, or say on the line before why they have none', () => {
        const bare = vueFiles().flatMap((file) =>
            headings(file)
                .filter(({ anchored, excused }) => !anchored && !excused)
                .map(({ heading }) => `${file}: ${heading}`)
        );
        expect(
            bare,
            'Add <HeadingAnchor :id :title /> last in the heading, or a <!-- no-anchor: reason --> before it'
        ).toEqual([]);
    });

    it('give a heading with a # the id its link points at', () => {
        const id = (attributes: string) => /:?id="([^"]+)"/.exec(attributes)?.[1];
        const mismatched = vueFiles().flatMap((file) =>
            [...readFileSync(path.join(theme, file), 'utf8').matchAll(/<h2([^>]*)>([\s\S]*?)<\/h2>/g)]
                .filter(([, attributes = '', inner = '']) => {
                    const anchor = /<HeadingAnchor\s([^>]*)\/>/.exec(inner)?.[1];
                    return anchor !== undefined && (id(attributes) === undefined || id(attributes) !== id(anchor));
                })
                .map(([match]) => `${file}: ${match.replace(/\s+/g, ' ').slice(0, 80)}`)
        );
        expect(mismatched).toEqual([]);
    });
});
