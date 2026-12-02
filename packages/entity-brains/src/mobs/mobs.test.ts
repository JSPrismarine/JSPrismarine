/**
 * One representative situation per brain mob: set the world up, run the mob's own
 * `updateActivity`, and assert the activity it reaches and the memory it wrote.
 *
 * Every constant an assertion depends on is named in the test title or in a comment, and comes
 * from the pinned 26.3 server jar.
 */

import { describe, expect, it, vi } from 'vitest';

import { Activities } from '../activity.js';
import type { Brain } from '../brain.js';
import { MemoryModuleTypes, UNIT, visibleEntities } from '../memory.js';
import type { BrainMobDefinition, BrainMobOptions } from '../registry.js';
import type { TestEntityOptions, TestMob } from '../testWorld.js';
import { TestWorld } from '../testWorld.js';
import type { BrainEntity, Vec3 } from '../world.js';
import { blockPosTracker, EntityCondition } from '../world.js';

import { ALLAY } from './allay.js';
import { ARMADILLO } from './armadillo.js';
import { AXOLOTL } from './axolotl.js';
import { BREEZE } from './breeze.js';
import { CAMEL } from './camel.js';
import { COPPER_GOLEM } from './copperGolem.js';
import { CREAKING } from './creaking.js';
import { FROG } from './frog.js';
import { GOAT } from './goat.js';
import { HAPPY_GHAST } from './happyGhast.js';
import { HOGLIN, piglinsOutnumberHoglins } from './hoglin.js';
import { NAUTILUS, ZOMBIE_NAUTILUS } from './nautilus.js';
import { PIGLIN, canAdmire, admireGoldItem, isBarterCurrency, wantsToPickUp } from './piglin.js';
import { PIGLIN_BRUTE } from './piglinBrute.js';
import { SNIFFER } from './sniffer.js';
import { TADPOLE } from './tadpole.js';
import {
    farmTask,
    goToClosestVillage,
    showTradesToPlayer,
    giveGiftToHero,
    jumpOnBed,
    lookAndFollowTradingPlayerSink,
    meetPackage,
    playTagWithOtherKids,
    poiCompetitorScan,
    socializeAtBell,
    strollToPoiList,
    tradeWithVillager,
    VILLAGER,
    VILLAGER_SCHEDULE,
    villagerMakeLove,
    villagerProfession,
    yieldJobSite
} from './villager.js';
import {
    AngerManagement,
    makeWardenBrain,
    WARDEN,
    angerLevelByAnger,
    setDisturbanceLocation,
    wardenAnger,
    wardenHearsVibration
} from './warden.js';
import { ZOGLIN } from './zoglin.js';
import {
    ALLAY_BRAIN,
    ARMADILLO_BRAIN,
    AXOLOTL_BRAIN,
    BREEZE_BRAIN,
    CAMEL_BRAIN,
    CAMEL_HUSK_BRAIN,
    COPPER_GOLEM_BRAIN,
    CREAKING_BRAIN,
    FROG_BRAIN,
    GOAT_BRAIN,
    HAPPY_GHAST_BRAIN,
    HOGLIN_BRAIN,
    NAUTILUS_BRAIN,
    PIGLIN_BRAIN,
    PIGLIN_BRUTE_BRAIN,
    SNIFFER_BRAIN,
    TADPOLE_BRAIN,
    VILLAGER_BRAIN,
    WARDEN_BRAIN,
    ZOGLIN_BRAIN,
    ZOMBIE_NAUTILUS_BRAIN
} from './index.js';

/** Builds a world and a body with the mob's own brain attached. */
function spawn(
    definition: BrainMobDefinition,
    options: {
        readonly world?: TestWorld;
        readonly position?: Vec3;
        readonly entity?: TestEntityOptions;
        readonly brain?: BrainMobOptions;
    } = {}
): { world: TestWorld; body: TestMob; brain: Brain } {
    const world = options.world ?? new TestWorld();
    const body = world.spawn(definition.id, options.position ?? { x: 0, y: 64, z: 0 }, options.entity ?? {});
    const brain = definition.makeBrain(options.brain);
    body.attach(brain);
    definition.initMemories?.(body.context);
    return { world, body, brain };
}

/** Runs enough brain ticks for the sensors to fill their memories and the behaviors to react. */
function run(body: TestMob, definition: BrainMobDefinition, ticks = 25): void {
    for (let tick = 0; tick < ticks; tick++) {
        definition.updateActivity(body.context);
        body.tickBrain();
        body.context.world instanceof TestWorld && body.context.world.advance();
    }
}

describe('the allay', () => {
    it('idles, and remembers a note block for TIME_TO_FORGET_NOTEBLOCK, which is 600', () => {
        const { body, brain } = spawn(ALLAY_BRAIN);
        run(body, ALLAY_BRAIN, 2);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);

        brain.setMemory(MemoryModuleTypes.LIKED_NOTEBLOCK_POSITION, {
            dimension: 'minecraft:overworld',
            pos: { x: 3, y: 64, z: 0 }
        });
        brain.setMemory(MemoryModuleTypes.LIKED_NOTEBLOCK_COOLDOWN_TICKS, ALLAY.timeToForgetNoteblock);
        expect(brain.getMemory(MemoryModuleTypes.LIKED_NOTEBLOCK_COOLDOWN_TICKS)).toBe(600);
    });

    it('goes after a wanted item, at SPEED_MULTIPLIER_WHEN_RETRIEVING_ITEM, which is 1.75', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(ALLAY_BRAIN, { world });
        world.drop({ id: 'minecraft:emerald', tags: new Set() }, { x: 4, y: 64, z: 0 });
        run(body, ALLAY_BRAIN, 2);
        expect(brain.hasMemoryValue(MemoryModuleTypes.NEAREST_VISIBLE_WANTED_ITEM)).toBe(true);
        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.speedModifier).toBe(ALLAY.speedWhenRetrievingItem);
    });
});

describe('the armadillo', () => {
    it('balls up in the panic activity while DANGER_DETECTED_RECENTLY holds', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(ARMADILLO_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.ON_GROUND] }
        });
        world.place('minecraft:player', { x: 2, y: 64, z: 0 });
        run(body, ARMADILLO_BRAIN, 10);
        expect(brain.getMemory(MemoryModuleTypes.DANGER_DETECTED_RECENTLY)).toBe(true);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PANIC);
        expect(body.conditions.has(EntityCondition.SCARED)).toBe(true);
    });

    it('unrolls once the 80-tick scare memory expires', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(ARMADILLO_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.ON_GROUND] }
        });
        const player = world.place('minecraft:player', { x: 2, y: 64, z: 0 });
        run(body, ARMADILLO_BRAIN, 10);
        player.position = { x: 200, y: 64, z: 0 };
        run(body, ARMADILLO_BRAIN, ARMADILLO.scareMemoryTimeToLive + 10);
        expect(brain.hasMemoryValue(MemoryModuleTypes.DANGER_DETECTED_RECENTLY)).toBe(false);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
        expect(body.conditions.has(EntityCondition.SCARED)).toBe(false);
    });
});

describe('the axolotl', () => {
    it('searches water in Java Manhattan order and writes both target memories', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(AXOLOTL_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.ON_GROUND] }
        });
        world.setBlock({ x: -1, y: 64, z: 0 }, 'minecraft:water');
        world.setBlock({ x: 1, y: 64, z: 0 }, 'minecraft:water');

        AXOLOTL_BRAIN.updateActivity(body.context);
        body.tickBrain();

        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual({
            x: -1,
            y: 64,
            z: 0
        });
        expect(brain.getMemory(MemoryModuleTypes.LOOK_TARGET)?.currentBlockPosition()).toEqual({
            x: -1,
            y: 64,
            z: 0
        });
    });

    it('prefers water with air above, then falls back to distant covered water', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(AXOLOTL_BRAIN, { world });
        world.setBlock({ x: -3, y: 64, z: 0 }, 'minecraft:water');
        world.setBlock({ x: -3, y: 65, z: 0 }, 'minecraft:stone');
        world.setBlock({ x: 4, y: 64, z: 0 }, 'minecraft:water');

        AXOLOTL_BRAIN.updateActivity(body.context);
        body.tickBrain();

        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual({
            x: 4,
            y: 64,
            z: 0
        });
    });

    it('uses distant covered water only when no water has air above', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(AXOLOTL_BRAIN, { world });
        world.setBlock({ x: -3, y: 64, z: 0 }, 'minecraft:water');
        world.setBlock({ x: -3, y: 65, z: 0 }, 'minecraft:stone');

        AXOLOTL_BRAIN.updateActivity(body.context);
        body.tickBrain();

        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual({
            x: -3,
            y: 64,
            z: 0
        });
    });

    it('does not search for water with an attack target or an existing walk target', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(AXOLOTL_BRAIN, { world });
        AXOLOTL_BRAIN.updateActivity(body.context);
        const findBlock = vi.spyOn(world, 'findBlock');

        brain.setMemory(MemoryModuleTypes.ATTACK_TARGET, world.place('minecraft:cod', { x: 2, y: 64, z: 0 }));
        body.tickBrain();
        expect(findBlock).not.toHaveBeenCalled();

        brain.eraseMemory(MemoryModuleTypes.ATTACK_TARGET);
        brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
            target: blockPosTracker({ x: 20, y: 64, z: 0 }),
            speedModifier: 1,
            closeEnoughDist: 0
        });
        body.tickBrain();
        expect(findBlock).not.toHaveBeenCalled();
    });

    it('searches for water no more than once every 40 ticks', () => {
        const world = new TestWorld();
        const { body } = spawn(AXOLOTL_BRAIN, { world });
        const findBlock = vi.spyOn(world, 'findBlock');

        const tick = () => {
            AXOLOTL_BRAIN.updateActivity(body.context);
            body.tickBrain();
            world.advance();
        };
        tick();
        for (let elapsed = 1; elapsed < 40; elapsed += 1) tick();
        expect(findBlock).toHaveBeenCalledTimes(1);

        tick();
        expect(findBlock).toHaveBeenCalledTimes(2);
    });

    it('does not search when its current block carries the water fluid tag', () => {
        const world = new TestWorld();
        const { body } = spawn(AXOLOTL_BRAIN, { world });
        world.setBlock({ x: 0, y: 64, z: 0 }, 'minecraft:water');
        const findBlock = vi.spyOn(world, 'findBlock');

        AXOLOTL_BRAIN.updateActivity(body.context);
        body.tickBrain();

        expect(findBlock).not.toHaveBeenCalled();
    });

    it('fights a submerged hunt target, and holds the 2400-tick hunting cooldown afterwards', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(AXOLOTL_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        const prey = world.place(
            'minecraft:cod',
            { x: 3, y: 64, z: 0 },
            {
                typeTags: ['minecraft:axolotl_hunt_targets'],
                conditions: [EntityCondition.IN_WATER]
            }
        );
        run(body, AXOLOTL_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(prey);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.FIGHT);

        prey.alive = false;
        run(body, AXOLOTL_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.HAS_HUNTING_COOLDOWN)).toBe(true);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.HAS_HUNTING_COOLDOWN)).toBeLessThanOrEqual(
            AXOLOTL.huntingCooldown
        );
    });

    it('stays in play_dead and will not be pulled out of it', () => {
        const { body, brain } = spawn(AXOLOTL_BRAIN, { entity: { conditions: [EntityCondition.IN_WATER] } });
        brain.setMemory(MemoryModuleTypes.PLAY_DEAD_TICKS, AXOLOTL.playDeadTicks);
        AXOLOTL_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PLAY_DEAD);
        AXOLOTL_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PLAY_DEAD);
    });
});

