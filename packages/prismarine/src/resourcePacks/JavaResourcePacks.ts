/**
 * The Java resource packs the server offers Java clients: each installed addon's Bedrock resource
 * packs converted into a Java pack of its own by `@jsprismarine/java-packs`, or into one pack per
 * `java-resource-pack-merge` entry, and one more pack for the custom items and blocks every addon
 * draws, with the translations every addon holds. Only a pack that changes what a Java client
 * shows is offered, and translations alone do not: the content pack goes out only when a custom
 * item or block draws with it. Each is kept on disk by a key of what went into it and served by the SHA-1 a client
 * downloads it by.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type {
    BedrockResourcePack,
    ConvertedJavaPack,
    JavaBorrowedBlock,
    JavaCustomItem,
    JavaPackContent,
    JavaPackMetadata,
    JavaPackTarget
} from '@jsprismarine/java-packs/convert';
import {
    convertCustomContent,
    convertResourcePacks,
    JAVA_PACK_CONVERTER_VERSION
} from '@jsprismarine/java-packs/convert';
import { isPng } from '@jsprismarine/java-packs/image';
import { javaLanguageOf } from '@jsprismarine/java-packs/lang';
import { changesJavaClients, drawsCustomContent, texturesDrawnBy } from '@jsprismarine/java-packs/usage';
import { readZip, writeZip } from '@jsprismarine/packs/zip';

import { SerialQueue } from '../utils/serialQueue';
import type { JavaPackMerge } from './javaPackMerges';
import { mergeIndexOf } from './javaPackMerges';
import type { ServedResourcePack } from './ServedResourcePacks';

/** One converted pack, as a Java client is offered it. */
export interface JavaResourcePack {
    /** The id `Add Resource Pack` names it by, made from the key so it is the same on every start. */
    readonly id: string;
    /** The key of what went into it, which names its file in the cache. */
    readonly key: string;
    /**
     * What the pack holds, which stays the same as its addons change: `addon:<key>` for an addon's
     * own pack, `merge:<n>` for the nth `java-resource-pack-merge` entry, and `content` for the
     * custom content pack.
     */
    readonly slot: string;
    /** Its SHA-1 in lowercase hexadecimal, which the client checks the download against. */
    readonly sha1: string;
    readonly bytes: Uint8Array;
}

/** What a {@link JavaResourcePacks} needs. */
export interface JavaResourcePacksOptions {
    /** The Bedrock packs the server offers, top first; a new list means they changed. */
    readonly bedrock: () => Promise<readonly ServedResourcePack[]>;
    /** The custom items the content pack draws; none when absent. */
    readonly items?: () => readonly JavaCustomItem[];
    /** The vanilla blocks custom blocks borrow states of; none when absent. */
    readonly blocks?: () => readonly JavaBorrowedBlock[];
    /** The `java-resource-pack-merge` setting; no merges when absent. */
    readonly merges?: () => readonly JavaPackMerge[];
    /** Reads a merge's icon, by its path as the setting gives it; undefined for one it cannot. */
    readonly readIcon?: (file: string) => Promise<Uint8Array | undefined>;
    /** The Java release the packs are for. */
    readonly target: JavaPackTarget;
    /** The folder converted packs are kept in. */
    readonly cacheDirectory: string;
    readonly log: { info(message: string): void; debug(message: string): void; warn?(message: string): void };
}

/** A UUID's spelling of the first 128 bits of a hexadecimal key. */
const uuidOf = (hex: string): string =>
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;

const byString =
    <T>(of: (value: T) => string) =>
    (a: T, b: T): number =>
        of(a) < of(b) ? -1 : of(a) > of(b) ? 1 : 0;

/** What the content pack draws, in a fixed order, as the key and the build read it. */
const sortedContent = (items: readonly JavaCustomItem[], blocks: readonly JavaBorrowedBlock[]): JavaPackContent => ({
    items: [...items].sort(byString(({ model }) => model)),
    blocks: [...blocks]
        .sort(byString(({ block }) => block))
        .map((block) => ({ ...block, states: [...block.states].sort(byString(({ variant }) => variant)) }))
});

