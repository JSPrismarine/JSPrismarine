/**
 * The site's pages as plain Markdown for language models and the tools built on them, as
 * `docs/plans/llms-txt.md` plans. Each page staged from the repository gets a copy at its route with
 * `.md` appended, so `/guide/running` is also `/guide/running.md` and `/guide/` is `/guide/index.md`,
 * `/llms.txt` lists the site's pages in the format https://llmstxt.org/ describes,
 * `/llms-full.txt` holds the text of the documentation it lists outside `Optional` in one file,
 * `/<section>/llms-full.txt`, such as `/guide/llms-full.txt`, holds one section's share of that text,
 * and `/api/llms.txt` lists the API reference's packages.
 *
 * The copies start from the staged Markdown, which already has its docs facts filled in and its
 * relative links pointed at site routes (see `assemble.mts`). This module only takes off what a model
 * reading the file on its own cannot use: the front matter, and links that need the site around them.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { parse } from 'yaml';

import { isRecord } from '../../scripts/isRecord.mts';
import { packageScope, type ProjectData } from './project.mts';
import {
    type DocSection,
    fenceLines,
    findUnfencedLine,
    isStagedPage,
    linkRoute,
    pageDate,
    pageRoute,
    pageSummary,
    pageTitle,
    pageUrl
} from './sections.mts';
import type { OverviewGroup } from './site/.vitepress/overviewGroups.mts';
import { minecraftRange, platformList } from './site/.vitepress/theme/landing.ts';
import { groupPackages } from './site/.vitepress/theme/packageAreas.ts';

/** Where a page's Markdown copy is published, under the site's URL. */
export interface MarkdownPageOptions {
    /** The page's file under `site/`, such as `guide/running.md`. */
    page: string;
    /** The published site's root URL, the root manifest's `homepage`. */
    siteUrl: string;
    /** Every page that has a Markdown copy, by its file under `site/`. Links to them point at the copy. */
    markdownPages: ReadonlySet<string>;
}

/**
 * The pages that get a Markdown copy: those staged from the repository, whose source is Markdown
 * written to be read, the API reference's, which TypeDoc writes as Markdown, and the pages the build
 * writes a copy of from data, such as Packages.
 */
export const markdownPages = ({ pages, generated }: Pick<MarkdownSite, 'pages' | 'generated'>) =>
    new Set(pages.filter((page) => isStagedPage(page) || page.startsWith('api/') || generated?.has(page)));

/** The API reference's own index for language models, which `/llms.txt` links in place of the reference's page. */
export const API_INDEX = '/api/llms.txt';

/** The Markdown a page's copy is made from: the copy the build wrote from data, or else the page's own source. */
const copySource = ({ srcDir, generated }: Pick<MarkdownSite, 'srcDir' | 'generated'>, page: string) =>
    generated?.get(page) ?? readFileSync(path.join(srcDir, page), 'utf8');

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

/**
 * The page files a site route may come from: `guide/` is `guide/index.md`, and `guide/running` is
 * `guide/running.md` or, for a folder written without its slash, `guide/running/index.md`.
 */
function routeFiles(route: string) {
    return route === '' || route.endsWith('/') ? [`${route}index.md`] : [`${route}.md`, `${route}/index.md`];
}

/**
 * A link from a page as an absolute URL, at the target's Markdown copy when it has one. A link to a
 * heading of the same page stays as written, since the copy has the same headings, and so does a URL
 * with a scheme.
 */
function absoluteLink(target: string, { page, siteUrl, markdownPages }: MarkdownPageOptions) {
    if (target.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(target)) return target;
    const site = new URL(siteUrl);
    // A link may name a page by its file, `/addons/index.md`, which VitePress resolves to its route.
    const routed = linkRoute(target);
    // Site-absolute links are written without the base, which VitePress adds to them on the site.
    const url = routed.startsWith('/') ? new URL(routed.slice(1), site) : new URL(routed, pageUrl(page, siteUrl));
    if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) return url.href;
    const route = url.pathname.slice(site.pathname.length);
    const file = routeFiles(route).find((candidate) => markdownPages.has(candidate));
    if (file !== undefined) url.pathname = `${site.pathname}${file}`;
    return url.href;
}

