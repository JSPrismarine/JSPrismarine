import type { EntityPosition } from '@jsprismarine/entities';
import { MemoryModuleTypes } from '@jsprismarine/entity-brains';
import { visibleEntities } from '@jsprismarine/entity-brains/memory';
import {
    goToClosestVillage,
    jumpOnBed,
    lookAndFollowTradingPlayerSink,
    meetPackage,
    playTagWithOtherKids,
    poiCompetitorScan,
    setClosestHomeAsWalkTarget,
    socializeAtBell,
    strollToPoiList
} from '@jsprismarine/entity-brains/mobs/villager';
import { isBedOccupied } from '@jsprismarine/prismarine/entity/data/bedSleep';
import { brainMobOf } from '@jsprismarine/prismarine/entity/data/brainWorld';

import type { BehaviorScenario } from '../behaviorScenarios.ts';
import { serverContent, varyingRealStack } from '../serverStack.ts';
import { javaBrainActivities } from './javaEntityCode.ts';
import { SANDBOX_ORIGIN, inSandbox } from './sandbox.ts';
import type { EntitySubject } from './subjects.ts';
import { javaEntityIds, mappedEntity } from './subjects.ts';

/** The id the trading row gives the player it puts in the world, clear of the server's own ids. */
const TRADING_PLAYER = 990_201;

/** The block a body stands in, from where it stands. */
const blockOf = ({ x, y, z }: EntityPosition): EntityPosition => ({
    x: Math.floor(x),
    y: Math.floor(y),
    z: Math.floor(z)
});

/**
 * The brain mobs' activities: each activity a Java mob's brain registers, against the brain the
 * server builds for the mob. A brain switches between its activities (a frog's tongue attack, a
 * warden's dig, a villager's work and rest), so a missing one is a whole mode of behavior the
 * mob never enters.
 */