const sha256 = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex');

/**
 * The key of one pack's conversion: what its bytes follow from. That is the converter's version,
 * the target pack format and the SHA-256 of each Bedrock pack it holds, in stack order, then its
 * name and icon for a merged pack, or the custom content for the content pack.
 */
export const javaPackKey = (
    target: JavaPackTarget,
    bedrock: readonly Pick<ServedResourcePack, 'sha256'>[],
    extra: unknown = null
): string =>
    sha256(
        JSON.stringify([
            JAVA_PACK_CONVERTER_VERSION,
            target.format,
            bedrock.map(({ sha256: hash }) => hash.toString('hex')),
            ...(extra === null ? [] : [extra])
        ])
    );

/** One pack to build: what it holds, how it names itself, and how it converts. */
interface PackPlan {
    readonly slot: string;
    readonly key: string;
    /** Converts the pack, from the stack's files. */
    convert(files: ReadonlyMap<ServedResourcePack, BedrockResourcePack>): ConvertedJavaPack;
}

/** The Bedrock packs of an addon or a merge, top first, and the merge that holds them, if any. */
interface PackGroup {
    readonly slot: string;
    readonly packs: ServedResourcePack[];
    readonly merge?: { readonly index: number; readonly settings: JavaPackMerge };
}

/**
 * The served packs in groups, one per addon or merge, ordered as their highest pack is in the
 * stack: a merged pack takes the place of its highest addon.
 */
const groupsOf = (served: readonly ServedResourcePack[], merges: readonly JavaPackMerge[]): PackGroup[] => {
    const groups = new Map<string, PackGroup>();
    for (const pack of served) {
        const index = mergeIndexOf(merges, pack.key);
        const slot = index === undefined ? `addon:${pack.key}` : `merge:${index}`;
        let group = groups.get(slot);
        if (group === undefined) {
            const settings = index === undefined ? undefined : merges[index];
            group =
                index === undefined || settings === undefined
                    ? { slot, packs: [] }
                    : { slot, packs: [], merge: { index, settings } };
            groups.set(slot, group);
        }
        group.packs.push(pack);
    }
    return [...groups.values()];
};

/**
 * The converted packs for the current Bedrock packs and custom content, built when either changes.
 * A build first looks for each pack in the cache folder, so a restart with the same addons converts
 * nothing and serves the same bytes, whose SHA-1 a returning client already has, and an addon whose
 * packs did not change keeps its pack when another one is installed.
 *
 * Every pack built while the server runs stays to be served, for a client that was offered it and
 * is still downloading it, and so does every pack a build left out for changing nothing, so the next
 * build reads it rather than converting it again; every other file in the folder goes when a
 * build finishes.
 */
export class JavaResourcePacks {
    private readonly options: JavaResourcePacksOptions;
    private built?: {
        readonly from: readonly ServedResourcePack[];
        /** The custom content and the merges, as JSON. */
        readonly settings: string;
        readonly packs: Promise<readonly JavaResourcePack[]>;
    };
    /** Every pack a build gave, by SHA-1. */
    private readonly bySha1 = new Map<string, JavaResourcePack>();
    /** How many packs builds converted, rather than finding them in the cache. */
    private conversionCount = 0;
    /** The cache files of the packs builds gave that change nothing, which no client is offered. */
    private readonly unused = new Set<string>();
    /** Every addon's English text by its translation key, from the last build's content pack. */
    private english: ReadonlyMap<string, string> = new Map();
    private readonly builds = new SerialQueue();

    public constructor(options: JavaResourcePacksOptions) {
        this.options = options;
    }

    /** How many packs this converted, rather than reading them from the cache. */
    public get conversions(): number {
        return this.conversionCount;
    }

