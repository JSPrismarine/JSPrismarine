/**
 * Checks a value against one schema of Mojang's OpenRPC document.
 *
 * The document uses a small part of JSON Schema: `type` (one or a list), `enum`, an object's
 * `properties`, an array's `items` and `$ref` to a component. This checks exactly those. An
 * object's properties are optional, as Java's codecs read them, unless the schema lists them in
 * `required`, which only JSPrismarine's own methods use. A property the schema does not name is
 * ignored, as Java ignores it.
 */
import { isRecord } from './isRecord';

/** The component schemas a `$ref` points into, by component name. */
export type Components = Readonly<Record<string, unknown>>;

const REF_PREFIX = '#/components/schemas/';

const typeMatches = (type: unknown, value: unknown): boolean => {
    switch (type) {
        case 'boolean':
            return typeof value === 'boolean';
        case 'integer':
            return typeof value === 'number' && Number.isInteger(value);
        case 'number':
            return typeof value === 'number' && Number.isFinite(value);
        case 'string':
            return typeof value === 'string';
        case 'array':
            return Array.isArray(value);
        case 'object':
            return isRecord(value);
        default:
            return false;
    }
};

/**
 * Finds the first place a value breaks a schema.
 *
 * @param schema - A schema of the document, such as a method parameter's.
 * @param value - The value to check.
 * @param components - The document's component schemas.
 * @param path - Where the value is, for the message.
 * @returns What is wrong and where, or undefined when the value matches.
 */
export const schemaMismatch = (
    schema: unknown,
    value: unknown,
    components: Components,
    path = 'value'
): string | undefined => {
    if (!isRecord(schema)) return `${path}: the schema is not an object`;
    if (typeof schema.$ref === 'string') {
        const name = schema.$ref.startsWith(REF_PREFIX) ? schema.$ref.slice(REF_PREFIX.length) : undefined;
        const target = name === undefined ? undefined : components[name];
        if (target === undefined) return `${path}: ${schema.$ref} names no component`;
        return schemaMismatch(target, value, components, path);
    }
    const types: readonly unknown[] = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => typeMatches(type, value))) return `${path} is not ${types.join(' or ')}`;
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
        return `${path} is not one of ${schema.enum.map((entry: unknown) => JSON.stringify(entry)).join(', ')}`;
    }
    if (Array.isArray(value) && schema.items !== undefined) {
        for (const [index, item] of value.entries()) {
            const mismatch = schemaMismatch(schema.items, item, components, `${path}[${index}]`);
            if (mismatch !== undefined) return mismatch;
        }
    }
    if (isRecord(value) && Array.isArray(schema.required)) {
        const missing = schema.required.find((name: unknown) => typeof name === 'string' && value[name] === undefined);
        if (missing !== undefined) return `${path}.${String(missing)} is required`;
    }
    if (isRecord(value) && isRecord(schema.properties)) {
        for (const [name, field] of Object.entries(schema.properties)) {
            if (value[name] === undefined) continue;
            const mismatch = schemaMismatch(field, value[name], components, `${path}.${name}`);
            if (mismatch !== undefined) return mismatch;
        }
    }
    return undefined;
};
