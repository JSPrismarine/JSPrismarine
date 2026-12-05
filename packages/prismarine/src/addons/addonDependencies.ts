/**
 * The dependencies between a server's addons, read from `addons.json` and the locks. An addon's
 * lock records the addons its `addon.json` declared, by install id and range; each one installs
 * under the key of the addon that has its source and name, or under its name when none does.
 */
import type { AddonRequest, LockedAddon } from './addonFiles';
import { DEFAULT_ADDON_SOURCE, isSourceLock } from './addonFiles';

/** An addon in a source's index. */
export interface AddonId {
    /** The GitHub repository whose index lists it, `<owner>/<repo>`. */
    readonly source: string;
    readonly name: string;
}

/** What `addons.json` asks for and what is locked, or about to be, by key. */
export interface AddonGraph {
    readonly requested: Readonly<Record<string, AddonRequest>>;
    readonly locks: ReadonlyMap<string, LockedAddon>;
}

/** A range an addon has to fall in, and who asks for it. */
export interface AddonRange {
    readonly range: string;
    /** The key of the addon that needs it, or undefined for the addon's own range in `addons.json`. */
    readonly by?: string;
}

/** One addon an installed addon needs. */
export interface AddonEdge {
    /** The install id the dependent's `addon.json` names. */
    readonly id: string;
    readonly range: string;
    /** The key it is, or would be, installed under. */
    readonly key: string;
    /** Whether that key holds another addon, so the dependency cannot install under it. */
    readonly taken: boolean;
}

/** The source and name an install id names; a bare name is one of JSPrismarine's own addons. */
export const addonIdOf = (installId: string): AddonId => {
    const parts = installId.split('/');
    return parts.length === 3
        ? { source: `${parts[0]}/${parts[1]}`, name: parts[2]! }
        : { source: DEFAULT_ADDON_SOURCE, name: installId };
};

/**
 * The key whose lock, or whose request, is the addon of this source and name, if one is. A request
 * counts only for a key with no lock or a lock of that addon: one edited to name another addon
 * before a sync still holds the addon its lock installed.
 */
const keyHolding = ({ requested, locks }: AddonGraph, { source, name }: AddonId): string | undefined => {
    const holds = (locked: LockedAddon): boolean =>
        isSourceLock(locked) && locked.source === source && locked.name === name;
    for (const [key, locked] of [...locks].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
        if (holds(locked)) return key;
    for (const key of Object.keys(requested).sort()) {
        const request = requested[key]!;
        const locked = locks.get(key);
        if (locked !== undefined && !holds(locked)) continue;
        if ('source' in request && request.source === source && (request.name ?? key) === name) return key;
    }
    return undefined;
};

/** The addons the addon under a key needs, as its lock records them, each with its key. */
export const edgesOf = (graph: AddonGraph, key: string): AddonEdge[] =>
    Object.entries(graph.locks.get(key)?.dependencies ?? {}).map(([id, range]) => {
        const addon = addonIdOf(id);
        const held = keyHolding(graph, addon);
        if (held !== undefined) return { id, range, key: held, taken: false };
        const taken = graph.locks.has(addon.name) || Object.hasOwn(graph.requested, addon.name);
        return { id, range, key: addon.name, taken };
    });

/**
 * The keys an addon `addons.json` names needs, directly or through other addons, with those addons
 * themselves: every lock entry outside this set is one nothing asked for.
 */
export const neededKeys = (graph: AddonGraph): Set<string> => {
    const needed = new Set<string>();
    const visit = (key: string): void => {
        if (needed.has(key)) return;
        needed.add(key);
        for (const edge of edgesOf(graph, key)) if (!edge.taken) visit(edge.key);
    };
    for (const key of Object.keys(graph.requested)) visit(key);
    return needed;
};

/** The keys of the locked addons that need the addon under a key, in key order. */
export const dependentsOf = (graph: AddonGraph, key: string): string[] =>
    [...graph.locks.keys()]
        .filter((each) => each !== key && edgesOf(graph, each).some((edge) => !edge.taken && edge.key === key))
        .sort();

/** Every range on the addon under a key: its own in `addons.json`, then each dependent's. */
export const rangesOn = (graph: AddonGraph, key: string): AddonRange[] => {
    const request = Object.hasOwn(graph.requested, key) ? graph.requested[key] : undefined;
    const own: AddonRange[] = request !== undefined && 'source' in request ? [{ range: request.version }] : [];
    return [
        ...own,
        ...dependentsOf(graph, key).flatMap((by) =>
            edgesOf(graph, by)
                .filter((edge) => edge.key === key)
                .map(({ range }) => ({ range, by }))
        )
    ];
};

/** The ranges an addon is asked for, as an error lists them: `tab-list needs ^1.0.0, addons.json gives ~1.2.0`. */
export const describeRanges = (ranges: readonly AddonRange[]): string =>
    ranges
        .map(({ range, by }) => (by === undefined ? `addons.json gives ${range}` : `${by} needs ${range}`))
        .join(', ');

/**
 * A loop in the dependencies of the locked addons that the given ones need, directly or through
 * others, as the keys along it with the first one again at the end, or undefined when there is
 * none. A loop elsewhere among the locks does not count, so it fails only the addons it reaches.
 */
export const findCycle = (graph: AddonGraph, from: readonly string[]): string[] | undefined => {
    const done = new Set<string>();
    const path: string[] = [];
    const visit = (key: string): string[] | undefined => {
        const at = path.indexOf(key);
        if (at !== -1) return [...path.slice(at), key];
        if (done.has(key) || !graph.locks.has(key)) return undefined;
        path.push(key);
        for (const edge of edgesOf(graph, key)) {
            if (edge.taken) continue;
            const cycle = visit(edge.key);
            if (cycle !== undefined) return cycle;
        }
        path.pop();
        done.add(key);
        return undefined;
    };
    for (const key of [...from].sort()) {
        const cycle = visit(key);
        if (cycle !== undefined) return cycle;
    }
    return undefined;
};

/** A loop as an error names it: `a needs b, b needs a`. */
export const describeCycle = (cycle: readonly string[]): string =>
    cycle
        .slice(0, -1)
        .map((key, index) => `${key} needs ${cycle[index + 1]}`)
        .join(', ');
