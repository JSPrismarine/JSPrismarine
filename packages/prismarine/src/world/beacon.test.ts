import { NBTTagCompound } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import { beaconContent } from '../testing/beaconContent.test-utils';
import { Item } from '../item/Item';
import {
    beaconBeamClear,
    beaconBlocksOf,
    beaconChoiceRefusal,
    beaconEffectsOf,
    beaconPowers,
    beaconReaches,
    beaconScreenData,
    pulseBeacon,
    validBeaconEffects,
    withBeaconEffects
} from './beacon';
import type { BeaconBlocks } from './beacon';
import type { StatusEffectInput } from '../entity/StatusEffect';

const content = beaconContent();

const SPEED = 'minecraft:speed';
const HASTE = 'minecraft:haste';
const RESISTANCE = 'minecraft:resistance';
const STRENGTH = 'minecraft:strength';
const REGENERATION = 'minecraft:regeneration';

/** A beacon at the origin's column. */
const BEACON = { x: 0, y: 64, z: 0 };

/** The blocks above the beacon: air, but for whatever stands at a height. */
const world = ({ above = new Map<number, { name: string; light: number }>() } = {}): BeaconBlocks =>
    beaconBlocksOf((_x, y) => {
        const standing = above.get(y);
        const [name, light] = standing === undefined ? ['minecraft:air', 0] : [standing.name, standing.light];
        return { getName: () => name, getLightFilter: () => light };
    }, 319);

