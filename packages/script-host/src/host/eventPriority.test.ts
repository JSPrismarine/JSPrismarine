import { describe, expect, it } from 'vitest';

import type { EventPriority } from './eventPriority';
import { byPriority, isEventPriority, recordEventData } from './eventPriority';

describe('byPriority', () => {
    it('puts lower priorities first and monitor last, keeping the given order within one priority', () => {
        const entries: { name: string; priority: EventPriority }[] = [
            { name: 'a', priority: 'monitor' },
            { name: 'b', priority: 'normal' },
            { name: 'c', priority: 'highest' },
            { name: 'd', priority: 'normal' },
            { name: 'e', priority: 'lowest' }
        ];

        expect(byPriority(entries).map(({ name }) => name)).toEqual(['e', 'b', 'd', 'c', 'a']);
        expect(entries[0]?.name).toBe('a');
    });

    it('accepts only the priorities the module names', () => {
        expect(['lowest', 'monitor', 'urgent', 3, undefined].map(isEventPriority)).toEqual([
            true,
            true,
            false,
            false,
            false
        ]);
    });
});

describe('recordEventData', () => {
    it('puts back the top-level fields and the entries of a nested object, in the same objects', () => {
        const fields: Record<string, unknown> = { message: 'hi', sound: 'note' };
        const data: Record<string, unknown> = { kind: 'game', cancel: true, fields };
        const restore = recordEventData(data);

        data.cancel = false;
        fields.message = 'changed';
        fields.extra = 1;
        data.added = true;
        restore();

        expect(data).toEqual({ kind: 'game', cancel: true, fields: { message: 'hi', sound: 'note' } });
        expect(data.fields).toBe(fields);
    });
});
