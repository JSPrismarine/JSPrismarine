import { describe, expect, it } from 'vitest';

import type { EntityPosition } from '@jsprismarine/entities';

import { storeWorld } from '../testing/storeWorld.test.helper';
import { stub } from '../testing/stub.test.helper';
import type GameRuleManager from '../world/GameRuleManager';
import type { StoreActor } from './data/storeActors';
import { piercedBy, piercingReachOf, stabAttack } from './piercingAttack';
import type { PiercedBody, Stab } from './piercingAttack';

/** The iron spear's `minecraft:attack_range`, from Java's item data. */
const IRON_SPEAR = {
    hitbox_margin: 0.125,
    max_creative_reach: 6.5,
    max_reach: 4.5,
    min_creative_reach: 2,
    min_reach: 2
};

/** A stab due south, along +z, at a cow's height, with the iron spear in survival. */
const STAB: Stab = {
    eye: { x: 0, y: 1, z: 0 },
    look: { x: 0, y: 0, z: 1 },
    reach: piercingReachOf(IRON_SPEAR, false, 3),
    forward: 0
};

/** A body the size of a cow, standing at a point on the ground. */
const cowAt = (x: number, z: number): PiercedBody => ({ x, z, feetY: 0, width: 0.9, height: 1.4 });

/** Nothing solid anywhere. */
const open = () => true;

describe('piercingReachOf', () => {
    it("reads the weapon's survival or creative reach, and the defaults of a weapon with none", () => {
        expect(piercingReachOf(IRON_SPEAR, false, 3)).toEqual({ min: 2, max: 4.5, margin: 0.125 });
        expect(piercingReachOf(IRON_SPEAR, true, 6)).toEqual({ min: 2, max: 6.5, margin: 0.125 });
        expect(piercingReachOf({}, false, 3)).toEqual({ min: 0, max: 3, margin: 0.3 });
        expect(piercingReachOf(undefined, true, 6)).toEqual({ min: 0, max: 6, margin: 0 });
    });
});

describe('piercedBy', () => {
    it('hits every body along the look between the least and the greatest reach', () => {
        const bodies = [
            ['too close', cowAt(0, 1)],
            ['near', cowAt(0, 2.5)],
            ['far', cowAt(0, 4)],
            ['too far', cowAt(0, 6)],
            ['aside', cowAt(3, 3)]
        ] as const;

        expect(piercedBy(STAB, bodies, open)).toEqual(['near', 'far']);
    });

    it('reaches further by how fast the holder moves along its look', () => {
        const bodies = [['ahead', cowAt(0, 5.5)]] as const;

        expect(piercedBy(STAB, bodies, open)).toEqual([]);
        expect(piercedBy({ ...STAB, forward: 1 }, bodies, open)).toEqual(['ahead']);
        expect(piercedBy({ ...STAB, forward: -1 }, [['near', cowAt(0, 2.5)]], open)).toEqual(['near']);
    });

    it('catches a body the look passes within the margin of, unless a block hides its center', () => {
        // The look passes 0.05 beside the box, inside the 0.125 margin.
        const grazed = [['grazed', cowAt(0.5, 3)]] as const;
        const hidesCenter = (_from: EntityPosition, to: EntityPosition) => to.x !== 0.5;

        expect(piercedBy(STAB, grazed, open)).toEqual(['grazed']);
        expect(piercedBy(STAB, [['wide', cowAt(0.7, 3)]], open)).toEqual([]);
        expect(piercedBy(STAB, grazed, hidesCenter)).toEqual([]);
    });

    it('stops at a block between the eyes and a body, and whole at one before the least reach', () => {
        const bodies = [
            ['near', cowAt(0, 2.5)],
            ['far', cowAt(0, 4)]
        ] as const;
        const wallAt = (z: number) => (_from: EntityPosition, to: EntityPosition) => to.z < z;

        expect(piercedBy(STAB, bodies, wallAt(3))).toEqual(['near']);
        expect(piercedBy(STAB, bodies, wallAt(1))).toEqual([]);
    });
});

/** What every cow below has, which the damage expectations count down from. */
const HEALTH = 10;

/**
 * A cow that stabs, looking due south from the origin half a block above the ground, among cows a
 * test spawns, over a real entity store, and the sounds the world plays.
 */
const stage = () => {
    const { world, live } = storeWorld();
    const sounds: { name: string; madeBy: bigint | undefined }[] = [];
    Object.assign(world, {
        sendActorEvent: () => {},
        sendActorSound: () => {},
        sendWorldEvent: () => {},
        broadcastMove: async () => {},
        getGameRuleManager: () =>
            stub<GameRuleManager>({ getGameRule: () => [true, true], findGameRule: () => undefined }),
        getLoadedChunk: () => null,
        getBlockWriteVersion: () => 0,
        loadedBlockRuntimeIdAt: () => undefined,
        getTicks: () => 0,
        getDayTime: () => 0,
        getActor: (runtimeId: bigint) => live.actors.actorOf(Number(runtimeId)) ?? null,
        getActors: () => [...live.actors.all()],
        playNamedSoundAt: (_at: unknown, name: string, options?: { madeBy?: bigint }) =>
            void sounds.push({ name, madeBy: options?.madeBy }),
        dataEntities: () => live
    });
    const spawn = (x: number, z: number, y = 0): StoreActor => {
        const entity = live.runtime.spawn('minecraft:cow', { x, y, z });
        const actor = entity === undefined ? undefined : live.actors.actorOf(entity.id);
        if (entity === undefined || actor === undefined) throw new Error('the fixture declares no cow');
        entity.instance.attributes.set('health', HEALTH);
        return actor;
    };
    // A cow faces south as it spawns.
    const stabber = spawn(0, 0, 0.5);
    return { spawn, sounds, stabber };
};

/** An iron spear's stab in survival, for 3 damage, with its two sounds. */
const SPEAR = {
    reach: piercingReachOf(IRON_SPEAR, false, 3),
    damage: 3,
    knockback: true,
    sound: 'minecraft:item.spear.attack',
    hitSound: 'minecraft:item.spear.hit'
};

describe('stabAttack', () => {
    it('hurts every entity along the reach, and plays the stab and the hit', () => {
        const { spawn, sounds, stabber } = stage();
        const tooClose = spawn(0, 1);
        const near = spawn(0, 2.5);
        const far = spawn(0, 4);
        const aside = spawn(3, 3);

        const landed = stabAttack(stabber, SPEAR);

        expect(landed).toEqual([near, far]);
        expect([tooClose, near, far, aside].map((cow) => cow.getHealth())).toEqual([HEALTH, 7, 7, HEALTH]);
        expect(sounds).toEqual([
            { name: 'minecraft:item.spear.hit', madeBy: undefined },
            { name: 'minecraft:item.spear.attack', madeBy: stabber.getRuntimeId() }
        ]);
    });

    it('plays only the stab when it hits nothing', () => {
        const { sounds, stabber } = stage();

        expect(stabAttack(stabber, SPEAR)).toEqual([]);
        expect(sounds.map(({ name }) => name)).toEqual(['minecraft:item.spear.attack']);
    });

    it('spares an entity whose blow is refused', () => {
        const { spawn, stabber } = stage();
        const spared = spawn(0, 2.5);
        const hit = spawn(0, 4);

        const landed = stabAttack(stabber, { ...SPEAR, allow: (target) => target !== spared });

        expect(landed).toEqual([hit]);
        expect(spared.getHealth()).toBe(HEALTH);
    });
});
