/**
 * JSPrismarine's own Server Management Protocol methods, in the `jsprismarine:` namespace: the
 * server's addons, levels, packs and log, which Java's catalog has no methods for. The document
 * has the shape of Mojang's, so `rpc.discover` lists these methods beside Java's, and the
 * TypeScript types of each method are read from its schemas, so the document is their one source.
 */
import type { Player } from './mojangApi';

/** The parts of JSON Schema the document uses, which `schemaCheck` reads. */
interface Schema {
    readonly type?: 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object';
    readonly $ref?: string;
    readonly enum?: readonly string[];
    readonly items?: Schema;
    readonly properties?: Readonly<Record<string, Schema>>;
    /** The properties an object must have, which Mojang's schemas never list. */
    readonly required?: readonly string[];
}

/** One method or notification: a notification has no result. */
interface Entry {
    readonly name: string;
    readonly description: string;
    readonly params: readonly { readonly name: string; readonly schema: Schema }[];
    readonly result?: { readonly name: string; readonly schema: Schema };
}

const ref = <const Name extends string>(name: Name) => ({ $ref: `#/components/schemas/${name}` }) as const;

/**
 * The document: the components the methods' schemas refer to, which `rpc.discover` adds beside
 * Mojang's, and every method and notification. A `$ref` names one of these components or Mojang's
 * `player`.
 */
export const JSPRISMARINE_API = {
    components: {
        schemas: {
            addon: {
                type: 'object',
                required: ['key', 'installed', 'packs'],
                properties: {
                    key: { type: 'string' },
                    version: { type: 'string' },
                    from: { type: 'string' },
                    installed: { type: 'boolean' },
                    deprecated: { type: 'string' },
                    packs: { type: 'array', items: ref('addon_pack') }
                }
            },
            addon_pack: {
                type: 'object',
                required: ['kind', 'name', 'uuid', 'version'],
                properties: {
                    kind: { type: 'string', enum: ['behavior', 'resource'] },
                    name: { type: 'string' },
                    uuid: { type: 'string' },
                    version: { type: 'string' }
                }
            },
            addon_install: {
                type: 'object',
                required: ['spec'],
                properties: { spec: { type: 'string' }, as: { type: 'string' } }
            },
            reload_result: {
                type: 'object',
                required: ['failedAddons'],
                properties: {
                    failedAddons: { type: 'array', items: { type: 'string' } },
                    syncError: { type: 'string' }
                }
            },
            level: {
                type: 'object',
                required: ['id', 'name', 'attached', 'entry', 'players'],
                properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    attached: { type: 'boolean' },
                    entry: { type: 'boolean' },
                    players: { type: 'array', items: ref('player') }
                }
            },
            new_level: {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string' }, preset: { type: 'string' }, seed: { type: 'string' } }
            },
            log_line: {
                type: 'object',
                required: ['time', 'level', 'namespace', 'message'],
                properties: {
                    time: { type: 'string' },
                    level: { type: 'string' },
                    namespace: { type: 'string' },
                    message: { type: 'string' }
                }
            },
            script_error: {
                type: 'object',
                required: ['level', 'message'],
                properties: { level: { type: 'string' }, message: { type: 'string' } }
            }
        }
    },
    methods: [
        {
            name: 'jsprismarine:packs/reload',
            description:
                'Reload the behavior packs as /reload does: sync the addons, compile the functions, restart the scripts and read the permission files',
            params: [],
            result: { name: 'result', schema: ref('reload_result') }
        },
        {
            name: 'jsprismarine:addons',
            description: 'Get every addon addons.json or addons.lock.json names',
            params: [],
            result: { name: 'addons', schema: { type: 'array', items: ref('addon') } }
        },
        {
            name: 'jsprismarine:addons/install',
            description: 'Install an addon from an index, a URL or a path, as addon install does',
            params: [{ name: 'addon', schema: ref('addon_install') }],
            result: { name: 'addons', schema: { type: 'array', items: ref('addon') } }
        },
        {
            name: 'jsprismarine:addons/remove',
            description: 'Remove an installed addon by its key, as addon remove does',
            params: [{ name: 'key', schema: { type: 'string' } }],
            result: { name: 'addons', schema: { type: 'array', items: ref('addon') } }
        },
        {
            name: 'jsprismarine:levels',
            description: 'Get every level, the attached ones first',
            params: [],
            result: { name: 'levels', schema: { type: 'array', items: ref('level') } }
        },
        {
            name: 'jsprismarine:levels/create',
            description: 'Create a level, record it in levels.json and attach it',
            params: [{ name: 'level', schema: ref('new_level') }],
            result: { name: 'level', schema: ref('level') }
        },
        {
            name: 'jsprismarine:levels/attach',
            description: 'Attach a detached level by its name or UUID',
            params: [{ name: 'level', schema: { type: 'string' } }],
            result: { name: 'level', schema: ref('level') }
        },
        {
            name: 'jsprismarine:levels/detach',
            description: 'Detach an attached level by its name or UUID, moving its players to the entry level',
            params: [{ name: 'level', schema: { type: 'string' } }],
            result: { name: 'level', schema: ref('level') }
        },
        {
            name: 'jsprismarine:levels/delete',
            description: 'Delete a level levels.json records, and its files, detaching it first',
            params: [{ name: 'level', schema: { type: 'string' } }],
            result: { name: 'level', schema: ref('level') }
        },
        {
            name: 'jsprismarine:logs',
            description: 'Get the newest log lines since the management server started, oldest first',
            params: [{ name: 'count', schema: { type: 'integer' } }],
            result: { name: 'lines', schema: { type: 'array', items: ref('log_line') } }
        },
        {
            name: 'jsprismarine:notification/scripts/error',
            description: 'A behavior pack script logged an error',
            params: [{ name: 'error', schema: ref('script_error') }]
        },
        {
            name: 'jsprismarine:notification/levels/attached',
            description: 'A level attached',
            params: [{ name: 'level', schema: ref('level') }]
        },
        {
            name: 'jsprismarine:notification/levels/detached',
            description: 'A level detached',
            params: [{ name: 'level', schema: ref('level') }]
        }
    ]
} as const satisfies {
    readonly components: { readonly schemas: Readonly<Record<string, Schema>> };
    readonly methods: readonly Entry[];
};

