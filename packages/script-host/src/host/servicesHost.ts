/**
 * The runtime's half of `@jsprismarine/services`: each pack's module, the host functions it calls,
 * and the calls that cross from one pack's context to another's. The registry it keeps decides
 * which pack answers; this class carries the call there and back as JSON text
 * ([ADR 0032](../../../../docs/adr/0032-packs-call-each-other-through-a-service-registry.md)).
 */
import { ScriptError, ScriptHostErrors } from '@jsprismarine/errors/script-host';

import type { ScriptContextId, ScriptEngine } from '../ScriptEngine';
import type { ScriptValue } from '../values';
import { ScriptHandle } from '../values';
import { JSPRISMARINE_SERVICES_HOST_FUNCTIONS, servicesModuleSource } from './jsprismarineServer';
import type { ServiceOwner } from './services';
import { ScriptServices } from './services';

/** A pack's `@jsprismarine/services` module and what the runtime keeps of it. */
export interface ServicePack {
    readonly context: ScriptContextId;
    readonly owner: ServiceOwner;
    /** The namespace the pack imported. */
    namespace?: ScriptHandle;
    /** Runs one of the pack's methods with arguments as JSON, in its context. */
    run?: ScriptHandle;
    /** Runs one of the functions the pack passed in a call, in its context. */
    callback?: ScriptHandle;
    /** Turns what a method or callback of the pack returned into JSON, in its context. */
    encode?: ScriptHandle;
}

/** A method a pack provided or patched in, in the pack's context. */
interface ServiceFunction {
    readonly pack: ServicePack;
    readonly handle: ScriptHandle;
}

/** What the services need of the runtime. */
export interface ServicesHostOptions {
    /** The runtime's engine now; a reload replaces it. */
    readonly engine: () => ScriptEngine;
    /** The service module of the pack running in a context, when it imported one. */
    readonly packOf: (context: ScriptContextId) => ServicePack | undefined;
    /** Whether a value is a function, asked in the realm of a context. */
    readonly isFunction: (context: ScriptContextId, value: ScriptHandle) => boolean;
    /** Whether the runtime's scripts have stopped, so no call runs. */
    readonly stopped: () => boolean;
    /** Whether an error a script threw ends the whole callback, as the watchdog's do. */
    readonly fatal: (error: unknown) => boolean;
    /** Writes a line of the content log. */
    readonly warn: (message: string) => void;
}

type HostFunctions = Record<
    (typeof JSPRISMARINE_SERVICES_HOST_FUNCTIONS)[number],
    (...args: ScriptValue[]) => ScriptValue
>;

/** The services of one runtime, and the module each pack imports to reach them. */
export class ServicesHost {
    private readonly options: ServicesHostOptions;
    private readonly services: ScriptServices<ServiceFunction>;
    /** What the last `refuse` refused, so a result's encoding can tell its refusal from other throws. */
    private refusal: { readonly where: string; readonly problem: string } | undefined;

    public constructor(options: ServicesHostOptions) {
        this.options = options;
        this.services = new ScriptServices<ServiceFunction>({
            dispose: (method) => options.engine().free(method.handle),
            skipped: (owner, id, version, range) =>
                options.warn(
                    `[Scripting] [${owner.name}] The patch of ${id} is for ${range}, and the service is at ${version}, so it does not apply`
                )
        });
    }

    /** Makes a pack's namespace, in the pack's context, which is the current one. */
    public namespace(pack: ServicePack): ScriptHandle {
        const engine = this.options.engine();
        const make = engine.evaluate(servicesModuleSource(), '<jsprismarine/services>');
        if (!(make instanceof ScriptHandle)) throw new ScriptHostErrors.NotAFunction({ what: 'The module maker' });
        try {
            const host = this.host(pack);
            try {
                const namespace = engine.call(make, undefined, host);
                if (!(namespace instanceof ScriptHandle)) {
                    throw new ScriptHostErrors.NotAnObject({ what: 'The @jsprismarine/services namespace' });
                }
                return namespace;
            } finally {
                engine.free(host);
            }
        } finally {
            engine.free(make);
        }
    }

    /** Ends a pack's registrations and frees what its module holds, as its scripts stop. */
    public release(pack: ServicePack): void {
        const engine = this.options.engine();
        this.services.release(pack.owner);
        for (const handle of [pack.namespace, pack.run, pack.callback, pack.encode]) {
            if (handle !== undefined) engine.free(handle);
        }
    }

