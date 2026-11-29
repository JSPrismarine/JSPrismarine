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

/** The component every job's group sets, and no other group of a villager does. */
const JOB_COMPONENT = 'minecraft:variant';

/** The group Bedrock gives a villager with no job, and Java's id for having none. */
const NO_JOB_GROUP = 'unskilled';
const NO_PROFESSION = 'minecraft:none';

/** The groups of a villager's definition that are jobs. */
const jobGroupsOf = (definition: EntityDefinition): ReadonlySet<string> =>
    new Set(
        [...definition.componentGroups].filter(([, components]) => components.has(JOB_COMPONENT)).map(([name]) => name)
    );

/**
 * A villager's profession by its Java id, such as `minecraft:librarian` or `minecraft:nitwit`, or
 * undefined for a villager with none, from the job group it has.
 * @param instance - The villager.
 */
export const villagerProfessionOf = (instance: EntityInstance): string | undefined => {
    const jobs = jobGroupsOf(instance.type.entity);
    const job = instance.activeComponentGroups().find((group) => jobs.has(group));
    return job === undefined || job === NO_JOB_GROUP ? undefined : `minecraft:${job}`;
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
