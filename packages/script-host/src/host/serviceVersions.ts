/**
 * The versions of `@jsprismarine/services`: a provider's `MAJOR.MINOR.PATCH`, and the subset of
 * npm's range grammar a consumer asks with. Prerelease and build parts are left out, since no pack
 * provides a prerelease service yet.
 */
import { ScriptHostErrors } from '@jsprismarine/errors/script-host';

/** A version as its three numbers. */
export type ServiceVersion = readonly [major: number, minor: number, patch: number];

/** One bound of a range: at least the version, or below it. */
interface Comparator {
    readonly op: '>=' | '<';
    readonly version: ServiceVersion;
}

/** A parsed range: alternatives, any of which matches, each a list of bounds that all must hold. */
export type ServiceRange = readonly (readonly Comparator[])[];

/** A whole number as a version writes it, without leading zeros. */
const NUMBER = /^(?:0|[1-9]\d*)$/;

/**
 * Whether a part of a version is a number that survives the step past it. A part above
 * `Number.MAX_SAFE_INTEGER` rounds, so `1.0.9007199254740992` would sit between equal bounds.
 */
const isPart = (part: string): boolean => NUMBER.test(part) && Number.isSafeInteger(Number(part));

/** A part of a partial version that stands for any number. */
const WILDCARD = /^[xX*]$/;

/** The operators a comparator may start with, longest first so `>=` is not read as `>`. */
const OPERATOR = /^(\^|~|>=|<=|>|<|=)?(.*)$/;

/** An operator written apart from its version, as in `>= 1.2`. */
const BARE_OPERATOR = /^(?:>=|<=|>|<|=|\^|~)$/;

/** A comparator no version passes, for `>*` and `<*`. */
const NOTHING: Comparator = { op: '<', version: [0, 0, 0] };

/**
 * Reads a provider's version.
 * @returns Its three numbers, or undefined when it is not `MAJOR.MINOR.PATCH`.
 */
export const parseServiceVersion = (text: string): ServiceVersion | undefined => {
    const parts = text.split('.');
    if (parts.length !== 3 || !parts.every(isPart)) return undefined;
    const [major = 0, minor = 0, patch = 0] = parts.map(Number);
    return [major, minor, patch];
};

/** Orders two versions: negative when `a` is lower, zero when equal, positive when higher. */
const compare = (a: ServiceVersion, b: ServiceVersion): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/**
 * The numbers a partial version gives, up to the first wildcard; none for `*` or nothing.
 * @param word - The comparator the version came from, which a refusal names.
 */
const partialOf = (text: string, word: string, fail: (problem: string) => never): number[] => {
    if (text === '') return [];
    const parts = text.split('.');
    if (parts.length > 3) fail(`${word} is not a version`);
    const known: number[] = [];
    let wild = false;
    for (const part of parts) {
        if (WILDCARD.test(part)) wild = true;
        else if (!wild && isPart(part)) known.push(Number(part));
        else fail(`${word} is not a version`);
    }
    return known;
};

/** A partial version with its missing parts zero. */
const filled = (known: readonly number[]): ServiceVersion => [known[0] ?? 0, known[1] ?? 0, known[2] ?? 0];

/** The version just past every version a partial one stands for: `1.2` gives `1.3.0`. */
const pastPartial = (known: readonly number[]): ServiceVersion => {
    const [major = 0, minor = 0, patch = 0] = known;
    if (known.length === 1) return [major + 1, 0, 0];
    if (known.length === 2) return [major, minor + 1, 0];
    return [major, minor, patch + 1];
};

/** The bounds one comparator stands for. */
const comparatorBounds = (op: string | undefined, known: readonly number[]): Comparator[] => {
    const lower: Comparator = { op: '>=', version: filled(known) };
    if (known.length === 0) return op === '>' || op === '<' ? [NOTHING] : [];
    switch (op) {
        case '^': {
            const [major = 0, minor = 0, patch = 0] = known;
            let upper: ServiceVersion;
            if (major > 0 || known.length === 1) upper = [major + 1, 0, 0];
            else if (known.length === 2 || minor > 0) upper = [0, minor + 1, 0];
            else upper = [0, 0, patch + 1];
            return [lower, { op: '<', version: upper }];
        }
        case '~':
            return [lower, { op: '<', version: pastPartial(known.slice(0, 2)) }];
        case '>=':
            return [lower];
        case '>':
            return [{ op: '>=', version: pastPartial(known) }];
        case '<':
            return [{ op: '<', version: filled(known) }];
        case '<=':
            return [{ op: '<', version: pastPartial(known) }];
        default:
            return [lower, { op: '<', version: pastPartial(known) }];
    }
};

/**
 * Reads a consumer's version range. An empty range is `*`.
 * @throws {TypeError} `ServiceRange` for a range that does not parse.
 */
export const parseRange = (range: string): ServiceRange => {
    const fail = (problem: string): never => {
        throw new ScriptHostErrors.ServiceRange({ range, problem });
    };
    const alternatives = range.split('||').map((alternative) => alternative.trim());
    if (alternatives.length > 1 && alternatives.some((alternative) => alternative === '')) {
        fail('an alternative is empty');
    }
    return alternatives.map((alternative) => {
        const words = alternative.split(/\s+/).filter((word) => word !== '');
        const bounds: Comparator[] = [];
        for (let index = 0; index < words.length; index++) {
            let word = words[index] ?? '';
            if (BARE_OPERATOR.test(word)) {
                const next = words[index + 1];
                if (next === undefined) fail(`${word} names no version`);
                word += next;
                index++;
            }
            const [, op, rest = ''] = OPERATOR.exec(word) ?? [];
            bounds.push(...comparatorBounds(op, partialOf(rest, word, fail)));
        }
        return bounds;
    });
};

/** Whether a version falls in a range. */
export const matchesRange = (version: ServiceVersion, range: ServiceRange): boolean =>
    range.some((bounds) =>
        bounds.every(({ op, version: bound }) =>
            op === '>=' ? compare(version, bound) >= 0 : compare(version, bound) < 0
        )
    );
