/**
 * Reads where each Java entity type keeps its synced fields, its entity data, out of the pinned
 * server jar's bytecode.
 *
 * A Java entity class declares each synced field with `SynchedEntityData.defineId(Class,
 * EntityDataSerializer)` in its static initializer, and the field's index is one past the last
 * index its superclasses took. So a field's index depends on the type: a villager keeps its
 * villager data at 19 and a zombie villager at 20. A client that reads a value of another
 * serializer at an index drops the connection, so the server looks every field up here by name
 * instead of writing indices down by hand.
 *
 * Nothing here loads or runs a class; the class files are parsed as data.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { JavaClass } from '@jsprismarine/java-classfile/classFile';
import { decodeInstructions, OPCODES } from '@jsprismarine/java-classfile/instructions';

import { hashFile } from '../fetch/hash.ts';
import type { JavaGoalReader } from '../java-goals/goals.ts';
import { createJavaGoalReader } from '../java-goals/goals.ts';
import { pinnedServerJar, readServerClasses } from '../java-goals/run.ts';
import { packageDir } from '../java/worldgen-cache.ts';
import { entityDataModuleSource } from './source.ts';

const SERIALIZERS = 'net/minecraft/network/syncher/EntityDataSerializers';
const SYNCHED_ENTITY_DATA = 'net/minecraft/network/syncher/SynchedEntityData';

/**
 * A release's entity data layout, as `entityData.json` spells it, and as `JavaEntityDataLayout`
 * in `@jsprismarine/protocol` reads it.
 *
 * Each class lists only the fields it declares, so a type's fields are its classes' in order, root
 * first, and a field's index is its place in that list.
 */
export interface JavaEntityDataCapture {
    /** The serializers by network id, as `EntityDataSerializers` names their fields, such as `BYTE`. */
    readonly serializers: readonly string[];
    /** The fields each class declares, by simple class name, each with its serializer's network id. */
    readonly classes: Readonly<Record<string, readonly { readonly name: string; readonly serializer: number }[]>>;
    /** Each entity type's classes that declare fields, by simple name, root first. */
    readonly types: Readonly<Record<string, readonly string[]>>;
}

/** The simple name of a binary class name: `ZombieVillager` for `.../zombie/ZombieVillager`. */
const simpleName = (className: string): string => className.slice(className.lastIndexOf('/') + 1);

/** The owner and name of a member an instruction names, `owner/Binary/Name.member`. */
const splitMember = (member: string): { readonly owner: string; readonly name: string } => {
    const dot = member.lastIndexOf('.');
    return { owner: member.slice(0, dot), name: member.slice(dot + 1) };
};

/** A class's static initializer, decoded, or none for a class without one. */
const staticInitializer = (parsed: JavaClass) => {
    const clinit = parsed.methods.find((method) => method.name === '<clinit>');
    return clinit?.code === undefined ? [] : decodeInstructions(parsed, clinit.code);
};

/**
 * The serializers in the order `EntityDataSerializers` registers them, which is their network
 * ids: each `registerSerializer` call takes the field read just before it.
 * @javaSee EntityDataSerializers.registerSerializer
 */
const serializerIds = (reader: JavaGoalReader): string[] => {
    const parsed = reader.javaClass(SERIALIZERS);
    if (parsed === undefined) throw new Error(`the server jar holds no ${SERIALIZERS}`);
    const names: string[] = [];
    let read: string | undefined;
    for (const instruction of staticInitializer(parsed)) {
        const member = instruction.member === undefined ? undefined : splitMember(instruction.member);
        if (instruction.opcode === OPCODES.GETSTATIC && member?.owner === SERIALIZERS) read = member.name;
        else if (instruction.opcode === OPCODES.INVOKESTATIC && member?.name === 'registerSerializer') {
            if (read === undefined) throw new Error('a serializer is registered without a field read before it');
            names.push(read);
            read = undefined;
        }
    }
    return names;
};

/**
 * The fields one class's static initializer defines, by the class each `defineId` call passes,
 * which is the class whose superclasses decide the index. Each call reads its class with an `ldc`
 * and its serializer from an `EntityDataSerializers` field, and stores the accessor in a field.
 * @javaSee SynchedEntityData.defineId
 */
const definedFields = (parsed: JavaClass): Map<string, [field: string, serializer: string][]> => {
    const byClass = new Map<string, [string, string][]>();
    const instructions = staticInitializer(parsed);
    let loaded: string | undefined;
    let serializer: string | undefined;
    for (const [at, instruction] of instructions.entries()) {
        const member = instruction.member === undefined ? undefined : splitMember(instruction.member);
        if (instruction.loads?.startsWith('class ')) loaded = instruction.loads.slice('class '.length);
        else if (instruction.opcode === OPCODES.GETSTATIC && member?.owner === SERIALIZERS) serializer = member.name;
        else if (
            instruction.opcode === OPCODES.INVOKESTATIC &&
            member?.owner === SYNCHED_ENTITY_DATA &&
            member.name === 'defineId'
        ) {
            const stored = instructions[at + 1];
            const field =
                stored?.opcode === OPCODES.PUTSTATIC && stored.member !== undefined
                    ? splitMember(stored.member)
                    : undefined;
            if (loaded === undefined || serializer === undefined || field === undefined) {
                throw new Error(`${parsed.name} defines entity data in a shape this reader does not follow`);
            }
            const fields = byClass.get(loaded) ?? [];
            fields.push([`${simpleName(field.owner)}.${field.name}`, serializer]);
            byClass.set(loaded, fields);
            loaded = undefined;
            serializer = undefined;
        }
    }
    return byClass;
};

