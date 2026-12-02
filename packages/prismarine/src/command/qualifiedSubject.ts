/**
 * The form a command's player argument takes to pick one platform, `xbox:Steve`, or one account of
 * a platform by its key, `xbox:2535428842768200`. An offline player's key is their name. `/perms`
 * reads it, and `/op` and `/deop` read it for a name more than one account joined under.
 */
import type { Subject, SubjectKind } from '../identity/Subject';
import { isSubjectKind, subjectKey } from '../identity/Subject';

/** The qualified form that names one account by its key. */
export const qualifiedSubject = (subject: Subject): string => `${subject.kind}:${subjectKey(subject)}`;

/** Splits a qualified target into its kind and name, or undefined for a name without a kind. */
export const splitQualified = (raw: string): { kind: SubjectKind; name: string } | undefined => {
    const colon = raw.indexOf(':');
    if (colon < 0) return undefined;
    const kind = raw.slice(0, colon);
    return isSubjectKind(kind) ? { kind, name: raw.slice(colon + 1) } : undefined;
};