describe('beacon', () => {
    describe('beaconBeamClear', () => {
        it('lets the beam through air, glass and bedrock, and not through a block that stops light', () => {
            const glass = new Map([[70, { name: 'minecraft:red_stained_glass', light: 0 }]]);
            const bedrock = new Map([[70, { name: 'minecraft:bedrock', light: 15 }]]);
            const stone = new Map([[200, { name: 'minecraft:stone', light: 15 }]]);

            expect(beaconBeamClear(world(), BEACON)).toBe(true);
            expect(beaconBeamClear(world({ above: glass }), BEACON)).toBe(true);
            expect(beaconBeamClear(world({ above: bedrock }), BEACON)).toBe(true);
            expect(beaconBeamClear(world({ above: stone }), BEACON)).toBe(false);
        });
    });

    describe('validBeaconEffects', () => {
        it('takes a primary from the layers the pyramid has', () => {
            expect(validBeaconEffects({ primary: HASTE, secondary: null }, 1)).toBe(true);
            expect(validBeaconEffects({ primary: RESISTANCE, secondary: null }, 1)).toBe(false);
            expect(validBeaconEffects({ primary: STRENGTH, secondary: null }, 3)).toBe(true);
            expect(validBeaconEffects({ primary: null, secondary: null }, 0)).toBe(true);
        });

        it('takes no regeneration and no effect no layer offers as the primary', () => {
            expect(validBeaconEffects({ primary: REGENERATION, secondary: null }, 4)).toBe(false);
            expect(validBeaconEffects({ primary: 'minecraft:night_vision', secondary: null }, 4)).toBe(false);
        });

        it('takes a secondary only on a full pyramid, as regeneration or the primary again', () => {
            expect(validBeaconEffects({ primary: SPEED, secondary: REGENERATION }, 3)).toBe(false);
            expect(validBeaconEffects({ primary: SPEED, secondary: REGENERATION }, 4)).toBe(true);
            expect(validBeaconEffects({ primary: SPEED, secondary: SPEED }, 4)).toBe(true);
            expect(validBeaconEffects({ primary: SPEED, secondary: HASTE }, 4)).toBe(false);
        });
    });

    describe('beaconPowers', () => {
        it('reaches 10 blocks a level past 10 and lasts 2 seconds a level past 9', () => {
            expect(beaconPowers(1, { primary: SPEED, secondary: null })).toEqual({
                range: 20,
                durationTicks: 220,
                effects: [{ effect: SPEED, amplifier: 0 }]
            });
        });

        it('amplifies the primary on a full pyramid whose secondary is the primary again', () => {
            expect(beaconPowers(4, { primary: HASTE, secondary: HASTE })?.effects).toEqual([
                { effect: HASTE, amplifier: 1 }
            ]);
        });

        it('gives regeneration beside the primary on a full pyramid', () => {
            expect(beaconPowers(4, { primary: HASTE, secondary: REGENERATION })).toEqual({
                range: 50,
                durationTicks: 340,
                effects: [
                    { effect: HASTE, amplifier: 0 },
                    { effect: REGENERATION, amplifier: 0 }
                ]
            });
        });

        it('gives nothing with no primary', () => {
            expect(beaconPowers(4, { primary: null, secondary: REGENERATION })).toBeUndefined();
        });
    });

    describe('beaconReaches', () => {
        it("reaches a player whose box meets the beacon's block grown by the range, and any height above", () => {
            expect(beaconReaches(BEACON, 20, 384, { x: 20.5, y: 64, z: 0 })).toBe(true);
            expect(beaconReaches(BEACON, 20, 384, { x: 21.3, y: 64, z: 0 })).toBe(false);
            expect(beaconReaches(BEACON, 20, 384, { x: 0, y: 300, z: 0 })).toBe(true);
            expect(beaconReaches(BEACON, 20, 384, { x: 0, y: 42, z: 0 })).toBe(false);
        });
    });

    describe('block entity', () => {
        it('keeps the effects as Bedrock effect ids and reads them back', () => {
            const tags = withBeaconEffects(new NBTTagCompound(''), { primary: HASTE, secondary: REGENERATION });

            expect([tags.getNumber('primary', -1), tags.getNumber('secondary', -1)]).toEqual([3, 10]);
            expect(beaconEffectsOf(tags)).toEqual({ primary: HASTE, secondary: REGENERATION });
            expect(beaconScreenData(4, beaconEffectsOf(tags))).toEqual(
                new Map([
                    [0, 4],
                    [1, 3],
                    [2, 10]
                ])
            );
        });

        it('reads an effect no layer offers as none, and no block entity as no effects', () => {
            const tags = withBeaconEffects(new NBTTagCompound(''), {
                primary: 'minecraft:night_vision',
                secondary: null
            });

            expect(beaconEffectsOf(tags)).toEqual({ primary: null, secondary: null });
            expect(beaconEffectsOf(undefined)).toEqual({ primary: null, secondary: null });
        });
    });

    describe('beaconChoiceRefusal', () => {
        const stack = (name: string) => new Item({ name, count: 1, content });

        it('takes a payment item for a choice the pyramid offers', () => {
            expect(
                beaconChoiceRefusal(stack('minecraft:iron_ingot'), { primary: SPEED, secondary: null }, 1)
            ).toBeUndefined();
            expect(
                beaconChoiceRefusal(stack('minecraft:netherite_ingot'), { primary: SPEED, secondary: null }, 1)
            ).toBeUndefined();
        });

        it('refuses an empty slot, a stack that does not pay and a choice the pyramid does not offer', () => {
            expect(beaconChoiceRefusal(null, { primary: SPEED, secondary: null }, 1)).toBe('the payment slot is empty');
            expect(beaconChoiceRefusal(stack('minecraft:stone'), { primary: SPEED, secondary: null }, 1)).toBe(
                'minecraft:stone is no beacon payment'
            );
            expect(
                beaconChoiceRefusal(stack('minecraft:diamond'), { primary: STRENGTH, secondary: null }, 2)
            ).toBeDefined();
        });
    });

    describe('pulseBeacon', () => {
        /** A player at `x` blocks east of the beacon, on its level, recording what it is given. */
        const player = (x: number) => {
            const given: StatusEffectInput[] = [];
            return {
                given,
                feet: { x, y: BEACON.y, z: 0 },
                addStatusEffect: (effect: StatusEffectInput) => given.push(effect)
            };
        };
        const chosen = withBeaconEffects(new NBTTagCompound(''), { primary: SPEED, secondary: SPEED });

        it("gives an active beacon's effects to the players in its reach, and shows its levels", () => {
            const near = player(10);
            const far = player(60);

            const pulse = pulseBeacon(world(), 4, BEACON, chosen, 384, [near, far]);

            expect(pulse.active).toBe(true);
            expect(pulse.screen.get(0)).toBe(4);
            expect(near.given).toEqual([
                {
                    id: SPEED,
                    amplifier: 1,
                    durationTicks: 340,
                    ambient: true,
                    showParticles: true,
                    showIcon: true
                }
            ]);
            expect(far.given).toEqual([]);
        });

        it('gives nothing while the beam is blocked or the beacon stands on no pyramid', () => {
            const near = player(0);
            const roof = new Map([[100, { name: 'minecraft:stone', light: 15 }]]);

            expect(pulseBeacon(world({ above: roof }), 4, BEACON, chosen, 384, [near]).active).toBe(false);
            expect(pulseBeacon(world(), 0, BEACON, chosen, 384, [near]).active).toBe(false);
            expect(near.given).toEqual([]);
        });
    });
});
