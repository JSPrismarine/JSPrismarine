/**
 * Keeps the built-in parts of an entity type a behavior pack redefines.
 *
 * The entity overlay in `@jsprismarine/entities` defines the types Bedrock runs in its engine
 * rather than from a file, such as the dropped item, the experience orb and the painting. Each
 * definition carries a host component, such as `jsprismarine:item`, that makes the server run the
 * type, and the box and health the engine gives it. A pack later in the stack that ships its own
 * file for one of these types replaces the overlay's file, as any later file does. Bedrock keeps
 * the type working whatever such a file says, so a pack's `minecraft:item` that only adds a name
 * tag still leaves dropped stacks on the ground. Without this, a pack's file drops the host
 * component, and the server drops nothing.
 */
import { isRecord } from '../utils/isRecord';
import { entityFileIdentifier } from './definitionOverlay';

/**
 * Builds the overlay that gives a pack's file for a built-in type the components it leaves out.
 *
 * @param builtIns - The built-in entity files, by identifier.
 * @returns A function of one entity file in the shape a behavior pack writes. It returns the same
 *   object for a file of no built-in type, or one that declares every built-in component;
 *   otherwise a copy with the missing components added and the file's own left as they are.
 */
export const withBuiltInComponents =
    (builtIns: ReadonlyMap<string, unknown>) =>
    (data: unknown): unknown => {
        const identifier = entityFileIdentifier(data);
        const builtIn = identifier === undefined ? undefined : builtIns.get(identifier);
        if (builtIn === undefined || builtIn === data || !isRecord(data)) return data;

        const builtInEntity = isRecord(builtIn) ? builtIn['minecraft:entity'] : undefined;
        const builtInComponents = isRecord(builtInEntity) ? builtInEntity['components'] : undefined;
        const entity = data['minecraft:entity'];
        if (!isRecord(builtInComponents) || !isRecord(entity)) return data;

        const components = isRecord(entity['components']) ? entity['components'] : {};
        const missing = Object.entries(builtInComponents).filter(([name]) => !(name in components));
        if (missing.length === 0) return data;

        return {
            ...data,
            'minecraft:entity': { ...entity, components: { ...Object.fromEntries(missing), ...components } }
        };
    };
