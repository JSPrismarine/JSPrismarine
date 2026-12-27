/**
 * The Server Management Protocol listener: a WebSocket server that authenticates each client with
 * the management secret, answers its JSON-RPC requests through the handlers it was given, and
 * sends every client the server's notifications.
 */
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';

import type { WebSocket } from 'ws';
import { WebSocketServer } from 'ws';

import type { JsprismarineMethods, JsprismarineNotifications } from './jsprismarineApi';
import { JSPRISMARINE_API } from './jsprismarineApi';
import type { RpcMethod, RpcParam, RpcTable } from './jsonRpc';
import { answerFrame, notificationFrame } from './jsonRpc';
import type { Methods, Notifications } from './mojangApi';
import { API_VERSION, MOJANG_API } from './mojangApi';
import { secretMatches } from './secret';

/** Every method a server can implement: Java's, and JSPrismarine's own in the `jsprismarine:` namespace. */
export type ServerMethods = Methods & JsprismarineMethods;

/** Every notification a server can send: Java's, and JSPrismarine's own. */
export type ServerNotifications = Notifications & JsprismarineNotifications;

/** What one method's handler takes and returns, as its document types it. */
export type Handler<K extends keyof ServerMethods> = (
    params: ServerMethods[K]['params']
) => ServerMethods[K]['result'] | Promise<ServerMethods[K]['result']>;

/** The methods a server implements, by name. A method left out is not found, and not discovered. */
export type Handlers = { readonly [K in keyof ServerMethods]?: Handler<K> };

/** One method or notification of either document, as `rpc.discover` lists it. */
type ApiEntry = (typeof MOJANG_API.methods)[number] | (typeof JSPRISMARINE_API.methods)[number];

/** What `rpc.discover` answers: an OpenRPC document in the shape of Mojang's. */
export interface DiscoverDocument {
    readonly openrpc: string;
    readonly info: { readonly title: string; readonly version: string };
    readonly methods: readonly ApiEntry[];
    readonly components: { readonly schemas: Readonly<Record<string, unknown>> };
}

/** The subprotocol a browser offers, with the secret after it, since it cannot set a header. */
export const SUBPROTOCOL = 'minecraft-v1';

/** What a listener logs. */
export interface ManagementLogger {
    info(message: string): void;
    warn(message: string): void;
}

/** How to start a listener. */
export interface ManagementServerOptions {
    /** The address to listen on, as `management-server-host`. */
    readonly host: string;
    /** The port, as `management-server-port`; 0 picks a free one. */
    readonly port: number;
    /** The secret every client must send. */
    readonly secret: string;
    /**
     * The `Origin` values a browser may connect from, as `management-server-allowed-origins`. Java
     * checks the origin of a client that sends the secret as a subprotocol, which is what a browser
     * has to do, and not of one that sends a bearer token.
     */
    readonly allowedOrigins: readonly string[];
    /**
     * Whether the server has started. Before it has, a client may only call `rpc.discover`, and
     * the only notification sent is `server/status`, as on Java.
     */
    readonly started: () => boolean;
    /** A PKCS12 keystore and its password, to serve `wss://`; omitted, the listener serves `ws://`. */
    readonly tls?: { readonly pfx: Buffer; readonly passphrase?: string };
    readonly handlers: Handlers;
    /** The notifications the server sends, which `rpc.discover` lists. */
    readonly notifications: readonly (keyof ServerNotifications)[];
    readonly logger?: ManagementLogger;
}

const API_ENTRIES: readonly ApiEntry[] = [...MOJANG_API.methods, ...JSPRISMARINE_API.methods];

const entries: ReadonlyMap<string, ApiEntry> = new Map(API_ENTRIES.map((entry) => [entry.name, entry]));

/** The component schemas of both documents. JSPrismarine's names are ones Mojang's document does not use. */
const COMPONENTS: Readonly<Record<string, unknown>> = {
    ...MOJANG_API.components.schemas,
    ...JSPRISMARINE_API.components.schemas
};

