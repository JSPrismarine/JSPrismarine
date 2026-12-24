/**
 * The step sounds a walking body plays, counted per distance walked: a step each time six tenths
 * of the walk passes the next whole block, as Java's `Entity.applyMovementEmissionAndPlaySound`
 * counts them.
 */
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import type { StepSound } from '../../world/changelog/ChangeEntry';
import { PLAYER_IDENTIFIER } from '../playerOverlay';
import type { DataEntity } from './DataEntity';
import type { SteppingHost } from './stepping';
import { updateStepping } from './stepping';
import type { EntityFixture } from './testing';
import { entityFixture, FLOOR_Y, TestEntityWorld } from './testing';

/** A walker on the floor, with gravity, as the fixture's mobs are. */
const walker = {
    components: {
        'minecraft:health': { value: 10, max: 10 },
        'minecraft:collision_box': { width: 0.6, height: 1.95 },
        'minecraft:physics': {}
    }
};

const DEFINITIONS = {
    'minecraft:zombie': walker,
    'minecraft:silverfish': walker,
    'jsprismarine:walker': walker
};

const FEET = FLOOR_Y + 1;

const fixture = (): EntityFixture => entityFixture(new TestEntityWorld(), {}, DEFINITIONS);

/** The floor's network runtime id, whose step a body walking on it plays. */
const stoneOf = (): number | null => BlockRuntimeIds.tryGetByState('minecraft:stone', {});

/** Reports client moves of a store player east along the floor, `stride` blocks each, up to `to`. */
const walkPlayer = (f: EntityFixture, player: DataEntity, to: number, stride = 0.25, onGround = true): void => {
    for (let x = player.position.x + stride; x <= to + 1e-9; x += stride)
        f.runtime.applyClientMovement(player.id, { position: { x, y: FEET, z: 0.5 }, yaw: 0, pitch: 0, onGround });
};

/** Pushes a mob east, `stride` blocks a tick, for `ticks` ticks, and returns how far it went. */
const pushMob = (f: EntityFixture, mob: DataEntity, ticks: number, stride = 0.2): number => {
    const start = mob.position.x;
    // A first tick settles it on the floor.
    f.runtime.tick(1);
    for (let tick = 2; tick <= ticks + 1; tick += 1) {
        mob.body.velocity = { x: stride, y: 0, z: 0 };
        f.runtime.tick(tick);
    }
    return mob.position.x - start;
};

/** The steps a walk of `distance` blocks takes when no move is longer than a step. */
const stepsOver = (distance: number): number => Math.ceil(distance * 0.6) - 1;

describe('a walking player', () => {
    it('steps once for each 1/0.6 blocks it walks, on the block under its feet', () => {
        const f = fixture();
        const player = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;

        walkPlayer(f, player, 10);

        const steps = f.world.entitySteps.filter((step) => step.id === player.id);
        expect(steps).toHaveLength(stepsOver(9.5));
        for (const step of steps) expect(step.sounds).toEqual([{ kind: 'block', block: stoneOf(), muffled: false }]);
    });

    it('takes no step sneaking on the ground or flying', () => {
        const f = fixture();
        const sneaker = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;
        const flier = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;
        f.runtime.playerSystems.setSneaking(sneaker, true);
        f.runtime.playerSystems.setFlying(flier, true);

        walkPlayer(f, sneaker, 10);
        walkPlayer(f, flier, 10);

        expect(f.world.entitySteps).toEqual([]);
    });

    it('takes no step in the air', () => {
        const f = fixture();
        const player = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;

        walkPlayer(f, player, 10, 0.25, false);

        expect(f.world.entitySteps).toEqual([]);
    });

    it('counts only the ground it covers, not how far it rose or fell', () => {
        const f = fixture();
        const player = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;

        // Ten reports that bob up and down on the spot.
        for (let report = 0; report < 10; report += 1)
            f.runtime.applyClientMovement(player.id, {
                position: { x: 0.5, y: FEET + (report % 2), z: 0.5 },
                yaw: 0,
                pitch: 0,
                onGround: true
            });

        expect(f.world.entitySteps).toEqual([]);
    });

    it('plays its step muffled with water at its feet', () => {
        const f = fixture();
        for (let x = 0; x <= 10; x += 1) f.world.setBlock({ x, y: FEET, z: 0 }, 'minecraft:water');
        const player = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;

        walkPlayer(f, player, 10);

        expect(f.world.entitySteps.length).toBeGreaterThan(0);
        for (const step of f.world.entitySteps)
            expect(step.sounds).toEqual([{ kind: 'block', block: stoneOf(), muffled: true }]);
    });

    it('steps on nothing while it sprints through water, which is swimming', () => {
        const f = fixture();
        for (let x = 0; x <= 10; x += 1) f.world.setBlock({ x, y: FEET, z: 0 }, 'minecraft:water');
        const player = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: FEET, z: 0.5 })!;
        f.runtime.playerSystems.setSprinting(player, true);

        walkPlayer(f, player, 10);
        expect(f.world.entitySteps).toEqual([]);

        f.runtime.playerSystems.setSprinting(player, false);
        walkPlayer(f, player, 12);
        expect(f.world.entitySteps).toHaveLength(1);
    });
});

