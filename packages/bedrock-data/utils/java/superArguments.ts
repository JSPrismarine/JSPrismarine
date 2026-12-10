/**
 * Fills the `super(...)` calls of a Java dumper's probe classes in from the constructors of the
 * release it compiles against.
 *
 * The dumpers subclass Mojang's classes, such as `ServerLevel`, and allocate the subclasses
 * without running a constructor, so their `super` calls never execute. They still have to compile,
 * and the constructors change shape between releases (26.4 added a `long` to `MinecraftServer`'s
 * and dropped parameters from `Level`'s and `ServerLevel`'s). Reading each signature from the jar
 * with `javap` keeps one dumper source compiling against every pinned release.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

/** The value a constructor argument of a primitive type takes in a call that never runs. */
const PRIMITIVE_ZERO: Readonly<Record<string, string>> = {
    boolean: 'false',
    byte: '(byte) 0',
    short: '(short) 0',
    char: "'\\0'",
    int: '0',
    long: '0L',
    float: '0F',
    double: '0D'
};

/** Splits a `javap` parameter list on its top-level commas, leaving those inside generics alone. */
const splitParameters = (list: string): string[] => {
    const parameters: string[] = [];
    let depth = 0;
    let current = '';
    for (const character of list) {
        if (character === '<') depth++;
        if (character === '>') depth--;
        if (character === ',' && depth === 0) {
            parameters.push(current.trim());
            current = '';
        } else {
            current += character;
        }
    }
    if (current.trim() !== '') parameters.push(current.trim());
    return parameters;
};

/**
 * A `javap` parameter type with its generic arguments removed, so `Map<K, List<V>>` becomes `Map`.
 *
 * It tracks bracket depth rather than matching `<.*>`: a greedy match would turn
 * `Outer<A>.Inner<B>` into `Outer`, where erasure gives `Outer.Inner`.
 */
const eraseGenerics = (type: string): string => {
    let depth = 0;
    let erased = '';
    for (const character of type) {
        if (character === '<') depth++;
        else if (character === '>') depth = Math.max(0, depth - 1);
        else if (depth === 0) erased += character;
    }
    return erased;
};

/**
 * The argument list for a probe's `super(...)` call, built from the constructor `javap` finds in
 * the jar: each argument is a typed `null` or a primitive zero, cast so the call names exactly one
 * overload.
 *
 * @param jdkHome - The JDK whose `javap` reads the jar.
 * @param serverJar - The unpacked server jar of the release the dumper compiles against.
 * @param className - The superclass, fully qualified.
 */
export const superArguments = (jdkHome: string, serverJar: string, className: string): string => {
    const listing = execFileSync(path.join(jdkHome, 'bin/javap'), ['-protected', '-cp', serverJar, className], {
        encoding: 'utf8'
    });
    const constructor = listing
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.includes(` ${className}(`));
    if (constructor === undefined) throw new Error(`javap found no constructor for ${className}`);
    const list = constructor.slice(constructor.indexOf('(') + 1, constructor.lastIndexOf(')'));
    return splitParameters(list)
        .map((parameter) => {
            const erased = eraseGenerics(parameter).replaceAll('$', '.');
            return PRIMITIVE_ZERO[erased] ?? `(${erased}) null`;
        })
        .join(', ');
};

/**
 * Replaces each placeholder in a dumper's source with the `super(...)` arguments of its class.
 *
 * @param source - The dumper's Java source.
 * @param placeholders - Each placeholder, such as `JSP_SUPER_ARGUMENTS_SERVER_LEVEL`, with the
 *   fully qualified class whose constructor fills it.
 */
export const fillSuperArguments = (
    jdkHome: string,
    serverJar: string,
    source: string,
    placeholders: Readonly<Record<string, string>>
): string => {
    let filled = source;
    for (const [placeholder, className] of Object.entries(placeholders)) {
        if (!filled.includes(placeholder)) continue;
        filled = filled.replaceAll(placeholder, superArguments(jdkHome, serverJar, className));
    }
    return filled;
};
