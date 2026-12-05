/**
 * The JSON-RPC 2.0 half of the Server Management Protocol: one text frame in, at most one text
 * frame out, answered the way Java Edition 26.3's `net.minecraft.server.jsonrpc.Connection` answers
 * it, error codes and messages included.
 *
 * Java's rules, where they are stricter or looser than JSON-RPC 2.0's:
 *
 * - The `jsonrpc` member is never read, so a request without it is answered.
 * - A method takes at most one parameter. Its `params` is an array of exactly that one value, or
 *   an object that has it under its name. A method without parameters takes no `params` or `[]`.
 * - A method name is a resource location, so `allowlist` is `minecraft:allowlist`.
 * - A batch is always answered with an array, empty when it held only notifications.
 */
import { ManagementProtocolErrors } from '@jsprismarine/errors/management-protocol';

import { isRecord } from './isRecord';
import type { Components } from './schemaCheck';
import { schemaMismatch } from './schemaCheck';

/** A request id: what the client sent, echoed back on the response. */
export type RpcId = string | number | null;

/** The error member of a response. */
export interface RpcError {
    readonly code: number;
    readonly message: string;
    readonly data?: string;
}

/** A response: a result or an error, for the request with the same id. */
export type RpcResponse =
    | { readonly jsonrpc: '2.0'; readonly id: RpcId; readonly result: unknown }
    | { readonly jsonrpc: '2.0'; readonly id: RpcId; readonly error: RpcError };

/** A notification the server sends: a method name and its parameters, and no id. */
export interface RpcNotification {
    readonly jsonrpc: '2.0';
    readonly method: string;
    readonly params?: readonly unknown[];
}

/**
 * The five errors JSON-RPC 2.0 defines, by the name its specification gives them, and the one
 * server error JSPrismarine's own methods answer a refused operation with, from the range the
 * specification leaves to the implementation. Java's methods never answer it.
 */
export const RPC_ERRORS = {
    parseError: { code: -32700, message: 'Parse error' },
    invalidRequest: { code: -32600, message: 'Invalid Request' },
    methodNotFound: { code: -32601, message: 'Method not found' },
    invalidParams: { code: -32602, message: 'Invalid params' },
    internalError: { code: -32603, message: 'Internal error' },
    serverError: { code: -32000, message: 'Server error' }
} as const satisfies Record<string, RpcError>;

/** One parameter a method declares, as Mojang's document lists it. */
export interface RpcParam {
    readonly name: string;
    readonly schema: unknown;
}

/** A method the dispatcher can call. */
export interface RpcMethod {
    /** The parameter, when the method takes one. No method of the protocol takes more. */
    readonly param?: RpcParam;
    /** Whether a client may call it before the server has started, as only `rpc.discover` may. */
    readonly beforeStart?: boolean;
    /**
     * Runs the method.
     * @param params - The parameter by name, checked against its schema, or nothing.
     * @returns The result, sent as the response's `result`.
     * @throws {ManagementProtocolErrors.InvalidParams} When the parameter is well-formed but names
     *   something the method cannot act on.
     * @throws {ManagementProtocolErrors.MethodFailed} When the server refuses the operation; the
     *   client gets a server error with the reason. Any other error becomes an internal error.
     */
    readonly call: (params: Readonly<Record<string, unknown>>) => unknown;
}

/** The methods one connection can call, by name, and the components their schemas refer to. */
export interface RpcTable {
    readonly methods: ReadonlyMap<string, RpcMethod>;
    readonly components: Components;
    /** Whether the server has started; before it has, only `beforeStart` methods are dispatched. */
    readonly started: () => boolean;
    /**
     * Told about an error a method threw that is neither an `InvalidParams` nor a `MethodFailed`,
     * which the client sees no detail of.
     */
    readonly onInternalError?: (method: string, error: unknown) => void;
}

const errorResponse = (id: RpcId, error: RpcError, data?: string): RpcResponse => ({
    jsonrpc: '2.0',
    id,
    error: data === undefined ? error : { ...error, data }
});

const idOf = (value: unknown): RpcId | undefined =>
    typeof value === 'string' || typeof value === 'number' || value === null ? value : undefined;

/** A namespace and path, each of the characters a resource location allows. */
const RESOURCE_LOCATION = /^(?:([a-z0-9_.-]+):)?([a-z0-9_.\-/]+)$/;

/** The method a name means, as Java parses it into a resource location, or undefined when it parses as none. */
const methodName = (name: string): string | undefined => {
    const match = RESOURCE_LOCATION.exec(name);
    return match === null ? undefined : `${match[1] ?? 'minecraft'}:${match[2]}`;
};

