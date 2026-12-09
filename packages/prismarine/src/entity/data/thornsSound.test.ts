import { describe, expect, it } from 'vitest';

import { Item } from '../../item/Item';
import { SINCE_SILENT_THORNS, THORNS_HIT_SOUND } from './EntityRuntime';
import { FLOOR_Y, TestEntityWorld, entityFixture } from './testing';

const GROUND = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };

/** Hits a cow for 1 with `cause`, silent or not, and answers the sounds the world played. */
const hit = (cause: string, options: { readonly silent?: boolean; readonly dataVersion?: number } = {}) => {
    const world = new TestEntityWorld();
    world.javaDataVersion = options.dataVersion;
    const { runtime } = entityFixture(world);
    const cow = runtime.spawn('minecraft:cow', GROUND);
    if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');
    cow.body.silent = options.silent === true;
    runtime.damage({ target: cow.id, cause, amount: 1, source: { route: 'component', graced: true } });
    return world.sounds;
};

describe("Thorns' sound", () => {
    it('plays where a blow of Thorns hurts an entity, and not for any other blow', () => {
        expect(hit('thorns')).toEqual([THORNS_HIT_SOUND]);
        expect(hit('entity_attack')).toEqual([]);
    });

    it('plays for a silent entity in 26.3', () => {
        expect(hit('thorns', { silent: true })).toEqual([THORNS_HIT_SOUND]);
    });

    it('stays quiet for a silent entity from 26.4 on, and plays for one that is not', () => {
        expect(hit('thorns', { silent: true, dataVersion: SINCE_SILENT_THORNS })).toEqual([]);
        expect(hit('thorns', { dataVersion: SINCE_SILENT_THORNS })).toEqual([THORNS_HIT_SOUND]);
    });

    it('plays once for two blows inside the grace period', () => {
        const world = new TestEntityWorld();
        const { runtime } = entityFixture(world);
        const cow = runtime.spawn('minecraft:cow', GROUND);
        if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');
        for (const amount of [1, 2])
            runtime.damage({ target: cow.id, cause: 'thorns', amount, source: { route: 'component', graced: true } });

        expect(world.sounds).toEqual([THORNS_HIT_SOUND]);
    });

    it('stays quiet for a blow a totem of undying turns aside, as hurtServer plays no hurt sounds then', () => {
        const world = new TestEntityWorld();
        const { runtime } = entityFixture(world);
        const cow = runtime.spawn('minecraft:cow', GROUND);
        if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');
        cow.body.inventory.setEquipment('mainhand', new Item({ name: 'minecraft:totem_of_undying', count: 1 }));
        const health = cow.instance.attributes.get('health')?.current ?? 0;

        runtime.damage({
            target: cow.id,
            cause: 'thorns',
            amount: health + 5,
            source: { route: 'component', graced: true }
        });

        expect(cow.body.inventory.equipment('mainhand')).toBeNull();
        expect(cow.instance.attributes.get('health')?.current).toBe(1);
        expect(world.sounds).not.toContain(THORNS_HIT_SOUND);
    });

    it('plays for the blow that kills an entity, beside its death sound', () => {
        const world = new TestEntityWorld();
        const { runtime } = entityFixture(world);
        const cow = runtime.spawn('minecraft:cow', GROUND);
        if (cow === undefined) throw new Error('the fixture declares no minecraft:cow');
        const health = cow.instance.attributes.get('health')?.current ?? 0;

        const outcome = runtime.damage({
            target: cow.id,
            cause: 'thorns',
            amount: health + 5,
            source: { route: 'component', graced: true }
        });

        expect(outcome.committed && outcome.died).toBe(true);
        expect(world.sounds).toContain(THORNS_HIT_SOUND);
    });
});
