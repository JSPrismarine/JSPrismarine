import { ManagementProtocolErrors } from '@jsprismarine/errors/management-protocol';
import { describe, expect, it } from 'vitest';

import type { RpcMethod, RpcTable } from './jsonRpc';
import { answerFrame, notificationFrame } from './jsonRpc';

const player = { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } };

const add: RpcMethod = {
    param: { name: 'add', schema: { type: 'array', items: { $ref: '#/components/schemas/player' } } },
    call: ({ add }) => {
        if (!Array.isArray(add)) throw new ManagementProtocolErrors.InvalidParams({ method: 'add', reason: 'no list' });
        if (add.some((entry) => entry.name === 'nobody')) {
            throw new ManagementProtocolErrors.InvalidParams({ method: 'add', reason: 'nobody is no player' });
        }
        return add;
    }
};

const table: RpcTable = {
    methods: new Map<string, RpcMethod>([
        ['test:add', add],
        ['test:none', { call: () => true }],
        ['rpc.discover', { beforeStart: true, call: () => 'discovered' }],
        [
            'test:refused',
            {
                call: () => {
                    throw new ManagementProtocolErrors.MethodFailed({
                        method: 'test:refused',
                        reason: 'TEST_NOT_THERE: nothing is there'
                    });
                }
            }
        ],
        [
            'test:named',
            {
                param: {
                    name: 'entry',
                    schema: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } }
                },
                call: ({ entry }) => entry
            }
        ],
        [
            'test:fail',
            {
                call: () => {
                    throw new RangeError('broke');
                }
            }
        ]
    ]),
    components: { player },
    started: () => started
};

let started = true;

const answer = async (request: unknown) => {
    const answered = await answerFrame(typeof request === 'string' ? request : JSON.stringify(request), table);
    return answered.kind === 'reply' ? JSON.parse(answered.text) : answered.kind;
};