/** The parameter of a method, as its document declares it. No method of the protocol takes more than one. */
const paramOf = (name: string): RpcParam | undefined => entries.get(name)?.params[0];

/** The notifications Java sends before the server has started. */
const BEFORE_START: ReadonlySet<string> = new Set(['minecraft:notification/server/status']);

/** The largest message a client may send, as Java's frame aggregator allows. */
const MAX_PAYLOAD = 65_536;

/**
 * The `rpc.discover` result: Mojang's document and JSPrismarine's, cut down to the methods this
 * server handles and the notifications it sends, with every component of both, so a client sees
 * what it can use here. Java's entries come first, in Mojang's order.
 */
export const discoverDocument = (
    handlers: Handlers,
    notifications: readonly (keyof ServerNotifications)[]
): DiscoverDocument => ({
    openrpc: MOJANG_API.openrpc,
    info: { ...MOJANG_API.info, version: API_VERSION },
    methods: API_ENTRIES.filter(
        (entry) => Object.hasOwn(handlers, entry.name) || notifications.some((name) => name === entry.name)
    ),
    components: { schemas: COMPONENTS }
});

/**
 * The dispatcher table for a set of handlers, with `rpc.discover`.
 * @param handlers - The methods the server implements.
 * @param notifications - The notifications it sends.
 * @returns The table {@link answerFrame} reads.
 */
export const rpcTable = (
    handlers: Handlers,
    notifications: readonly (keyof ServerNotifications)[],
    started: () => boolean,
    onInternalError?: RpcTable['onInternalError']
): RpcTable => {
    const methods = new Map<string, RpcMethod>();
    for (const [name, handler] of Object.entries(handlers)) {
        if (handler === undefined) continue;
        // The handler is typed by its name in `Handlers`; the dispatcher has checked the params
        // against that same method's schemas, which is the type the handler declares.
        const call = (params: Readonly<Record<string, unknown>>): unknown =>
            (handler as (params: Readonly<Record<string, unknown>>) => unknown)(params);
        const param = paramOf(name);
        methods.set(name, { ...(param === undefined ? {} : { param }), call });
    }
    const discovered = discoverDocument(handlers, notifications);
    methods.set('rpc.discover', { beforeStart: true, call: () => discovered });
    return {
        methods,
        components: COMPONENTS,
        started,
        ...(onInternalError === undefined ? {} : { onInternalError })
    };
};

/** Why a client is refused, in the words Java's `AuthenticationHandler` uses. */
type Refusal = 'Missing API key' | 'Invalid API key' | 'Origin Not Allowed';

/**
 * Checks a client's handshake as Java does: a bearer token, with no origin check, or else the
 * secret after `minecraft-v1,` in `Sec-WebSocket-Protocol`, from an allowed origin.
 * @returns Why the client is refused, or undefined to let it in.
 */
export const refusalOf = (
    headers: IncomingMessage['headers'],
    secret: string,
    allowedOrigins: readonly string[]
): Refusal | undefined => {
    const authorization = headers.authorization;
    if (authorization?.startsWith('Bearer ')) {
        const token = authorization.slice('Bearer '.length).trim();
        return token !== '' && secretMatches(secret, token) ? undefined : 'Invalid API key';
    }
    const protocol = headers['sec-websocket-protocol'];
    if (protocol?.startsWith(`${SUBPROTOCOL},`)) {
        const origin = headers.origin;
        if (origin === undefined || origin === '' || !allowedOrigins.includes(origin)) return 'Origin Not Allowed';
        const token = protocol.slice(SUBPROTOCOL.length + 1).trim();
        return token !== '' && secretMatches(secret, token) ? undefined : 'Invalid API key';
    }
    return 'Missing API key';
};

/** The response Java refuses a client with. */
const unauthorized = (reason: Refusal): string => {
    const body = JSON.stringify({ error: 'Unauthorized', message: reason });
    return [
        'HTTP/1.1 401 Unauthorized',
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        'Connection: close',
        '',
        body
    ].join('\r\n');
};

