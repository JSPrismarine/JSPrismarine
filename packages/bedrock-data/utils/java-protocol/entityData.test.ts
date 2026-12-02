import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { pinnedServerJar } from '../java-goals/run.ts';
import { entityDataFromJar, entityDataSource, releaseDir } from './entityData.ts';

const jar = await pinnedServerJar();

describe('entityData.json', () => {
    it('writes one line for the serializers and one for each class and type', () => {
        expect(
            entityDataSource({
                serializers: ['BYTE', 'POSE'],
                classes: { Entity: [{ name: 'Entity.DATA_SHARED_FLAGS_ID', serializer: 0 }] },
                types: { 'minecraft:pig': ['Entity'] }
            })
        ).toBe(
            [
                '{',
                '    "serializers": ["BYTE","POSE"],',
                '    "classes": {',
                '        "Entity": [{"name":"Entity.DATA_SHARED_FLAGS_ID","serializer":0}]',
                '    },',
                '    "types": {',
                '        "minecraft:pig": ["Entity"]',
                '    }',
                '}',
                ''
            ].join('\n')
        );
    });

    it.skipIf(!jar.exists)('matches what the pinned jar holds', () => {
        expect(entityDataFromJar(readFileSync(jar.path))).toBe(
            readFileSync(join(releaseDir(jar.version), 'entityData.json'), 'utf8')
        );
    });
});
