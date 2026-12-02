import { describe, expect, it } from 'vitest';

import { escapeJavaMembers } from './apiJavaMembers.mts';

describe('escapeJavaMembers', () => {
    it('writes a constructor and a static initializer named in prose as entities', () => {
        expect(escapeJavaMembers('FireworkRocketEntity.<init>(DDD)V and Items.<clinit>')).toBe(
            'FireworkRocketEntity.&lt;init&gt;(DDD)V and Items.&lt;clinit&gt;'
        );
    });

    it('leaves code spans and fenced blocks as they are', () => {
        const page = ['Calls `Foo.<init>` here.', '```ts', 'new Foo(); // Foo.<init>', '```'].join('\n');
        expect(escapeJavaMembers(page)).toBe(page);
    });

    it('leaves other HTML alone', () => {
        expect(escapeJavaMembers('<Badge type="info" /> <b>bold</b>')).toBe('<Badge type="info" /> <b>bold</b>');
    });
});