    /**
     * The packs to offer now, in the order a client is pushed them: bottom first, so the top of
     * the Bedrock stack goes last, and the custom content pack after them all. Empty when no addon
     * has a resource pack. A build that failed, such as one whose cache write the disk refused, is
     * not kept, so the next call builds again.
     */
    public async current(): Promise<readonly JavaResourcePack[]> {
        const from = await this.options.bedrock();
        const content = sortedContent(this.options.items?.() ?? [], this.options.blocks?.() ?? []);
        const merges = this.options.merges?.() ?? [];
        const settings = JSON.stringify([content, merges]);
        if (this.built?.from !== from || this.built.settings !== settings) {
            // One build at a time, so one build's pruning never deletes the file another is writing.
            const packs = this.builds.run(() => this.build(from, content, merges));
            const built = { from, settings, packs };
            this.built = built;
            packs.catch(() => {
                if (this.built === built) this.built = undefined;
            });
        }
        return this.built.packs;
    }

    /**
     * The English text an addon gives a translation key, from the packs the last build converted,
     * or undefined for a key no addon has. A Java client that was offered no pack holding the key
     * shows this text instead, so it reaches a player whether or not the key's pack is offered.
     * @param key - The Bedrock translation key.
     */
    public addonTextOf(key: string): string | undefined {
        return this.english.get(key);
    }

    /** A pack a build gave, by its SHA-1. */
    public find(sha1: string): JavaResourcePack | undefined {
        return this.bySha1.get(sha1.toLowerCase());
    }

    /** What each pack holds and how it converts, in push order. */
    private async plan(
        bedrock: readonly ServedResourcePack[],
        content: JavaPackContent,
        merges: readonly JavaPackMerge[]
    ): Promise<PackPlan[]> {
        const { target } = this.options;
        const plans: PackPlan[] = [];
        for (const group of groupsOf(bedrock, merges).reverse()) {
            let metadata: JavaPackMetadata = {};
            let extra: unknown = null;
            if (group.merge !== undefined) {
                const { name, description, icon: iconFile } = group.merge.settings;
                const title = name ?? [...new Set(group.packs.map(({ key }) => key))].join(', ');
                const icon = iconFile === undefined ? undefined : await this.icon(iconFile);
                metadata = {
                    description: description === undefined ? title : `${title}\n${description}`,
                    ...(icon === undefined ? {} : { icon })
                };
                extra = [metadata.description, icon === undefined ? null : sha256(icon)];
            }
            plans.push({
                slot: group.slot,
                key: javaPackKey(target, group.packs, extra),
                convert: (files) =>
                    convertResourcePacks(
                        group.packs.map((pack) => files.get(pack)!),
                        target,
                        {},
                        metadata
                    )
            });
        }
        // Always planned; a build drops it when no custom item or block draws with it.
        plans.push({
            slot: 'content',
            key: javaPackKey(target, bedrock, ['content', content]),
            convert: (files) =>
                convertCustomContent(
                    bedrock.map((pack) => files.get(pack)!),
                    target,
                    content
                )
        });
        return plans;
    }

    /** A merge's icon, or undefined, with a warning, for one that does not read as a PNG. */
    private async icon(file: string): Promise<Uint8Array | undefined> {
        const read = await (this.options.readIcon ?? (async (at: string) => new Uint8Array(await readFile(at))))(
            file
        ).catch(() => undefined);
        const png = read !== undefined && isPng(read);
        if (!png) this.options.log.warn?.(`${file}, a java-resource-pack-merge icon, is not a PNG the server can read`);
        return png ? read : undefined;
    }

