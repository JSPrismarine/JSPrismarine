import { vanillaItemDefinitions } from '@jsprismarine/items';
import { describe, expect, it } from 'vitest';

import { definitionOf } from '../../content/ContentOptions';
import { equip } from '../../testing/mobSlots.test-utils';
import { SINCE_ZERO_DAMAGE_KNOCKBACK } from './EntityRuntime';
import { FLOOR_Y, TestEntityWorld, entityFixture, entityFixtureStack } from './testing';

const PLAYER = 900;
const AT = { x: 0.5, y: FLOOR_Y + 1, z: 4.5 };
/** A Bedrock yaw of 180 looks toward -z, where the thrower stands. */
const FACING_THROWER = 180;
const TAG = 'item/minecraft:knocks_back_players_even_with_zero_damage';

/** A thrown item whose blow is worth nothing, as a snowball's is to anything but a blaze. */
const thrown = {
    components: {
        'minecraft:collision_box': { width: 0.25, height: 0.25 },
        'minecraft:projectile': {
            power: 1.5,
            gravity: 0.03,
            on_hit: { impact_damage: { damage: 0, knockback: true }, remove_on_hit: {} }
        }
    }
};
const extra = { 'minecraft:snowball': thrown, 'minecraft:egg': thrown };

interface ThrowOptions {
    /** The data version of the Java release the world runs. */
    readonly dataVersion?: number;
    /** Whether the player holds a shield up toward the thrower. */
    readonly shield?: boolean;
}

/** Throws `identifier` at a player standing 4 blocks off and answers what reached the player. */
const throwAt = (identifier: string, options: ThrowOptions = {}) => {
    const world = new TestEntityWorld({ players: [{ id: PLAYER, identifier: 'minecraft:player', position: AT }] });
    world.javaDataVersion = options.dataVersion;
    const stack = entityFixtureStack(extra);
    // Java's tag, which only the 26.4 datapack has, holds the snowball.
    const tags = new Map([...stack.tags, [TAG, definitionOf('tags', TAG, { values: ['minecraft:snowball'] })]]);
    const fixture = entityFixture(
        world,
        {
            load: () => ({ definitions: { ...stack, tags }, diagnostics: [] }),
            itemDefinitions: vanillaItemDefinitions().filter(
                (definition) => definition.identifier === 'minecraft:shield'
            )
        },
        extra
    );
    if (options.shield === true) {
        const player = fixture.runtime.spawnPlayer(PLAYER, AT);
        if (player === undefined) throw new Error('the fixture declares no player');
        equip(player.body, { offhand: { identifier: 'minecraft:shield', count: 1 } }, fixture.runtime.content());
        player.body.yaw = FACING_THROWER;
        fixture.runtime.playerSystems.setSneaking(player, true);
        // Past the shield's quarter second of block delay.
        world.advance(10);
    }
    const projectile = fixture.runtime.launchProjectile(
        identifier,
        { x: 0.5, y: FLOOR_Y + 2, z: 0.5 },
        { x: 0, y: 0, z: 1 },
        1.5,
        0,
        0
    );
    if (projectile === undefined) throw new Error(`the runtime refused to launch ${identifier}`);
    for (let tick = 1; tick <= 10 && projectile.removed === undefined; tick += 1) {
        world.advance();
        fixture.runtime.tick(world.world.level.gameTime());
    }
    expect(projectile.removed).toBeDefined();
    return { pushes: world.knockbacks.filter((push) => push.id === PLAYER), sounds: world.sounds };
};

describe('a 0 blow from a thrown item to a player', () => {
    it('is dropped in 26.3, so a snowball does not push a player', () => {
        expect(throwAt('minecraft:snowball').pushes).toEqual([]);
    });

    it('lands from 26.4 on when the item is in knocks_back_players_even_with_zero_damage', () => {
        const { pushes } = throwAt('minecraft:snowball', { dataVersion: SINCE_ZERO_DAMAGE_KNOCKBACK });

        expect(pushes).toHaveLength(1);
        // Along the snowball's flight, toward +z.
        expect(pushes[0]?.z).toBeCloseTo(1);
    });

    it('is still dropped from 26.4 on for an item the tag leaves out', () => {
        expect(throwAt('minecraft:egg', { dataVersion: SINCE_ZERO_DAMAGE_KNOCKBACK }).pushes).toEqual([]);
    });

    it('is blocked by a raised shield from 26.4 on, which sounds and leaves the player where it stood', () => {
        const blocked = throwAt('minecraft:snowball', { dataVersion: SINCE_ZERO_DAMAGE_KNOCKBACK, shield: true });
        expect(blocked.pushes).toEqual([]);
        expect(blocked.sounds).toContain('item.shield.block');

        // 26.3 drops the blow before a shield can meet it.
        expect(throwAt('minecraft:snowball', { shield: true }).sounds).not.toContain('item.shield.block');
    });
});
