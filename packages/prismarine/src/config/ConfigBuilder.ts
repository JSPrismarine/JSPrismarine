import fs from 'node:fs';
import path from 'node:path';

import { parseConfigDocument } from './ConfigDocument';
import type { ConfigDocument, ConfigPath } from './ConfigDocument';
import { toJsonFileContents } from './JsonFile';
import { PrismarineServerErrors } from '@jsprismarine/errors/prismarine/server';

/** What a whole config file holds once parsed: a map from key to whatever the file says. */
export type ConfigData = Record<string, unknown>;

/** Keys that would reach into an object's prototype rather than its own data. */
const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

/** Splits `a.b[0].c` into its segments, list indices as numbers. */
const segmentsOf = (key: string): ConfigPath =>
    (key.match(/[^.[\]]+/g) ?? []).map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));

/**
 * Where a key points in a document.
 *
 * The key is tried literally first, so `server-ip` and a key that happens to contain a dot
 * both still work; only when the file has no such top-level key is it read as a path.
 *
 * @returns The path, or `undefined` for a key that names nothing or reaches into a prototype.
 */
const pathOf = (document: ConfigDocument, key: string): ConfigPath | undefined => {
    if (document.has([key])) return [key];
    const segments = segmentsOf(key);
    if (segments.length === 0) return undefined;
    if (segments.some((segment) => typeof segment === 'string' && UNSAFE_KEYS.has(segment))) return undefined;
    return segments;
};

/**
 * Whether a stored value is the same kind of thing as the default it stands in for: the same
 * `typeof`, and an array only if the default is one. This is what lets a value read from the
 * file take the default's type without a cast.
 */
const sameKindAs = <T>(value: unknown, defaults: T): value is T =>
    typeof value === typeof defaults &&
    Array.isArray(value) === Array.isArray(defaults) &&
    (value === null) === (defaults === null);

/** How a problem names the JSON type of a value: `a string`, `a list`, `true or false` and so on. */
const kindOf = (value: unknown): string => {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'a list';
    switch (typeof value) {
        case 'boolean':
            return 'true or false';
        case 'object':
            return 'a section';
        default:
            return `a ${typeof value}`;
    }
};

/**
 * A JSON config file on disk, read and written one key at a time.
 *
 * Every write goes through a {@link ConfigDocument}, so comments and blank lines in the file
 * survive, and a key written for the first time can carry a comment that explains it. The
 * JSON may hold `//` and `/* *\/` comments and trailing commas.
 */
export class ConfigBuilder {
    private readonly path: string;
    private readonly keyOrder: readonly string[] | undefined;
    /** What {@link ConfigBuilder.getProblems} reports, by key, so a key read twice is named once. */
    private readonly problems = new Map<string, string>();

    /**
     * Opens the file, creating it and its directory when they do not exist yet.
     *
     * @param filePath - The `.json` file to read and write.
     * @param keyOrder - Where a new top-level key is inserted, so the file keeps one order no
     *   matter which part of the server writes a key first.
     * @param initialize - Writes what a file this builder creates starts with, such as its version.
     * @throws Error when the file extension is not `.json`.
     */
    public constructor(
        filePath: string,
        keyOrder?: readonly string[],
        initialize?: (document: ConfigDocument) => void
    ) {
        const parsed = path.parse(filePath);
        if (parsed.ext.toLowerCase() !== '.json') {
            throw new PrismarineServerErrors.UnsupportedConfigType();
        }

        this.keyOrder = keyOrder;
        if (!fs.existsSync(parsed.dir)) fs.mkdirSync(parsed.dir, { recursive: true });
        const created = !fs.existsSync(filePath);
        if (created) fs.writeFileSync(filePath, '{}\n', 'utf8');

        this.path = filePath;
        if (created && (initialize !== undefined || path.basename(filePath) === 'config.json')) {
            const document = this.read();
            initialize?.(document);
            this.write(document);
        }
    }

    /**
     * Get path to the config file on the filesystem.
     *
     * @returns {string} the path to the config file
     */
    public getPath(): string {
        return this.path;
    }

