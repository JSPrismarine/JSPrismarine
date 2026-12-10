import { describe, expect, it } from 'vitest';

import { WorldBorder } from '../../world/WorldBorder';
import { FLOOR_Y, TestEntityWorld, entityFixture } from './testing';

const PLAYER = 900;

/** Stands a player at `x` beside a border 10 wide around 0, 0, ticks once and answers its blows. */
const blowsAt = (x: number, damagePerBlock = 0.2) => {
    const at = { x, y: FLOOR_Y + 1, z: 0 };
    const world = new TestEntityWorld({ players: [{ id: PLAYER, identifier: 'minecraft:player', position: at }] });
    const border = new WorldBorder();
    border.setSize(10);
    border.setDamagePerBlock(damagePerBlock);
    world.worldBorder = border;
    const fixture = entityFixture(world);
    if (fixture.runtime.spawnPlayer(PLAYER, at) === undefined) throw new Error('the fixture declares no player');
    world.advance();
    fixture.runtime.tick(world.world.level.gameTime());
    return world.commits
        .filter((commit) => commit.target.id === PLAYER)
        .map((commit) => ({ type: commit.intent.source.damageType, dealt: commit.dealt }));
};

describe('a player outside the world border', () => {
    it('is not hurt inside the border or its buffer', () => {
        expect(blowsAt(0)).toEqual([]);
        expect(blowsAt(9)).toEqual([]);
    });

    it('is hurt past the buffer, for each block past it times the damage, at least 1', () => {
        expect(blowsAt(11)).toEqual([{ type: 'minecraft:outside_border', dealt: 1 }]);
        expect(blowsAt(30, 1)).toEqual([{ type: 'minecraft:outside_border', dealt: 20 }]);
    });

    it('is not hurt by a border that deals no damage', () => {
        expect(blowsAt(30, 0)).toEqual([]);
    });
});