/** The parameter by name, or what is wrong with the params. */
const paramsOf = (
    method: RpcMethod,
    params: unknown,
    present: boolean,
    components: Components
): Readonly<Record<string, unknown>> | string => {
    const { param } = method;
    if (param === undefined) {
        return !present || (Array.isArray(params) && params.length === 0)
            ? {}
            : 'Expected no params, or an empty array';
    }
    let value: unknown;
    if (Array.isArray(params)) {
        if (params.length !== 1) return 'Expected exactly one element in the params array';
        value = params[0];
    } else if (isRecord(params)) {
        if (!(param.name in params)) return `Params passed by-name, but expected param [${param.name}] does not exist`;
        value = params[param.name];
    } else return 'Expected params as array or named';
    return schemaMismatch(param.schema, value, components, param.name) ?? { [param.name]: value };
};

/**
 * Answers one request.
 * @returns The response, or undefined when none is owed: a notification, or a stray response.
 */
const answerOne = async (request: Record<string, unknown>, table: RpcTable): Promise<RpcResponse | undefined> => {
    const notification = !('id' in request);
    const id = idOf(request.id);
    if (!notification && id === undefined) {
        return errorResponse(
            null,
            RPC_ERRORS.invalidRequest,
            'Invalid request id - only String, Number and NULL supported'
        );
    }
    const echoed = id ?? null;
    // A response to a request of the server's own, which it sends none of.
    if (!('method' in request) && ('result' in request || 'error' in request)) return undefined;
    if (typeof request.method !== 'string' && typeof request.method !== 'number') {
        return errorResponse(echoed, RPC_ERRORS.invalidRequest);
    }
    const reply = (response: RpcResponse): RpcResponse | undefined => (notification ? undefined : response);

    const name = String(request.method);
    const resolved = table.methods.has(name) ? name : methodName(name);
    if (resolved === undefined) {
        return reply(errorResponse(echoed, RPC_ERRORS.invalidRequest, `Failed to parse method value: ${name}`));
    }
    const method = table.methods.get(resolved);
    if (method === undefined) {
        return reply(errorResponse(echoed, RPC_ERRORS.methodNotFound, `Method not found: ${resolved}`));
    }
    if (method.beforeStart !== true && !table.started()) {
        return reply(
            errorResponse(
                echoed,
                RPC_ERRORS.invalidRequest,
                `Method cannot be dispatched pre server initialization: ${resolved}`
            )
        );
    }
    const params = paramsOf(method, request.params, 'params' in request, table.components);
    if (typeof params === 'string') return reply(errorResponse(echoed, RPC_ERRORS.invalidParams, params));
    try {
        return reply({ jsonrpc: '2.0', id: echoed, result: await method.call(params) });
    } catch (error: unknown) {
        if (error instanceof ManagementProtocolErrors.InvalidParams) {
            return reply(errorResponse(echoed, RPC_ERRORS.invalidParams, String(error.params.reason)));
        }
        if (error instanceof ManagementProtocolErrors.MethodFailed) {
            return reply(errorResponse(echoed, RPC_ERRORS.serverError, String(error.params.reason)));
        }
        table.onInternalError?.(resolved, error);
        return reply(errorResponse(echoed, RPC_ERRORS.internalError));
    }
};

/** What a frame needs in reply. */
export type FrameAnswer =
    /** A frame to send back. */
    | { readonly kind: 'reply'; readonly text: string }
    /** Nothing: the frame was a notification, or a stray response. */
    | { readonly kind: 'none' }
    /** A batch held something that is not a request, which Java answers by closing the connection. */
    | { readonly kind: 'close' };

/**
 * Answers one frame: a request, a notification, or a batch of them.
 *
 * @param text - The frame, as the client sent it.
 * @param table - The methods the connection can call.
 * @returns What to send back, if anything.
 */
export const answerFrame = async (text: string, table: RpcTable): Promise<FrameAnswer> => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch (error: unknown) {
        const data = error instanceof Error ? error.message : undefined;
        return { kind: 'reply', text: JSON.stringify(errorResponse(null, RPC_ERRORS.parseError, data)) };
    }
    if (Array.isArray(parsed)) {
        if (!parsed.every(isRecord)) return { kind: 'close' };
        const responses = await Promise.all(parsed.map((request) => answerOne(request, table)));
        return { kind: 'reply', text: JSON.stringify(responses.filter((response) => response !== undefined)) };
    }
    if (!isRecord(parsed)) {
        return { kind: 'reply', text: JSON.stringify(errorResponse(null, RPC_ERRORS.invalidRequest)) };
    }
    const response = await answerOne(parsed, table);
    return response === undefined ? { kind: 'none' } : { kind: 'reply', text: JSON.stringify(response) };
};

/**
 * A notification frame. MSMP sends a notification's parameter as an array of one value, and no
 * `params` at all for a notification that has none.
 */
export const notificationFrame = (method: string, param?: unknown): string =>
    JSON.stringify(
        param === undefined
            ? ({ jsonrpc: '2.0', method } satisfies RpcNotification)
            : ({ jsonrpc: '2.0', method, params: [param] } satisfies RpcNotification)
    );
