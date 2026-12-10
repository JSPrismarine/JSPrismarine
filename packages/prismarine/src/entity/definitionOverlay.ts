/**
 * Rewrites one component of an entity file in the shape a behavior pack writes, wherever the
 * file declares it: in its base components and in each component group.
 */
import { isRecord } from '../utils/isRecord';

/** The identifier an entity file declares, or undefined for a file that is not an entity's. */
export const entityFileIdentifier = (data: unknown): string | undefined => {
    const entity = isRecord(data) ? data['minecraft:entity'] : undefined;
    const description = isRecord(entity) ? entity['description'] : undefined;
    const identifier = isRecord(description) ? description['identifier'] : undefined;
    return typeof identifier === 'string' ? identifier : undefined;
};

/**
 * Applies `rewrite` to every body of `component` the file declares.
 *
 * @param data - The parsed JSON of an entity file.
 * @param component - The component to rewrite, such as `minecraft:breedable`.
 * @param rewrite - Builds the replacement body from the declared one and the component group
 *   that declares it, undefined for the base components, or answers undefined to take the
 *   component out.
 * @returns The same object when the file declares no such component; otherwise a copy with
 *   each body replaced or removed.
 */
export const withComponentRewritten = (
    data: unknown,
    component: string,
    rewrite: (body: Record<string, unknown>, group: string | undefined) => Record<string, unknown> | undefined
): unknown =>
    withComponentReplaced(data, component, (body, group) => {
        const replacement = rewrite(body, group);
        return replacement === undefined ? {} : { [component]: replacement };
    });

/**
 * Replaces every body of `component` the file declares with the components `replace` builds
 * from it, in its base components and in each component group. An empty result removes the
 * component; a result under another name swaps it for that component.
 *
 * @param data - The parsed JSON of an entity file.
 * @param component - The component to replace, such as `minecraft:behavior.swell`.
 * @param replace - Builds the components that take the declared body's place, from the body and
 *   the component group that declares it, undefined for the base components.
 * @returns The same object when the file declares no such component; otherwise a copy with
 *   each body replaced.
 */
export const withComponentReplaced = (
    data: unknown,
    component: string,
    replace: (
        body: Record<string, unknown>,
        group: string | undefined
    ) => Readonly<Record<string, Record<string, unknown>>>
): unknown => {
    if (!isRecord(data)) return data;
    const entity = data['minecraft:entity'];
    if (!isRecord(entity)) return data;
    const components = entity['components'];
    const groups = entity['component_groups'];
    const declares =
        (isRecord(components) && isRecord(components[component])) ||
        (isRecord(groups) && Object.values(groups).some((group) => isRecord(group) && isRecord(group[component])));
    if (!declares) return data;

    const replaced = (map: unknown, group: string | undefined): unknown => {
        if (!isRecord(map)) return map;
        const body = map[component];
        if (!isRecord(body)) return map;
        // In place, so the components keep the order the file wrote them in.
        return Object.fromEntries(
            Object.entries(map).flatMap(([name, value]) =>
                name === component ? Object.entries(replace(body, group)) : [[name, value] as const]
            )
        );
    };
    return {
        ...data,
        'minecraft:entity': {
            ...entity,
            ...(components === undefined ? {} : { components: replaced(components, undefined) }),
            ...(isRecord(groups)
                ? {
                      component_groups: Object.fromEntries(
                          Object.entries(groups).map(([name, group]) => [name, replaced(group, name)])
                      )
                  }
                : {})
        }
    };
};

/**
 * Takes every body of `components` off an entity file, in its base components and each component
 * group.
 *
 * @param data - The parsed JSON of an entity file.
 * @param remove - Whether a component is one to take off.
 * @returns The same object when the file declares none of them; otherwise a copy without them.
 */
export const withoutComponents = (data: unknown, remove: (component: string) => boolean): unknown => {
    if (!isRecord(data)) return data;
    const entity = data['minecraft:entity'];
    if (!isRecord(entity)) return data;
    const components = entity['components'];
    const groups = entity['component_groups'];
    const declares = (map: unknown): boolean => isRecord(map) && Object.keys(map).some(remove);
    if (!declares(components) && !(isRecord(groups) && Object.values(groups).some(declares))) return data;

    const kept = (map: unknown): unknown =>
        isRecord(map) ? Object.fromEntries(Object.entries(map).filter(([name]) => !remove(name))) : map;
    return {
        ...data,
        'minecraft:entity': {
            ...entity,
            ...(components === undefined ? {} : { components: kept(components) }),
            ...(isRecord(groups)
                ? {
                      component_groups: Object.fromEntries(
                          Object.entries(groups).map(([name, group]) => [name, kept(group)])
                      )
                  }
                : {})
        }
    };
};

/**
 * Removes every body of `component` the file declares.
 *
 * @param data - The parsed JSON of an entity file.
 * @param component - The component to remove, such as `minecraft:spawn_egg_interaction`.
 * @returns The same object when the file declares no such component; otherwise a copy without it.
 */
export const withoutComponent = (data: unknown, component: string): unknown =>
    withoutComponents(data, (name) => name === component);

/**
 * Every component an entity file declares, in its base components and in each component group.
 *
 * @param data - The parsed JSON of an entity file.
 */
export const declaredAnywhere = (data: unknown): ReadonlySet<string> => {
    const entity = isRecord(data) ? data['minecraft:entity'] : undefined;
    if (!isRecord(entity)) return new Set();
    const groups = isRecord(entity['component_groups']) ? Object.values(entity['component_groups']) : [];
    return new Set([entity['components'], ...groups].flatMap((map) => (isRecord(map) ? Object.keys(map) : [])));
};

/**
 * Adds a component to an entity file: to its base components, or, given anchors, to each
 * component group that declares one of them, so it comes and goes with them. An anchor the base
 * components declare puts it there too.
 *
 * @param data - The parsed JSON of an entity file.
 * @param component - The component to add, which the file does not declare.
 * @param body - Its body.
 * @param anchors - The components it goes beside; empty for the base components.
 * @returns The same object when an anchor is given and the file declares none of them;
 *   otherwise a copy with the component added.
 */
export const withComponentAdded = (
    data: unknown,
    component: string,
    body: Record<string, unknown>,
    anchors: readonly string[] = []
): unknown => {
    if (!isRecord(data)) return data;
    const entity = data['minecraft:entity'];
    if (!isRecord(entity)) return data;
    const components = isRecord(entity['components']) ? entity['components'] : {};
    const groups = isRecord(entity['component_groups']) ? entity['component_groups'] : {};
    const anchored = (map: unknown): boolean => isRecord(map) && anchors.some((anchor) => isRecord(map[anchor]));
    const inBase = anchors.length === 0 || anchored(components);
    const inGroups = Object.keys(groups).filter((name) => anchored(groups[name]));
    if (!inBase && inGroups.length === 0) return data;
    return {
        ...data,
        'minecraft:entity': {
            ...entity,
            components: inBase ? { ...components, [component]: body } : components,
            ...(inGroups.length === 0
                ? {}
                : {
                      component_groups: Object.fromEntries(
                          Object.entries(groups).map(([name, group]) => [
                              name,
                              inGroups.includes(name) && isRecord(group) ? { ...group, [component]: body } : group
                          ])
                      )
                  })
        }
    };
};
