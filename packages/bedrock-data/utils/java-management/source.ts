/**
 * Turns the data generator's `reports/json-rpc-api-schema.json`, the OpenRPC document of Java's
 * Server Management Protocol, into the TypeScript module `@jsprismarine/management-protocol`
 * types its methods and notifications with.
 *
 * The document is JSON Schema of a small kind: an object's properties, an array's items, a
 * string enum, `boolean`, `integer`, `number`, `string`, a list of types, and a `$ref` to one of
 * its own components. {@link typeOf} covers exactly those and throws on anything else, so a
 * release that starts using another keyword fails the dump instead of typing it wrongly.
 */
import { isRecord } from '../isRecord.ts';

/** One parameter or result of a method, as the document names it. */
export interface ApiValue {
    readonly name: string;
    readonly schema: unknown;
    readonly required?: boolean;
}

/** One method or notification of the document. */
export interface ApiMethod {
    readonly name: string;
    readonly description?: string;
    readonly params: readonly ApiValue[];
    readonly result?: ApiValue;
}

/** The parts of the document the module is written from. */
export interface ApiDocument {
    readonly openrpc: string;
    readonly info: { readonly title: string; readonly version: string };
    readonly methods: readonly ApiMethod[];
    readonly components: { readonly schemas: Readonly<Record<string, unknown>> };
}

const NOTIFICATION_PREFIX = 'minecraft:notification/';

/**
 * Checks the report's shape before anything is generated from it.
 * @param value - The parsed report.
 * @returns The report, typed.
 * @throws Error when a part the module needs is missing or of the wrong kind.
 */
export const apiDocumentOf = (value: unknown): ApiDocument => {
    if (!isRecord(value) || typeof value.openrpc !== 'string') throw new Error('the report is not an OpenRPC document');
    const { info, methods, components } = value;
    if (!isRecord(info) || typeof info.title !== 'string' || typeof info.version !== 'string') {
        throw new Error('the report has no info.title and info.version');
    }
    if (!Array.isArray(methods)) throw new Error('the report has no methods list');
    if (!isRecord(components) || !isRecord(components.schemas)) throw new Error('the report has no component schemas');
    const valueOf = (entry: unknown, where: string): ApiValue => {
        if (!isRecord(entry) || typeof entry.name !== 'string') throw new Error(`${where} has no name`);
        return { name: entry.name, schema: entry.schema, ...(entry.required === true ? { required: true } : {}) };
    };
    return {
        openrpc: value.openrpc,
        info: { title: info.title, version: info.version },
        components: { schemas: components.schemas },
        methods: methods.map((method: unknown, index) => {
            if (!isRecord(method) || typeof method.name !== 'string' || !Array.isArray(method.params)) {
                throw new Error(`method ${index} has no name or params`);
            }
            const name = method.name;
            return {
                name,
                ...(typeof method.description === 'string' ? { description: method.description } : {}),
                params: method.params.map((param: unknown) => valueOf(param, `a param of ${name}`)),
                ...(method.result === undefined ? {} : { result: valueOf(method.result, `the result of ${name}`) })
            };
        })
    };
};

/** `user_ban` to `UserBan`: the TypeScript name of a component. */
export const componentTypeName = (component: string): string =>
    component
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join('');

const PRIMITIVES: Readonly<Record<string, string>> = {
    boolean: 'boolean',
    integer: 'number',
    number: 'number',
    string: 'string'
};

/**
 * The TypeScript type of one schema.
 * @param schema - A schema of the document.
 * @param where - What the schema describes, for the error.
 * @returns The type, as source text.
 * @throws Error on a keyword this generator does not know.
 */