/**
 * Every entity type's entity data layout, from the jar a reader reads.
 * @param reader - A reader over the jar's classes.
 */
export const captureJavaEntityData = (reader: JavaGoalReader): JavaEntityDataCapture => {
    const serializers = serializerIds(reader);
    const chains = new Map(
        [...reader.javaEntityClasses()].map(([type, className]) => [
            type,
            reader.javaSuperChain(className).toReversed()
        ])
    );

    // The fields each class's initializer defines, gathered across every class of every chain,
    // keyed by the class each definition names.
    const fields = new Map<string, [string, string][]>();
    for (const className of new Set([...chains.values()].flat())) {
        const parsed = reader.javaClass(className);
        if (parsed === undefined) continue;
        for (const [owner, defined] of definedFields(parsed))
            fields.set(owner, [...(fields.get(owner) ?? []), ...defined]);
    }

    const names = new Map<string, string>();
    for (const className of fields.keys()) {
        const name = simpleName(className);
        const other = names.get(name);
        if (other !== undefined && other !== className)
            throw new Error(`${other} and ${className} share a simple name`);
        names.set(name, className);
    }
    const serializerId = (field: string, serializer: string): number => {
        const id = serializers.indexOf(serializer);
        if (id < 0) throw new Error(`${field} uses ${serializer}, which is not registered`);
        return id;
    };

    const classes = Object.fromEntries(
        [...fields]
            .map(
                ([className, defined]) =>
                    [
                        simpleName(className),
                        defined.map(([name, serializer]) => ({ name, serializer: serializerId(name, serializer) }))
                    ] as const
            )
            .sort(([a], [b]) => a.localeCompare(b))
    );
    const types = Object.fromEntries(
        [...chains]
            .map(([type, chain]) => [type, chain.filter((className) => fields.has(className)).map(simpleName)] as const)
            .sort(([a], [b]) => a.localeCompare(b))
    );
    return { serializers, classes, types };
};

/**
 * The text of `entityData.json`: one line for the serializers, then one for each class and each
 * type, so a release bump's diff shows the classes and types that changed.
 * @param capture - The layout.
 */
export const entityDataSource = ({ serializers, classes, types }: JavaEntityDataCapture): string => {
    const lines = (record: Readonly<Record<string, unknown>>): string =>
        Object.entries(record)
            .map(([key, value]) => `        ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
            .join(',\n');
    return `{\n    "serializers": ${JSON.stringify(serializers)},\n    "classes": {\n${lines(classes)}\n    },\n    "types": {\n${lines(types)}\n    }\n}\n`;
};

/**
 * The layout a server jar holds, as `entityData.json` spells it.
 * @param bundlerJar - The server jar's bytes.
 */
export const entityDataFromJar = (bundlerJar: Buffer): string => {
    const classes = readServerClasses(bundlerJar);
    return entityDataSource(
        captureJavaEntityData(createJavaGoalReader((className) => classes.get(`${className}.class`)))
    );
};

/** The directory `dump:java-protocol` writes a release's protocol data to. */
export const releaseDir = (release: string): string => resolve(packageDir, '../protocol/src/java/versions', release);

/**
 * Writes `entityData.json` and `entityData.ts` for a release.
 * @param release - The release id.
 * @param bundlerJar - The release's server jar's bytes.
 */
export const writeEntityData = (release: string, bundlerJar: Buffer): void => {
    writeFileSync(join(releaseDir(release), 'entityData.json'), entityDataFromJar(bundlerJar));
    writeFileSync(join(releaseDir(release), 'entityData.ts'), entityDataModuleSource(release));
};

// `pnpm --filter @jsprismarine/bedrock-data run dump:java-entity-data [--java <release>]` writes the
// layout alone, from the jar `fetch:sources` caches, which needs no data generator run.
if (import.meta.filename === process.argv[1]) {
    const jar = await pinnedServerJar();
    if (!jar.exists) {
        throw new Error(
            `${jar.path} is missing. Run \`pnpm --filter @jsprismarine/bedrock-data run fetch:sources\` first, ` +
                `or set ${jar.envOverride} to a local copy of the Java ${jar.version} server jar.`
        );
    }
    const digest = await hashFile(jar.path, jar.hash.algorithm);
    if (digest !== jar.hash.value) {
        throw new Error(`${jar.path} has ${jar.hash.algorithm} ${digest}, but sources.json pins ${jar.hash.value}.`);
    }
    writeEntityData(jar.version, readFileSync(jar.path));
    console.log(`Wrote ${jar.version}'s entity data layout to ${releaseDir(jar.version)}`);
}