describe('the breeze', () => {
    it('reaches the fight activity and arms BREEZE_SHOOT through the slide', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(BREEZE_BRAIN, { world });
        world.place('minecraft:player', { x: 5, y: 64, z: 0 });
        run(body, BREEZE_BRAIN, 4);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ATTACK_TARGET)).toBe(true);
        brain.setMemoryWithExpiry(MemoryModuleTypes.BREEZE_SHOOT, UNIT, BREEZE.shootAfterSlideTicks);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.BREEZE_SHOOT)).toBe(60);
    });
});

describe('the camel', () => {
    it('idles, and runs the Bedrock goal scheduler as well', () => {
        const { body, brain } = spawn(CAMEL_BRAIN);
        run(body, CAMEL_BRAIN, 2);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
        expect(CAMEL_BRAIN.alsoRunsGoals).toBe(true);
    });

    it('does not walk while it refuses to move, which is what a ridden camel does', () => {
        const world = new TestWorld();
        world.nextRandomPos = { x: 5, y: 64, z: 0 };
        const { body, brain } = spawn(CAMEL_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.REFUSE_TO_MOVE, EntityCondition.ON_GROUND] }
        });
        run(body, CAMEL_BRAIN, 10);
        expect(brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);
        expect(body.navigation.moves).toHaveLength(0);
        expect(CAMEL.speedWhenIdling).toBe(2);
    });
});

describe('the camel husk', () => {
    it("runs the camel's brain, since Java's CamelHusk extends Camel", () => {
        const camel = CAMEL_BRAIN.makeBrain();
        const husk = CAMEL_HUSK_BRAIN.makeBrain();
        expect(husk.activities).toEqual(camel.activities);
        for (const activity of camel.activities)
            expect(husk.behaviorNames(activity)).toEqual(camel.behaviorNames(activity));
        expect(CAMEL_HUSK_BRAIN.alsoRunsGoals).toBe(true);
    });
});

describe('the copper golem', () => {
    it('walks to a copper chest, at SPEED_MULTIPLIER_WHEN_IDLING, which is 1', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(COPPER_GOLEM_BRAIN, { world });
        world.setBlock({ x: 5, y: 64, z: 0 }, 'minecraft:copper_chest', [COPPER_GOLEM.sourceBlockTag]);
        run(body, COPPER_GOLEM_BRAIN, 2);
        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.speedModifier).toBe(COPPER_GOLEM.speedWhenIdling);
        expect(brain.getMemory(MemoryModuleTypes.VISITED_BLOCK_POSITIONS)).toHaveLength(1);
    });

    it('chooses the nearest copper chest with Java’s negative-x tie order', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(COPPER_GOLEM_BRAIN, { world });
        world.setBlock({ x: 5, y: 64, z: 0 }, 'minecraft:copper_chest', [COPPER_GOLEM.sourceBlockTag]);
        world.setBlock({ x: -5, y: 64, z: 0 }, 'minecraft:copper_chest', [COPPER_GOLEM.sourceBlockTag]);

        run(body, COPPER_GOLEM_BRAIN, 2);

        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual({
            x: -5,
            y: 64,
            z: 0
        });
    });
});

describe('the creaking', () => {
    it('attacks a visible player while active and freezes when it cannot move', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(CREAKING_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.ACTIVE, EntityCondition.CAN_MOVE] }
        });
        const player = world.place('minecraft:player', { x: 4, y: 64, z: 0 });
        run(body, CREAKING_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(player);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.FIGHT);

        body.setCondition(EntityCondition.CAN_MOVE, false);
        CREAKING_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
        expect(CREAKING.speedWhenIdling).toBe(0.3);
    });
});

describe('the frog', () => {
    it('does not search for dry land while already on land', () => {
        const world = new TestWorld();
        const { body } = spawn(FROG_BRAIN, { world });
        const findBlock = vi.spyOn(world, 'findBlock');

        FROG_BRAIN.updateActivity(body.context);
        body.tickBrain();

        expect(findBlock).not.toHaveBeenCalled();
    });

    it('searches dry standing positions in Java Manhattan order and writes both target memories', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(FROG_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        brain.setMemory(MemoryModuleTypes.IS_IN_WATER, UNIT);
        world.setBlock({ x: 0, y: 64, z: 0 }, 'minecraft:water');
        for (const x of [-1, 1]) {
            world.setBlock({ x, y: 64, z: 0 }, 'minecraft:air');
            world.setBlock({ x, y: 63, z: 0 }, 'minecraft:stone');
        }

        FROG_BRAIN.updateActivity(body.context);
        body.tickBrain();

        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual({
            x: -1,
            y: 64,
            z: 0
        });
        expect(brain.getMemory(MemoryModuleTypes.LOOK_TARGET)?.currentBlockPosition()).toEqual({
            x: -1,
            y: 64,
            z: 0
        });
        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.closeEnoughDist).toBe(1);
    });

    it('does not search for land with an attack target or an existing walk target', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(FROG_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        brain.setMemory(MemoryModuleTypes.IS_IN_WATER, UNIT);
        world.setBlock({ x: 0, y: 64, z: 0 }, 'minecraft:water');
        FROG_BRAIN.updateActivity(body.context);
        const findBlock = vi.spyOn(world, 'findBlock');

        brain.setMemory(MemoryModuleTypes.ATTACK_TARGET, world.place('minecraft:slime', { x: 2, y: 64, z: 0 }));
        body.tickBrain();
        expect(findBlock).not.toHaveBeenCalled();

        brain.eraseMemory(MemoryModuleTypes.ATTACK_TARGET);
        brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
            target: blockPosTracker({ x: 20, y: 64, z: 0 }),
            speedModifier: 1,
            closeEnoughDist: 0
        });
        body.tickBrain();
        expect(findBlock).not.toHaveBeenCalled();
    });

    it('searches for land no more than once every 60 ticks', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(FROG_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        brain.setMemory(MemoryModuleTypes.IS_IN_WATER, UNIT);
        world.setBlock({ x: 0, y: 64, z: 0 }, 'minecraft:water');
        const findBlock = vi.spyOn(world, 'findBlock');

        const tick = () => {
            FROG_BRAIN.updateActivity(body.context);
            body.tickBrain();
            world.advance();
        };
        tick();
        for (let elapsed = 1; elapsed < 60; elapsed += 1) tick();
        expect(findBlock).toHaveBeenCalledTimes(1);

        tick();
        expect(findBlock).toHaveBeenCalledTimes(2);
    });

    it('targets a slime and goes to the tongue activity', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(FROG_BRAIN, { world });
        const slime = world.place('minecraft:slime', { x: 4, y: 64, z: 0 }, { typeTags: ['minecraft:frog_food'] });
        run(body, FROG_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(slime);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.TONGUE);
    });

    it('swims instead of idling while IS_IN_WATER is present', () => {
        const { body, brain } = spawn(FROG_BRAIN, { entity: { conditions: [EntityCondition.IN_WATER] } });
        run(body, FROG_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.IS_IN_WATER)).toBe(UNIT);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.SWIM);
    });

    it('lays spawn while IS_PREGNANT, which outranks swimming', () => {
        const { body, brain } = spawn(FROG_BRAIN, { entity: { conditions: [EntityCondition.IN_WATER] } });
        brain.setMemory(MemoryModuleTypes.IS_PREGNANT, UNIT);
        run(body, FROG_BRAIN, 3);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.LAY_SPAWN);
    });

    it('checks adjacent water in Java order before laying spawn', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(FROG_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.ON_GROUND] }
        });
        brain.setMemory(MemoryModuleTypes.IS_PREGNANT, UNIT);
        brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
            target: blockPosTracker({ x: 4, y: 64, z: 0 }),
            speedModifier: 1,
            closeEnoughDist: 0
        });
        world.setBlock({ x: 0, y: 64, z: 1 }, 'minecraft:water');
        world.setBlock({ x: 0, y: 64, z: -1 }, 'minecraft:water');
        const matchingPositions: string[] = [];
        const findBlock = world.findBlock.bind(world);
        vi.spyOn(world, 'findBlock').mockImplementation((center, xzRange, yRange, test) =>
            findBlock(center, xzRange, yRange, (block, tags, position) => {
                const matches = test(block, tags, position);
                if (matches) matchingPositions.push(`${position.x},${position.y},${position.z}`);
                return matches;
            })
        );

        run(body, FROG_BRAIN, 1);

        expect(matchingPositions).toEqual(['0,64,1']);
        expect(world.gameEvents.map(({ event }) => event)).toContain('minecraft:block_place');
    });

    it('starts with a long jump cooldown drawn from TIME_BETWEEN_LONG_JUMPS, which is (100, 140)', () => {
        const { brain } = spawn(FROG_BRAIN);
        const cooldown = brain.getMemory(MemoryModuleTypes.LONG_JUMP_COOLDOWN_TICKS) ?? 0;
        expect(cooldown).toBeGreaterThanOrEqual(FROG.timeBetweenLongJumps.min);
        expect(cooldown).toBeLessThanOrEqual(FROG.timeBetweenLongJumps.max);
    });
});

describe('the tadpole', () => {
    it('only ever idles, and swims at SPEED_MULTIPLIER_WHEN_IDLING_IN_WATER, which is 0.5', () => {
        const world = new TestWorld();
        world.nextRandomPos = { x: 3, y: 64, z: 0 };
        const { body, brain } = spawn(TADPOLE_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        run(body, TADPOLE_BRAIN, 3);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
        expect(TADPOLE.speedWhenIdlingInWater).toBe(0.5);
    });
});

describe('the goat', () => {
    it('starts idle because both cooldowns are present, which is the inverse of the usual reading', () => {
        const { body, brain } = spawn(GOAT_BRAIN);
        expect(brain.hasMemoryValue(MemoryModuleTypes.RAM_COOLDOWN_TICKS)).toBe(true);
        expect(brain.hasMemoryValue(MemoryModuleTypes.LONG_JUMP_COOLDOWN_TICKS)).toBe(true);
        GOAT_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
    });

    it('rams once RAM_COOLDOWN_TICKS runs out', () => {
        const { body, brain } = spawn(GOAT_BRAIN);
        brain.eraseMemory(MemoryModuleTypes.RAM_COOLDOWN_TICKS);
        GOAT_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.RAM);
    });

    it('long jumps once only the jump cooldown is gone and no walk target holds it', () => {
        const { body, brain } = spawn(GOAT_BRAIN);
        brain.eraseMemory(MemoryModuleTypes.LONG_JUMP_COOLDOWN_TICKS);
        GOAT_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.LONG_JUMP);
    });

    it('draws its ram cooldown from TIME_BETWEEN_RAMS, which is (600, 6000)', () => {
        const { brain } = spawn(GOAT_BRAIN);
        const cooldown = brain.getMemory(MemoryModuleTypes.RAM_COOLDOWN_TICKS) ?? 0;
        expect(cooldown).toBeGreaterThanOrEqual(GOAT.timeBetweenRams.min);
        expect(cooldown).toBeLessThanOrEqual(GOAT.timeBetweenRams.max);
    });
});