/** A running listener. */
export class ManagementServer {
    private readonly clients = new Set<WebSocket>();

    private constructor(
        private readonly http: HttpServer,
        private readonly sockets: WebSocketServer,
        private readonly started: () => boolean
    ) {}

    /**
     * Starts listening.
     * @param options - Where to listen, the secret, and what to answer with.
     * @returns The listener, once it is bound.
     */
    public static async listen(options: ManagementServerOptions): Promise<ManagementServer> {
        const table = rpcTable(options.handlers, options.notifications, options.started, (method, error) =>
            options.logger?.warn(
                `Management method ${method} failed: ${error instanceof Error ? error.stack : String(error)}`
            )
        );
        const http = options.tls === undefined ? createHttpServer() : createHttpsServer(options.tls);
        const sockets = new WebSocketServer({
            noServer: true,
            maxPayload: MAX_PAYLOAD,
            // A browser that sent its secret as a subprotocol needs `minecraft-v1` echoed back.
            handleProtocols: (protocols) => (protocols.has(SUBPROTOCOL) ? SUBPROTOCOL : false)
        });
        const server = new ManagementServer(http, sockets, options.started);

        http.on('request', (_request, response) => {
            response.writeHead(426, { Upgrade: 'websocket' }).end();
        });
        http.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
            const refusal = refusalOf(request.headers, options.secret, options.allowedOrigins);
            if (refusal !== undefined) {
                options.logger?.warn(`Refused a management client from ${request.socket.remoteAddress}: ${refusal}`);
                socket.end(unauthorized(refusal));
                return;
            }
            // Java upgrades on `/` alone.
            if (request.url !== '/') {
                socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
                return;
            }
            sockets.handleUpgrade(request, socket, head, (client) => server.accept(client, table));
        });

        await new Promise<void>((resolve, reject) => {
            http.once('error', reject);
            http.listen(options.port, options.host, () => {
                http.off('error', reject);
                resolve();
            });
        });
        options.logger?.info(
            `Management server listening on ${options.tls === undefined ? 'ws' : 'wss'}://${options.host}:${server.port}`
        );
        return server;
    }

    private accept(client: WebSocket, table: RpcTable): void {
        this.clients.add(client);
        client.on('close', () => this.clients.delete(client));
        client.on('error', () => client.terminate());
        client.on('message', (data, isBinary) => {
            // Java reads text frames alone and drops the rest.
            if (isBinary) return;
            void answerFrame(data.toString(), table).then((answer) => {
                if (client.readyState !== client.OPEN) return;
                if (answer.kind === 'reply') client.send(answer.text);
                else if (answer.kind === 'close') client.close();
            });
        });
    }

    /** The port the listener is bound to, which is the chosen one when the options asked for 0. */
    public get port(): number {
        const address = this.http.address();
        return typeof address === 'object' && address !== null ? (address satisfies AddressInfo).port : 0;
    }

    /** How many clients are connected. */
    public get clientCount(): number {
        return this.clients.size;
    }

    /**
     * Sends a notification to every connected client. Before the server has started, only
     * `server/status` is sent.
     * @param name - The notification.
     * @param params - Its parameters by name, as its document declares them.
     */
    public notify<K extends keyof ServerNotifications>(name: K, params: ServerNotifications[K]): void {
        if (!this.started() && !BEFORE_START.has(name)) return;
        const param = paramOf(name);
        const values: Readonly<Record<string, unknown>> = params;
        const frame = notificationFrame(name, param === undefined ? undefined : values[param.name]);
        for (const client of this.clients) if (client.readyState === client.OPEN) client.send(frame);
    }

    /** Disconnects every client and stops listening. */
    public async close(): Promise<void> {
        for (const client of this.clients) client.close(1001, 'Server stopping');
        this.sockets.close();
        await new Promise<void>((resolve) => {
            this.http.close(() => resolve());
            this.http.closeAllConnections();
        });
    }
}
