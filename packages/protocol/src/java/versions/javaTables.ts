/**
 * The tables a Java connection names things by: block state ids, the configuration capture, the
 * English the server prints, entity data slots and the static registries. Each release has its
 * own, generated as `versions/<release>/tables.ts`, because a release that adds a block or an item
 * moves the ids of every entry after it.
 *
 * A codec that names a registry entry reads {@link javaTables} rather than a release's module, and
 * a nested codec whose layout changed between releases asks {@link javaWireVersion}, so one codec
 * serves every release: `encodeJavaPacket` and `decodeJavaPacket` run the layout inside
 * {@link withJavaRelease} for the connection's release. A packet's own fields are gated by
 * `layoutAt` instead, as a Bedrock packet's are.
 */
import type * as NEWEST from './newest';
import type { JavaProtocol } from './javaRelease';
import { NEWEST_JAVA_RELEASE } from './javaReleases';

/**
 * A release's tables, under the names `newest.ts` gives the newest release's. The English is any
 * release's set of keys, since an older release kept pinned beside the newest lacks the keys the
 * newest added; code that names a key reads `newest.ts` itself.
 */
export type JavaTables = Omit<typeof NEWEST, 'ENGLISH'> & { readonly ENGLISH: Readonly<Record<string, string>> };

/** The release being encoded or decoded, while a packet is. */
let current: Pick<JavaProtocol, 'protocolVersion' | 'tables'> | undefined;

/**
 * Runs an encode or a decode as a release.
 * @param release - The release the connection speaks.
 * @param run - The encode or decode, which must finish before it returns.
 * @returns What `run` returns.
 */
export const withJavaRelease = <T>(release: Pick<JavaProtocol, 'protocolVersion' | 'tables'>, run: () => T): T => {
    const previous = current;
    current = release;
    try {
        return run();
    } finally {
        current = previous;
    }
};

/**
 * The tables of the packet being encoded or decoded, or the newest release's outside one, as when
 * a test writes a field type on its own.
 * @returns The tables.
 */
export const javaTables = (): JavaTables => (current ?? NEWEST_JAVA_RELEASE).tables;

/**
 * The protocol number of the packet being encoded or decoded, or the newest release's outside one,
 * which a nested codec passes to a gate from `../wire/javaGates`.
 * @returns The number.
 */
export const javaWireVersion = (): number => (current ?? NEWEST_JAVA_RELEASE).protocolVersion;
