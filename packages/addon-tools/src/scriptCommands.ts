import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

import type { Addon } from './addon';
import type { AddonCommand } from './addonIndex';
import { COMMAND_PERMISSION_LEVELS, parseAddonCommands } from './addonIndex';
import { isRecord } from './isRecord';

/**
 * The commands an addon's scripts register, read by running them. A pack registers its commands in
 * `system.beforeEvents.startup`, often from a loop or a table, so only running the scripts tells
 * which commands they make. The scripts run in a worker thread against a stand-in for every
 * `@minecraft/` module: each export is an object that absorbs any use, `startup` runs once the
 * entry has loaded, and its `customCommandRegistry` records what the scripts register. No other
 * event fires and no world exists, so the scripts do nothing else. A module the stand-in does not
 * cover, such as `@jsprismarine/server`, never finishes loading, so a script that imports it with
 * `import()` waits as it does before the server has loaded it.
 */

/** How long the scripts may take to load and register their commands before the read gives up. */
const TIMEOUT_MS = 10_000;

/** What {@link readAddonCommands} found. */
export type AddonCommandsResult =
    | { readonly commands: readonly AddonCommand[] }
    /** Why the commands could not be read, such as a script that threw while it loaded. */
    | { readonly problem: string };

/** Whether a word is a JavaScript identifier. */
const isIdentifier = (word: string | undefined): word is string =>
    word !== undefined && /^[A-Za-z_$][\w$]*$/.test(word);

/**
 * The names a list between braces binds from its source: `a`, `type b`, `c as d`, and in a
 * destructuring `e: f` and `g = 1`, each the name before any rename.
 */
const namesInBraces = (list: string): string[] =>
    list.split(',').flatMap((item) => {
        const words = item.split(/[\s:=]/).filter((word) => word !== '');
        const name = words[0] === 'type' ? words[1] : words[0];
        return isIdentifier(name) ? [name] : [];
    });

/**
 * The names a script imports from each module it names by a bare specifier. The patterns are
 * linear: each starts at a keyword or a name and matches no stretch two ways, so a script of any
 * shape scans in time proportional to its length.
 */