describe('answerFrame', () => {
    it('reads positional params in the order the method declares them', async () => {
        expect(await answer({ jsonrpc: '2.0', id: 1, method: 'test:add', params: [[{ name: 'jeb_' }]] })).toEqual({
            jsonrpc: '2.0',
            id: 1,
            result: [{ name: 'jeb_' }]
        });
    });

    it('reads named params', async () => {
        expect(
            await answer({ jsonrpc: '2.0', id: 'a', method: 'test:add', params: { add: [{ name: 'jeb_' }] } })
        ).toEqual({ jsonrpc: '2.0', id: 'a', result: [{ name: 'jeb_' }] });
    });

    it('names the method it does not have', async () => {
        expect(await answer({ jsonrpc: '2.0', id: 1, method: 'minecraft:foo/bar' })).toEqual({
            jsonrpc: '2.0',
            id: 1,
            error: { code: -32601, message: 'Method not found', data: 'Method not found: minecraft:foo/bar' }
        });
    });

    it('refuses params of the wrong type before the method runs', async () => {
        const response = await answer({ jsonrpc: '2.0', id: 1, method: 'test:add', params: [[{ name: 7 }]] });
        expect(response.error).toEqual({ code: -32602, message: 'Invalid params', data: 'add[0].name is not string' });
    });

    it('refuses params that are not one value, as Java does', async () => {
        const data = async (params: unknown) =>
            (await answer({ jsonrpc: '2.0', id: 1, method: 'test:add', ...(params === undefined ? {} : { params }) }))
                .error.data;
        expect(await data(undefined)).toBe('Expected params as array or named');
        expect(await data([[], []])).toBe('Expected exactly one element in the params array');
        expect(await data({ remove: [] })).toBe('Params passed by-name, but expected param [add] does not exist');
        expect((await answer({ jsonrpc: '2.0', id: 1, method: 'test:none', params: {} })).error.data).toBe(
            'Expected no params, or an empty array'
        );
        expect(await answer({ jsonrpc: '2.0', id: 1, method: 'test:none', params: [] })).toMatchObject({
            result: true
        });
    });

    it('answers a refused operation with a server error that says why', async () => {
        expect(await answer({ jsonrpc: '2.0', id: 1, method: 'test:refused' })).toEqual({
            jsonrpc: '2.0',
            id: 1,
            error: { code: -32000, message: 'Server error', data: 'TEST_NOT_THERE: nothing is there' }
        });
    });

    it('refuses an object that lacks a property its schema requires', async () => {
        expect((await answer({ id: 1, method: 'test:named', params: [{}] })).error).toEqual({
            code: -32602,
            message: 'Invalid params',
            data: 'entry.name is required'
        });
        expect(await answer({ id: 1, method: 'test:named', params: [{ name: 'a' }] })).toMatchObject({
            result: { name: 'a' }
        });
    });

    it('reads a method name without a namespace as minecraft', async () => {
        const table2 = { ...table, methods: new Map([['minecraft:allowlist', { call: () => [] }]]) };
        const answered = await answerFrame(JSON.stringify({ id: 1, method: 'allowlist' }), table2);
        expect(answered).toEqual({ kind: 'reply', text: JSON.stringify({ jsonrpc: '2.0', id: 1, result: [] }) });
    });

    it('refuses a method name that is no resource location', async () => {
        expect((await answer({ id: 1, method: 'Test:None' })).error).toEqual({
            code: -32600,
            message: 'Invalid Request',
            data: 'Failed to parse method value: Test:None'
        });
    });

    it('refuses every method but rpc.discover before the server has started', async () => {
        started = false;
        try {
            expect((await answer({ id: 1, method: 'test:none' })).error.data).toBe(
                'Method cannot be dispatched pre server initialization: test:none'
            );
            expect(await answer({ id: 1, method: 'rpc.discover' })).toMatchObject({ result: 'discovered' });
        } finally {
            started = true;
        }
    });

    it('refuses an id that is not a string, a number or null', async () => {
        expect((await answer({ id: true, method: 'test:none' })).error).toEqual({
            code: -32600,
            message: 'Invalid Request',
            data: 'Invalid request id - only String, Number and NULL supported'
        });
    });

    it('turns InvalidParams from the method into -32602 with its reason', async () => {
        const response = await answer({ jsonrpc: '2.0', id: 1, method: 'test:add', params: [[{ name: 'nobody' }]] });
        expect(response.error).toEqual({ code: -32602, message: 'Invalid params', data: 'nobody is no player' });
    });

    it('turns any other error into an internal error without its detail', async () => {
        const response = await answer({ jsonrpc: '2.0', id: 1, method: 'test:fail' });
        expect(response.error).toEqual({ code: -32603, message: 'Internal error' });
    });

    it('answers a parse error with a null id', async () => {
        const response = await answer('{');
        expect(response).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    });

    it('answers a request without the jsonrpc member, which Java never reads', async () => {
        expect(await answer({ id: 3, method: 'test:none' })).toEqual({ jsonrpc: '2.0', id: 3, result: true });
    });

    it('refuses a value that is not a request', async () => {
        expect(await answer('7')).toEqual({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32600, message: 'Invalid Request' }
        });
        expect((await answer({ id: 4 })).error).toEqual({ code: -32600, message: 'Invalid Request' });
    });

    it('sends nothing for a notification, or for a response from the client', async () => {
        expect(await answer({ jsonrpc: '2.0', method: 'test:none' })).toBe('none');
        expect(await answer({ jsonrpc: '2.0', id: 1, result: 'ok' })).toBe('none');
    });

    it('answers a batch with one response per request, leaving out notifications', async () => {
        expect(
            await answer([
                { jsonrpc: '2.0', id: 1, method: 'test:none' },
                { jsonrpc: '2.0', method: 'test:none' },
                { jsonrpc: '2.0', id: 2, method: 'test:nothing' }
            ])
        ).toEqual([
            { jsonrpc: '2.0', id: 1, result: true },
            {
                jsonrpc: '2.0',
                id: 2,
                error: { code: -32601, message: 'Method not found', data: 'Method not found: test:nothing' }
            }
        ]);
    });

    it('answers an empty batch with an empty array', async () => {
        expect(await answer([])).toEqual([]);
    });

    it('closes the connection for a batch that holds something other than a request', async () => {
        expect(await answer([{ id: 1, method: 'test:none' }, 7])).toBe('close');
    });
});

describe('notificationFrame', () => {
    it('sends a notification param as an array of one', () => {
        expect(JSON.parse(notificationFrame('minecraft:notification/players/joined', { name: 'jeb_' }))).toEqual({
            jsonrpc: '2.0',
            method: 'minecraft:notification/players/joined',
            params: [{ name: 'jeb_' }]
        });
    });

    it('sends no params for a notification without any', () => {
        expect(JSON.parse(notificationFrame('minecraft:notification/server/started'))).toEqual({
            jsonrpc: '2.0',
            method: 'minecraft:notification/server/started'
        });
    });
});
