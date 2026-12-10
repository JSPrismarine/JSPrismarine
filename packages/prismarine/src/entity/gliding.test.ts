import { Gametype } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { enteredStorePlayer, storePlayerFixture } from '../testing/storePlayer.test.helper';
import type { GliderStack, GlidingBody } from './gliding';
import { canGlide, canStartGliding, glidesUsing } from './gliding';

/** A stack with the given components and durability, as a worn item reads. */
const stack = (components: Record<string, unknown>, durability = 432, max = 432): GliderStack => ({
    rawComponent: (name) => components[name],
    getDurability: () => durability,
    getMaxDurability: () => max
});

const ELYTRA = { 'minecraft:glider': {}, 'minecraft:equippable': { slot: 'chest' } };

/** A body in the air wearing `chest` and nothing else. */
const body = (chest: GliderStack | null, overrides: Partial<GlidingBody> = {}): GlidingBody => ({
    onGround: false,
    riding: false,
    levitating: false,
    equipment: (slot) => (slot === 'chest' ? chest : null),
    ...overrides
});

describe('gliding', () => {
    it('holds up a glider worn in the slot it equips to', () => {
        expect(glidesUsing(stack(ELYTRA), 'chest')).toBe(true);
        expect(glidesUsing(stack(ELYTRA), 'head')).toBe(false);
        expect(glidesUsing(stack({ 'minecraft:equippable': { slot: 'chest' } }), 'chest')).toBe(false);
    });

    it('lets a glider one use from breaking drop its wearer', () => {
        expect(glidesUsing(stack(ELYTRA, 2), 'chest')).toBe(true);
        expect(glidesUsing(stack(ELYTRA, 1), 'chest')).toBe(false);
    });

    it('glides only in the air, riding nothing and without Levitation', () => {
        expect(canGlide(body(stack(ELYTRA)))).toBe(true);
        expect(canGlide(body(stack(ELYTRA), { onGround: true }))).toBe(false);
        expect(canGlide(body(stack(ELYTRA), { riding: true }))).toBe(false);
        expect(canGlide(body(stack(ELYTRA), { levitating: true }))).toBe(false);
        expect(canGlide(body(null))).toBe(false);
    });

    it('starts a glide only out of water and lava', () => {
        expect(canStartGliding({ ...body(stack(ELYTRA)), inLiquid: false })).toBe(true);
        expect(canStartGliding({ ...body(stack(ELYTRA)), inLiquid: true })).toBe(false);
    });

    describe('a store player', () => {
        const elytra = () =>
            new Item({ name: 'minecraft:elytra' }).withComponents({
                'minecraft:glider': {},
                'minecraft:equippable': { slot: 'chest' }
            });

        const airborne = () => {
            const fixture = storePlayerFixture();
            const { player, entity } = enteredStorePlayer(fixture);
            fixture.runtime.applyClientMovement(entity.id, {
                position: { x: 0.5, y: entity.position.y + 10, z: 0.5 },
                yaw: 0,
                pitch: 0,
                onGround: false
            });
            return { fixture, player, entity };
        };

        it('starts gliding in the air with an elytra on', () => {
            const { fixture, player, entity } = airborne();
            player.getInventory().setEquipment('chest', elytra());

            expect(fixture.runtime.setPlayerGliding(player, true)).toBe(true);
            expect(player.isGliding()).toBe(true);
            expect(fixture.runtime.isGliding(entity.id)).toBe(true);
        });

        it('refuses a glide with nothing to glide on', () => {
            const { fixture, player } = airborne();

            expect(fixture.runtime.setPlayerGliding(player, true)).toBe(false);
            expect(player.isGliding()).toBe(false);
        });

        it("reads the player's own inventory, which its entity's body leaves empty", () => {
            const { fixture, player, entity } = airborne();
            entity.body.inventory.setEquipment('chest', elytra());

            expect(fixture.runtime.setPlayerGliding(player, true)).toBe(false);
        });

        it('ends the glide on the tick the player lands', () => {
            const { fixture, player, entity } = airborne();
            player.getInventory().setEquipment('chest', elytra());
            fixture.runtime.setPlayerGliding(player, true);

            fixture.runtime.tick(1);
            expect(player.isGliding()).toBe(true);

            fixture.runtime.applyClientMovement(entity.id, {
                position: { ...entity.position },
                yaw: 0,
                pitch: 0,
                onGround: true
            });
            fixture.runtime.tick(2);
            expect(player.isGliding()).toBe(false);
        });

        it('wears the elytra a point on every 20th tick of the glide', () => {
            const { fixture, player } = airborne();
            const chest = () => player.getInventory().equipment('chest');
            player.getInventory().setEquipment('chest', elytra().withDurability(432));
            fixture.runtime.setPlayerGliding(player, true);

            for (let tick = 1; tick < 20; tick++) fixture.runtime.tick(tick);
            expect(chest()?.getDurability()).toBe(432);
            fixture.runtime.tick(20);
            expect(chest()?.getDurability()).toBe(431);
            for (let tick = 21; tick <= 40; tick++) fixture.runtime.tick(tick);
            expect(chest()?.getDurability()).toBe(430);
        });

        it('ends the glide once the elytra is worn to its last point', () => {
            const { fixture, player } = airborne();
            player.getInventory().setEquipment('chest', elytra().withDurability(2));
            fixture.runtime.setPlayerGliding(player, true);

            for (let tick = 1; tick <= 20; tick++) fixture.runtime.tick(tick);
            expect(player.getInventory().equipment('chest')?.getDurability()).toBe(1);
            expect(player.isGliding()).toBe(true);
            fixture.runtime.tick(21);
            expect(player.isGliding()).toBe(false);
        });

        it('wears no elytra of a creative player', () => {
            const { fixture, player } = airborne();
            player.getInventory().setEquipment('chest', elytra().withDurability(432));
            fixture.runtime.setPlayerGamemode(player, Gametype.CREATIVE);
            fixture.runtime.setPlayerGliding(player, true);

            for (let tick = 1; tick <= 20; tick++) fixture.runtime.tick(tick);
            expect(player.getInventory().equipment('chest')?.getDurability()).toBe(432);
        });
    });
});