const importedNames = (sources: Iterable<string>): Map<string, Set<string>> => {
    const names = new Map<string, Set<string>>();
    const add = (specifier: string, name: string) => {
        if (specifier.startsWith('.') || specifier.startsWith('/')) return;
        const set = names.get(specifier) ?? new Set<string>();
        set.add(name);
        names.set(specifier, set);
    };
    for (const source of sources) {
        // `import a, { b as c } from 'x'`, `import * as ns from 'x'` and `export { b } from 'x'`: the
        // clause is everything between the keyword and `from`, bounded so a keyword with no `from`
        // after it scans a fixed stretch. A match inside a comment or a string only adds a name the
        // stand-in exports for nothing.
        for (const [, clause = '', specifier] of source.matchAll(
            /\b(?:import|export)\b([^;'"`]{0,2000}?)\bfrom\s*["']([^"'\n]+)["']/g
        )) {
            if (specifier === undefined) continue;
            const open = clause.indexOf('{');
            const star = clause.indexOf('*');
            const head = clause.slice(0, Math.min(...[open, star, clause.length].filter((at) => at !== -1)));
            const defaultName = head.replace(',', '').trim();
            if (isIdentifier(defaultName) && defaultName !== 'type') add(specifier, 'default');
            if (open !== -1)
                for (const name of namesInBraces(clause.slice(open + 1, clause.indexOf('}', open))))
                    add(specifier, name);
            if (star === -1) continue;
            const namespace = clause
                .slice(star + 1)
                .trim()
                .split(/\s/)
                .at(-1);
            if (!isIdentifier(namespace)) continue;
            // A namespace import exposes what the script reads from it: `ns.member`, and the names
            // a destructuring such as `const { member } = ns` takes.
            const escaped = namespace.replaceAll('$', '\\$');
            for (const [, member] of source.matchAll(new RegExp(`(?<![\\w$])${escaped}\\.([A-Za-z_$][\\w$]*)`, 'g')))
                if (member !== undefined) add(specifier, member);
            for (const [, list = ''] of source.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*=\\s*${escaped}(?![\\w$])`, 'g')))
                for (const name of namesInBraces(list)) add(specifier, name);
        }
    }
    return names;
};

/**
 * The worker's code. It is a string rather than a module of its own so that it runs the same from
 * the sources and from the built package.
 */
const WORKER = String.raw`
const { parentPort, workerData } = require('node:worker_threads');
const { registerHooks } = require('node:module');

const { root, entry, imports, levels } = workerData;
const STUB = 'jsp-addon-stub:';
const PATH = Symbol('path');
const startup = [];

const stub = (path) =>
    new Proxy(function () {}, {
        get(_target, key) {
            if (key === PATH) return path;
            // Not a thenable, so awaiting a stand-in does not wait forever.
            if (key === 'then') return undefined;
            if (key === Symbol.toPrimitive) return () => path.join('.');
            if (typeof key === 'symbol') return undefined;
            return stub([...path, key]);
        },
        apply(_target, _this, args) {
            const name = path.join('.');
            if (name === 'system.beforeEvents.startup.subscribe' && typeof args[0] === 'function') {
                startup.push(args[0]);
                return args[0];
            }
            return stub([...path, '()']);
        },
        construct() {
            return stub([...path, 'new']);
        }
    });
globalThis.__jspAddonStub = (name) => stub([name]);

/** An enum member's name, from a stand-in or the value a script wrote itself. */
const memberName = (value) => (typeof value === 'function' && value[PATH] ? value[PATH].at(-1) : value);

const enums = new Map();
const commands = [];
const parameters = (list, optional) =>
    (Array.isArray(list) ? list : []).map((parameter) => {
        const type = String(memberName(parameter?.type));
        const name = String(parameter?.name ?? '');
        const enumName = parameter?.enumName ?? (type === 'Enum' ? name : undefined);
        const values = type === 'Enum' ? enums.get(enumName) : undefined;
        return { name, type, optional, ...(values ? { values } : {}) };
    });
const registry = {
    registerEnum(name, values) {
        enums.set(String(name), Array.from(values ?? [], String));
    },
    registerCommand(command) {
        const level = memberName(command?.permissionLevel);
        commands.push({
            name: String(command?.name ?? ''),
            description: String(command?.description ?? ''),
            // The server reads a missing level as 0; a name it does not know fails the read.
            permissionLevel: typeof level === 'number' ? level : level === undefined ? 0 : levels.indexOf(level),
            cheatsRequired: command?.cheatsRequired === true,
            parameters: [
                ...parameters(command?.mandatoryParameters, false),
                ...parameters(command?.optionalParameters, true)
            ]
        });
    }
};

registerHooks({
    resolve(specifier, context, next) {
        const bare = !/^(?:\.|\/|[a-z]+:)/.test(specifier);
        if (bare && context.parentURL?.startsWith(root)) return { url: STUB + specifier, shortCircuit: true };
        return next(specifier, context);
    },
    load(url, context, next) {
        if (!url.startsWith(STUB)) return next(url, context);
        const specifier = url.slice(STUB.length);
        if (!specifier.startsWith('@minecraft/'))
            return { format: 'module', source: 'await new Promise(() => {});', shortCircuit: true };
        const lines = (imports[specifier] ?? []).map((name) =>
            name === 'default'
                ? 'export default globalThis.__jspAddonStub("default");'
                : 'export const ' + name + ' = globalThis.__jspAddonStub(' + JSON.stringify(name) + ');'
        );
        return { format: 'module', source: lines.join('\n'), shortCircuit: true };
    }
});

import(entry).then(
    () => {
        try {
            const event = new Proxy({}, {
                get: (_target, key) => (key === 'customCommandRegistry' ? registry : stub(['startup', String(key)]))
            });
            for (const listener of startup) listener(event);
            parentPort.postMessage({ commands });
        } catch (error) {
            parentPort.postMessage({ problem: 'its startup listener threw: ' + String(error) });
        }
    },
    (error) => parentPort.postMessage({ problem: 'its scripts threw while they loaded: ' + String(error) })
);
`;

/** The entry of the addon's script module, from its manifest, which `readAddon` checked. */
const scriptEntry = (addon: Addon): string | undefined => {
    const manifest: unknown = JSON.parse(new TextDecoder().decode(addon.files.get('manifest.json')));
    const modules = isRecord(manifest) && Array.isArray(manifest.modules) ? manifest.modules : [];
    const script = modules.find((module) => isRecord(module) && module.type === 'script');
    return isRecord(script) && typeof script.entry === 'string' ? script.entry : undefined;
};

/** Runs the worker over a folder that holds the addon's scripts, and reads what it posts. */
const runWorker = (root: string, entry: string, imports: Record<string, string[]>): Promise<unknown> =>
    new Promise((resolve) => {
        const worker = new Worker(WORKER, {
            eval: true,
            workerData: {
                root: pathToFileURL(`${root}${path.sep}`).href,
                entry: pathToFileURL(path.join(root, entry)).href,
                imports,
                levels: COMMAND_PERMISSION_LEVELS
            },
            stdout: true,
            stderr: true
        });
        // A guard against a script that never lets startup run, not a measurement.
        const timer = setTimeout(() => {
            resolve({ problem: `its scripts did not finish loading in ${TIMEOUT_MS / 1000} seconds` });
            void worker.terminate();
        }, TIMEOUT_MS);
        const finish = (value: unknown) => {
            clearTimeout(timer);
            resolve(value);
            void worker.terminate();
        };
        worker.once('message', finish);
        worker.once('error', (error) => finish({ problem: `its scripts failed: ${String(error)}` }));
        worker.once('exit', () => finish({ problem: 'its scripts stopped the worker' }));
    });

/**
 * Reads the commands an addon's scripts register in `startup`, in the order they register them.
 * An addon without a script module registers none.
 *
 * @returns The commands, or why they could not be read: a script that threw while it loaded or in
 * `startup`, or that did not finish loading.
 */
export const readAddonCommands = async (addon: Addon): Promise<AddonCommandsResult> => {
    const entry = scriptEntry(addon);
    if (entry === undefined) return { commands: [] };
    const scripts = [...addon.files].filter(([file]) => /\.m?js$/.test(file));
    // The real path, as Node names the scripts it loads: macOS's temporary folder is a link.
    const root = await realpath(await mkdtemp(path.join(tmpdir(), `jsp-addon-commands-${addon.name}-`)));
    try {
        for (const [file, bytes] of scripts) {
            await mkdir(path.dirname(path.join(root, file)), { recursive: true });
            await writeFile(path.join(root, file), bytes);
        }
        const decoder = new TextDecoder();
        const imports = importedNames(scripts.map(([, bytes]) => decoder.decode(bytes)));
        const posted = await runWorker(
            root,
            entry,
            Object.fromEntries([...imports].map(([specifier, names]) => [specifier, [...names]]))
        );
        if (isRecord(posted) && typeof posted.problem === 'string') return { problem: posted.problem };
        const commands = isRecord(posted) ? parseAddonCommands(posted.commands) : undefined;
        return commands === undefined
            ? { problem: 'its scripts registered a command the index cannot hold' }
            : { commands };
    } finally {
        await rm(root, { recursive: true, force: true });
    }
};
