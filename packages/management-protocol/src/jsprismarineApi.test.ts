import { describe, expect, it } from 'vitest';

import { JSPRISMARINE_API } from './jsprismarineApi';
import { MOJANG_API } from './mojangApi';

describe('JSPRISMARINE_API', () => {
    it('names no component Mojang names, so rpc.discover can hold both', () => {
        const mojang = new Set(Object.keys(MOJANG_API.components.schemas));
        expect(Object.keys(JSPRISMARINE_API.components.schemas).filter((name) => mojang.has(name))).toEqual([]);
    });

    it('keeps every method in the jsprismarine namespace', () => {
        expect(JSPRISMARINE_API.methods.filter(({ name }) => !name.startsWith('jsprismarine:'))).toEqual([]);
    });
});
