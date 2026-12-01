/**
 * A villager's profession as the Bedrock entity holds it, and changing it as Java's brain does.
 *
 * Bedrock keeps a villager's job in a component group of the job's name: `farmer`, `librarian`,
 * `unskilled` for none, `nitwit`. Each sets `minecraft:variant`, which is what tells them from the
 * skin and biome groups, and a `minecraft:become_*` event adds each. Bedrock picks a job once, at
 * spawn, so those events never take the old job's group away; Java's villagers change jobs, so the
 * change here takes it away itself.
 */
import type { EntityDefinition, EntityInstance } from '@jsprismarine/entities';

import type { DataEntity } from './DataEntity';

/**
 * Whether an entity is Java's villager: the one whose brain is registered under
 * `minecraft:villager`, whatever identifier it spawns under here.
 */
export const isJavaVillager = (entity: DataEntity): boolean => entity.brainMob?.id === 'minecraft:villager';

/** The component every job's group sets, and no other group of a villager does. */
const JOB_COMPONENT = 'minecraft:variant';

/** The group Bedrock gives a villager with no job, and Java's id for having none. */
const NO_JOB_GROUP = 'unskilled';
const NO_PROFESSION = 'minecraft:none';

/** Each definition's job groups, worked out once, since every view of every entity asks. */
const jobGroups = new WeakMap<EntityDefinition, ReadonlySet<string>>();

/** The groups of a villager's definition that are jobs. */
const jobGroupsOf = (definition: EntityDefinition): ReadonlySet<string> => {
    const known = jobGroups.get(definition);
    if (known !== undefined) return known;
    const found = new Set(
        [...definition.componentGroups].filter(([, components]) => components.has(JOB_COMPONENT)).map(([name]) => name)
    );
    jobGroups.set(definition, found);
    return found;
};

/** A villager's profession by its Java id, or undefined for none, from the groups it has. */
const professionInGroups = (definition: EntityDefinition, groups: readonly string[]): string | undefined => {
    const jobs = jobGroupsOf(definition);
    const job = groups.find((group) => jobs.has(group));
    return job === undefined || job === NO_JOB_GROUP ? undefined : `minecraft:${job}`;
};

/**
 * A villager's profession by its Java id, such as `minecraft:librarian` or `minecraft:nitwit`, or
 * undefined for a villager with none, from the job group it has.
 * @param instance - The villager.
 */
export const villagerProfessionOf = (instance: EntityInstance): string | undefined =>
    professionInGroups(instance.type.entity, instance.activeComponentGroups());

/** The groups that dress a villager for a biome, `desert_villager` for the desert, by their ending. */
const BIOME_GROUP = /^([a-z]+)_villager$/;

/** The villager type a villager dresses as when no biome group says otherwise, as Java's default is. */
const DEFAULT_TYPE = 'minecraft:plains';

/** What a client is shown of a villager: the biome it dresses for, its profession and its level. */
export interface VillagerView {
    /** The Java villager type, such as `minecraft:desert`. */
    readonly type: string;
    /** The Java profession, `minecraft:none` for none. */
    readonly profession: string;
    /** Its trading level, from one, which the badge on its belt shows. */
    readonly level: number;
}

/**
 * What a client is shown of a villager, from the groups it has and its trading tier, or undefined
 * for an entity whose definition has no job groups.
 * @param definition - The entity's definition.
 * @param groups - Its active component groups.
 * @param tradeTier - Its trading tier, from zero, when it has traded or been asked for offers.
 * @javaSee VillagerData.STREAM_CODEC
 */
export const villagerViewOf = (
    definition: EntityDefinition,
    groups: readonly string[],
    tradeTier: number | undefined
): VillagerView | undefined => {
    if (jobGroupsOf(definition).size === 0) return undefined;
    const biome = groups.map((group) => group.match(BIOME_GROUP)?.[1]).find((name) => name !== undefined);
    return {
        type: biome === undefined ? DEFAULT_TYPE : `minecraft:${biome}`,
        profession: professionInGroups(definition, groups) ?? NO_PROFESSION,
        level: (tradeTier ?? 0) + 1
    };
};

/** What the events that give a villager a profession are called before the profession. */
const BECOME_EVENT = 'minecraft:become_';

/**
 * The event of a villager's definition that gives it a profession: the `minecraft:become_*` event
 * that adds the profession's group. Read off the groups each adds rather than off its name, since
 * Bedrock spells the shepherd's `become_sheperd`.
 */
const becomeEventOf = (definition: EntityDefinition, group: string): string | undefined =>
    [...definition.events].find(([name, node]) => name.startsWith(BECOME_EVENT) && node.add.includes(group))?.[0];

/**
 * Gives a villager a profession, `minecraft:none` for none: runs the event that adds the job's
 * group, and takes every other job's group away, which Bedrock's own events leave.
 * @param instance - The villager.
 * @param profession - The Java profession id.
 * @returns Whether the definition has a job group and an event for the profession.
 * @javaSee VillagerData.withProfession(Lnet/minecraft/core/Holder;)Lnet/minecraft/world/entity/npc/villager/VillagerData;
 */
export const changeVillagerProfession = (instance: EntityInstance, profession: string): boolean => {
    const definition = instance.type.entity;
    const group = profession === NO_PROFESSION ? NO_JOB_GROUP : profession.replace(/^minecraft:/, '');
    const jobs = jobGroupsOf(definition);
    const event = becomeEventOf(definition, group);
    if (!jobs.has(group) || event === undefined) return false;

    const stale = instance.activeComponentGroups().filter((active) => jobs.has(active) && active !== group);
    instance.applyEffects({
        event: 'jsprismarine:change_villager_profession',
        addGroups: [],
        removeGroups: stale,
        propertyWrites: [],
        outgoingTriggers: [],
        actions: [],
        unhandled: []
    });
    instance.fire(event);
    instance.applyQueuedEvents();
    return true;
};