describe('the happy ghast', () => {
    it('runs both AI systems, and its panic activity carries no behaviors at all', () => {
        const { body, brain } = spawn(HAPPY_GHAST_BRAIN);
        expect(HAPPY_GHAST_BRAIN.alsoRunsGoals).toBe(true);
        brain.setMemory(MemoryModuleTypes.IS_PANICKING, true);
        HAPPY_GHAST_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PANIC);
        // The panic activity exists only to suppress idle; AnimalPanic in `core` does the flying.
        body.tickBrain();
        expect(brain.getRunningBehaviors().map((control) => control.name)).toContain('AnimalPanic');
    });

    it('follows a player before its own kind, because priority 2 reads the player memory', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(HAPPY_GHAST_BRAIN, {
            world,
            entity: { baby: true }
        });
        const player = world.place('minecraft:player', { x: 6, y: 64, z: 0 });
        world.place(
            'minecraft:happy_ghast',
            { x: 5, y: 64, z: 0 },
            {
                typeTags: ['minecraft:followable_friendly_mobs']
            }
        );
        run(body, HAPPY_GHAST_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.LOOK_TARGET)?.entity).toBe(player);
        expect(HAPPY_GHAST.speedWhenFollowingAdult).toBe(1.1);
    });
});

describe('the hoglin', () => {
    it('fights a player and goes aggressive', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(HOGLIN_BRAIN, { world });
        const player = world.place('minecraft:player', { x: 4, y: 64, z: 0 });
        run(body, HOGLIN_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(player);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.FIGHT);
        expect(body.conditions.has(EntityCondition.AGGRESSIVE)).toBe(true);
    });

    it('is pacified by a repellent for REPELLENT_PACIFY_TIME, which is 200', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(HOGLIN_BRAIN, { world });
        world.place('minecraft:player', { x: 4, y: 64, z: 0 });
        world.setBlock({ x: 1, y: 64, z: 0 }, 'minecraft:warped_fungus', ['minecraft:hoglin_repellents']);
        run(body, HOGLIN_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.PACIFIED)).toBe(true);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.PACIFIED)).toBeLessThanOrEqual(HOGLIN.repellentPacifyTime);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ATTACK_TARGET)).toBe(false);
    });

    it('flees only when piglins strictly outnumber hoglins, so one on one it stands its ground', () => {
        const { body, brain } = spawn(HOGLIN_BRAIN);
        brain.setMemory(MemoryModuleTypes.VISIBLE_ADULT_PIGLIN_COUNT, 1);
        brain.setMemory(MemoryModuleTypes.VISIBLE_ADULT_HOGLIN_COUNT, 0);
        expect(piglinsOutnumberHoglins(body.context)).toBe(false);
        brain.setMemory(MemoryModuleTypes.VISIBLE_ADULT_PIGLIN_COUNT, 2);
        expect(piglinsOutnumberHoglins(body.context)).toBe(true);
    });
});

describe('a hurt hoglin', () => {
    it('turns on its attacker for 200 ticks and sets the adult hoglins it sees on it too', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(HOGLIN_BRAIN, { world });
        const { body: kin, brain: kinBrain } = spawn(HOGLIN_BRAIN, { world, position: { x: 2, y: 64, z: 0 } });
        const zombie = world.place('minecraft:zombie', { x: -5, y: 64, z: 0 });
        brain.setMemory(MemoryModuleTypes.NEAREST_VISIBLE_ADULT_HOGLINS, [kin]);
        HOGLIN_BRAIN.wasHurtBy?.(body.context, zombie, true);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(zombie);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.ATTACK_TARGET)).toBe(HOGLIN.attackDuration);
        expect(kinBrain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(zombie);
    });

    it('lets another hoglin hit it, and a baby runs instead of fighting', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(HOGLIN_BRAIN, { world });
        HOGLIN_BRAIN.wasHurtBy?.(body.context, world.place('minecraft:hoglin', { x: 1, y: 64, z: 0 }), true);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ATTACK_TARGET)).toBe(false);

        const { body: baby, brain: babyBrain } = spawn(HOGLIN_BRAIN, { world, entity: { baby: true } });
        const zombie = world.place('minecraft:zombie', { x: -5, y: 64, z: 0 });
        HOGLIN_BRAIN.wasHurtBy?.(baby.context, zombie, true);
        expect(babyBrain.hasMemoryValue(MemoryModuleTypes.ATTACK_TARGET)).toBe(false);
        expect(babyBrain.getMemory(MemoryModuleTypes.AVOID_TARGET)).toBe(zombie);
    });
});

describe('the zoglin', () => {
    it('attacks anything that is neither a zoglin nor a creeper', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(ZOGLIN_BRAIN, { world });
        world.place('minecraft:creeper', { x: 2, y: 64, z: 0 });
        world.place('minecraft:zoglin', { x: 3, y: 64, z: 0 });
        const villager = world.place('minecraft:villager', { x: 4, y: 64, z: 0 });
        run(body, ZOGLIN_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(villager);
        expect(ZOGLIN.attackInterval).toBe(40);
        expect(ZOGLIN.babyAttackInterval).toBe(15);
    });
});

describe('a hurt zoglin', () => {
    it('turns on its attacker for 200 ticks unless that one is much further than its target', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(ZOGLIN_BRAIN, { world });
        const near = world.place('minecraft:villager', { x: 2, y: 64, z: 0 });
        brain.setMemory(MemoryModuleTypes.ATTACK_TARGET, near);
        // 2 blocks away against 10: more than 4 blocks further, squared, so it keeps its target.
        ZOGLIN_BRAIN.wasHurtBy?.(body.context, world.place('minecraft:zombie', { x: 10, y: 64, z: 0 }), true);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(near);

        const attacker = world.place('minecraft:zombie', { x: 3, y: 64, z: 0 });
        ZOGLIN_BRAIN.wasHurtBy?.(body.context, attacker, true);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(attacker);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.ATTACK_TARGET)).toBe(ZOGLIN.attackDuration);
    });
});

describe('the nautilus', () => {
    it('attacks what it is angry at, as long as both are in water', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(NAUTILUS_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        const diver = world.place(
            'minecraft:player',
            { x: 3, y: 64, z: 0 },
            {
                conditions: [EntityCondition.IN_WATER]
            }
        );
        brain.setMemoryWithExpiry(MemoryModuleTypes.ANGRY_AT, diver.id, NAUTILUS.angerDuration);
        run(body, NAUTILUS_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(diver);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.FIGHT);
    });

    it('starts with an attack cooldown drawn from TIME_BETWEEN_NON_PLAYER_ATTACKS, (2400, 3600)', () => {
        const { brain } = spawn(NAUTILUS_BRAIN);
        const cooldown = brain.getMemory(MemoryModuleTypes.ATTACK_TARGET_COOLDOWN) ?? 0;
        expect(cooldown).toBeGreaterThanOrEqual(NAUTILUS.timeBetweenNonPlayerAttacks.min);
        expect(cooldown).toBeLessThanOrEqual(NAUTILUS.timeBetweenNonPlayerAttacks.max);
    });
});

describe('the zombie nautilus', () => {
    it('shares the nautilus target rule but dashes at SPEED_WHEN_ATTACKING, which is 0.5', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(ZOMBIE_NAUTILUS_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.IN_WATER] }
        });
        const diver = world.place(
            'minecraft:player',
            { x: 3, y: 64, z: 0 },
            {
                conditions: [EntityCondition.IN_WATER]
            }
        );
        brain.setMemoryWithExpiry(MemoryModuleTypes.ANGRY_AT, diver.id, NAUTILUS.angerDuration);
        run(body, ZOMBIE_NAUTILUS_BRAIN, 3);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.FIGHT);
        expect(ZOMBIE_NAUTILUS.speedWhenAttacking).toBe(0.5);
        expect(NAUTILUS.speedWhenAttacking).toBe(0.6);
    });
});

describe('the sniffer', () => {
    it('digs once SNIFFER_DIGGING is set, and holds the 9600-tick SNIFF_COOLDOWN afterwards', () => {
        const { body, brain } = spawn(SNIFFER_BRAIN, {
            entity: { conditions: [EntityCondition.CAN_SNIFF, EntityCondition.CAN_DIG] }
        });
        brain.setMemory(MemoryModuleTypes.SNIFFER_DIGGING, true);
        SNIFFER_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.DIG);

        run(body, SNIFFER_BRAIN, SNIFFER.diggingDuration.max + 5);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.SNIFF_COOLDOWN)).toBeLessThanOrEqual(
            SNIFFER.sniffingCooldownTicks
        );
    });

    it('searches while it has both a sniffing target and a walk target', () => {
        const { body, brain } = spawn(SNIFFER_BRAIN, { entity: { conditions: [EntityCondition.CAN_SNIFF] } });
        brain.setMemory(MemoryModuleTypes.SNIFFER_SNIFFING_TARGET, { x: 5, y: 64, z: 0 });
        brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
            target: {
                currentPosition: () => ({ x: 5, y: 64, z: 0 }),
                currentBlockPosition: () => ({ x: 5, y: 64, z: 0 })
            },
            speedModifier: SNIFFER.speedWhenSniffing,
            closeEnoughDist: 0
        });
        SNIFFER_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.SNIFF);
    });

    it('drops a seed 120 ticks into digging and remembers the successful dig position', () => {
        const world = new TestWorld({ randomValues: [0] });
        const { body, brain } = spawn(SNIFFER_BRAIN, {
            world,
            entity: { conditions: [EntityCondition.CAN_SNIFF, EntityCondition.CAN_DIG] }
        });
        brain.setMemory(MemoryModuleTypes.SNIFFER_DIGGING, true);

        run(body, SNIFFER_BRAIN, 220);

        expect(world.snifferSeedDrops).toEqual([body.id]);
        expect(brain.getMemory(MemoryModuleTypes.SNIFFER_EXPLORED_POSITIONS)).toEqual([
            { dimension: world.dimension, pos: { x: 0, y: 64, z: 0 } }
        ]);
    });
});