    private async build(
        served: readonly ServedResourcePack[],
        content: JavaPackContent,
        merges: readonly JavaPackMerge[]
    ): Promise<readonly JavaResourcePack[]> {
        const { cacheDirectory, target, log } = this.options;
        // An encrypted pack's files are ciphertext, which only a Bedrock client holding its key reads.
        for (const { name, contentKey } of served)
            if (contentKey !== '') log.info(`${name} is encrypted, so Java clients do not get it`);
        const bedrock = served.filter(({ contentKey }) => contentKey === '');
        const built: { readonly plan: PackPlan; readonly bytes: Uint8Array }[] = [];
        // Read once, by the first pack that has to convert.
        let files: Map<ServedResourcePack, BedrockResourcePack> | undefined;
        for (const plan of bedrock.length === 0 ? [] : await this.plan(bedrock, content, merges)) {
            const file = path.join(cacheDirectory, `${plan.key}.zip`);
            let bytes: Uint8Array | undefined = await readFile(file).then(
                (read) => new Uint8Array(read),
                () => undefined
            );
            if (bytes === undefined) {
                files ??= new Map(bedrock.map((pack) => [pack, { name: pack.name, files: readZip(pack.bytes) }]));
                const converted = plan.convert(files);
                for (const { pack, converted: counts, notes } of converted.report) {
                    log.info(
                        `Converted ${pack} for Java ${target.release}: ${counts.textures} textures, ${counts.vanillaOverrides} of Java's retextured, ${counts.languages} languages, ${counts.sounds} sounds, ${counts.items} custom items, ${counts.blocks} custom block models; ${notes.length} things left out or changed`
                    );
                    for (const { path: where, outcome, reason } of notes)
                        log.debug(`${pack}: ${outcome} ${where}: ${reason}`);
                }
                bytes = writeZip(converted.files);
                await mkdir(cacheDirectory, { recursive: true });
                // Through a file beside it, so a reader never sees half a pack.
                const partial = `${file}.partial`;
                await writeFile(partial, bytes);
                await rename(partial, file);
                this.conversionCount++;
            }
            built.push({ plan, bytes });
        }
        // Only the packs that change what a Java client shows are offered: the content pack when a
        // custom item or block draws with it, and an addon's when it replaces a vanilla texture or font, or holds a
        // texture the content draws. The rest stay in the cache, so the next build reads them.
        const filesOf = built.map(({ bytes }) => readZip(bytes));
        const contentAt = built.findIndex(({ plan }) => plan.slot === 'content');
        const drawn = contentAt === -1 ? new Set<string>() : texturesDrawnBy(filesOf[contentAt]!);
        this.english = contentAt === -1 ? new Map() : javaLanguageOf(filesOf[contentAt]!, 'en_us');
        const packs: JavaResourcePack[] = [];
        for (const [index, { plan, bytes }] of built.entries()) {
            const files = filesOf[index]!;
            const used = plan.slot === 'content' ? drawsCustomContent(files) : changesJavaClients(files, drawn);
            if (!used) {
                this.unused.add(`${plan.key}.zip`);
                log.info(
                    plan.slot === 'content'
                        ? 'Java clients get no custom content pack: no custom item or block draws with it'
                        : `Java clients get no pack for ${plan.slot.slice(plan.slot.indexOf(':') + 1)}: it changes nothing they show`
                );
                continue;
            }
            const pack: JavaResourcePack = {
                id: uuidOf(plan.key),
                key: plan.key,
                slot: plan.slot,
                sha1: createHash('sha1').update(bytes).digest('hex'),
                bytes
            };
            this.bySha1.set(pack.sha1, pack);
            packs.push(pack);
        }
        await this.prune();
        return packs;
    }

    /**
     * Deletes every converted pack in the cache folder that no build of this run gave, and any
     * partial file a crashed run left. It runs inside a build, which no other build runs beside.
     */
    private async prune(): Promise<void> {
        const kept = new Set([...[...this.bySha1.values()].map(({ key }) => `${key}.zip`), ...this.unused]);
        const entries = await readdir(this.options.cacheDirectory).catch(() => []);
        for (const entry of entries) {
            if (!kept.has(entry)) await rm(path.join(this.options.cacheDirectory, entry), { force: true });
        }
    }
}
