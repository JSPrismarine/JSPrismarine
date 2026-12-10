/**
 * The age the tag `/summon` names gives a new mob.
 */
import type { EntityType } from '@jsprismarine/entities';
import { javaEntityTypeToBedrock } from '@jsprismarine/mapping';
import type { NbtCompoundTag } from '@jsprismarine/nbt/tag';
import { entryOf } from '@jsprismarine/nbt/tag';

import { numberOf } from './stackNbt';

/** The event a pack runs on an entity born a baby, which adds its baby component groups. */
export const BORN_EVENT = 'minecraft:entity_born';

/**
 * The Java mobs that read `IsBaby` as they load: `Zombie` and its subclasses, among them 26.4's
 * `Frostbite`, `Piglin` and `Zoglin`. Every other Java mob that can be a baby is an `AgeableMob`
 * and reads `Age`. The parity suite checks this list against the pinned jar.
 *
 * @javaSee Zombie.readAdditionalSaveData
 * @javaSee Piglin.readAdditionalSaveData
 * @javaSee Zoglin.readAdditionalSaveData
 */
const JAVA_IS_BABY_READERS = [
    'minecraft:zombie',
    'minecraft:husk',
    'minecraft:drowned',
    'minecraft:frostbite',
    'minecraft:zombie_villager',
    'minecraft:zombified_piglin',
    'minecraft:piglin',
    'minecraft:zoglin'
] as const;

/** {@link JAVA_IS_BABY_READERS} under the Bedrock identifiers the packs declare them by. */
const IS_BABY_READERS: ReadonlySet<string> = new Set(
    JAVA_IS_BABY_READERS.flatMap((javaId) => {
        const mapped = javaEntityTypeToBedrock(javaId);
        return mapped.kind === 'mapped' ? [mapped.bedrock] : [];
    })
);

/**
 * How young the tag `/summon` names makes the new mob, or undefined when it makes it no baby.
 *
 * Java reads the age from one of two tags, by the mob's class. An `AgeableMob` reads `Age`, the
 * ticks it has left to grow as a negative number. A zombie, a piglin or a zoglin reads `IsBaby`,
 * and never grows up. A type whose pack has no `minecraft:entity_born` event has no baby form to
 * give it.
 *
 * @javaSee AgeableMob.readAdditionalSaveData
 * @returns The ticks a baby read from `Age` has left to grow, or `'never'` for one read from `IsBaby`.
 */
export const summonedBabyOf = (type: EntityType, nbt: NbtCompoundTag): number | 'never' | undefined => {
    if (!type.entity.events.has(BORN_EVENT)) return undefined;
    if (IS_BABY_READERS.has(type.entity.identifier)) {
        const baby = numberOf(entryOf(nbt.value, 'IsBaby'));
        return baby !== undefined && baby !== 0 ? 'never' : undefined;
    }
    const age = numberOf(entryOf(nbt.value, 'Age'));
    return age !== undefined && age < 0 ? Math.trunc(-age) : undefined;
};