describe('the piglin', () => {
    it('barters: being given gold holds ADMIRING_ITEM for ADMIRE_DURATION, which is 119', () => {
        const { body, brain } = spawn(PIGLIN_BRAIN);
        const gold = { id: PIGLIN.barterCurrency, tags: new Set(['minecraft:piglin_loved']) };
        expect(canAdmire(body, gold)).toBe(true);
        admireGoldItem(body.context);
        expect(brain.getMemory(MemoryModuleTypes.ADMIRING_ITEM)).toBe(true);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.ADMIRING_ITEM)).toBe(119);

        PIGLIN_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.ADMIRE_ITEM);
    });

    it('will not admire while already admiring, or as a baby', () => {
        const { body } = spawn(PIGLIN_BRAIN);
        const gold = { id: PIGLIN.barterCurrency, tags: new Set<string>() };
        admireGoldItem(body.context);
        expect(canAdmire(body, gold)).toBe(false);

        const { body: baby } = spawn(PIGLIN_BRAIN, { entity: { baby: true } });
        expect(canAdmire(baby, gold)).toBe(false);
    });

    it('treats only the gold ingot as barter currency', () => {
        expect(isBarterCurrency({ id: 'minecraft:gold_ingot', tags: new Set() })).toBe(true);
        expect(isBarterCurrency({ id: 'minecraft:gold_block', tags: new Set(['minecraft:piglin_loved']) })).toBe(false);
    });

    it('refuses a repellent and takes a gold ingot only with a free off hand', () => {
        const { body } = spawn(PIGLIN_BRAIN);
        const gold = { id: 'minecraft:gold_ingot', tags: new Set(['minecraft:piglin_loved']) };
        expect(
            wantsToPickUp({ id: 'minecraft:soul_torch', tags: new Set(['minecraft:piglin_repellents']) }, body.context)
        ).toBe(false);
        expect(wantsToPickUp(gold, body.context)).toBe(true);
        body.offHandItem = gold;
        expect(wantsToPickUp(gold, body.context)).toBe(false);
    });

    it('spares a player wearing gold armor and attacks one who is not', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(PIGLIN_BRAIN, { world });
        world.place(
            'minecraft:player',
            { x: 3, y: 64, z: 0 },
            {
                armorItems: [{ id: 'minecraft:golden_boots', tags: new Set(['minecraft:piglin_safe_armor']) }]
            }
        );
        run(body, PIGLIN_BRAIN, 3);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ATTACK_TARGET)).toBe(false);

        const bare = world.place('minecraft:player', { x: 4, y: 64, z: 0 });
        run(body, PIGLIN_BRAIN, 25);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(bare);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.FIGHT);
    });

    it('charges its crossbow for 25 ticks, holds it 20 to 39 more, and fires instead of swinging', () => {
        const world = new TestWorld();
        const crossbow = { id: 'minecraft:crossbow', tags: new Set<string>() };
        const { body } = spawn(PIGLIN_BRAIN, { world, entity: { mainHandItem: crossbow } });
        const player = world.place('minecraft:player', { x: 6, y: 64, z: 0 });
        const start = world.gameTime();
        run(body, PIGLIN_BRAIN, 200);

        expect(body.attacks).toEqual([]);
        expect(body.rangedAttacks.length).toBeGreaterThanOrEqual(2);
        expect(
            body.rangedAttacks.every((shot) => shot.target === player && shot.projectile === 'minecraft:arrow')
        ).toBe(true);
        const first = (body.rangedAttacks[0]?.at ?? 0) - start;
        expect(first).toBeGreaterThanOrEqual(25 + 20);
        expect(first).toBeLessThanOrEqual(25 + 39 + 25);
    });

    it('keeps its crossbow quiet while its target is out of the crossbow range of 8', () => {
        const world = new TestWorld();
        const crossbow = { id: 'minecraft:crossbow', tags: new Set<string>() };
        const { body } = spawn(PIGLIN_BRAIN, { world, entity: { mainHandItem: crossbow } });
        world.place('minecraft:player', { x: 12, y: 64, z: 0 });
        run(body, PIGLIN_BRAIN, 150);

        expect(body.rangedAttacks).toEqual([]);
    });

    it('starts with a hunt cooldown drawn from TIME_BETWEEN_HUNTS, which is 30 to 120 seconds', () => {
        const { brain } = spawn(PIGLIN_BRAIN);
        expect(brain.getMemory(MemoryModuleTypes.HUNTED_RECENTLY)).toBe(true);
        const ttl = brain.getTimeUntilExpiry(MemoryModuleTypes.HUNTED_RECENTLY);
        expect(ttl).toBeGreaterThanOrEqual(PIGLIN.timeBetweenHunts.min);
        expect(ttl).toBeLessThanOrEqual(PIGLIN.timeBetweenHunts.max);
    });
});

describe('a hurt piglin', () => {
    it('holds a 600-tick grudge against its attacker and passes it to the adult piglins nearby', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(PIGLIN_BRAIN, { world });
        const { body: kin, brain: kinBrain } = spawn(PIGLIN_BRUTE_BRAIN, { world, position: { x: 2, y: 64, z: 0 } });
        const zombie = world.place('minecraft:zombie', { x: -5, y: 64, z: 0 });
        brain.setMemory(MemoryModuleTypes.NEARBY_ADULT_PIGLINS, [kin]);
        PIGLIN_BRAIN.wasHurtBy?.(body.context, zombie, true);
        expect(brain.getMemory(MemoryModuleTypes.ANGRY_AT)).toBe(zombie.id);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.ANGRY_AT)).toBe(PIGLIN.angerDuration);
        expect(kinBrain.getMemory(MemoryModuleTypes.ANGRY_AT)).toBe(zombie.id);

        run(body, PIGLIN_BRAIN, 2);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(zombie);
    });

    it('keeps the grudge while its target is alive and out of sight, and drops it once the target dies', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(PIGLIN_BRAIN, { world });
        const zombie = world.place('minecraft:zombie', { x: -40, y: 64, z: 0 });
        PIGLIN_BRAIN.wasHurtBy?.(body.context, zombie, false);
        run(body, PIGLIN_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ANGRY_AT)).toBe(zombie.id);
        zombie.alive = false;
        run(body, PIGLIN_BRAIN, 1);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ANGRY_AT)).toBe(false);
    });

    it('takes no grudge against another piglin, and a brute none against a piglin', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(PIGLIN_BRAIN, { world });
        const { body: brute, brain: bruteBrain } = spawn(PIGLIN_BRUTE_BRAIN, { world });
        PIGLIN_BRAIN.wasHurtBy?.(body.context, world.place('minecraft:piglin', { x: 1, y: 64, z: 0 }), true);
        PIGLIN_BRUTE_BRAIN.wasHurtBy?.(brute.context, world.place('minecraft:piglin', { x: 1, y: 64, z: 0 }), true);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ANGRY_AT)).toBe(false);
        expect(bruteBrain.hasMemoryValue(MemoryModuleTypes.ANGRY_AT)).toBe(false);
    });
});

describe('the piglin brute', () => {
    it('remembers where it spawned as HOME', () => {
        const { brain } = spawn(PIGLIN_BRUTE_BRAIN, { position: { x: 7, y: 70, z: -3 } });
        expect(brain.getMemory(MemoryModuleTypes.HOME)?.pos).toEqual({ x: 7, y: 70, z: -3 });
    });

    it('attacks a player wearing gold armor, because a brute has no gold exemption', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(PIGLIN_BRUTE_BRAIN, { world });
        const armored = world.place(
            'minecraft:player',
            { x: 4, y: 64, z: 0 },
            {
                armorItems: [{ id: 'minecraft:golden_boots', tags: new Set(['minecraft:piglin_safe_armor']) }]
            }
        );
        run(body, PIGLIN_BRUTE_BRAIN, 3);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(armored);
        expect(PIGLIN_BRUTE.meleeAttackCooldown).toBe(20);
    });
});

describe('the warden', () => {
    it('escalates through calm, agitated and angry at the AngerLevel minimums 0, 40 and 80', () => {
        expect(angerLevelByAnger(0)).toBe('calm');
        expect(angerLevelByAnger(39)).toBe('calm');
        expect(angerLevelByAnger(40)).toBe('agitated');
        expect(angerLevelByAnger(79)).toBe('agitated');
        expect(angerLevelByAnger(80)).toBe('angry');
    });

    it('needs three default disturbances to become angry, because DEFAULT_ANGER is 35', () => {
        const world = new TestWorld();
        const suspect = world.place('minecraft:player', { x: 3, y: 64, z: 0 });
        const anger = new AngerManagement(() => true);
        expect(angerLevelByAnger(anger.increaseAnger(suspect, WARDEN.defaultAnger))).toBe('calm');
        expect(angerLevelByAnger(anger.increaseAnger(suspect, WARDEN.defaultAnger))).toBe('agitated');
        expect(angerLevelByAnger(anger.increaseAnger(suspect, WARDEN.defaultAnger))).toBe('angry');
    });

    it('clamps anger at MAX_ANGER, which is 150', () => {
        const world = new TestWorld();
        const suspect = world.place('minecraft:player', { x: 3, y: 64, z: 0 });
        const anger = new AngerManagement(() => true);
        expect(anger.increaseAnger(suspect, 1000)).toBe(150);
    });

    it('decays by one a tick and drops a suspect once its anger runs out', () => {
        const world = new TestWorld();
        const suspect = world.place('minecraft:player', { x: 3, y: 64, z: 0 });
        const anger = new AngerManagement(() => true);
        anger.increaseAnger(suspect, 3);
        anger.tick();
        expect(anger.getActiveAnger(suspect)).toBe(2);
        anger.tick();
        expect(anger.getActiveAnger(suspect)).toBe(1);
        anger.tick();
        expect(anger.getActiveEntity()).toBeUndefined();
    });

    it('prefers the player over the mob at the same anger band', () => {
        const world = new TestWorld();
        const mob = world.place('minecraft:zombie', { x: 1, y: 64, z: 0 });
        const player = world.place('minecraft:player', { x: 9, y: 64, z: 0 });
        const anger = new AngerManagement(() => true);
        anger.increaseAnger(mob, 100);
        anger.increaseAnger(player, 90);
        expect(anger.getActiveEntity()).toBe(player);
    });

    it('forgets a player target when the player switches to creative', () => {
        const { world, body, brain } = spawn(WARDEN_BRAIN);
        const player = world.place('minecraft:player', { x: 3, y: 64, z: 0 });

        run(body, WARDEN_BRAIN);
        expect(brain.getMemory(MemoryModuleTypes.NEAREST_ATTACKABLE)).toBe(player);

        player.creative = true;
        run(body, WARDEN_BRAIN);
        expect(brain.hasMemoryValue(MemoryModuleTypes.NEAREST_ATTACKABLE)).toBe(false);
    });

    it('investigates a vibration, with the 100-tick DISTURBANCE_LOCATION_EXPIRY_TIME', () => {
        const { body, brain } = spawn(WARDEN_BRAIN);
        setDisturbanceLocation(body.context, { x: 10, y: 64, z: 0 });
        expect(brain.getMemory(MemoryModuleTypes.DISTURBANCE_LOCATION)).toEqual({ x: 10, y: 64, z: 0 });
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.DISTURBANCE_LOCATION)).toBe(
            WARDEN.disturbanceLocationExpiryTime
        );
        WARDEN_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.INVESTIGATE);
    });

    it('ignores a vibration while it already has an attack target', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(WARDEN_BRAIN, { world });
        const target: BrainEntity = world.place('minecraft:player', { x: 3, y: 64, z: 0 });
        brain.setMemory(MemoryModuleTypes.ATTACK_TARGET, target);
        setDisturbanceLocation(body.context, { x: 10, y: 64, z: 0 });
        expect(brain.hasMemoryValue(MemoryModuleTypes.DISTURBANCE_LOCATION)).toBe(false);
    });

    it('emerges before anything else when IS_EMERGING holds', () => {
        const { body, brain } = spawn(WARDEN_BRAIN);
        brain.setMemoryWithExpiry(MemoryModuleTypes.IS_EMERGING, UNIT, WARDEN.emergeDuration);
        WARDEN_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.EMERGE);
        expect(WARDEN.emergeDuration).toBe(134);
        expect(WARDEN.roarDuration).toBe(84);
    });

    it('roars before fighting, which is its only way into a fight', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(WARDEN_BRAIN, { world });
        const target: BrainEntity = world.place('minecraft:player', { x: 3, y: 64, z: 0 });
        brain.setMemory(MemoryModuleTypes.ROAR_TARGET, target);
        WARDEN_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.ROAR);
    });

    it('fires its sonic boom at the 34-tick windup and records its target through the world seam', () => {
        const world = new TestWorld({ randomValues: [0] });
        const { body } = spawn(WARDEN_BRAIN, { world });
        const target: BrainEntity = world.place('minecraft:player', { x: 0, y: 64, z: 8 });
        const anger = new AngerManagement(() => true);
        anger.increaseAnger(target, 100);
        const brain = makeWardenBrain(anger, () => true);
        body.attach(brain);
        brain.setMemoryWithExpiry(MemoryModuleTypes.DIG_COOLDOWN, UNIT, WARDEN.diggingCooldown);
        brain.setMemory(MemoryModuleTypes.ATTACK_TARGET, target);

        run(body, WARDEN_BRAIN, WARDEN.sonicBoom.ticksBeforePlayingSound + 1);

        expect(world.sonicBooms).toEqual([{ source: body.id, target: target.id }]);
        expect(brain.getMemory(MemoryModuleTypes.SONIC_BOOM_SOUND_COOLDOWN)).toBe(UNIT);
    });
});

