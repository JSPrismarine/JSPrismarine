import { describe, expect, it } from 'vitest';

import { apiDocumentOf, componentTypeName, mojangApiSource, typeOf } from './source.ts';

const document = apiDocumentOf({
    openrpc: '1.3.2',
    info: { title: 'Minecraft Server JSON-RPC', version: '3.1.0' },
    methods: [
        {
            name: 'minecraft:allowlist/add',
            description: 'Add players to the allowlist',
            params: [
                {
                    name: 'add',
                    required: true,
                    schema: { type: 'array', items: { $ref: '#/components/schemas/player' } }
                }
            ],
            result: { name: 'allowlist', schema: { type: 'array', items: { $ref: '#/components/schemas/player' } } }
        },
        { name: 'minecraft:notification/server/started', params: [] }
    ],
    components: {
        schemas: {
            player: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } },
            difficulty: { type: 'string', enum: ['peaceful', 'hard'] }
        }
    }
});

describe('the management API module', () => {
    it('names a component in PascalCase', () => {
        expect(componentTypeName('typed_game_rule')).toBe('TypedGameRule');
    });

    it('types every kind of schema the document uses', () => {
        expect(typeOf({ type: ['boolean', 'integer'] }, 'value')).toBe('boolean | number');
        expect(typeOf({ type: 'string', enum: ['a', 'b'] }, 'value')).toBe('"a" | "b"');
        expect(typeOf({ type: 'array', items: { $ref: '#/components/schemas/user_ban' } }, 'value')).toBe(
            'readonly (UserBan)[]'
        );
    });

    it('refuses a keyword it does not know rather than typing it wrongly', () => {
        expect(() => typeOf({ oneOf: [] }, 'value')).toThrow(/unknown schema/);
    });

    it('writes the components, the methods and the notifications', () => {
        const source = mojangApiSource('26.3', document);
        expect(source).toContain('export interface Player { readonly id?: string; readonly name?: string; }');
        expect(source).toContain('export type Difficulty = "peaceful" | "hard";');
        expect(source).toContain(
            '"minecraft:allowlist/add": { readonly params: { readonly add: readonly (Player)[]; }; readonly result: readonly (Player)[] };'
        );
        expect(source).toContain('"minecraft:notification/server/started": Record<string, never>;');
        expect(source).toContain('export const API_VERSION = "3.1.0";');
    });
});