describe('a walking mob', () => {
    it('plays the block under it with no step sound of its own', () => {
        const f = fixture();
        const mob = f.runtime.spawn('jsprismarine:walker', { x: 0.5, y: FEET, z: 0.5 })!;

        const walked = pushMob(f, mob, 40);

        const steps = f.world.entitySteps.filter((step) => step.id === mob.id);
        expect(walked).toBeGreaterThan(5);
        expect(steps).toHaveLength(stepsOver(walked));
        for (const step of steps) expect(step.sounds).toEqual([{ kind: 'block', block: stoneOf(), muffled: false }]);
    });

    it("plays its class's own step where Java's overrides it", () => {
        const f = fixture();
        const zombie = f.runtime.spawn('minecraft:zombie', { x: 0.5, y: FEET, z: 0.5 })!;

        const walked = pushMob(f, zombie, 40);

        expect(f.world.entitySteps).toHaveLength(stepsOver(walked));
        for (const step of f.world.entitySteps)
            expect(step.sounds).toEqual([
                { kind: 'own', event: 'minecraft:entity.zombie.step', volume: 0.15, pitch: 1 }
            ]);
    });

    it('plays no step for a silent mob or a type that moves without a sound', () => {
        const f = fixture();
        const silent = f.runtime.spawn('minecraft:zombie', { x: 0.5, y: FEET, z: 0.5 })!;
        const silverfish = f.runtime.spawn('minecraft:silverfish', { x: 0.5, y: FEET, z: 4.5 })!;
        silent.body.silent = true;

        pushMob(f, silent, 40);
        pushMob(f, silverfish, 40);

        expect(f.world.entitySteps).toEqual([]);
    });
});

describe("a step's block", () => {
    /**
     * The blocks of a column, the host's tags by block, the steps it was handed and the bodies it
     * was asked the medium of.
     */
    const hostOver = (column: Record<number, string>, tags: Record<string, readonly string[]>) => {
        const steps: (readonly StepSound[])[] = [];
        const mediumAskedOf: DataEntity[] = [];
        const ids = new Map<string, number>();
        const host: SteppingHost = {
            blockAt: ({ y }) => ({ identifier: column[y] ?? 'minecraft:air', states: {} }),
            inTag: (block, tag) => tags[tag]?.includes(block.identifier) === true,
            soundSetIn: () => false,
            runtimeIdOf: (block) => ids.get(block.identifier) ?? ids.set(block.identifier, ids.size + 1).size,
            mediumOf: (entity) => {
                mediumAskedOf.push(entity);
                return { water: false, lava: false };
            },
            step: (_entity, sounds) => steps.push(sounds)
        };
        return { host, steps, mediumAskedOf, idOf: (identifier: string) => ids.get(identifier) };
    };

    /** Walks a store player two blocks east with its feet at `feetY`. */
    const walkOver = (host: SteppingHost, feetY: number): void => {
        const f = fixture();
        const entity = f.runtime.spawn(PLAYER_IDENTIFIER, { x: 0.5, y: feetY, z: 0.5 })!;
        for (let x = 0.75; x <= 2.5; x += 0.25) {
            const from = { ...entity.position };
            entity.position = { x, y: feetY, z: 0.5 };
            const player = { sneaking: false, sprinting: false };
            updateStepping({ entity, from, onGround: true, player }, host);
        }
    };

    it('plays a carpet a player stands on over the block under it, that one muffled, as `Player.playStepSound` does', () => {
        const carpet = 'minecraft:moss_carpet';
        const { host, steps, idOf } = hostOver(
            { [FLOOR_Y]: 'minecraft:stone', [FEET]: carpet },
            { 'minecraft:combination_step_sound_blocks': [carpet] }
        );

        // A carpet is a sixteenth of a block thick.
        walkOver(host, FEET + 1 / 16);

        expect(steps).toEqual([
            [
                { kind: 'block', block: idOf(carpet), muffled: false },
                { kind: 'block', block: idOf('minecraft:stone'), muffled: true }
            ]
        ]);
    });

    it('plays a block a player stands inside in place of the one under it', () => {
        const petals = 'minecraft:pink_petals';
        const { host, steps, idOf } = hostOver(
            { [FLOOR_Y]: 'minecraft:stone', [FEET]: petals },
            { 'minecraft:inside_step_sound_blocks': [petals] }
        );

        walkOver(host, FEET);

        expect(steps).toEqual([[{ kind: 'block', block: idOf(petals), muffled: false }]]);
    });

    it('asks what the body is in once a step, not once a move', () => {
        const { host, steps, mediumAskedOf } = hostOver({ [FLOOR_Y]: 'minecraft:stone' }, {});

        // Eight moves, and one step on the way.
        walkOver(host, FEET);

        expect(steps).toHaveLength(1);
        expect(mediumAskedOf).toHaveLength(1);
    });

    it('finds the fence a body stands on top of, half a block over its cell', () => {
        const fence = 'minecraft:oak_fence';
        const { host, steps, idOf } = hostOver({ [FEET]: fence }, { 'minecraft:fences': [fence] });

        walkOver(host, FEET + 1.5);

        expect(steps).toEqual([[{ kind: 'block', block: idOf(fence), muffled: false }]]);
    });
});
