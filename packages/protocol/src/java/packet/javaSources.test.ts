import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { NEWEST_JAVA_RELEASE } from '../versions/javaReleases';
import { javaPacketIdIn } from './JavaPacket';
import { JAVA_PACKETS } from './javaPackets';

/**
 * The definitions of packets the newest release lacks, such as the preview's or 26.3's login: a tag resolves in
 * the default release's jar, which lacks their codecs, so they cite them in prose.
 */
const NOT_IN_NEWEST = new Set(
    JAVA_PACKETS.filter((definition) => javaPacketIdIn(NEWEST_JAVA_RELEASE, definition) === undefined).map(
        ({ phase, bound, key }) => `${phase}/${bound}/${key}`
    )
);

/** The `phase/direction/name` path a definition's source gives. */
const PATH = /defineJavaPacket\(\s*'[^']*',\s*'([^']+)'/;

/** The folder of the Java packet definitions, and the chunk packet's beside it. */
const JAVA = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Each definition, as the JSDoc right above it and the name it is exported under. */
const DEFINITION = /(\/\*\*(?:(?!\*\/)[\s\S])*?\*\/)?\s*\nexport const (\w+) = (defineJavaPacket\([^,]*,\s*'[^']+')/g;

describe('Java packet definitions', () => {
    // A tag names the packet's codec in the pinned jar, so the `java.transcriptions` parity family
    // names every packet whose layout a new Java release changed.
    it('each name the codec of the vanilla packet whose layout they copy', () => {
        const untagged = ['packet', 'chunk'].flatMap((folder) =>
            readdirSync(join(JAVA, folder))
                .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && file !== 'JavaPacket.ts')
                .flatMap((file) =>
                    [...readFileSync(join(JAVA, folder, file), 'utf8').matchAll(DEFINITION)]
                        .filter(([, doc]) => doc?.includes('@javaSource ') !== true)
                        .filter(([, , , call]) => !NOT_IN_NEWEST.has(PATH.exec(call ?? '')?.[1] ?? ''))
                        .map(([, , name]) => `${folder}/${file}: ${name}`)
                )
        );
        expect(untagged).toEqual([]);
    });
});
