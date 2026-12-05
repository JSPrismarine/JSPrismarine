/**
 * The registry behind `@jsprismarine/services`: the services the packs provide and the patches
 * they make, each owned by the pack that registered it, folded in the world's pack order whenever
 * a pack asks for one ([ADR 0032](../../../../docs/adr/0032-packs-call-each-other-through-a-service-registry.md)).
 * It knows nothing of the engine: the runtime hands it each method as a value of its own and tells
 * it who owns it.
 */
import { ScriptHostErrors } from '@jsprismarine/errors/script-host';

import { isRecord } from '../isRecord';
import { PLACEHOLDER_NAME } from './placeholders';
import type { ServiceRange, ServiceVersion } from './serviceVersions';
import { matchesRange, parseRange, parseServiceVersion } from './serviceVersions';

/** A service id: `namespace:name`, each part a placeholder name. */
export const SERVICE_ID = new RegExp(
    `^${PLACEHOLDER_NAME.source.slice(1, -1)}:${PLACEHOLDER_NAME.source.slice(1, -1)}$`
);

/** The pack that registered a provider or a patch. */
export interface ServiceOwner {
    /** The name the content log reports it under. */
    readonly name: string;
    /** Its place in the world's pack order. A higher rank comes later, and wins. */
    readonly rank: number;
}

/** What a pack provides. */
export interface ServiceProvision<Method> {
    /** `MAJOR.MINOR.PATCH`. */
    readonly version: string;
    readonly methods: ReadonlyMap<string, Method>;
    /** Plain data, as parsed from JSON. */
    readonly data?: unknown;
}

/** What a pack patches. */
export interface ServicePatch<Method> {
    /** The versions of the service the patch applies to. */
    readonly range: string;
    /** Methods that replace the service's own of the same name, or add to them. */
    readonly methods?: ReadonlyMap<string, Method>;
    /** A JSON merge patch over the service's data. */
    readonly data?: unknown;
}

/** A method of a resolved service, with the pack that gave it, the provider or a patch. */
export interface ResolvedMethod<Method> {
    readonly owner: ServiceOwner;
    readonly method: Method;
}

/** A service as it resolves now: its provider, with every patch that applies folded in. */
export interface ResolvedService<Method> {
    readonly id: string;
    readonly version: string;
    /** The pack that provides it. */
    readonly owner: ServiceOwner;
    /** The provider's data with each patch's merged in, a new value each resolution. */
    readonly data: unknown;
    readonly methods: ReadonlyMap<string, ResolvedMethod<Method>>;
    /** The packs whose patches apply, in the order they apply. */
    readonly patches: readonly ServiceOwner[];
}

/** What the registry tells the runtime. */
export interface ScriptServicesOptions<Method> {
    /** Frees a method once its registration ends, however it ends. */
    readonly dispose: (method: Method) => void;
    /** Told the first time a patch is skipped because the version it found is outside its range. */
    readonly skipped: (owner: ServiceOwner, id: string, version: string, range: string) => void;
}

type Registration<Method> = { readonly owner: ServiceOwner; readonly id: string } & (
    | { readonly kind: 'provide'; readonly version: string; readonly provision: ServiceProvision<Method> }
    | {
          readonly kind: 'patch';
          readonly range: string;
          readonly parsed: ServiceRange;
          readonly patch: ServicePatch<Method>;
          /** Whether a skip has reached the log. */
          reported: boolean;
      }
);

/** Checks a service id, as every member that takes one does. */
const checkId = (id: string): void => {
    if (!SERVICE_ID.test(id)) throw new ScriptHostErrors.ServiceId({ id });
};

/**
 * Merges a JSON merge patch into a value, as RFC 7386 says: an object merges key by key, `null`
 * removes a key, and anything else replaces the value.
 * @returns A new value; neither argument changes.
 */
const mergePatch = (target: unknown, patch: unknown): unknown => {
    if (!isRecord(patch)) return patch;
    // A null prototype, so a `__proto__` key is set as a key like any other rather than through
    // the setter `Object.prototype` has for it.
    const merged: Record<string, unknown> = Object.create(null);
    if (isRecord(target)) for (const [key, value] of Object.entries(target)) merged[key] = value;
    for (const [key, value] of Object.entries(patch)) {
        if (value === null) delete merged[key];
        else merged[key] = mergePatch(merged[key], value);
    }
    return merged;
};

/** The services of one runtime, with the packs that provide and patch them. */
export class ScriptServices<Method> {
    private readonly options: ScriptServicesOptions<Method>;
    private readonly registrations = new Map<number, Registration<Method>>();
    /** The next registration's id. No id is given twice, so a stale one unregisters nothing. */
    private nextId = 1;

    public constructor(options: ScriptServicesOptions<Method>) {
        this.options = options;
    }

    /**
     * Provides a service for a pack.
     * @returns The registration's id, which {@link unregister} takes.
     * @throws {TypeError} For a malformed id or version, or a provider without methods.
     * @throws {Error} For an id the pack provides already.
     */
    public provide(owner: ServiceOwner, id: string, provision: ServiceProvision<Method>): number {
        checkId(id);
        if (parseServiceVersion(provision.version) === undefined) {
            throw new ScriptHostErrors.ServiceVersion({ version: provision.version });
        }
        if (provision.methods.size === 0) {
            throw new ScriptHostErrors.ServiceEmpty({ what: 'provider', id, missing: 'methods' });
        }
        this.refuseSecond(owner, id, 'provide', 'provides');
        return this.add({ kind: 'provide', owner, id, version: provision.version, provision });
    }