/**
 * A staged page as its Markdown copy: no front matter, its title as the first heading, and every link
 * an absolute URL. The front matter's `title` becomes the heading when the page has none of its own,
 * and its `description` the opening paragraph when the page opens straight into a section.
 */
export function pageMarkdown(markdown: string, options: MarkdownPageOptions) {
    const frontMatter = FRONT_MATTER.exec(markdown);
    // Front matter is YAML the page's author wrote; only a string title and description are read.
    const fields: unknown = frontMatter ? parse(frontMatter[1]) : undefined;
    const field = (key: string) => {
        const value = isRecord(fields) ? fields[key] : undefined;
        return typeof value === 'string' ? value : undefined;
    };
    let body = frontMatter ? markdown.slice(frontMatter[0].length).trimStart() : markdown;

    const title = field('title');
    if (title !== undefined && pageTitle(body, '') === '') body = `# ${title}\n\n${body}`;
    const description = field('description');
    if (description !== undefined && pageSummary(body) === '') {
        const lines = body.split('\n');
        const heading = findUnfencedLine(lines, 0, /^# /);
        lines.splice(heading + 1, 0, '', description);
        body = lines.join('\n');
    }

    const lines = body.split('\n');
    for (const { index, fenced } of fenceLines(lines, 0)) {
        if (fenced) continue;
        // A code span shows Markdown as written, such as a README's `![A warp sign](media/sign.png)`.
        lines[index] = (lines[index] ?? '')
            .split(/(`+[^`]*`+)/)
            .map((part, i) =>
                i % 2 === 1
                    ? part
                    : part.replace(/\]\(([^)\s]+)\)/g, (_link, target: string) => `](${absoluteLink(target, options)})`)
            )
            .join('');
    }
    return lines.join('\n');
}

/** The site's paths and pages, as VitePress gives them to `buildEnd`. */
export interface MarkdownSite {
    srcDir: string;
    outDir: string;
    pages: readonly string[];
    siteUrl: string;
    /**
     * The Markdown of pages the site writes with Vue components, by page file, written from the data
     * the component renders (see `llmsPages.mts`). Its links are site-absolute, like a staged page's.
     */
    generated?: ReadonlyMap<string, string>;
}

/** Writes each page's Markdown copy beside its HTML in the built site, and returns how many it wrote. */
export function writeMarkdownPages(site: MarkdownSite) {
    const { outDir, siteUrl } = site;
    const published = markdownPages(site);
    for (const page of published) {
        const markdown = pageMarkdown(copySource(site, page), {
            page,
            siteUrl,
            markdownPages: published
        });
        mkdirSync(path.dirname(path.join(outDir, page)), { recursive: true });
        writeFileSync(path.join(outDir, page), markdown);
    }
    return published.size;
}

/**
 * The `_headers` rule that serves the Markdown copies as UTF-8 Markdown text, so a browser shows
 * them rather than downloading them and a tool reads their encoding from the response.
 */
export const markdownHeaders = ['/*.md', '  Content-Type: text/markdown; charset=utf-8', ''];

/** One link in `/llms.txt`: the page's title, its site link and a line about it. */
export interface IndexLink {
    title: string;
    /** A site-absolute link, such as `/guide/running#worlds`, or a URL. */
    link: string;
    note: string;
    /** The page the link opens, by its file under `site/`, when it is a page of the site. */
    page?: string;
}

/** A second-level section of `/llms.txt` and its links. */
export interface IndexSection {
    title: string;
    links: IndexLink[];
    /** Whether `/llms-full.txt` holds the text of the section's pages. */
    fullText?: boolean;
    /**
     * The site section the links come from, such as `guide` for each of the guide's groups. Its
     * `/<dir>/llms-full.txt` holds the text of the pages these links open.
     */
    dir?: string;
}

/** What `/llms.txt` says, before its links are made absolute. */
export interface LlmsIndex {
    name: string;
    summary: string;
    /** Lines of context under the summary, each written as one list item. */
    details: string[];
    /** The sections in order. The last is `Optional`, which a reader short on context may skip. */
    sections: IndexSection[];
}

/**
 * `/llms.txt` in the format https://llmstxt.org/ asks for: the name as the only H1, the summary as a
 * blockquote, context with no headings, then H2 sections of links. Each link is absolute, at the
 * page's Markdown copy when it has one.
 */
export function llmsText(index: LlmsIndex, options: Omit<MarkdownPageOptions, 'page'>) {
    const link = ({ title, link, note }: IndexLink) => {
        const url = absoluteLink(link, { ...options, page: 'index.md' });
        return `- [${title}](${url})${note ? `: ${note}` : ''}`;
    };
    return [
        `# ${index.name}`,
        `> ${index.summary}`,
        index.details.map((detail) => `- ${detail}`).join('\n'),
        ...index.sections
            .filter(({ links }) => links.length > 0)
            .map(({ title, links }) => `## ${title}\n\n${links.map(link).join('\n')}`)
    ]
        .filter((block) => block !== '')
        .join('\n\n')
        .concat('\n');
}

/** The pages and data `/llms.txt` is built from, as `buildEnd` has them. */
export interface IndexSource extends Omit<MarkdownSite, 'outDir'> {
    summary: string;
    project: ProjectData;
    sections: readonly DocSection[];
    /** The pages of each section, by the section's route, in the order its sidebar gives them. */
    sectionLinks: (section: DocSection) => readonly string[];
    /** A card page section's groups, which are its sections in `/llms.txt` too; undefined for other sections. */
    overviewGroups: (section: DocSection) => OverviewGroup[] | undefined;
    /** When a page's source last changed, in milliseconds, for a dated section's page that gives no date. */
    updatedAt: (page: string) => number | undefined;
    /**
     * Data files the build publishes for a page, such as the benchmark figures as CSV and JSON,
     * listed right after the page. Absent, or empty for a page, lists none.
     */
    dataFiles?: (page: string) => readonly IndexLink[];
}

/** A dated record's age, for a page in a section marked `dated`: the date it gives, its status, or its last change. */
function datedLabel(markdown: string, updatedAt: number | undefined) {
    const date = pageDate(markdown);
    if (date) return `${date.label} ${date.date}`;
    const status = /^Status: (.+)$/m.exec(markdown)?.[1];
    if (status) return `Status: ${status}`;
    return updatedAt === undefined ? '' : `Updated ${new Date(updatedAt).toISOString().slice(0, 10)}`;
}

/**
 * What `/llms.txt` lists, read from the site: the guide's overview groups, then each section in
 * order, the published packages, and an `Optional` section with the sections marked `optional`, the
 * API reference and every other page. A page appears in the first place that lists it, so every
 * page except the landing page and the API reference's own pages appears once.
 */
export function llmsIndex(source: IndexSource): LlmsIndex {
    const pages = new Set(source.pages);
    const listed = new Set<string>();
    const markdown = (page: string) => copySource(source, page);
    const pageOf = (link: string) => routeFiles(pageRoute(link)).find((file) => pages.has(file));

    /**
     * A link to a page, titled and described by the page itself unless the caller gives them, or
     * nothing when the page is already listed. A URL off the site is listed as given.
     */
    const pageLink = (link: string, given: Partial<IndexLink> = {}, dated = false): IndexLink[] => {
        if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return [{ title: given.title ?? link, link, note: given.note ?? '' }];
        const page = pageOf(link);
        if (page === undefined || listed.has(page)) return [];
        listed.add(page);
        const text = markdown(page);
        const copy = pageMarkdown(text, { page, siteUrl: source.siteUrl, markdownPages: pages });
        const summary = given.note || pageSummary(copy);
        const label = dated ? datedLabel(text, source.updatedAt(page)) : '';
        return [
            {
                title: given.title || pageTitle(copy, pageRoute(page) || page),
                link,
                note: label && summary ? `${label}. ${summary}` : label || summary,
                page
            },
            ...(source.dataFiles?.(page) ?? [])
        ];
    };

    const core: IndexSection[] = [];
    const optional: IndexLink[] = [];
    for (const section of source.sections) {
        const groups = source.overviewGroups(section);
        if (groups) {
            for (const group of groups) {
                core.push({
                    title: group.text,
                    links: group.items.flatMap((item) =>
                        pageLink(item.link, { title: item.text, note: item.description })
                    ),
                    fullText: !section.lookup,
                    dir: section.dir
                });
            }
            continue;
        }
        const links = source.sectionLinks(section).flatMap((link) => pageLink(link, {}, section.dated));
        if (section.optional) optional.push(...links);
        else core.push({ title: section.title, links, fullText: !section.lookup, dir: section.dir });
    }
    core.push({
        title: 'Packages',
        links: groupPackages(source.project.packages).flatMap(({ packages }) =>
            packages.map((pkg) => ({ title: pkg.name, link: pkg.reference, note: pkg.description }))
        )
    });
    const rest = source.pages
        .filter((page) => page !== 'index.md' && !page.startsWith('api/'))
        .map((page) => `/${pageRoute(page)}`);
    optional.unshift(...pageLink('/api/').map((link) => ({ ...link, link: API_INDEX })));
    optional.push(...rest.flatMap((link) => pageLink(link)));

    const { project } = source;
    const sectionFiles = fullTextDirs(core).map((dir) => {
        const url = new URL(`${dir}/llms-full.txt`, source.siteUrl).href;
        return `[/${dir}/llms-full.txt](${url})`;
    });
    return {
        name: 'JSPrismarine',
        summary: source.summary,
        details: [
            `Version ${project.version}, released under ${project.license}.`,
            `Accepts Minecraft Bedrock Edition ${minecraftRange(project)}.`,
            `Prebuilt executables for ${platformList(project)}; from source it runs on Node.js ${project.engines.node}.`,
            `Anyone can join the demo server at \`${project.demo.address}\`, port ${project.demo.port}.`,
            ...(sectionFiles.length > 0
                ? [
                      `[/llms-full.txt](${new URL('llms-full.txt', source.siteUrl).href}) holds the text of every page outside Optional; ${sectionFiles.join(', ')} each hold one section's, small enough to read whole.`
                  ]
                : [])
        ],
        sections: [...core, { title: 'Optional', links: optional }]
    };
}

/** The site sections that get a `/<dir>/llms-full.txt`, in the order `/llms.txt` lists them. */
export function fullTextDirs(sections: readonly IndexSection[]) {
    return [
        ...new Set(
            sections.flatMap(({ fullText, dir, links }) =>
                fullText && dir !== undefined && links.some(({ page }) => page !== undefined) ? [dir] : []
            )
        )
    ];
}

/**
 * `/llms-full.txt`: the Markdown copy of each page in the sections marked for it, in the order
 * `/llms.txt` lists them, each under a block giving its URL. A page linked twice, such as once per
 * heading, is written once. Given a `dir`, only the pages of the sections that came from that site
 * section, for its `/<dir>/llms-full.txt`.
 */
export function llmsFullText(
    index: LlmsIndex,
    site: Omit<MarkdownSite, 'outDir'> & Pick<IndexSource, 'sections'>,
    dir?: string
) {
    const { siteUrl } = site;
    const published = markdownPages(site);
    // A lookup section's page stays out even when a guide group lists it, such as the errors overview.
    const lookup = (page: string) => site.sections.some(({ dir, lookup }) => lookup && page.startsWith(`${dir}/`));
    const written = new Set<string>();
    const blocks: string[] = [];
    const included = index.sections.filter(
        ({ fullText, dir: from }) => fullText && (dir === undefined || from === dir)
    );
    for (const { links } of included) {
        for (const { page } of links) {
            if (page === undefined || !published.has(page) || written.has(page) || lookup(page)) continue;
            written.add(page);
            const copy = pageMarkdown(copySource(site, page), {
                page,
                siteUrl,
                markdownPages: published
            });
            blocks.push(`---\nurl: ${pageUrl(page, siteUrl)}\n---\n\n${copy.trim()}\n`);
        }
    }
    return blocks.join('\n');
}

/**
 * The most bytes one section's `/<dir>/llms-full.txt` may hold: about 200,000 tokens at four bytes
 * a token, which a model with a 200k context can still read whole. The whole `/llms-full.txt`
 * passed it on 2026-12-05 and was split by section, so it has no budget of its own. When a section
 * outgrows it, the build fails and a maintainer decides what to split off or move to `Optional`;
 * see `docs/plans/llms-txt.md`.
 */
export const FULL_TEXT_BUDGET = 800_000;

/**
 * `/api/llms.txt`: the API reference's packages by area, in the package directory's order, each at its
 * reference's Markdown copy, which lists the package's classes, functions and types.
 */
export function apiIndex(source: Pick<IndexSource, 'srcDir' | 'pages' | 'generated' | 'project'>): LlmsIndex {
    const { packages } = source.project;
    const intro = source.pages.includes('api/index.md') ? pageSummary(copySource(source, 'api/index.md')) : '';
    return {
        name: 'JSPrismarine API reference',
        summary: intro,
        details: [`Every package is published under the \`${packageScope(packages)}\` scope.`],
        sections: groupPackages(packages).map(({ title, packages: inArea }) => ({
            title,
            links: inArea.map((pkg) => ({ title: pkg.name, link: pkg.reference, note: pkg.description }))
        }))
    };
}

/**
 * Writes `/llms.txt`, `/llms-full.txt`, each section's `/<dir>/llms-full.txt` and `/api/llms.txt`
 * into the built site, and returns what they hold. A section's text over `FULL_TEXT_BUDGET` fails
 * the build before any of the full texts is written.
 */
export function writeLlmsFiles(source: IndexSource & { outDir: string }) {
    const index = llmsIndex(source);
    const options = { siteUrl: source.siteUrl, markdownPages: markdownPages(source) };
    writeFileSync(path.join(source.outDir, 'llms.txt'), llmsText(index, options));
    mkdirSync(path.join(source.outDir, path.dirname(API_INDEX)), { recursive: true });
    writeFileSync(path.join(source.outDir, API_INDEX), llmsText(apiIndex(source), options));
    const full = llmsFullText(index, source);
    const sectionTexts = fullTextDirs(index.sections).map((dir) => {
        const text = llmsFullText(index, source, dir);
        const bytes = Buffer.byteLength(text);
        if (bytes > FULL_TEXT_BUDGET)
            throw new Error(
                `${dir}/llms-full.txt is ${bytes} bytes, over its budget of ${FULL_TEXT_BUDGET}: split the section or move pages to Optional (docs/plans/llms-txt.md).`
            );
        return { dir, text, bytes };
    });
    writeFileSync(path.join(source.outDir, 'llms-full.txt'), full);
    for (const { dir, text } of sectionTexts) {
        mkdirSync(path.join(source.outDir, dir), { recursive: true });
        writeFileSync(path.join(source.outDir, dir, 'llms-full.txt'), text);
    }
    return {
        links: index.sections.reduce((count, { links }) => count + links.length, 0),
        fullTextBytes: Buffer.byteLength(full),
        sectionBytes: Object.fromEntries(sectionTexts.map(({ dir, bytes }) => [dir, bytes]))
    };
}
