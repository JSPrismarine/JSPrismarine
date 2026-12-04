/**
 * Registry entries and enums on the Java wire: each as its network id, the entry's place in the
 * release's static registry or the enum's place in its id order.
 */
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import type { WireType } from '../../wire/fieldTypes';
import { custom } from '../../wire/fieldTypes';
import type { JavaRegistry } from '../versions/javaRegistry';
import type { JavaTables } from '../versions/javaTables';
import { javaTables } from '../versions/javaTables';
import { varInt } from '../wire/javaTypes';

/**
 * Picks one static registry out of a release's tables. A codec holds this rather than the registry,
 * so it reads the registry of the release it is encoding or decoding.
 */
export type RegistryOf = (tables: JavaTables) => JavaRegistry;

/** An entry's network id, or a throw naming the registry that lacks it. */
export const idIn = (registry: JavaRegistry, name: string, entry: string): number => {
    const id = registry.idOf(entry);
    if (id === undefined) throw new ProtocolWireErrors.JavaRegistryEntryUnknown({ registry: name, entry });
    return id;
};

/** The entry a network id names, or a throw for an id past the registry's end. */
export const entryIn = (registry: JavaRegistry, name: string, id: number): string => {
    const entry = registry.nameOf(id);
    if (entry === undefined) throw new ProtocolWireErrors.JavaRegistryEntryUnknown({ registry: name, entry: `#${id}` });
    return entry;
};

/** A registry entry by its network id, in the release being encoded or decoded. */
export const registryEntry = (registry: RegistryOf, name: string): WireType<string> =>
    custom<string>(
        name,
        (s, entry) => varInt.write(s, idIn(registry(javaTables()), name, entry)),
        (s) => entryIn(registry(javaTables()), name, varInt.read(s))
    );

/** An enum Java writes as its id, by the names in id order. */
export const enumOf = <T extends string>(wire: string, names: readonly T[]): WireType<T> =>
    custom<T>(
        wire,
        (s, name) => varInt.write(s, names.indexOf(name)),
        (s) => {
            const id = varInt.read(s);
            const name = names[id];
            if (name === undefined)
                throw new ProtocolWireErrors.JavaRegistryEntryUnknown({ registry: wire, entry: `#${id}` });
            return name;
        }
    );