    /** The host functions a pack's module calls, on one object. */
    private host(pack: ServicePack): ScriptHandle {
        const engine = this.options.engine();
        const host = engine.evaluate('({})');
        if (!(host instanceof ScriptHandle)) {
            throw new ScriptHostErrors.NotAnObject({ what: 'The @jsprismarine/services host' });
        }
        const functions: HostFunctions = {
            bind: (run, callback, encode) => {
                if (run instanceof ScriptHandle) pack.run = engine.duplicate(run);
                if (callback instanceof ScriptHandle) pack.callback = engine.duplicate(callback);
                if (encode instanceof ScriptHandle) pack.encode = engine.duplicate(encode);
                return undefined;
            },
            provide: (id, definition, version, methods, names, data) =>
                this.register(pack, 'provide', { id, definition, version, methods, names, data }),
            patch: (id, definition, version, methods, names, data) =>
                this.register(pack, 'patch', { id, definition, version, methods, names, data }),
            unregister: (registration) => {
                if (typeof registration === 'number') this.services.unregister(registration, pack.owner);
                return undefined;
            },
            check: (id, range) => {
                this.services.get(text(id, 'get', 'id'), rangeOf(range, 'get'));
                return undefined;
            },
            describe: (id, range) => {
                const resolved = this.services.get(text(id, 'get', 'id'), rangeOf(range, 'get'));
                return JSON.stringify({ version: resolved.version, pack: resolved.owner.name, data: resolved.data });
            },
            call: (id, range, method, json) => this.call(pack, id, range, method, json),
            callback: (token, index, json) => this.callback(token, index, json),
            list: () =>
                JSON.stringify(
                    this.services.list().map((resolved) => ({
                        id: resolved.id,
                        version: resolved.version,
                        pack: resolved.owner.name,
                        methods: [...resolved.methods.keys()],
                        patches: resolved.patches.map((owner) => owner.name)
                    }))
                ),
            refuse: (where, problem) => {
                this.refusal = { where: String(where), problem: String(problem) };
                throw new ScriptHostErrors.ServiceValue(this.refusal);
            }
        };
        try {
            for (const name of JSPRISMARINE_SERVICES_HOST_FUNCTIONS) {
                const fn = engine.hostFunction(name, functions[name]);
                try {
                    engine.set(host, name, fn);
                } finally {
                    engine.free(fn);
                }
            }
        } catch (error) {
            engine.free(host);
            throw error;
        }
        return host;
    }

    /**
     * `provide` or `patch` for a pack: checks the definition's shape, keeps each method and
     * registers them under the pack.
     * @returns The registration's id, which the pack's `unregister` passes back.
     */
    private register(
        pack: ServicePack,
        member: 'provide' | 'patch',
        args: Readonly<Record<'id' | 'definition' | 'version' | 'methods' | 'names' | 'data', ScriptValue>>
    ): number {
        const id = text(args.id, member, 'id');
        if (!(args.definition instanceof ScriptHandle)) {
            throw new ScriptHostErrors.JspModuleArgument({
                member,
                expected: 'an object',
                argument: member === 'provide' ? 'service' : 'patch'
            });
        }
        const version = text(args.version, member, 'version');
        if (args.methods !== undefined && typeof args.names !== 'string') {
            throw new ScriptHostErrors.JspModuleArgument({
                member,
                expected: 'an object of functions',
                argument: 'methods'
            });
        }
        if (member === 'provide' && args.methods === undefined) {
            throw new ScriptHostErrors.ServiceEmpty({ what: 'provider', id, missing: 'methods' });
        }
        // Encoded by the pack's own module, so the data is JSON.
        const data: unknown = typeof args.data === 'string' ? JSON.parse(args.data) : undefined;
        const methods = this.methods(pack, member, args.methods, args.names);
        try {
            return member === 'provide'
                ? this.services.provide(pack.owner, id, { version, methods, data })
                : this.services.patch(pack.owner, id, { range: version, methods, data });
        } catch (error) {
            for (const method of methods.values()) this.options.engine().free(method.handle);
            throw error;
        }
    }

    /** The functions of a definition's `methods`, each kept until its registration ends. */
    private methods(
        pack: ServicePack,
        member: string,
        object: ScriptValue,
        names: ScriptValue
    ): Map<string, ServiceFunction> {
        const methods = new Map<string, ServiceFunction>();
        if (!(object instanceof ScriptHandle) || typeof names !== 'string') return methods;
        const engine = this.options.engine();
        // The pack's module wrote the list with `JSON.stringify(Object.keys(methods))`.
        const list: unknown = JSON.parse(names);
        try {
            for (const name of Array.isArray(list) ? list : []) {
                if (typeof name !== 'string') continue;
                const value = engine.get(object, name);
                try {
                    if (!(value instanceof ScriptHandle) || !this.options.isFunction(pack.context, value)) {
                        throw new ScriptHostErrors.JspModuleArgument({
                            member,
                            expected: 'a function',
                            argument: `methods.${name}`
                        });
                    }
                } catch (error) {
                    // Not yet in `methods`, which owns the handle only once the check passes.
                    if (value instanceof ScriptHandle) engine.free(value);
                    throw error;
                }
                methods.set(name, { pack, handle: value });
            }
        } catch (error) {
            for (const method of methods.values()) engine.free(method.handle);
            throw error;
        }
        return methods;
    }