export const typeOf = (schema: unknown, where: string): string => {
    if (!isRecord(schema)) throw new Error(`${where}: the schema is not an object`);
    if (typeof schema.$ref === 'string') {
        const match = /^#\/components\/schemas\/([a-z_]+)$/.exec(schema.$ref);
        if (match === null) throw new Error(`${where}: ${schema.$ref} is not a component reference`);
        return componentTypeName(match[1]!);
    }
    if (Array.isArray(schema.type)) {
        return schema.type.map((type: unknown) => typeOf({ type }, where)).join(' | ');
    }
    if (schema.type === 'array') return `readonly (${typeOf(schema.items, `${where}[]`)})[]`;
    if (schema.type === 'object') {
        if (!isRecord(schema.properties)) throw new Error(`${where}: an object schema has no properties`);
        const fields = Object.entries(schema.properties).map(
            ([name, field]) => `readonly ${name}?: ${typeOf(field, `${where}.${name}`)};`
        );
        return `{ ${fields.join(' ')} }`;
    }
    if (schema.type === 'string' && Array.isArray(schema.enum)) {
        return schema.enum.map((value: unknown) => JSON.stringify(value)).join(' | ');
    }
    if (typeof schema.type === 'string' && PRIMITIVES[schema.type] !== undefined) return PRIMITIVES[schema.type]!;
    throw new Error(`${where}: unknown schema ${JSON.stringify(schema)}`);
};

const doc = (text: string | undefined, indent: string): string =>
    text === undefined ? '' : `${indent}/** ${text} */\n`;

const paramsType = (method: ApiMethod): string =>
    method.params.length === 0
        ? 'Record<string, never>'
        : `{ ${method.params.map((param) => `readonly ${param.name}: ${typeOf(param.schema, `${method.name}(${param.name})`)};`).join(' ')} }`;

/**
 * The module's source: one type per component, the release and API version, and the method and
 * notification maps the server's handlers and notifications are checked against.
 *
 * @param release - The Java release the report is from, such as `26.3`.
 * @param api - The report.
 * @returns The source of `mojangApi.ts`, before Prettier.
 */
export const mojangApiSource = (release: string, api: ApiDocument): string => {
    const components = Object.entries(api.components.schemas).map(([name, schema]) => {
        const type = typeOf(schema, name);
        const declaration = type.startsWith('{')
            ? `export interface ${componentTypeName(name)} ${type}`
            : `export type ${componentTypeName(name)} = ${type};`;
        return `/** The \`${name}\` component. */\n${declaration}`;
    });
    const methods = api.methods.filter((method) => !method.name.startsWith(NOTIFICATION_PREFIX));
    const notifications = api.methods.filter((method) => method.name.startsWith(NOTIFICATION_PREFIX));
    const methodEntries = methods.map((method) => {
        if (method.result === undefined) throw new Error(`${method.name} has no result`);
        const result = typeOf(method.result.schema, `${method.name} result`);
        return `${doc(method.description, '    ')}    ${JSON.stringify(method.name)}: { readonly params: ${paramsType(method)}; readonly result: ${result} };`;
    });
    const notificationEntries = notifications.map(
        (method) => `${doc(method.description, '    ')}    ${JSON.stringify(method.name)}: ${paramsType(method)};`
    );
    return `// Generated by \`pnpm --filter @jsprismarine/bedrock-data run dump:java-management --java ${release}\`. Do not edit.

import document from './mojangApi.json' with { type: 'json' };

/** The Java release whose data generator wrote \`mojangApi.json\`. */
export const JAVA_RELEASE = ${JSON.stringify(release)};

/** The Server Management Protocol version of that release, as its \`rpc.discover\` reports it. */
export const API_VERSION = ${JSON.stringify(api.info.version)};

/**
 * Java ${release}'s OpenRPC document, \`reports/json-rpc-api-schema.json\` as its data generator
 * wrote it: every method and notification of the protocol, with its parameters and result.
 */
export const MOJANG_API = document;

${components.join('\n\n')}

/** Every method a client can call, by name: its parameters by name, and its result. */
export interface Methods {
${methodEntries.join('\n')}
}

/** Every notification the server can send, by name: its parameters by name. */
export interface Notifications {
${notificationEntries.join('\n')}
}
`;
};
