import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import type { Handlers } from './ManagementServer';
import { ManagementServer, SUBPROTOCOL } from './ManagementServer';
import { generateSecret } from './secret';

const secret = generateSecret();
const handlers: Handlers = {
    'minecraft:players': () => [{ id: '853c80ef-3c37-49fd-aa49-938b674adae6', name: 'jeb_' }],
    'minecraft:allowlist/add': ({ add }) => add,
    'jsprismarine:levels/attach': ({ level }) => ({
        id: '0b0e8f3a-1c35-4a3c-9a8e-5a7cfb0a8a10',
        name: level,
        attached: true,
        entry: false,
        players: []
    })
};

/** Every `$ref` anywhere in a value. */
const refsIn = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.flatMap(refsIn);
    if (typeof value !== 'object' || value === null) return [];
    return Object.entries(value).flatMap(([key, field]) =>
        key === '$ref' && typeof field === 'string' ? [field] : refsIn(field)
    );
};

let server: ManagementServer | undefined;
const sockets: WebSocket[] = [];

afterEach(async () => {
    for (const socket of sockets.splice(0)) if (socket.readyState === WebSocket.OPEN) socket.terminate();
    await server?.close();
    server = undefined;
});

const start = async (allowedOrigins: readonly string[] = []) => {
    server = await ManagementServer.listen({
        host: '127.0.0.1',
        port: 0,
        secret,
        allowedOrigins,
        started: () => true,
        handlers,
        notifications: [
            'minecraft:notification/players/joined',
            'minecraft:notification/server/started',
            'jsprismarine:notification/scripts/error'
        ]
    });
    return `ws://127.0.0.1:${server.port}`;
};

/** Opens a client, and settles with it once it is open, or with the HTTP status that refused it. */
const connect = (url: string, options: ConstructorParameters<typeof WebSocket>[2], protocols?: string[]) =>
    new Promise<WebSocket | number>((resolve) => {
        const socket = new WebSocket(url, protocols, options);
        sockets.push(socket);
        // A refused handshake also emits an error, after the response that says why.
        socket.on('error', () => {});
        socket.once('open', () => resolve(socket));
        socket.once('unexpected-response', (_request, response) => resolve(response.statusCode ?? 0));
    });

const open = async (url: string, options: ConstructorParameters<typeof WebSocket>[2] = {}, protocols?: string[]) => {
    const socket = await connect(url, options, protocols);
    if (typeof socket === 'number') throw new TypeError(`refused with ${socket}`);
    return socket;
};

const nextFrame = (socket: WebSocket) =>
    new Promise<unknown>((resolve) => socket.once('message', (data) => resolve(JSON.parse(data.toString()))));

const call = async (socket: WebSocket, method: string, params?: unknown) => {
    const reply = nextFrame(socket);
    socket.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params === undefined ? {} : { params }) }));
    return reply;
};

const bearer = { headers: { Authorization: `Bearer ${secret}` } };

describe('ManagementServer', () => {
    it('answers a client that sends the secret as a bearer token', async () => {
        const socket = await open(await start(), bearer);
        expect(await call(socket, 'minecraft:players')).toEqual({
            jsonrpc: '2.0',
            id: 1,
            result: [{ id: '853c80ef-3c37-49fd-aa49-938b674adae6', name: 'jeb_' }]
        });
    });

    it('answers a browser from an allowed origin that sends the secret after the minecraft-v1 subprotocol', async () => {
        const socket = await open(await start(['https://panel.example']), { origin: 'https://panel.example' }, [
            SUBPROTOCOL,
            secret
        ]);
        expect(socket.protocol).toBe(SUBPROTOCOL);
        expect(await call(socket, 'minecraft:allowlist/add', [[{ name: 'jeb_' }]])).toMatchObject({
            result: [{ name: 'jeb_' }]
        });
    });

    it('refuses a client with no secret or the wrong one with 401', async () => {
        const url = await start();
        expect(await connect(url, {})).toBe(401);
        expect(await connect(url, { headers: { Authorization: `Bearer ${generateSecret()}` } })).toBe(401);
    });

    it('checks the origin of a browser, and not of a client with a bearer token', async () => {
        const url = await start(['https://panel.example']);
        expect(await connect(url, { origin: 'https://elsewhere.example' }, [SUBPROTOCOL, secret])).toBe(401);
        expect(await connect(url, {}, [SUBPROTOCOL, secret])).toBe(401);
        expect(await connect(url, { ...bearer, origin: 'https://elsewhere.example' })).toBeInstanceOf(WebSocket);
    });

    it('says why it refused, as Java does', async () => {
        const url = await start();
        const body = await new Promise<string>((resolve) => {
            const socket = new WebSocket(url);
            socket.on('error', () => {});
            socket.once('unexpected-response', (_request, response) => {
                let text = '';
                response.on('data', (chunk) => (text += chunk));
                response.on('end', () => resolve(text));
            });
        });
        expect(JSON.parse(body)).toEqual({ error: 'Unauthorized', message: 'Missing API key' });
    });

    it('discovers only the methods it handles and the notifications it sends', async () => {
        const socket = await open(await start(), bearer);
        const reply = await call(socket, 'rpc.discover');
        const names = (reply as { result: { methods: { name: string }[] } }).result.methods.map(({ name }) => name);
        expect(names).toEqual([
            'minecraft:allowlist/add',
            'minecraft:players',
            'minecraft:notification/server/started',
            'minecraft:notification/players/joined',
            'jsprismarine:levels/attach',
            'jsprismarine:notification/scripts/error'
        ]);
    });

    it('keeps the discover document one a Java client reads: Mojang shapes, and every reference resolves', async () => {
        const socket = await open(await start(), bearer);
        const { result } = (await call(socket, 'rpc.discover')) as {
            result: {
                openrpc: string;
                info: { version: string };
                methods: Record<string, unknown>[];
                components: { schemas: Record<string, unknown> };
            };
        };
        expect(result.openrpc).toBe('1.3.2');
        for (const method of result.methods) {
            expect(Object.keys(method).every((key) => ['name', 'description', 'params', 'result'].includes(key))).toBe(
                true
            );
            expect(Array.isArray(method.params)).toBe(true);
        }
        const attach = result.methods.find(({ name }) => name === 'jsprismarine:levels/attach');
        expect(attach).toMatchObject({
            params: [{ name: 'level', schema: { type: 'string' } }],
            result: { name: 'level', schema: { $ref: '#/components/schemas/level' } }
        });
        for (const ref of refsIn(result)) {
            expect(result.components.schemas[ref.slice('#/components/schemas/'.length)]).toBeDefined();
        }
    });

    it('answers a jsprismarine method by its full name', async () => {
        const socket = await open(await start(), bearer);
        expect(await call(socket, 'jsprismarine:levels/attach', ['arena'])).toMatchObject({
            result: { name: 'arena', attached: true }
        });
    });

    it('sends a notification to every client', async () => {
        const url = await start();
        const first = await open(url, bearer);
        const second = await open(url, bearer);
        const frames = Promise.all([nextFrame(first), nextFrame(second)]);
        server!.notify('minecraft:notification/players/joined', { player: { name: 'jeb_' } });
        expect(await frames).toEqual([
            { jsonrpc: '2.0', method: 'minecraft:notification/players/joined', params: [{ name: 'jeb_' }] },
            { jsonrpc: '2.0', method: 'minecraft:notification/players/joined', params: [{ name: 'jeb_' }] }
        ]);
    });
});