export const brainScenarios: readonly BehaviorScenario<EntitySubject>[] = [
    {
        name: 'brain-activity',
        java: "A brain mob's brain registers each activity its Java class's brain does.",
        reference: 'Java <Mob>Ai.makeBrain and VillagerGoalPackages, read from the pinned jar',
        subjects: () =>
            javaEntityIds().flatMap((javaId) => {
                const subject = mappedEntity(javaId);
                if (subject === undefined) return [];
                return javaBrainActivities(javaId).map((activity) => ({ ...subject, tag: activity }));
            }),
        idOf: (subject) => `${subject.javaId}/${subject.tag ?? ''}`,
        covers: (subject) => subject.javaId,
        aspects: (subject) => [`java-activity:${subject.tag ?? ''}`],
        run: (subject) => {
            const brainMob = serverContent().entities.brains.get(subject.javaId);
            if (brainMob === undefined) return 'the server runs no brain for it';
            // A baby's brain holds the play activity an adult's leaves out, so both are read.
            const names = new Set(
                [brainMob.makeBrain(), brainMob.makeBrain({ baby: true })].flatMap((brain) =>
                    brain.activities.map((activity) => activity.name)
                )
            );
            return names.has(subject.tag ?? '') ? undefined : `its brain registers no ${subject.tag ?? ''} activity`;
        }
    },
    {
        name: 'villager-sleeps-in-bed',
        java: 'A villager resting at night claims the head of a free bed beside it as its home and lies down in it, and gets up once its schedule leaves rest in the morning, freeing the bed.',
        reference: 'Java SleepInBed, WakeUp, VillagerGoalPackages.getRestPackage and the villager_schedule timeline',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'rest');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/sleep`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:rest'],
        run: (subject) => {
            const result = inSandbox(subject.bedrock, 'air', ({ stack, entity, tick }) => {
                const { world } = stack;
                const clockTo = (time: number) =>
                    world.advance((time - (world.world.level.dayTime() % 24_000) + 24_000) % 24_000);
                // Direction 1 points the bed west from its foot, so the head is beside the villager.
                const origin = blockOf(SANDBOX_ORIGIN);
                const head = { ...origin, x: origin.x + 1 };
                world.setBlock(head, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: false });
                world.setBlock({ ...head, x: head.x + 1 }, 'minecraft:bed', {
                    direction: 1,
                    head_piece_bit: false,
                    occupied_bit: false
                });
                stack.runtime.invalidateBlockCaches();
                const occupied = () => isBedOccupied(world.world, head);
                const inBed = () => {
                    const bed = entity.body.sleepingPos;
                    return bed !== undefined && bed.x === head.x && bed.y === head.y && bed.z === head.z;
                };

                clockTo(13_000);
                tick(40);
                if (!inBed()) return 'it never lay down in the bed beside it at night';
                if (!occupied()) return 'it lies in the bed without the bed marked occupied';
                // Past the schedule's first keyframe of the day, which ends rest.
                clockTo(100);
                tick(30);
                if (entity.body.sleepingPos !== undefined) return 'it stays in bed after its schedule left rest';
                return occupied() ? 'the bed stays occupied after it got up' : undefined;
            });
            return result;
        }
    },
    {
        name: 'villager-panics-when-hit',
        java: 'A villager hit in its bed at night gets up and panics at what hit it, even from beyond the eight blocks it sees a zombie at, and does not lie down again while it panics.',
        reference: 'Java LivingEntity.hurtServer, HurtBySensor.doTick and VillagerPanicTrigger',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'panic');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/panic-when-hit`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:panic'],
        run: (subject) => {
            const result = inSandbox(subject.bedrock, 'air', ({ stack, entity, tick }) => {
                const { world } = stack;
                const origin = blockOf(SANDBOX_ORIGIN);
                const head = { ...origin, x: origin.x + 1 };
                world.setBlock(head, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: false });
                world.setBlock({ ...head, x: head.x + 1 }, 'minecraft:bed', {
                    direction: 1,
                    head_piece_bit: false,
                    occupied_bit: false
                });
                stack.runtime.invalidateBlockCaches();
                world.advance((13_000 - (world.world.level.dayTime() % 24_000) + 24_000) % 24_000);
                tick(40);
                if (entity.body.sleepingPos === undefined) return 'it never lay down in the bed beside it at night';

                const attacker = stack.runtime.spawn(subject.bedrock, { ...SANDBOX_ORIGIN, x: SANDBOX_ORIGIN.x - 12 });
                if (attacker === undefined) return 'the server spawns no second villager to hit it';
                try {
                    stack.runtime.hurt(entity, attacker.id, 'entity_attack', 1);
                    if (entity.body.sleepingPos !== undefined) return 'it stays in bed when it is hit';
                    // The hurt-by sensor scans once a second.
                    tick(21);
                    if (entity.brain?.getMemory(MemoryModuleTypes.HURT_BY_ENTITY)?.id !== String(attacker.id))
                        return 'it never remembers what hit it';
                    if (entity.brain.getActiveNonCoreActivity()?.name !== 'panic')
                        return 'it does not panic at the blow';
                    return entity.body.sleepingPos === undefined ? undefined : 'it lies down again while it panics';
                } finally {
                    stack.runtime.remove(attacker.id, 'parity scenario cleanup');
                }
            });
            return result;
        }
    },
    {
        name: 'villager-walks-to-bed',
        java: 'A villager resting at night walks to the bed it claimed a few blocks away and lies down in it.',
        reference: 'Java SetWalkTargetFromBlockMemory.create, as VillagerGoalPackages.getRestPackage builds it',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'rest');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/walk-to-bed`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:rest'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity, tick }) => {
                const { world } = stack;
                // Four blocks east, past the one block a walk to it counts as close enough.
                const origin = blockOf(SANDBOX_ORIGIN);
                const head = { ...origin, x: origin.x + 4 };
                world.setBlock(head, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: false });
                world.setBlock({ ...head, x: head.x + 1 }, 'minecraft:bed', {
                    direction: 1,
                    head_piece_bit: false,
                    occupied_bit: false
                });
                stack.runtime.invalidateBlockCaches();
                world.advance((13_000 - (world.world.level.dayTime() % 24_000) + 24_000) % 24_000);
                tick(200);
                const bed = entity.body.sleepingPos;
                return bed !== undefined && bed.x === head.x && bed.y === head.y && bed.z === head.z
                    ? undefined
                    : 'it never walked to the bed it claimed four blocks away';
            })
    },
    {
        name: 'villager-acquire-poi-delay',
        java: 'A villager looks for a free bed only once its first look comes due, 0 to 19 ticks after its brain first ticks, never on that first tick.',
        reference: 'Java AcquirePoi.create, as VillagerGoalPackages.getCorePackage builds it for HOME',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'core');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/acquire-poi-delay`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:core'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity, tick }) => {
                const { world } = stack;
                // A bed beside the villager, which it can claim at once.
                const origin = blockOf(SANDBOX_ORIGIN);
                const head = { ...origin, x: origin.x + 1 };
                world.setBlock(head, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: false });
                world.setBlock({ ...head, x: head.x + 1 }, 'minecraft:bed', {
                    direction: 1,
                    head_piece_bit: false,
                    occupied_bit: false
                });
                stack.runtime.invalidateBlockCaches();
                const claimed = () => entity.brain?.hasMemoryValue(MemoryModuleTypes.HOME) === true;
                tick(1);
                if (claimed()) return 'it claimed the bed on its first tick';
                tick(20);
                return claimed() ? undefined : 'it never claimed the free bed beside it';
            })
    },
    {
        name: 'villager-closest-home',
        java: 'A villager resting with no bed of its own walks toward the nearest bed it can reach, even one somebody lies in.',
        reference: "Java SetClosestHomeAsWalkTarget.create, in VillagerGoalPackages.getRestPackage's homeless choices",
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'rest');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/closest-home`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:rest'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity }) => {
                const { runtime, world } = stack;
                // Occupied, so the villager cannot claim it as its own and stays homeless.
                const origin = blockOf(SANDBOX_ORIGIN);
                const head = { ...origin, x: origin.x + 6 };
                world.setBlock(head, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: true });
                world.setBlock({ ...head, x: head.x + 1 }, 'minecraft:bed', {
                    direction: 1,
                    head_piece_bit: false,
                    occupied_bit: true
                });
                runtime.invalidateBlockCaches();
                const brain = entity.brain;
                if (brain === undefined) return 'the villager runs no brain';
                brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                // Java's behavior waits 20 ticks of game time before its first run, so the row
                // starts past them whatever the rows before it left the shared clock at.
                world.advance(20);
                const body = brainMobOf(entity, brain, runtime);
                setClosestHomeAsWalkTarget(0.5).tryStart(
                    { world: runtime.brainWorld(), body },
                    world.world.level.gameTime()
                );
                const target = brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition();
                return target !== undefined && target.x === head.x && target.y === head.y && target.z === head.z
                    ? undefined
                    : 'it set no walk target to the nearest bed';
            })
    },
    {
        name: 'villager-jumps-on-bed',
        java: 'A baby villager standing on a bed bounces on it.',
        reference: "Java JumpOnBed, in VillagerGoalPackages.getPlayPackage's choices",
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'play');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/jumps-on-bed`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:play'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, tick }) => {
                const { runtime, world } = stack;
                const bed = blockOf(SANDBOX_ORIGIN);
                world.setBlock(bed, 'minecraft:bed', { direction: 1, head_piece_bit: true, occupied_bit: false });
                runtime.invalidateBlockCaches();
                // `entity_born` is the villager's breeding event, which adds the baby group.
                const baby = runtime.spawn(
                    subject.bedrock,
                    { ...SANDBOX_ORIGIN, y: SANDBOX_ORIGIN.y + 0.6 },
                    { event: 'minecraft:entity_born' }
                );
                if (baby === undefined) return 'the server spawned no baby villager';
                try {
                    // Dropped onto the bed and stood still on it, since a body jumps only from
                    // the ground and with no impulse left from a step its brain took meanwhile.
                    tick(2);
                    baby.body.land();
                    const brain = baby.brain;
                    if (brain === undefined) return 'the baby villager runs no brain';
                    brain.setMemory(MemoryModuleTypes.NEAREST_BED, bed);
                    brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                    const context = { world: runtime.brainWorld(), body: brainMobOf(baby, brain, runtime) };
                    const jump = jumpOnBed(0.5);
                    const now = world.world.level.gameTime();
                    if (!jump.tryStart(context, now)) return 'the baby villager would not start bouncing on the bed';
                    jump.tickOrStop(context, now + 1);
                    return baby.body.velocity.y > 0 ? undefined : 'the baby villager did not jump on the bed';
                } finally {
                    runtime.remove(baby.id, 'parity brain scenario is done with the baby villager');
                }
            })
    },
    {
        name: 'villager-plays-tag',
        java: 'A baby villager playing tag runs after the friend another baby already chases.',
        reference: 'Java PlayTagWithOtherKids.create, in VillagerGoalPackages.getPlayPackage',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'play');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/plays-tag`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:play'],
        run: (subject) =>
            inSandbox(
                subject.bedrock,
                'air',
                ({ stack }) => {
                    const { runtime, world } = stack;
                    const spawned = [1, 2, 3].map((dx) =>
                        // `entity_born` is the villager's breeding event, which adds the baby group.
                        runtime.spawn(
                            subject.bedrock,
                            { ...SANDBOX_ORIGIN, x: SANDBOX_ORIGIN.x + dx },
                            { event: 'minecraft:entity_born' }
                        )
                    );
                    try {
                        const [me, chaser, chased] = spawned;
                        if (me === undefined || chaser === undefined || chased === undefined)
                            return 'the server spawned no baby villagers';
                        if (me.brain === undefined || chaser.brain === undefined)
                            return 'a baby villager runs no brain';
                        const brainWorld = runtime.brainWorld();
                        const view = (entity: typeof me) => brainWorld.entityById?.(String(entity.id));
                        const chasedView = view(chased);
                        const chaserView = view(chaser);
                        if (chasedView === undefined || chaserView === undefined)
                            return "the playing baby's brain cannot see its friends";
                        chaser.brain.setMemory(MemoryModuleTypes.INTERACTION_TARGET, chasedView);
                        const brain = me.brain;
                        const context = { world: brainWorld, body: brainMobOf(me, brain, runtime) };
                        const play = playTagWithOtherKids();
                        // Java plays one time in ten it is asked, so the row draws from a world random that varies.
                        for (let attempt = 0; attempt < 200; attempt++) {
                            brain.setMemory(MemoryModuleTypes.VISIBLE_VILLAGER_BABIES, [chaserView, chasedView]);
                            brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                            if (play.tryStart(context, world.world.level.gameTime())) break;
                        }
                        return brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET)?.id === chasedView.id &&
                            brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.entity?.id === chasedView.id
                            ? undefined
                            : 'the baby villager did not run after the chased friend';
                    } finally {
                        for (const baby of spawned)
                            if (baby !== undefined)
                                runtime.remove(baby.id, 'parity brain scenario is done with the baby villager');
                    }
                },
                { stack: varyingRealStack() }
            )
    },
    {
        name: 'villager-socializes-at-bell',
        java: 'A villager standing at its meeting point walks up to a villager it sees nearby.',
        reference: 'Java SocializeAtBell.create, in VillagerGoalPackages.getMeetPackage',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'meet');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/socializes-at-bell`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:meet'],
        run: (subject) =>
            inSandbox(
                subject.bedrock,
                'air',
                ({ stack, entity }) => {
                    const { runtime, world } = stack;
                    const friend = runtime.spawn(subject.bedrock, { ...SANDBOX_ORIGIN, x: SANDBOX_ORIGIN.x + 3 });
                    if (friend === undefined) return 'the server spawned no second villager';
                    try {
                        const brain = entity.brain;
                        if (brain === undefined) return 'the villager runs no brain';
                        const brainWorld = runtime.brainWorld();
                        const seen = brainWorld.entityById?.(String(friend.id));
                        if (seen === undefined) return "the villager's brain cannot see its friend";
                        const socialize = socializeAtBell();
                        const context = { world: brainWorld, body: brainMobOf(entity, brain, runtime) };
                        // Java socializes one time in a hundred it is asked, so the row draws from a
                        // world random that varies.
                        for (let attempt = 0; attempt < 2000; attempt++) {
                            brain.setMemory(MemoryModuleTypes.MEETING_POINT, {
                                dimension: world.world.level.dimension,
                                pos: blockOf(SANDBOX_ORIGIN)
                            });
                            brain.setMemory(MemoryModuleTypes.NEAREST_VISIBLE_LIVING_ENTITIES, visibleEntities([seen]));
                            brain.eraseMemory(MemoryModuleTypes.INTERACTION_TARGET);
                            if (socialize.trigger(context, world.world.level.gameTime())) break;
                        }
                        return brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.entity?.id === seen.id
                            ? undefined
                            : 'the villager did not walk up to the villager beside it';
                    } finally {
                        runtime.remove(friend.id, 'parity brain scenario is done with the second villager');
                    }
                },
                { stack: varyingRealStack() }
            )
    },
    {
        name: 'villager-meeting-stroll-cooldown',
        java: 'A villager at its meeting point strolls around it at most once every 180 ticks.',
        reference: 'Java StrollAroundPoi.MIN_TIME_BETWEEN_STROLLS, in VillagerGoalPackages.getMeetPackage',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'meet');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/meeting-stroll-cooldown`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:meet'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity }) => {
                const { runtime, world } = stack;
                const brain = entity.brain;
                if (brain === undefined) return 'the villager runs no brain';
                const context = { world: runtime.brainWorld(), body: brainMobOf(entity, brain, runtime) };
                const [entry] = meetPackage(0.5);
                if (entry === undefined) return 'the meet package is empty';
                const [, strollOrSocialize] = entry;
                const strolls = (): boolean => {
                    brain.setMemory(MemoryModuleTypes.MEETING_POINT, {
                        dimension: world.world.level.dimension,
                        pos: blockOf(SANDBOX_ORIGIN)
                    });
                    // With nobody in sight it cannot socialize, so only the stroll can run.
                    brain.eraseMemory(MemoryModuleTypes.NEAREST_VISIBLE_LIVING_ENTITIES);
                    brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                    const now = world.world.level.gameTime();
                    strollOrSocialize.tryStart(context, now);
                    strollOrSocialize.doStop(context, now);
                    return brain.hasMemoryValue(MemoryModuleTypes.WALK_TARGET);
                };
                if (!strolls()) return 'the villager did not stroll around its meeting point';
                world.advance(100);
                if (strolls()) return 'the villager strolled again 100 ticks later';
                world.advance(81);
                return strolls() ? undefined : 'the villager did not stroll again 181 ticks later';
            })
    },
    {
        name: 'villager-follows-trading-player',
        java: 'A villager trading with a player walks up to the player and looks at it, and stops once a blow lands on it.',
        reference: 'Java LookAndFollowTradingPlayerSink, in VillagerGoalPackages.getCorePackage',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'core');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/follows-trading-player`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:core'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity }) => {
                const { runtime, world } = stack;
                const brain = entity.brain;
                if (brain === undefined) return 'the villager runs no brain';
                runtime.setVillagerProfession(entity.body, 'minecraft:farmer');
                const player = {
                    id: TRADING_PLAYER,
                    identifier: 'minecraft:player',
                    position: { ...SANDBOX_ORIGIN, x: SANDBOX_ORIGIN.x + 3 }
                };
                world.players = [...world.players, player];
                if (!runtime.beginTrade(entity.id, player.id)) return 'the villager would not trade';
                const context = { world: runtime.brainWorld(), body: brainMobOf(entity, brain, runtime) };
                const follow = lookAndFollowTradingPlayerSink(0.5);
                const now = world.world.level.gameTime();
                if (!follow.tryStart(context, now)) return 'the villager did not turn to its trading player';
                if (brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.entity?.id !== String(player.id))
                    return 'the villager did not walk up to its trading player';
                runtime.damage({
                    target: entity.id,
                    cause: 'entity_attack',
                    amount: 1,
                    source: { route: 'melee', graced: false, mitigated: false, bypassesGrace: true }
                });
                follow.tickOrStop(context, now + 1);
                return follow.status === 'stopped' && !brain.hasMemoryValue(MemoryModuleTypes.LOOK_TARGET)
                    ? undefined
                    : 'the villager kept following its trading player after a blow';
            })
    },
    {
        name: 'villager-strolls-to-job-site-blocks',
        java: 'A working farmer near its composter walks to farmland its job site needs.',
        reference: 'Java StrollToPoiList, in VillagerGoalPackages.getWorkPackage',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'work');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/strolls-to-job-site-blocks`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:work'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity }) => {
                const { runtime, world } = stack;
                const brain = entity.brain;
                if (brain === undefined) return 'the villager runs no brain';
                const origin = blockOf(SANDBOX_ORIGIN);
                const dimension = world.world.level.dimension;
                const farmland = { ...origin, x: origin.x + 3, y: origin.y - 1 };
                brain.setMemory(MemoryModuleTypes.JOB_SITE, { dimension, pos: { ...origin, x: origin.x + 1 } });
                brain.setMemory(MemoryModuleTypes.SECONDARY_JOB_SITE, [{ dimension, pos: farmland }]);
                brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                const context = { world: runtime.brainWorld(), body: brainMobOf(entity, brain, runtime) };
                strollToPoiList(0.5, 1, 6).trigger(context, world.world.level.gameTime());
                const target = brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentBlockPosition();
                return target?.x === farmland.x && target.y === farmland.y && target.z === farmland.z
                    ? undefined
                    : 'the farmer did not walk to the farmland';
            })
    },
    {
        name: 'villager-goes-to-closest-village',
        java: 'A homeless villager resting six chunk sections from a village walks toward it.',
        reference: 'Java GoToClosestVillage, in VillagerGoalPackages.getRestPackage',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'rest');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/goes-to-closest-village`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:rest'],
        run: (subject) =>
            inSandbox(
                subject.bedrock,
                'air',
                ({ stack, entity }) => {
                    const { runtime, world } = stack;
                    const brain = entity.brain;
                    if (brain === undefined) return 'the villager runs no brain';
                    const origin = blockOf(SANDBOX_ORIGIN);
                    // A composter is a village point of interest; this one lies six sections east.
                    const site = { ...origin, x: origin.x + 6 * 16 };
                    world.setBlock(site, 'minecraft:composter');
                    runtime.invalidateBlockCaches();
                    try {
                        const before = Math.abs(site.x - entity.position.x);
                        const context = { world: runtime.brainWorld(), body: brainMobOf(entity, brain, runtime) };
                        const go = goToClosestVillage(0.5, 4);
                        // The spots drawn vary, so the row draws until one lies nearer, as the
                        // villager would over the nights it spends outside.
                        for (let attempt = 0; attempt < 20; attempt++) {
                            brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                            go.trigger(context, world.world.level.gameTime());
                            const to = brain.getMemory(MemoryModuleTypes.WALK_TARGET)?.target.currentPosition();
                            if (to !== undefined && Math.abs(site.x - to.x) < before) return undefined;
                        }
                        return 'the villager never set off toward the village';
                    } finally {
                        world.setBlock(site, 'minecraft:air');
                        runtime.invalidateBlockCaches();
                    }
                },
                { stack: varyingRealStack() }
            )
    },
    {
        name: 'villager-job-site-contest',
        java: 'Of two farmers holding one composter with equal trading experience, the one scanning for rivals gives the composter up and the other keeps it.',
        reference: 'Java PoiCompetitorScan.create and selectWinner',
        subjects: () => {
            const villager = mappedEntity('minecraft:villager', 'core');
            return villager === undefined ? [] : [villager];
        },
        idOf: (subject) => `${subject.javaId}/job-site-contest`,
        covers: (subject) => subject.javaId,
        aspects: () => ['java-activity:core'],
        run: (subject) =>
            inSandbox(subject.bedrock, 'air', ({ stack, entity }) => {
                const { runtime, world } = stack;
                const origin = blockOf(SANDBOX_ORIGIN);
                const composter = { ...origin, x: origin.x + 1 };
                world.setBlock(composter, 'minecraft:composter');
                runtime.invalidateBlockCaches();
                const rival = runtime.spawn(subject.bedrock, { ...SANDBOX_ORIGIN, x: SANDBOX_ORIGIN.x + 2 });
                if (rival === undefined) return 'the server spawned no second villager';
                const site = { dimension: world.world.level.dimension, pos: composter };
                for (const villager of [entity, rival]) {
                    runtime.setVillagerProfession(villager.body, 'minecraft:farmer');
                    villager.brain?.setMemory(MemoryModuleTypes.JOB_SITE, site);
                }
                const brain = entity.brain;
                if (brain === undefined || rival.brain === undefined) return 'a villager runs no brain';
                const body = brainMobOf(entity, brain, runtime);
                const seen = runtime.brainWorld().entityById?.(String(rival.id));
                if (seen === undefined) return "the scanning villager's brain cannot see its rival";
                brain.setMemory(MemoryModuleTypes.NEAREST_LIVING_ENTITIES, [seen]);

                poiCompetitorScan().tryStart({ world: runtime.brainWorld(), body }, world.world.level.gameTime());

                if (brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE))
                    return 'the scanning villager kept the composter on a tie';
                return rival.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)
                    ? undefined
                    : 'neither villager kept the composter';
            })
    }
];