    /**
     * Patches a service for a pack.
     * @returns The registration's id, which {@link unregister} takes.
     * @throws {TypeError} For a malformed id or range, or a patch with neither methods nor data.
     * @throws {Error} For an id the pack patches already.
     */
    public patch(owner: ServiceOwner, id: string, patch: ServicePatch<Method>): number {
        checkId(id);
        const parsed = parseRange(patch.range);
        if ((patch.methods === undefined || patch.methods.size === 0) && patch.data === undefined) {
            throw new ScriptHostErrors.ServiceEmpty({ what: 'patch', id, missing: 'methods or data' });
        }
        this.refuseSecond(owner, id, 'patch', 'patches');
        return this.add({ kind: 'patch', owner, id, range: patch.range, parsed, patch, reported: false });
    }

    /** Ends a registration, when it is the owner's. An id that is not registered is left alone. */
    public unregister(id: number, owner: ServiceOwner): void {
        const registration = this.registrations.get(id);
        if (registration === undefined || registration.owner !== owner) return;
        this.registrations.delete(id);
        const methods = registration.kind === 'provide' ? registration.provision.methods : registration.patch.methods;
        for (const method of methods?.values() ?? []) this.options.dispose(method);
    }

    /** Ends every registration of a pack, as its scripts stop. */
    public release(owner: ServiceOwner): void {
        for (const [id, registration] of this.registrations) {
            if (registration.owner === owner) this.unregister(id, owner);
        }
    }

    /**
     * The service an id resolves to now, when its version is in the range.
     * @throws {TypeError} For a malformed id or range.
     * @throws {Error} `ServiceMissing` when no pack provides it, `ServiceIncompatible` when its
     *   version is outside the range.
     */
    public get(id: string, range: string): ResolvedService<Method> {
        checkId(id);
        const parsed = parseRange(range);
        const resolved = this.resolve(
            id,
            [...this.registrations.values()].filter((registration) => registration.id === id)
        );
        if (resolved === undefined) throw new ScriptHostErrors.ServiceMissing({ id });
        const version = parseServiceVersion(resolved.version);
        if (version === undefined || !matchesRange(version, parsed)) {
            throw new ScriptHostErrors.ServiceIncompatible({ id, version: resolved.version, range });
        }
        return resolved;
    }

    /** Every service a pack provides, as each resolves now, by id. */
    public list(): ResolvedService<Method>[] {
        const byId = Map.groupBy(this.registrations.values(), ({ id }) => id);
        return [...byId.keys()]
            .sort()
            .map((id) => this.resolve(id, byId.get(id) ?? []))
            .filter((resolved) => resolved !== undefined);
    }

    private add(registration: Registration<Method>): number {
        const id = this.nextId++;
        this.registrations.set(id, registration);
        return id;
    }

    private refuseSecond(owner: ServiceOwner, id: string, kind: 'provide' | 'patch', what: string): void {
        for (const registration of this.registrations.values()) {
            if (registration.owner === owner && registration.id === id && registration.kind === kind) {
                throw new ScriptHostErrors.ServiceTaken({ what, id });
            }
        }
    }

    /**
     * Folds an id's registrations in pack order, lowest first: a provider replaces everything
     * before it, and a patch whose range matches the version so far changes it. Within a pack its
     * provider comes before its patch, whichever it registered first.
     */
    private resolve(id: string, registrations: readonly Registration<Method>[]): ResolvedService<Method> | undefined {
        const ordered = registrations.toSorted(
            (a, b) => a.owner.rank - b.owner.rank || Number(a.kind === 'patch') - Number(b.kind === 'patch')
        );
        let folded:
            | {
                  owner: ServiceOwner;
                  version: string;
                  parsed: ServiceVersion;
                  data: unknown;
                  methods: Map<string, ResolvedMethod<Method>>;
                  patches: ServiceOwner[];
              }
            | undefined;
        for (const registration of ordered) {
            const { owner } = registration;
            if (registration.kind === 'provide') {
                const { version, provision } = registration;
                const parsed = parseServiceVersion(version);
                if (parsed === undefined) continue;
                folded = {
                    owner,
                    version,
                    parsed,
                    data: provision.data,
                    methods: new Map([...provision.methods].map(([name, method]) => [name, { owner, method }])),
                    patches: []
                };
                continue;
            }
            if (folded === undefined) continue;
            if (!matchesRange(folded.parsed, registration.parsed)) {
                if (!registration.reported) {
                    registration.reported = true;
                    this.options.skipped(owner, id, folded.version, registration.range);
                }
                continue;
            }
            const { patch } = registration;
            for (const [name, method] of patch.methods ?? []) folded.methods.set(name, { owner, method });
            if (patch.data !== undefined) folded.data = mergePatch(folded.data, patch.data);
            folded.patches.push(owner);
        }
        if (folded === undefined) return undefined;
        const { owner, version, data, methods, patches } = folded;
        return { id, version, owner, data, methods, patches };
    }
}