type Components = typeof JSPRISMARINE_API.components.schemas;

/** The type a component name stands for: one of the document's, or Mojang's `player`. */
type RefType<Name extends string> = Name extends keyof Components
    ? SchemaType<Components[Name]>
    : Name extends 'player'
      ? Player
      : never;

/** The properties of an object schema, the required ones required and the rest optional. */
type ObjectType<Properties, Required extends string> = {
    readonly [K in keyof Properties as K extends Required ? K : never]: SchemaType<Properties[K]>;
} & {
    readonly [K in keyof Properties as K extends Required ? never : K]?: SchemaType<Properties[K]>;
};

/** The TypeScript type of a value one of the document's schemas accepts. */
export type SchemaType<S> = S extends { readonly $ref: `#/components/schemas/${infer Name}` }
    ? RefType<Name>
    : S extends { readonly enum: readonly (infer Value)[] }
      ? Value
      : S extends { readonly type: 'string' }
        ? string
        : S extends { readonly type: 'integer' | 'number' }
          ? number
          : S extends { readonly type: 'boolean' }
            ? boolean
            : S extends { readonly type: 'array'; readonly items: infer Item }
              ? readonly SchemaType<Item>[]
              : S extends { readonly type: 'object'; readonly properties: infer Properties }
                ? ObjectType<
                      Properties,
                      S extends { readonly required: readonly (infer Name extends string)[] } ? Name : never
                  >
                : unknown;

type ApiEntry = (typeof JSPRISMARINE_API.methods)[number];

/** A method's parameter by name, or no parameters. */
type ParamsOf<E extends ApiEntry> = E['params'] extends readonly [
    { readonly name: infer Name extends string; readonly schema: infer S }
]
    ? { readonly [K in Name]: SchemaType<S> }
    : Record<string, never>;

/** JSPrismarine's methods by name: the parameters by name and the result, as their schemas type them. */
export type JsprismarineMethods = {
    readonly [E in ApiEntry as E extends { readonly result: unknown } ? E['name'] : never]: {
        readonly params: ParamsOf<E>;
        readonly result: E extends { readonly result: { readonly schema: infer S } } ? SchemaType<S> : never;
    };
};

/** JSPrismarine's notifications by name, each with its parameters by name. */
export type JsprismarineNotifications = {
    readonly [E in ApiEntry as E extends { readonly result: unknown } ? never : E['name']]: ParamsOf<E>;
};

/** The `level` component: one of the server's levels. */
export type ManagedLevel = SchemaType<Components['level']>;

/** The `addon` component: one addon `addons.json` or its lock names. */
export type ManagedAddon = SchemaType<Components['addon']>;

/** The `log_line` component: one record of the server's log. */
export type LogLine = SchemaType<Components['log_line']>;