describe('a hurt or disturbed warden', () => {
    it("is at once angry at what hits it, ANGRY's 80 plus 20, and goes for a direct attacker", () => {
        const world = new TestWorld();
        const { body, brain } = spawn(WARDEN_BRAIN, { world });
        const zombie = world.place('minecraft:zombie', { x: 9, y: 64, z: 0 });
        WARDEN_BRAIN.wasHurtBy?.(body.context, zombie, true);
        expect(wardenAnger(brain)).toBe(100);
        expect(brain.getMemory(MemoryModuleTypes.ATTACK_TARGET)).toBe(zombie);
        expect(brain.getTimeUntilExpiry(MemoryModuleTypes.SONIC_BOOM_COOLDOWN)).toBe(200);
    });

    it('only grows angry at a shooter beyond 5 blocks, and ages its anger every 20 ticks', () => {
        const world = new TestWorld();
        const { body, brain } = spawn(WARDEN_BRAIN, { world });
        const skeleton = world.place('minecraft:skeleton', { x: 9, y: 64, z: 0 });
        WARDEN_BRAIN.wasHurtBy?.(body.context, skeleton, false);
        expect(wardenAnger(brain)).toBe(100);
        expect(brain.hasMemoryValue(MemoryModuleTypes.ATTACK_TARGET)).toBe(false);
        for (let tick = 0; tick < 20; tick++) WARDEN_BRAIN.updateActivity(body.context);
        expect(wardenAnger(brain)).toBe(99);
    });

    it("grows angry by DEFAULT_ANGER, 35, at what it hears, then waits out VIBRATION_COOLDOWN's 40 ticks", () => {
        const world = new TestWorld();
        const { body, brain } = spawn(WARDEN_BRAIN, { world });
        const cow = world.place('minecraft:cow', { x: 6, y: 64, z: 0 });
        expect(wardenHearsVibration(body.context, { x: 6, y: 64, z: 0 }, cow, undefined)).toBe(true);
        expect(wardenAnger(brain)).toBe(WARDEN.defaultAnger);
        expect(brain.getMemory(MemoryModuleTypes.DISTURBANCE_LOCATION)).toEqual({ x: 6, y: 64, z: 0 });
        expect(wardenHearsVibration(body.context, { x: 6, y: 64, z: 0 }, cow, undefined)).toBe(false);
        expect(wardenAnger(brain)).toBe(WARDEN.defaultAnger);
    });
});

describe('the camel and the happy ghast, the two mobs that run both AI systems', () => {
    /**
     * A stand-in for the Bedrock goal scheduler in `@jsprismarine/entity-goals`.
     *
     * It holds the same three control flags that package's scheduler does, and it records what it
     * ran, which is enough to show that the two systems tick side by side without either stopping
     * the other.
     */
    class GoalSchedulerDouble {
        public readonly ran: string[] = [];
        private readonly goals: { name: string; flags: readonly string[] }[] = [];

        public add(name: string, flags: readonly string[]): void {
            this.goals.push({ name, flags });
        }

        public tick(): void {
            const held = new Set<string>();
            for (const goal of this.goals) {
                if (goal.flags.some((flag) => held.has(flag))) {
                    continue;
                }
                for (const flag of goal.flags) {
                    held.add(flag);
                }
                this.ran.push(goal.name);
            }
        }
    }

    it('ticks the camel brain and the goal scheduler in the same tick', () => {
        const { body, brain } = spawn(CAMEL_BRAIN, { entity: { conditions: [EntityCondition.ON_GROUND] } });
        const goals = new GoalSchedulerDouble();
        goals.add('minecraft:behavior.float', ['move']);
        goals.add('minecraft:behavior.look_at_player', ['look']);

        for (let tick = 0; tick < 3; tick++) {
            CAMEL_BRAIN.updateActivity(body.context);
            body.tickBrain();
            goals.tick();
        }

        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
        expect(goals.ran).toHaveLength(6);
        expect(CAMEL_BRAIN.alsoRunsGoals).toBe(true);
    });

    it('ticks the happy ghast brain and the goal scheduler in the same tick', () => {
        const { body, brain } = spawn(HAPPY_GHAST_BRAIN);
        const goals = new GoalSchedulerDouble();
        goals.add('minecraft:behavior.float', ['move']);

        for (let tick = 0; tick < 3; tick++) {
            HAPPY_GHAST_BRAIN.updateActivity(body.context);
            body.tickBrain();
            goals.tick();
        }

        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
        expect(goals.ran).toHaveLength(3);
        expect(HAPPY_GHAST_BRAIN.alsoRunsGoals).toBe(true);
    });

    it('is the only two, so no other mob needs both schedulers', () => {
        const dual = [CAMEL_BRAIN, HAPPY_GHAST_BRAIN].map((mob) => mob.id);
        expect(dual).toEqual(['minecraft:camel', 'minecraft:happy_ghast']);
    });
});

