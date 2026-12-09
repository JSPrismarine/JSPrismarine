import { describe, expect, it } from 'vitest';

import { JavaEntityDataSerializer } from '../packet/play';
import { ENTITY_DATA } from './newest';

/** A serializer's name as `EntityDataSerializers` spells it: `OPTIONAL_BLOCK_POS` for `OptionalBlockPos`. */
const javaName = (member: string): string => member.replace(/(?<=[a-z])(?=[A-Z])/g, '_').toUpperCase();

describe('the newest release entity data layout', () => {
    it("numbers each class's fields after its superclasses', so a field's index depends on the type", () => {
        expect(ENTITY_DATA.fieldOf('minecraft:villager', 'Villager.DATA_VILLAGER_DATA')?.index).toBe(19);
        // A zombie's fields, as many as the release gives `Zombie`, and its own conversion flag come first.
        const zombieFields = ENTITY_DATA.fieldsOf('minecraft:zombie')?.length ?? 0;
        expect(ENTITY_DATA.fieldOf('minecraft:zombie_villager', 'ZombieVillager.DATA_VILLAGER_DATA')?.index).toBe(
            zombieFields + 1
        );
        expect(ENTITY_DATA.fieldOf('minecraft:zombie_villager', 'ZombieVillager.DATA_CONVERTING_ID')).toEqual({
            name: 'ZombieVillager.DATA_CONVERTING_ID',
            index: zombieFields,
            serializer: ENTITY_DATA.serializerId('BOOLEAN')
        });
    });

    it('lists every field of a type in index order, and none of a type it lacks', () => {
        const fields = ENTITY_DATA.fieldsOf('minecraft:item') ?? [];
        expect(fields.map(({ index }) => index)).toEqual(fields.map((_, index) => index));
        expect(fields.at(-1)?.name).toBe('ItemEntity.DATA_ITEM');
        expect(ENTITY_DATA.fieldOf('minecraft:item', 'LivingEntity.DATA_HEALTH_ID')).toBeUndefined();
        expect(ENTITY_DATA.fieldsOf('minecraft:not_an_entity')).toBeUndefined();
    });

    it('agrees with the serializer ids the entity data codec writes', () => {
        for (const [member, id] of Object.entries(JavaEntityDataSerializer).filter(
            (entry): entry is [string, number] => typeof entry[1] === 'number'
        ))
            expect([member, ENTITY_DATA.serializerId(javaName(member))]).toEqual([member, id]);
    });
});
