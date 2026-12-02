import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { GENERATED_DEFAULT_JAVA_DATA_TARGET } from '../../../packs/src/defaultJavaDataTarget.ts';
import { readGeneratedJavaVersion } from '../../src/sources.ts';
import { JAVA_TARGET_MODULE, javaTargetSource } from './javaTarget.ts';
import { packageDir, worldgenCachePaths } from './worldgen-cache.ts';

// This package's own manifest, parsed JSON.
const { defaultVersion } = (
    JSON.parse(readFileSync(join(packageDir, 'sources.json'), 'utf8')) as { javaServer: { defaultVersion: string } }
).javaServer;
const datapack = worldgenCachePaths(defaultVersion).datapack;

describe('the loader default target', () => {
    it('is the release sources.json names as the default', () => {
        expect(GENERATED_DEFAULT_JAVA_DATA_TARGET.release).toBe(defaultVersion);
    });

    it.skipIf(!existsSync(join(datapack, 'version.json')))(
        "is what dump:java-target writes from the default's version.json",
        () => {
            const version = readGeneratedJavaVersion(datapack);
            expect(version).toBeDefined();
            expect(readFileSync(JAVA_TARGET_MODULE, 'utf8')).toBe(javaTargetSource(version!));
        }
    );

    it('carries the format and data version it is given', () => {
        const source = javaTargetSource({
            release: '26.4',
            javaVersion: 25,
            dataPackFormat: [128, 2],
            dataVersion: 5140
        });

        expect(source).toContain("release: '26.4',");
        expect(source).toContain('format: [128, 2],');
        expect(source).toContain('dataVersion: 5140');
    });
});