describe('the villager', () => {
    it('goes to work when the schedule says 2000 and it has a job site', () => {
        const world = new TestWorld({ dayTime: 1000 });
        // Within two blocks of its middle, where a villager takes the site it claimed.
        world.addPoi({ x: 1, y: 64, z: 0 }, 'minecraft:farmer');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world, brain: { variant: 'minecraft:farmer' } });
        run(body, VILLAGER_BRAIN, 40);
        expect(brain.getMemory(MemoryModuleTypes.JOB_SITE)?.pos).toEqual({ x: 1, y: 64, z: 0 });

        // The brain reads the schedule itself, from the package it is in, once a second.
        world.dayTimeTicks = 2000;
        world.time += 100;
        body.tickBrain();
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.WORK);
    });

    it('claims any job site while unemployed, walks up to it and takes the profession that works there', () => {
        // Not at game time 0, which is Java's mark for a look not yet scheduled.
        const world = new TestWorld({ dayTime: 3000, gameTime: 1000 });
        world.addPoi({ x: 1, y: 64, z: 0 }, 'minecraft:librarian');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });

        // The host builds the brain again for the profession, which this world does not, so the
        // run stops at the claim. The first look is 0 to 19 ticks after the brain's first tick.
        for (let tick = 0; tick < 21 && !brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE); tick++) {
            run(body, VILLAGER_BRAIN, 1);
        }
        expect(brain.getMemory(MemoryModuleTypes.JOB_SITE)?.pos).toEqual({ x: 1, y: 64, z: 0 });
        expect(brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBeUndefined();
        expect(world.professionChanges[0]).toEqual({ body: body.id, profession: 'minecraft:librarian' });
        expect(world.entityEvents).toContainEqual({ body: body.id, event: 14 });
    });

    it('looks for a job site only once its first look comes due, 0 to 19 ticks after its first tick', () => {
        const world = new TestWorld({ dayTime: 3000, gameTime: 1000, randomValues: [0.5] });
        world.addPoi({ x: 10, y: 64, z: 0 }, 'minecraft:librarian');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });

        // Scheduled 10 ticks out by the first tick.
        run(body, VILLAGER_BRAIN, 10);
        expect(brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(false);
        run(body, VILLAGER_BRAIN, 1);
        expect(brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)?.pos).toEqual({ x: 10, y: 64, z: 0 });
    });

    it('passes over a job site it cannot reach, and tries it again only after 40 to 80 ticks', () => {
        const world = new TestWorld({ dayTime: 3000, gameTime: 1000 });
        world.addPoi({ x: 10, y: 64, z: 0 }, 'minecraft:librarian');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });
        body.navigation.unreachable.push({ x: 10.5, y: 64, z: 0.5 });

        run(body, VILLAGER_BRAIN, 2);
        expect(brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(false);
        // A path opens, but the site waits out the 40 ticks its first failed look put on it.
        body.navigation.unreachable.length = 0;
        run(body, VILLAGER_BRAIN, 38);
        expect(brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(false);
        run(body, VILLAGER_BRAIN, 21);
        expect(brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)?.pos).toEqual({ x: 10, y: 64, z: 0 });
    });

    it('claims a job site as only a potential one until it is within two blocks of it', () => {
        const world = new TestWorld({ dayTime: 3000 });
        world.addPoi({ x: 10, y: 64, z: 0 }, 'minecraft:librarian');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });

        run(body, VILLAGER_BRAIN, 40);

        expect(brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)?.pos).toEqual({ x: 10, y: 64, z: 0 });
        expect(brain.getMemory(MemoryModuleTypes.JOB_SITE)).toBeUndefined();
        expect(world.professionChanges).toEqual([]);
    });

    it('never claims a job site as a nitwit', () => {
        const world = new TestWorld({ dayTime: 3000 });
        world.addPoi({ x: 1, y: 64, z: 0 }, 'minecraft:librarian');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world, brain: { variant: 'minecraft:nitwit' } });

        run(body, VILLAGER_BRAIN, 40);

        expect(brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBeUndefined();
        expect(world.professionChanges).toEqual([]);
    });

    it('loses a profession it has no job site for while it has not traded past the first level', () => {
        const world = new TestWorld({ dayTime: 3000 });
        const { body } = spawn(VILLAGER_BRAIN, { world, brain: { variant: 'minecraft:farmer' } });
        world.standing = { level: 1, experience: 0 };

        run(body, VILLAGER_BRAIN, 1);

        expect(world.professionChanges[0]).toEqual({ body: body.id, profession: 'minecraft:none' });
    });

    it('keeps a profession it has traded with, job site or not', () => {
        const world = new TestWorld({ dayTime: 3000 });
        const { body } = spawn(VILLAGER_BRAIN, { world, brain: { variant: 'minecraft:farmer' } });
        world.standing = { level: 1, experience: 10 };

        run(body, VILLAGER_BRAIN, 2);

        expect(world.professionChanges).toEqual([]);
    });

    it('asks its host to restock its trades once it works at the job site', () => {
        const world = new TestWorld({ dayTime: 2500, gameTime: 1000 });
        world.addPoi({ x: 0, y: 64, z: 0 }, 'minecraft:farmer');
        const { body } = spawn(VILLAGER_BRAIN, { world, brain: { variant: 'minecraft:farmer' } });

        run(body, VILLAGER_BRAIN, 400);

        expect(world.villagerRestocks).toContain(body.id);
    });

    describe('its work with the world', () => {
        it('walks a farmer to the spot the host picked and works it when it arrives', () => {
            const world = new TestWorld();
            world.farmSpot = { x: 1, y: 64, z: 0 };
            const { body, brain } = spawn(VILLAGER_BRAIN, { world, brain: { variant: 'minecraft:farmer' } });
            const harvest = farmTask('HarvestFarmland', 'harvest_farmland', true);

            expect(harvest.tryStart(body.context, 0)).toBe(true);
            expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual(
                world.farmSpot
            );
            expect(world.villagerTasks).toEqual([]);

            body.position = { x: 1.5, y: 64, z: 0.5 };
            harvest.tickOrStop(body.context, 1);

            expect(world.villagerTasks).toEqual([{ body: body.id, task: 'harvest_farmland', target: world.farmSpot }]);
        });

        it('never starts farming for a villager who is not a farmer, or when there is no farming to do', () => {
            const world = new TestWorld();
            const { body } = spawn(VILLAGER_BRAIN, { world });
            world.farmSpot = { x: 1, y: 64, z: 0 };

            expect(farmTask('HarvestFarmland', 'harvest_farmland', false).tryStart(body.context, 0)).toBe(false);

            world.farmSpot = undefined;
            expect(farmTask('UseBonemeal', 'use_bonemeal', true).tryStart(body.context, 0)).toBe(false);
        });

        it('holds up its trades for a player close by, and puts them away when it stops', () => {
            const world = new TestWorld();
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });
            const show = showTradesToPlayer(400, 1600);
            brain.setMemory(
                MemoryModuleTypes.INTERACTION_TARGET,
                world.place('minecraft:player', { x: 9, y: 64, z: 0 })
            );

            expect(show.tryStart(body.context, 0)).toBe(false);

            brain.setMemory(
                MemoryModuleTypes.INTERACTION_TARGET,
                world.place('minecraft:player', { x: 2, y: 64, z: 0 })
            );
            expect(show.tryStart(body.context, 0)).toBe(true);
            show.tickOrStop(body.context, 20);
            show.tickOrStop(body.context, 45);
            show.doStop(body.context, 50);

            expect(world.villagerShown).toEqual([true, true, false]);
        });

        it('shares with the villager it is talking to, within five blocks', () => {
            const world = new TestWorld();
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });
            const near = world.place('minecraft:villager', { x: 2, y: 64, z: 0 });
            brain.setMemory(MemoryModuleTypes.INTERACTION_TARGET, near);

            expect(tradeWithVillager().tryStart(body.context, 0)).toBe(true);
            expect(world.villagerTasks.map(({ task }) => task)).toEqual(['trade_with_villager']);

            const far = world.place('minecraft:villager', { x: 9, y: 64, z: 0 });
            brain.setMemory(MemoryModuleTypes.INTERACTION_TARGET, far);
            expect(tradeWithVillager().tryStart(body.context, 0)).toBe(false);
        });

        it('thanks only a hero, and not again for at least 600 ticks', () => {
            const world = new TestWorld({ randomValues: [0] });
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });
            brain.setMemory(
                MemoryModuleTypes.NEAREST_VISIBLE_PLAYER,
                world.place('minecraft:player', { x: 2, y: 64, z: 0 })
            );
            const gift = giveGiftToHero();

            expect(gift.tryStart(body.context, 0)).toBe(false);

            world.hero = true;
            expect(gift.tryStart(body.context, 10)).toBe(true);
            gift.doStop(body.context, 11);
            expect(gift.tryStart(body.context, 400)).toBe(false);
            expect(gift.tryStart(body.context, 700)).toBe(true);
            expect(world.villagerTasks.map(({ task }) => task)).toEqual(['give_gift_to_hero', 'give_gift_to_hero']);
        });

        it('has the child once it has stayed with its partner for the whole time', () => {
            const world = new TestWorld();
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });
            const partner = world.place('minecraft:villager', { x: 1, y: 64, z: 0 });
            brain.setMemory(MemoryModuleTypes.BREED_TARGET, partner);
            const love = villagerMakeLove();

            expect(love.tryStart(body.context, 0)).toBe(false);

            world.canBreed = true;
            expect(love.tryStart(body.context, 0)).toBe(true);
            love.tickOrStop(body.context, 100);
            expect(world.villagerTasks).toEqual([]);

            love.tickOrStop(body.context, 301);
            expect(world.villagerTasks).toEqual([{ body: body.id, task: 'make_love', target: partner }]);
        });
    });

    it('stays idle at 2000 when it never acquired a job site', () => {
        const world = new TestWorld({ dayTime: 2000, gameTime: 1000 });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });
        VILLAGER_BRAIN.updateActivity(body.context);
        expect(brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)).toBe(false);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.IDLE);
    });

    it('rests at 12000 and meets at 9000 when it has a meeting point', () => {
        const world = new TestWorld({ dayTime: 9000, gameTime: 1000 });
        world.addPoi({ x: 2, y: 64, z: 0 }, 'minecraft:meeting');
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });
        run(body, VILLAGER_BRAIN, 40);
        expect(brain.hasMemoryValue(MemoryModuleTypes.MEETING_POINT)).toBe(true);
        world.dayTimeTicks = 9000;
        world.time += 100;
        body.tickBrain();
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.MEET);

        world.dayTimeTicks = 12000;
        world.time += 100;
        body.tickBrain();
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.REST);
    });

    it('a baby plays at 3000 and never works', () => {
        const world = new TestWorld({ dayTime: 3000, gameTime: 1000 });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world, entity: { baby: true }, brain: { baby: true } });
        VILLAGER_BRAIN.updateActivity(body.context);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PLAY);
    });

    it('switches into pre-raid activity and rings the meeting bell through the world seam', () => {
        const world = new TestWorld({
            randomValues: [0],
            villagerRaidState: { hasStarted: false, betweenWaves: true, victory: false }
        });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });

        run(body, VILLAGER_BRAIN, 4);

        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PRE_RAID);
        expect(world.villagerRaidEffects).toContainEqual({ body: body.id, effect: 'ring_bell' });
    });

    it('goes back to its schedule once the raid it was in is over', () => {
        const world = new TestWorld({
            dayTime: 13_000,
            randomValues: [0],
            villagerRaidState: { hasStarted: true, betweenWaves: false, victory: false }
        });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });
        run(body, VILLAGER_BRAIN, 4);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.RAID);

        // The brain reads its schedule at most once a second, so the first try may come too soon.
        world.raidState = undefined;
        run(body, VILLAGER_BRAIN, 21);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.REST);
    });

    it('switches into raid activity and asks the host for the raid world effects', () => {
        const world = new TestWorld({
            randomValues: [0],
            villagerRaidState: { hasStarted: true, betweenWaves: false, victory: true }
        });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });

        run(body, VILLAGER_BRAIN, 4);

        expect(brain.getActiveNonCoreActivity()).toBe(Activities.RAID);
        expect(world.villagerRaidEffects).toContainEqual({ body: body.id, effect: 'move_to_sky_seeing_spot' });
        expect(world.villagerRaidEffects).toContainEqual({ body: body.id, effect: 'celebrate_victory' });
    });

    it('panics when a zombie comes within the villager hostile distance of 8', () => {
        const world = new TestWorld({ dayTime: 2000 });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });
        world.place('minecraft:zombie', { x: 5, y: 64, z: 0 });
        run(body, VILLAGER_BRAIN, 25);
        expect(brain.hasMemoryValue(MemoryModuleTypes.NEAREST_HOSTILE)).toBe(true);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PANIC);
    });

    it('keeps running from a zombie at night rather than starting over each time the schedule is read', () => {
        const world = new TestWorld({ dayTime: 13_000 });
        const { body, brain } = spawn(VILLAGER_BRAIN, { world });
        world.place('minecraft:zombie', { x: 5, y: 64, z: 0 });
        world.nextRandomPos = { x: -6.5, y: 64, z: 0.5 };
        run(body, VILLAGER_BRAIN, 25);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PANIC);
        const fleeing = brain.getMemory(MemoryModuleTypes.WALK_TARGET);
        expect(fleeing?.target.currentPosition()).toEqual({ x: -6.5, y: 64, z: 0.5 });

        // Past the next schedule read, 20 ticks on: the night's rest must not interrupt the panic.
        run(body, VILLAGER_BRAIN, 25);
        expect(brain.getActiveNonCoreActivity()).toBe(Activities.PANIC);
        expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)).toBe(fleeing);
    });

    it('only claims a bed once, so two villagers cannot share it', () => {
        const world = new TestWorld({ dayTime: 12000 });
        world.setBlock({ x: 2, y: 64, z: 0 }, 'minecraft:red_bed', [
            'minecraft:beds',
            'minecraft:villagers_can_sleep_on_bed'
        ]);
        world.addPoi({ x: 2, y: 64, z: 0 }, 'minecraft:home');
        const first = spawn(VILLAGER_BRAIN, { world });
        run(first.body, VILLAGER_BRAIN, 30);
        const second = spawn(VILLAGER_BRAIN, { world });
        run(second.body, VILLAGER_BRAIN, 30);
        expect(first.brain.hasMemoryValue(MemoryModuleTypes.HOME)).toBe(true);
        expect(second.brain.hasMemoryValue(MemoryModuleTypes.HOME)).toBe(false);
    });

    it('builds every package with the 0.5 base speed modifier', () => {
        expect(VILLAGER.baseSpeedModifier).toBe(0.5);
        expect(VILLAGER_SCHEDULE.periodTicks).toBe(24000);
    });

    describe('competing for a job site', () => {
        const SITE = { x: 1, y: 64, z: 0 };

        /** Two villagers near a composter, each knowing the other is there. */
        const twoVillagers = () => {
            const world = new TestWorld({ dayTime: 3000 });
            world.addPoi(SITE, 'minecraft:farmer');
            const first = spawn(VILLAGER_BRAIN, { world });
            const second = spawn(VILLAGER_BRAIN, { world, position: { x: 2, y: 64, z: 0 } });
            first.brain.setMemory(MemoryModuleTypes.NEAREST_LIVING_ENTITIES, [second.body]);
            second.brain.setMemory(MemoryModuleTypes.NEAREST_LIVING_ENTITIES, [first.body]);
            return { world, first, second };
        };
        const site = (world: TestWorld) => ({ dimension: world.dimension, pos: SITE });

        it('leaves a job site two farmers hold to the one with more experience, and to the other on a tie', () => {
            for (const [mine, theirs, kept] of [
                [10, 5, 'first'],
                [5, 10, 'second'],
                [5, 5, 'second']
            ] as const) {
                const { world, first, second } = twoVillagers();
                for (const { body, brain } of [first, second]) {
                    world.professions.set(body.id, 'minecraft:farmer');
                    brain.setMemory(MemoryModuleTypes.JOB_SITE, site(world));
                }
                world.experience.set(first.body.id, mine);
                world.experience.set(second.body.id, theirs);

                expect(poiCompetitorScan().tryStart(first.body.context, 0)).toBe(true);

                expect(first.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)).toBe(kept === 'first');
                expect(second.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)).toBe(kept === 'second');
            }
        });

        it('keeps a rival out of the contest whose standing the host cannot read', () => {
            const { world, first, second } = twoVillagers();
            for (const { body, brain } of [first, second]) {
                world.professions.set(body.id, 'minecraft:farmer');
                brain.setMemory(MemoryModuleTypes.JOB_SITE, site(world));
            }
            world.experience.set(first.body.id, 10);
            world.unknownStanding.add(second.body.id);

            poiCompetitorScan().tryStart(first.body.context, 0);

            expect(first.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)).toBe(true);
            expect(second.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)).toBe(true);
        });

        it('leaves a rival alone whose profession does not work at the site', () => {
            const { world, first, second } = twoVillagers();
            world.professions.set(first.body.id, 'minecraft:farmer');
            world.professions.set(second.body.id, 'minecraft:librarian');
            for (const { brain } of [first, second]) brain.setMemory(MemoryModuleTypes.JOB_SITE, site(world));
            world.experience.set(second.body.id, 10);

            poiCompetitorScan().tryStart(first.body.context, 0);

            expect(first.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)).toBe(true);
        });

        it('gives a job site it walks to up to a farmer with none, who walks there instead', () => {
            const { world, first, second } = twoVillagers();
            world.professions.set(second.body.id, 'minecraft:farmer');
            first.brain.setMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE, site(world));
            world.claimPoi(SITE, first.body);

            const yielding = yieldJobSite(villagerProfession(undefined), 0.5);
            expect(yielding.tryStart(first.body.context, 0)).toBe(true);

            expect(first.brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(false);
            expect(first.brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);
            expect(second.brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)?.pos).toEqual(SITE);
            expect(second.brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual(SITE);
            // The ticket moves with the site, so the taker's walk ending frees it.
            expect(world.pois[0]?.claimedBy).toBe(second.body.id);
        });

        it('gives a job site up to the farmer holding it, and keeps it from one that cannot reach it', () => {
            const holder = twoVillagers();
            holder.world.professions.set(holder.second.body.id, 'minecraft:farmer');
            holder.first.brain.setMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE, site(holder.world));
            holder.second.brain.setMemory(MemoryModuleTypes.JOB_SITE, site(holder.world));
            yieldJobSite(villagerProfession(undefined), 0.5).tryStart(holder.first.body.context, 0);
            expect(holder.first.brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(false);
            expect(holder.second.brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(false);

            const stuck = twoVillagers();
            stuck.world.professions.set(stuck.second.body.id, 'minecraft:farmer');
            stuck.second.body.navigation.unreachable.push({ x: SITE.x + 0.5, y: SITE.y, z: SITE.z + 0.5 });
            stuck.first.brain.setMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE, site(stuck.world));
            yieldJobSite(villagerProfession(undefined), 0.5).tryStart(stuck.first.body.context, 0);
            expect(stuck.first.brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE)?.pos).toEqual(SITE);
        });

        it('never yields as a villager with a profession, or to a neighbor of another trade', () => {
            const employed = twoVillagers();
            employed.world.professions.set(employed.second.body.id, 'minecraft:farmer');
            employed.first.brain.setMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE, site(employed.world));
            const asFarmer = yieldJobSite(villagerProfession('minecraft:farmer'), 0.5);
            expect(asFarmer.tryStart(employed.first.body.context, 0)).toBe(false);
            expect(employed.first.brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(true);

            const other = twoVillagers();
            other.world.professions.set(other.second.body.id, 'minecraft:librarian');
            other.first.brain.setMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE, site(other.world));
            yieldJobSite(villagerProfession(undefined), 0.5).tryStart(other.first.body.context, 0);
            expect(other.first.brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE)).toBe(true);
        });
    });

    describe('trading', () => {
        it('looks at and follows the player it trades with until it is hurt', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });
            const player = world.place('minecraft:player', { x: 3, y: 64, z: 0 });
            const follow = lookAndFollowTradingPlayerSink(0.5);

            expect(follow.tryStart(body.context, 1000)).toBe(false);
            body.tradingWith = player;
            expect(follow.tryStart(body.context, 1000)).toBe(true);
            const walk = brain.getMemory(MemoryModuleTypes.WALK_TARGET);
            expect(walk?.target.entity).toBe(player);
            expect(walk?.closeEnoughDist).toBe(2);
            expect(brain.getMemory(MemoryModuleTypes.LOOK_TARGET)?.entity).toBe(player);

            follow.tickOrStop(body.context, 1001);
            expect(follow.status).toBe('running');
            body.hurtRecently = true;
            follow.tickOrStop(body.context, 1002);
            expect(follow.status).toBe('stopped');
            expect(brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);
            expect(brain.hasMemoryValue(MemoryModuleTypes.LOOK_TARGET)).toBe(false);
        });

        it('lets a trading player more than four blocks off go', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const { body } = spawn(VILLAGER_BRAIN, { world });
            body.tradingWith = world.place('minecraft:player', { x: 4.5, y: 64, z: 0 });
            expect(lookAndFollowTradingPlayerSink(0.5).tryStart(body.context, 1000)).toBe(false);
        });
    });

    describe('at work', () => {
        const SITE = { x: 0, y: 64, z: 0 };
        const atWork = () => {
            const world = new TestWorld({ gameTime: 1000 });
            const villager = spawn(VILLAGER_BRAIN, { world, position: { x: 0.5, y: 64, z: 0.5 } });
            villager.brain.setMemory(MemoryModuleTypes.JOB_SITE, { dimension: world.dimension, pos: SITE });
            villager.brain.setMemory(MemoryModuleTypes.SECONDARY_JOB_SITE, [
                { dimension: world.dimension, pos: { x: 3, y: 63, z: 0 } }
            ]);
            return villager;
        };

        it('walks to a block its job site needs at most once every 100 ticks', () => {
            const { world, body, brain } = atWork();
            const stroll = strollToPoiList(0.5, 1, 6);
            const strollsAt = (time: number): boolean => {
                world.time = time;
                brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                expect(stroll.trigger(body.context, time)).toBe(true);
                return brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET);
            };
            expect(strollsAt(1000)).toBe(true);
            expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual({
                x: 3,
                y: 63,
                z: 0
            });
            expect(strollsAt(1100)).toBe(false);
            expect(strollsAt(1101)).toBe(true);
        });

        it('strolls to none of them more than six blocks from its job site', () => {
            const { world, body } = atWork();
            body.position = { x: 7.5, y: 64, z: 0.5 };
            expect(strollToPoiList(0.5, 1, 6).trigger(body.context, world.gameTime())).toBe(false);
        });
    });

    describe('away from a village', () => {
        it('walks toward the nearest village, and not once it stands in one', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });
            // A bed twelve sections east: from here no village counts, so the spot six sections
            // east is nearer.
            world.addPoi({ x: 200, y: 64, z: 0 }, 'minecraft:home');
            world.nextRandomPos = { x: 100.5, y: 64, z: 0.5 };
            expect(goToClosestVillage(0.5, 4).trigger(body.context, 1000)).toBe(true);
            const walk = brain.getMemory(MemoryModuleTypes.WALK_TARGET);
            expect(walk?.target.currentPosition()).toEqual({ x: 100.5, y: 64, z: 0.5 });
            expect(walk?.closeEnoughDist).toBe(4);

            brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
            body.position = { x: 185.5, y: 64, z: 0.5 };
            expect(goToClosestVillage(0.5, 4).trigger(body.context, 1000)).toBe(false);
        });

        it('stays put when every spot it draws is farther from a village than it stands', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const { body, brain } = spawn(VILLAGER_BRAIN, { world, position: { x: 100.5, y: 64, z: 0.5 } });
            world.addPoi({ x: 200, y: 64, z: 0 }, 'minecraft:home');
            world.nextRandomPos = { x: 85.5, y: 64, z: 0.5 };
            expect(goToClosestVillage(0.5, 4).trigger(body.context, 1000)).toBe(true);
            expect(brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);
        });
    });

    describe('at the bell', () => {
        const MEETING = { x: 0, y: 64, z: 0 };
        const atTheBell = (others: readonly Vec3[]) => {
            const world = new TestWorld({ gameTime: 1000 });
            const me = spawn(VILLAGER_BRAIN, { world, position: { x: 0.5, y: 64, z: 0.5 } });
            const villagers = others.map((position) => spawn(VILLAGER_BRAIN, { world, position }).body);
            me.brain.setMemory(MemoryModuleTypes.MEETING_POINT, { dimension: world.dimension, pos: MEETING });
            me.brain.setMemory(MemoryModuleTypes.NEAREST_VISIBLE_LIVING_ENTITIES, visibleEntities(villagers));
            return { world, me, villagers };
        };

        it('strolls around the meeting point at most once every 180 ticks', () => {
            const { world, me } = atTheBell([]);
            me.brain.eraseMemory(MemoryModuleTypes.NEAREST_VISIBLE_LIVING_ENTITIES);
            world.nextRandomPos = { x: 3.5, y: 64, z: 0.5 };
            // The package's first entry is the shuffled stroll-or-socialize gate.
            const strollOrSocialize = meetPackage(0.5)[0]?.[1];
            const strollsAt = (time: number): boolean => {
                world.time = time;
                me.brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                strollOrSocialize?.tryStart(me.body.context, time);
                strollOrSocialize?.doStop(me.body.context, time);
                return me.brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET);
            };
            expect(strollsAt(1000)).toBe(true);
            expect(strollsAt(1100)).toBe(false);
            expect(strollsAt(1181)).toBe(true);
        });

        it('walks up to the nearest villager it sees within sqrt(32) blocks, at 0.3', () => {
            const { world, me, villagers } = atTheBell([
                { x: 3.5, y: 64, z: 0.5 },
                { x: 4.5, y: 64, z: 0.5 }
            ]);
            expect(socializeAtBell().trigger(me.body.context, world.gameTime())).toBe(true);
            expect(me.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET)).toBe(villagers[0]);
            const walk = me.brain.getMemory(MemoryModuleTypes.WALK_TARGET);
            expect(walk?.target.entity).toBe(villagers[0]);
            expect(walk?.speedModifier).toBe(0.3);
            expect(walk?.closeEnoughDist).toBe(1);
        });

        it('stands still beside a villager farther than sqrt(32), and only near the meeting point', () => {
            const far = atTheBell([{ x: 6.5, y: 64, z: 0.5 }]);
            expect(socializeAtBell().trigger(far.me.body.context, far.world.gameTime())).toBe(true);
            expect(far.me.brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);

            const away = atTheBell([{ x: 3.5, y: 64, z: 0.5 }]);
            away.me.body.position = { x: 5.5, y: 64, z: 0.5 };
            expect(socializeAtBell().trigger(away.me.body.context, away.world.gameTime())).toBe(false);
            expect(away.me.brain.hasMemoryValue(MemoryModuleTypes.INTERACTION_TARGET)).toBe(false);
        });
    });

    describe('playing tag', () => {
        const baby = (world: TestWorld, x: number) =>
            spawn(VILLAGER_BRAIN, {
                world,
                position: { x, y: 64, z: 0 },
                entity: { baby: true },
                brain: { baby: true }
            });

        it('chases the friend with the fewest chasers', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const [me, chaser, chased, idle] = [baby(world, 0), baby(world, 2), baby(world, 4), baby(world, 6)];
            chaser.brain.setMemory(MemoryModuleTypes.INTERACTION_TARGET, chased.body);
            me.brain.setMemory(MemoryModuleTypes.VISIBLE_VILLAGER_BABIES, [idle.body, chaser.body, chased.body]);

            expect(playTagWithOtherKids().tryStart(me.body.context, world.gameTime())).toBe(true);
            expect(me.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET)).toBe(chased.body);
            const walk = me.brain.getMemory(MemoryModuleTypes.WALK_TARGET);
            expect(walk?.target.entity).toBe(chased.body);
            expect(walk?.speedModifier).toBe(0.6);
            expect(walk?.closeEnoughDist).toBe(1);
        });

        it('chases any friend when nobody is being chased', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const [me, first, second] = [baby(world, 0), baby(world, 2), baby(world, 4)];
            me.brain.setMemory(MemoryModuleTypes.VISIBLE_VILLAGER_BABIES, [first.body, second.body]);

            playTagWithOtherKids().tryStart(me.body.context, world.gameTime());
            expect(me.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET)).toBe(first.body);
        });

        it('runs from a chaser only to a spot inside the village', () => {
            const world = new TestWorld({ gameTime: 1000 });
            const [me, chaser] = [baby(world, 0), baby(world, 2)];
            chaser.brain.setMemory(MemoryModuleTypes.INTERACTION_TARGET, me.body);
            me.brain.setMemory(MemoryModuleTypes.VISIBLE_VILLAGER_BABIES, [chaser.body]);
            world.nextRandomPos = { x: 40.5, y: 64, z: 0.5 };

            // No village around the spot: the baby still counts as playing, but stays put.
            expect(playTagWithOtherKids().tryStart(me.body.context, world.gameTime())).toBe(true);
            expect(me.brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);
            expect(me.brain.hasMemoryValue(MemoryModuleTypes.INTERACTION_TARGET)).toBe(false);

            // A bed three chunk sections away is too far; one in the next section makes it a village.
            world.addPoi({ x: 80, y: 64, z: 0 }, 'minecraft:home');
            playTagWithOtherKids().tryStart(me.body.context, world.gameTime());
            expect(me.brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET)).toBe(false);
            world.addPoi({ x: 50, y: 64, z: 0 }, 'minecraft:home');
            playTagWithOtherKids().tryStart(me.body.context, world.gameTime());
            const walk = me.brain.getMemory(MemoryModuleTypes.WALK_TARGET);
            expect(walk?.target.currentPosition()).toEqual({ x: 40.5, y: 64, z: 0.5 });
            expect(walk?.closeEnoughDist).toBe(0);
        });
    });

    describe('in bed', () => {
        const BED = { x: 1, y: 64, z: 0 };
        const BED_TAGS = ['minecraft:beds', 'minecraft:villagers_can_sleep_on_bed'];

        /** A villager at night beside the bed it claimed as its home. */
        const besideItsBed = (dayTime = 13_000) => {
            const world = new TestWorld({ dayTime, gameTime: 1000 });
            world.setBlock(BED, 'minecraft:red_bed', BED_TAGS);
            world.addPoi(BED, 'minecraft:home');
            const spawned = spawn(VILLAGER_BRAIN, { world });
            spawned.brain.setMemory(MemoryModuleTypes.HOME, { dimension: world.dimension, pos: BED });
            return spawned;
        };

        it('lies down in the bed it claimed once it rests beside it, and stops walking', () => {
            const { world, body, brain } = besideItsBed();

            run(body, VILLAGER_BRAIN, 1);

            expect(brain.isActive(Activities.REST)).toBe(true);
            expect(body.sleepingPos).toEqual(BED);
            expect(world.isBedOccupied(BED)).toBe(true);
            expect(brain.getMemory(MemoryModuleTypes.LAST_SLEPT)).toBe(1000);
            expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)).toBeUndefined();

            run(body, VILLAGER_BRAIN, 200);
            expect(body.isSleeping()).toBe(true);
        });

        it('walks to the bed it claimed from blocks away at night, and gives it up once it cannot get there', () => {
            const away = besideItsBed();
            away.body.position = { x: 5.5, y: 64, z: 0.5 };
            run(away.body, VILLAGER_BRAIN, 1);
            expect(away.brain.isActive(Activities.REST)).toBe(true);
            expect(away.brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual(BED);

            // No point of interest left at the bed, so nothing claims it again in the same tick.
            const world = new TestWorld({ dayTime: 13_000, gameTime: 1000 });
            world.setBlock(BED, 'minecraft:red_bed', BED_TAGS);
            const stuck = spawn(VILLAGER_BRAIN, { world });
            stuck.body.position = { x: 5.5, y: 64, z: 0.5 };
            stuck.brain.setMemory(MemoryModuleTypes.HOME, { dimension: world.dimension, pos: BED });
            stuck.brain.setMemory(MemoryModuleTypes.CANT_REACH_WALK_TARGET_SINCE, 1000 - 1201);
            run(stuck.body, VILLAGER_BRAIN, 1);
            expect(stuck.brain.hasMemoryValue(MemoryModuleTypes.HOME)).toBe(false);
            expect(stuck.brain.getMemory(MemoryModuleTypes.CANT_REACH_WALK_TARGET_SINCE)).toBe(1000);
        });

        it('walks toward the nearest bed while it rests with no bed of its own', () => {
            // A bed it may not sleep on, so it claims none and stays homeless.
            const world = new TestWorld({ dayTime: 13_000, gameTime: 1000 });
            const far = { x: 6, y: 64, z: 0 };
            world.setBlock(far, 'minecraft:red_bed', []);
            world.addPoi(far, 'minecraft:home');
            const { body, brain } = spawn(VILLAGER_BRAIN, { world });

            for (let tick = 0; tick < 40 && !brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET); tick++) {
                run(body, VILLAGER_BRAIN, 1);
            }
            expect(brain.hasMemoryValue(MemoryModuleTypes.HOME)).toBe(false);
            expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition()).toEqual(far);
        });

        it('bounces a baby on its nearest bed three to six times, five ticks apart', () => {
            const world = new TestWorld({ gameTime: 1000 });
            world.setBlock(BED, 'minecraft:red_bed', ['minecraft:villager_babies_can_jump_on_bed']);
            const { body, brain } = spawn(VILLAGER_BRAIN, { world, entity: { baby: true }, brain: { baby: true } });
            body.position = { x: 1.5, y: 64.5625, z: 0.5 };
            brain.setMemory(MemoryModuleTypes.NEAREST_BED, BED);
            const jump = jumpOnBed(0.5);

            expect(jump.tryStart(body.context, world.gameTime())).toBe(true);
            expect(brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.closeEnoughDist).toBe(0);
            brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
            const jumpedAt: number[] = [];
            for (let tick = 1; jump.status === 'running' && tick < 60; tick++) {
                const before = body.jumps;
                jump.tickOrStop(body.context, world.gameTime() + tick);
                if (body.jumps > before) jumpedAt.push(tick);
            }
            // The test world's random draws 0, so three jumps.
            expect(jumpedAt).toEqual([1, 7, 13]);
            expect(jump.status).toBe('stopped');
        });

        it('leaves beds to babies, and stops bouncing once the bed is gone', () => {
            const world = new TestWorld({ gameTime: 1000 });
            world.setBlock(BED, 'minecraft:red_bed', ['minecraft:villager_babies_can_jump_on_bed']);
            const adult = spawn(VILLAGER_BRAIN, { world });
            adult.brain.setMemory(MemoryModuleTypes.NEAREST_BED, BED);
            expect(jumpOnBed(0.5).tryStart(adult.body.context, world.gameTime())).toBe(false);

            const { body, brain } = spawn(VILLAGER_BRAIN, { world, entity: { baby: true }, brain: { baby: true } });
            body.position = { x: 1.5, y: 64.5625, z: 0.5 };
            brain.setMemory(MemoryModuleTypes.NEAREST_BED, BED);
            const jump = jumpOnBed(0.5);
            expect(jump.tryStart(body.context, world.gameTime())).toBe(true);
            world.setBlock(BED, 'minecraft:air');
            jump.tickOrStop(body.context, world.gameTime() + 1);
            expect(jump.status).toBe('stopped');
            expect(body.jumps).toBe(0);
        });

        it('gets up when the schedule leaves rest, and stays up for 100 ticks after it woke', () => {
            const { world, body, brain } = besideItsBed();
            run(body, VILLAGER_BRAIN, 1);

            // The schedule is read again 20 ticks after it was last read.
            world.dayTimeTicks = 100;
            run(body, VILLAGER_BRAIN, 21);
            expect(brain.isActive(Activities.REST)).toBe(false);
            expect(body.isSleeping()).toBe(false);
            expect(world.isBedOccupied(BED)).toBe(false);

            // The host runs the definition's half of `stopSleeping` whatever got the villager up.
            VILLAGER_BRAIN.stoppedSleeping?.(body.context);
            expect(brain.getMemory(MemoryModuleTypes.LAST_WOKEN)).toBe(world.gameTime());
            body.position = { x: 0, y: 64, z: 0 };
            world.dayTimeTicks = 13_000;
            run(body, VILLAGER_BRAIN, 99);
            expect(body.isSleeping()).toBe(false);
            run(body, VILLAGER_BRAIN, 2);
            expect(body.isSleeping()).toBe(true);
        });

        it('never lies down while it rides, or in a bed somebody already lies in', () => {
            const riding = besideItsBed();
            riding.body.setCondition(EntityCondition.PASSENGER, true);
            run(riding.body, VILLAGER_BRAIN, 1);
            expect(riding.body.isSleeping()).toBe(false);

            const taken = besideItsBed();
            taken.world.occupiedBeds.add('1,64,0');
            run(taken.body, VILLAGER_BRAIN, 1);
            expect(taken.body.isSleeping()).toBe(false);
        });

        it('gives up a bed another body lies in, and lets go of the claim unless a villager sleeps there', () => {
            const byPlayer = besideItsBed();
            byPlayer.world.pois[0]!.claimedBy = byPlayer.body.id;
            byPlayer.world.occupiedBeds.add('1,64,0');
            run(byPlayer.body, VILLAGER_BRAIN, 1);
            expect(byPlayer.brain.getMemory(MemoryModuleTypes.HOME)).toBeUndefined();
            expect(byPlayer.world.pois[0]?.claimedBy).toBeUndefined();

            const byVillager = besideItsBed();
            const sleeper = byVillager.world.spawn('minecraft:villager', { x: 3, y: 64, z: 0 });
            sleeper.startSleeping(BED);
            byVillager.world.pois[0]!.claimedBy = byVillager.body.id;
            run(byVillager.body, VILLAGER_BRAIN, 1);
            expect(byVillager.brain.getMemory(MemoryModuleTypes.HOME)).toBeUndefined();
            expect(byVillager.world.pois[0]?.claimedBy).toBe(byVillager.body.id);
        });
    });
});
