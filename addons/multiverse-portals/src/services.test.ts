import { describe, expect, it } from 'vitest';

import type { Services } from './services.ts';
import { refusalFrom, RULES_UNAVAILABLE, WORLDS_SERVICE } from './services.ts';

/** A registry with Multiverse's service in it, whose method answers what `refusal` does. */
const withMultiverse = (refusal: () => unknown) => {
    const about = { id: WORLDS_SERVICE.id, version: '1.0.0', pack: 'Multiverse' };
    return {
        list: () => [{ ...about, methods: ['refusal'], patches: [] }],
        get: () => ({ ...about, data: undefined, call: refusal })
    } satisfies Services;
};

describe('asking Multiverse who may enter a world', () => {
    const errors: unknown[] = [];
    const ask = (services: Services | undefined) => refusalFrom(services, '7', 'arena', (error) => errors.push(error));

    it('passes its answer on, and lets everyone in where it is not installed', () => {
        expect(ask(withMultiverse(() => 'arena is full.'))).toBe('arena is full.');
        expect(ask(withMultiverse(() => null))).toBeUndefined();
        expect(ask(undefined)).toBeUndefined();
        const { get } = withMultiverse(() => 'never asked');
        expect(ask({ get, list: () => [] })).toBeUndefined();
        expect(errors).toEqual([]);
    });

    it('keeps the player out while it is installed and fails', () => {
        const failure = new Error('out of range');
        const refusal = ask(
            withMultiverse(() => {
                throw failure;
            })
        );
        expect(refusal).toBe(RULES_UNAVAILABLE);
        expect(errors).toEqual([failure]);
    });
});
