import { Attribute, AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { describe, expect, it } from 'vitest';
import { movementWithEffects, shownWithEffects } from './movementEffects';

const movement = (): Attribute =>
    new Attribute({ name: AttributeIds.Movement, min: 0, max: 3.4028234663852886e38, def: 0.1, value: 0.1 });

const speed = (amplifier: number) => ({ id: 'minecraft:speed', amplifier });
const slowness = (amplifier: number) => ({ id: 'minecraft:slowness', amplifier });

/** A value as a client reads it back: a 32-bit float. */
const sent = (attribute: Attribute): number => Math.fround(attribute.getValue());

describe('shownWithEffects', () => {
    it('sends Speed II as the value and modifier Bedrock Dedicated Server sends', () => {
        const shown = shownWithEffects(movement(), [speed(1)]);

        expect(sent(shown)).toBe(0.14000000059604645);
        expect(shown.getModifiers()).toEqual([
            {
                id: '91aeaa56-376b-4498-935b-2f7f68070635',
                name: 'MovementSpeed',
                amount: 0.4000000059604645,
                operation: 2,
                operand: 2,
                serializable: false
            }
        ]);
    });

    it('scales the total by Speed then Slowness, in floats as Bedrock Dedicated Server does', () => {
        const shown = shownWithEffects(movement(), [slowness(2), speed(1)]);

        expect(sent(shown)).toBe(0.07699999213218689);
        expect(shown.getModifiers().map(({ name, amount }) => [name, amount])).toEqual([
            ['MovementSpeed', 0.4000000059604645],
            ['MovementSlowdown', -0.45000001788139343]
        ]);
    });

    it('leaves the base and every other attribute as they are', () => {
        const base = movement();
        const health = new Attribute({ name: AttributeIds.Health, min: 0, max: 20, def: 20 });

        expect(shownWithEffects(base, [speed(4)]).getValue()).toBeGreaterThan(base.getValue());
        expect(base.getValue()).toBe(0.1);
        expect(shownWithEffects(health, [speed(4)])).toBe(health);
    });

    it("adds powder snow's slowdown to the base before the effects scale it", () => {
        const frost = Math.fround(-0.025);
        const shown = shownWithEffects(movement(), [speed(1)], frost);

        expect(sent(shown)).toBe(Math.fround(Math.fround(Math.fround(0.1) + frost) * Math.fround(1.4)));
        expect(shown.getModifiers().map(({ name, amount, operation }) => [name, amount, operation])).toEqual([
            ['PowderSnow', frost, 0],
            ['MovementSpeed', 0.4000000059604645, 2]
        ]);
    });

    it('sends no modifier without the effects', () => {
        const base = movement();
        const shown = shownWithEffects(base, [{ id: 'minecraft:haste', amplifier: 1 }]);

        expect(shown.getValue()).toBe(base.getValue());
        expect(shown.getModifiers()).toEqual([]);
    });
});

describe('movementWithEffects', () => {
    it("scales a speed by Java's 20 % a level of Speed and 15 % a level of Slowness", () => {
        expect(movementWithEffects(0.25, [speed(4)])).toBeCloseTo(0.25 * 2);
        expect(movementWithEffects(0.25, [slowness(0)])).toBeCloseTo(0.25 * 0.85);
    });

    it("adds powder snow's slowdown before the effects scale the speed", () => {
        expect(movementWithEffects(0.25, [speed(0)], -0.05)).toBeCloseTo(0.2 * 1.2);
    });

    it('never goes below zero', () => {
        expect(movementWithEffects(0.25, [slowness(9)])).toBe(0);
    });
});
