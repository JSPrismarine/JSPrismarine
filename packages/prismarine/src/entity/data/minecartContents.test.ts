import { describe, expect, it } from 'vitest';

import type { DataEntity } from './DataEntity';
import { activateMinecartCommand, setMinecartCommand } from './minecartCommandBlock';
import type { EntityFixture } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';
import { setContainerSlot } from '../../testing/mobSlots.test-utils';

const GROUND = { x: 0.5, y: FLOOR_Y + 1, z: 0.5 };

/** A store with a plain, a chest and a command block minecart, and a chest boat. */
const fixtureOf = (): EntityFixture =>
    entityFixture(
        new TestEntityWorld(),
        {},
        {
            'minecraft:minecart': { components: { 'minecraft:type_family': { family: ['minecart'] } } },
            'minecraft:chest_minecart': {
                components: {
                    'minecraft:type_family': { family: ['minecart'] },
                    'minecraft:inventory': { container_type: 'minecart_chest', inventory_size: 27 }
                }
            },
            'minecraft:command_block_minecart': { components: { 'minecraft:type_family': { family: ['minecart'] } } },
            'minecraft:chest_boat': {
                components: {
                    'minecraft:type_family': { family: ['boat'] },
                    'minecraft:inventory': { container_type: 'chest_boat', inventory_size: 27 }
                }
            }
        }
    );

const spawned = (fixture: EntityFixture, identifier: string): DataEntity => {
    const entity = fixture.runtime.spawn(identifier, GROUND, {});
    if (entity === undefined) throw new Error(`the fixture declares no ${identifier}`);
    return entity;
};

describe('minecartContents', () => {
    it("reports a chest minecart's slots, which a detector rail's comparator reads", () => {
        const fixture = fixtureOf();
        const cart = spawned(fixture, 'minecraft:chest_minecart');
        setContainerSlot(cart.body, 3, { identifier: 'minecraft:rail', count: 16 }, fixture.runtime.content());

        const contents = fixture.runtime.minecartContents(cart.id);

        expect(contents?.kind).toBe('container');
        if (contents?.kind !== 'container') return;
        expect(contents.capacity).toBe(27);
        expect(contents.items[3]).toMatchObject({ identifier: 'minecraft:rail', count: 16 });
        expect(contents.items.filter((item) => item !== undefined)).toHaveLength(1);
    });

    it("reports a command block minecart's last success count", () => {
        const fixture = fixtureOf();
        const cart = spawned(fixture, 'minecraft:command_block_minecart');
        expect(fixture.runtime.minecartContents(cart.id)).toEqual({ kind: 'command_block', successCount: 0 });

        setMinecartCommand(cart, { command: 'say hi', trackOutput: false });
        activateMinecartCommand(cart, 0, () => ({ successCount: 3, output: '' }));

        expect(fixture.runtime.minecartContents(cart.id)).toEqual({ kind: 'command_block', successCount: 3 });
    });

    it('reports nothing for a plain minecart, a chest boat or a removed minecart', () => {
        const fixture = fixtureOf();
        const plain = spawned(fixture, 'minecraft:minecart');
        const boat = spawned(fixture, 'minecraft:chest_boat');
        const gone = spawned(fixture, 'minecraft:chest_minecart');
        fixture.runtime.remove(gone.id, 'test');

        expect(fixture.runtime.minecartContents(plain.id)).toBeUndefined();
        expect(fixture.runtime.minecartContents(boat.id)).toBeUndefined();
        expect(fixture.runtime.minecartContents(gone.id)).toBeUndefined();
    });
});