    /**
     * Reads the file as a document.
     *
     * A file that does not parse is an error, named after the file, rather than an empty
     * config: writing defaults over a file with a typo in it would erase the rest of it.
     */
    private read(): ConfigDocument {
        const raw = fs.readFileSync(this.path, 'utf8');
        try {
            return parseConfigDocument(raw, this.keyOrder);
        } catch (error: unknown) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new PrismarineServerErrors.ConfigNotReadable({ path: this.path, detail }, { cause: error });
        }
    }

    private write(document: ConfigDocument): void {
        fs.writeFileSync(this.path, toJsonFileContents(this.path, document), 'utf8');
    }

    /**
     * Get a config value from a key, writing the default to the file when the key is absent.
     *
     * A stored value of a different kind than the default (a string where a number is
     * expected, say) is ignored in favor of the default, and the file is left alone;
     * {@link ConfigBuilder.getProblems} names it.
     *
     * @param key - the config key
     * @param defaults - the value to use, and persist, when the key is missing
     * @param comment - written above the key in the file when the default is persisted
     */
    public get<T>(key: string, defaults: T, comment?: string): T;
    /**
     * Get a config value from a key, or `undefined` when the key is absent.
     *
     * @param key - the config key
     */
    public get(key: string): unknown;
    /** Shared body of the two `get` overloads above; only they are callable. */
    public get<T>(key: string, defaults?: T, comment?: string): unknown {
        const document = this.read();
        const target = pathOf(document, key);
        const stored = target === undefined ? undefined : document.get(target);
        if (defaults === undefined) return stored;

        if (stored === undefined) {
            if (target !== undefined) {
                document.set(target, defaults, comment);
                this.write(document);
            }
            return defaults;
        }

        if (sameKindAs(stored, defaults)) return stored;
        this.reportWrongKind(key, stored, defaults);
        return defaults;
    }

    /**
     * Records that a stored value is not of the kind the server reads, for
     * {@link ConfigBuilder.getProblems}. {@link ConfigBuilder.get} calls it for a value it
     * replaces with the default; a caller that checks a value's kind itself calls it the same way.
     *
     * @param key - the config key
     * @param stored - the value the file holds
     * @param expected - a value of the kind the server reads, such as the default
     */
    public reportWrongKind(key: string, stored: unknown, expected: unknown): void {
        const wanted = kindOf(expected);
        this.problems.set(
            key,
            `${key} in ${path.basename(this.path)} is ${kindOf(stored)}, not ${wanted}, so the server uses the default. Change it to ${wanted}, or remove it.`
        );
    }

    /**
     * The values this builder has read that it could not use, one sentence each, in the order
     * it first read them. The file keeps them; the server reads the default instead.
     */
    public getProblems(): readonly string[] {
        return [...this.problems.values()];
    }

    /**
     * Sets a key - value pair in config.
     *
     * @param key - the config key
     * @param value - the value to store
     * @param comment - written above the key when the key is new; an existing key keeps its own
     * @returns true if the value was set successfully
     */
    public set(key: string, value: unknown, comment?: string): boolean {
        const document = this.read();
        const target = pathOf(document, key);
        if (target === undefined) return false;

        try {
            document.set(target, value, comment);
            this.write(document);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Check if config value exists.
     *
     * @param key - the config key
     * @returns true if the config contains that key
     */
    public has(key: string): boolean {
        const document = this.read();
        const target = pathOf(document, key);
        return target !== undefined && document.has(target);
    }

    /**
     * Renames a top-level key in the file, keeping its value, position and comments.
     *
     * @param key - the key the file has
     * @param to - its new name
     * @returns true if the key was there to rename
     */
    public rename(key: string, to: string): boolean {
        const document = this.read();
        if (!document.rename(key, to)) return false;
        this.write(document);
        return true;
    }

    /**
     * Delete a config value, and the comment above it.
     *
     * @param key - the config key
     * @returns true if the key was there to delete
     */
    public del(key: string): boolean {
        const document = this.read();
        const target = pathOf(document, key);
        if (target === undefined || !document.delete(target)) return false;

        this.write(document);
        return true;
    }
}