    /**
     * Runs a method for a consumer: in the context of the pack that gave it, with the consumer's
     * arguments as JSON, so each callback marker becomes a function back into the consumer.
     * @returns What the method returned, as JSON, or undefined for nothing.
     */
    private call(consumer: ServicePack, id: ScriptValue, range: ScriptValue, method: ScriptValue, json: ScriptValue) {
        const serviceId = text(id, 'call', 'id');
        const name = text(method, 'call', 'method');
        const resolved = this.services.get(serviceId, rangeOf(range, 'call'));
        const target = resolved.methods.get(name)?.method;
        if (target === undefined) throw new ScriptHostErrors.ServiceNoMethod({ id: serviceId, method: name });
        if (this.options.stopped() || target.pack.run === undefined || typeof json !== 'string') return undefined;
        const run = target.pack.run;
        return this.across(
            target.pack,
            () => this.options.engine().call(run, undefined, target.handle, json, consumer.context),
            (error) =>
                new ScriptHostErrors.ServiceMethodThrew({
                    id: serviceId,
                    method: name,
                    name: error.scriptName === '' ? 'a value' : error.scriptName,
                    message: error.scriptMessage
                })
        );
    }

    /**
     * Runs a function a consumer passed, for the pack whose method called it, in the consumer's
     * context.
     * @param token - The consumer's context, which the call handed the method's pack.
     */
    private callback(token: ScriptValue, index: ScriptValue, json: ScriptValue) {
        // Every context stops at once, so a callback never outlives the pack that passed it.
        const consumer = typeof token === 'number' ? this.options.packOf(token) : undefined;
        const callback = consumer?.callback;
        if (consumer === undefined || callback === undefined || typeof index !== 'number' || this.options.stopped()) {
            return undefined;
        }
        return this.across(
            consumer,
            () => this.options.engine().call(callback, undefined, index, typeof json === 'string' ? json : undefined),
            (error) =>
                new ScriptHostErrors.ServiceCallbackThrew({
                    pack: consumer.owner.name,
                    name: error.scriptName === '' ? 'a value' : error.scriptName,
                    message: error.scriptMessage
                })
        );
    }

    /**
     * Runs script in another pack's context, then has the pack encode what it returned, and
     * answers the JSON. A throw of the script becomes the error `wrap` makes, and a result that
     * is not plain data the `ServiceValue` that refused it. The watchdog's errors end the caller
     * too.
     */
    private across(pack: ServicePack, run: () => ScriptValue, wrap: (error: ScriptError) => Error): string | undefined {
        const engine = this.options.engine();
        const passOn = (error: unknown): never => {
            if (this.options.fatal(error) || !(error instanceof ScriptError)) throw error;
            throw wrap(error);
        };
        let value: ScriptValue;
        try {
            value = engine.inContext(pack.context, run);
        } catch (error) {
            return passOn(error);
        }
        const encode = pack.encode;
        // A getter of the result can make a call of its own, which encodes a result too. Its
        // refusal must not outlive it, or a getter that caught it would report it as this one's.
        const outer = this.refusal;
        try {
            if (encode === undefined) return undefined;
            this.refusal = undefined;
            const json = engine.inContext(pack.context, () => engine.call(encode, undefined, value));
            return typeof json === 'string' ? json : undefined;
        } catch (error) {
            // A getter of the result may run more of the pack's code, which a refusal did not end.
            const refusal = this.refusal;
            if (refusal !== undefined && !this.options.fatal(error) && error instanceof ScriptError) {
                throw new ScriptHostErrors.ServiceValue(refusal);
            }
            return passOn(error);
        } finally {
            this.refusal = outer;
            if (value instanceof ScriptHandle) engine.free(value);
        }
    }
}

/** A string argument of a member, or a refusal naming it. */
const text = (value: ScriptValue, member: string, argument: string): string => {
    if (typeof value !== 'string')
        throw new ScriptHostErrors.JspModuleArgument({ member, expected: 'a string', argument });
    return value;
};

/** A range argument, `*` when the pack gave none. */
const rangeOf = (value: ScriptValue, member: string): string =>
    value === undefined ? '*' : text(value, member, 'range');
