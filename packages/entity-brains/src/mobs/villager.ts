/**
 * The villager's brain. Transcribed from `VillagerGoalPackages` and `Villager` in the 26.3 server
 * jar.
 *
 * The villager is the only brain mob with a schedule. In 26.1 Mojang moved the schedule out of
 * code and into the `minecraft:timeline` datapack type, so the keyframes below are read from
 * `data/minecraft/timeline/villager_schedule.json` rather than from a Java class;
 * `Villager.registerBrainGoals` picks between the two tracks on `isBaby`.
 *
 * Nine activities, the most of any mob, and three of them (`panic`, `pre_raid`, `raid`, `hide`)
 * are driven by the raid system rather than by the schedule.
 */

import { Activities } from '../activity.js';
import type { ActivityData, PrioritizedBehavior, Schedule } from '../brain.js';
import { activityData, Brain } from '../brain.js';
import { behavior } from '../behavior/builder.js';
import {
    closeDoorsThatIHaveOpenedOrPassedThrough,
    goToWantedItem,
    interactWith,
    interactWithDoor,
    lookAtTargetSink,
    moveToTargetSink,
    ofType,
    randomStroll,
    setEntityLookTarget,
    setLookAndInteract,
    setWalkAndLookTargets,
    setWalkTargetAwayFrom,
    setWalkTargetFromLookTarget,
    strollAroundPoi,
    strollToPoi,
    swim,
    timedState,
    updateActivityFromSchedule
} from '../behavior/common.js';
import type { BehaviorControl } from '../behavior/control.js';
import { Behavior, conditions, DoNothing, OneShot } from '../behavior/control.js';
import { GateBehavior, RunOne, triggerOneShuffled } from '../behavior/gate.js';
import { MemoryModuleTypes } from '../memory.js';
import type { BrainMobDefinition, BrainMobOptions } from '../registry.js';
import {
    GolemSensor,
    HurtBySensor,
    NearestBedSensor,
    NearestItemSensor,
    NearestLivingEntitySensor,
    PlayerSensor,
    SecondaryPoiSensor,
    VillagerBabiesSensor,
    VillagerHostilesSensor
} from '../sensing/sensors.js';
import type { BlockPos, BrainContext, BrainEntity, BrainMob, BrainWorld, Vec3, VillagerRaidEffect } from '../world.js';
import {
    blockContaining,
    blockKey,
    blockPosTracker,
    bottomCenterOf,
    closerToCenterThan,
    distanceManhattan,
    distanceSquared,
    EntityCondition,
    entityTracker,
    walkTarget
} from '../world.js';

/** The named constants of `VillagerGoalPackages`. */
export const VILLAGER = {
    strollSpeedModifier: 0.4,
    interactDistSqr: 5,
    interactWalkupDist: 2,
    interactSpeedModifier: 0.5,
    /** Every package is built with `0.5F`, the villager's base speed modifier. */
    baseSpeedModifier: 0.5,
    /** The panic package multiplies the base speed by 1.5. */
    panicSpeedMultiplier: 1.5,
    /** `new ShowTradesToPlayer(400, 1600)`. */
    showTradesDuration: { min: 400, max: 1600 },
    /** `new GiveGiftToHero(100)`. */
    giveGiftDuration: 100,
    /** `SetHiddenState.create(15, 3)`: fifteen seconds hidden, three blocks close enough. */
    hiddenState: { seconds: 15, closeEnough: 3 },
    hideSearchDistance: 32,
    raidHideSearchDistance: 24,
    /**
     * `AcquirePoi.SCAN_RANGE`: how far a villager looks for a bed, a bell or a job site. The `14`
     * the home and meeting `AcquirePoi.create` calls pass is the entity event the claim plays, the
     * villager's happy particles, not a range.
     * @javaSource AcquirePoi.SCAN_RANGE
     */
    poiAcquireRange: 48,
    /** `AssignProfessionFromJobSite`: how close a villager has to be to the site it claims to take it. */
    jobSiteTakeDistance: 2,
    /** `GoToPotentialJobSite`'s duration, after which a villager gives up on a site it did not reach. */
    goToJobSiteTicks: 1200,
    /** The entity event a villager plays as it takes a job site: its happy particles. */
    happyVillagerEvent: 14,
    jobSiteWalkRange: 9,
    homeWalkRange: 1,
    meetingWalkRange: 6
} as const;

/**
 * The villager schedule, read from `data/minecraft/timeline/villager_schedule.json` in the 26.3
 * vanilla datapack.
 *
 * An adult works from 2000 to 9000, meets from 9000 to 11000, idles until 12000 and rests after.
 * The first keyframe is at tick 10, not 0, so the very start of the day is the previous day's
 * last activity.
 */
export const VILLAGER_SCHEDULE: Schedule = {
    periodTicks: 24000,
    keyframes: [
        [10, Activities.IDLE],
        [2000, Activities.WORK],
        [9000, Activities.MEET],
        [11000, Activities.IDLE],
        [12000, Activities.REST]
    ]
};

/** The baby track of the same timeline: play instead of work and meet. */
export const BABY_VILLAGER_SCHEDULE: Schedule = {
    periodTicks: 24000,
    keyframes: [
        [10, Activities.IDLE],
        [3000, Activities.PLAY],
        [6000, Activities.IDLE],
        [10000, Activities.PLAY],
        [12000, Activities.REST]
    ]
};

/**
 * The point-of-interest types a villager works at, one for each profession that has a job site,
 * as Java's `PoiTypes` names them.
 * @javaSee PoiTypes.bootstrap
 */
export const JOB_SITE_POI_TYPES: readonly string[] = [
    'minecraft:armorer',
    'minecraft:butcher',
    'minecraft:cartographer',
    'minecraft:cleric',
    'minecraft:farmer',
    'minecraft:fisherman',
    'minecraft:fletcher',
    'minecraft:leatherworker',
    'minecraft:librarian',
    'minecraft:mason',
    'minecraft:shepherd',
    'minecraft:toolsmith',
    'minecraft:weaponsmith'
];

/** What the brain needs to know about a villager profession. */
export interface VillagerProfession {
    /** The profession id, such as `minecraft:farmer`. */
    readonly id: string;
    /** Whether a point-of-interest type is the job site the profession keeps, such as `minecraft:farmer`. */
    heldJobSite(poiType: string): boolean;
    /** Whether a villager of the profession claims a point-of-interest type as a job site. */
    acquirableJobSite(poiType: string): boolean;
    /** The blocks `SecondaryPoiSensor` looks for, such as farmland for the farmer. */
    readonly secondaryPoiBlocks: ReadonlySet<string>;
}

/**
 * Java's `VillagerProfession.NONE`, the profession an unemployed villager carries: it keeps no job
 * site, and claims any of them.
 *
 * @javaSource VillagerProfession.NONE
 * @javaSee VillagerProfession.ALL_ACQUIRABLE_JOBS
 */
export const NO_PROFESSION: VillagerProfession = {
    id: 'minecraft:none',
    heldJobSite: () => false,
    acquirableJobSite: (poiType) => JOB_SITE_POI_TYPES.includes(poiType),
    secondaryPoiBlocks: new Set()
};

/**
 * Java's `VillagerProfession.NITWIT`, which never works: it keeps and claims no job site.
 *
 * @javaSource VillagerProfession.NITWIT
 */
export const NITWIT: VillagerProfession = {
    id: 'minecraft:nitwit',
    heldJobSite: () => false,
    acquirableJobSite: () => false,
    secondaryPoiBlocks: new Set()
};

/** The blocks a farmer looks for besides its composter. */
const FARMER_SECONDARY_POI: ReadonlySet<string> = new Set(['minecraft:farmland']);

/**
 * A profession by its id, as Java's `VillagerProfession.bootstrap` registers it: each profession
 * with a job site keeps and claims the point-of-interest type of its own name, and the farmer
 * also looks for farmland.
 *
 * @param id - The profession id, such as `minecraft:librarian`, or undefined for an unemployed villager.
 * @javaSee VillagerProfession.bootstrap
 */
export const villagerProfession = (id: string | undefined): VillagerProfession => {
    if (id === undefined || id === NO_PROFESSION.id) return NO_PROFESSION;
    if (id === NITWIT.id) return NITWIT;
    const own = (poiType: string): boolean => poiType === id;
    return {
        id,
        heldJobSite: own,
        acquirableJobSite: own,
        secondaryPoiBlocks: id === 'minecraft:farmer' ? FARMER_SECONDARY_POI : new Set()
    };
};

/** The profession whose job site a point-of-interest type is, as `AssignProfessionFromJobSite` finds it. */
const professionWorkingAt = (poiType: string): string | undefined =>
    JOB_SITE_POI_TYPES.includes(poiType) ? poiType : undefined;

/**
 * Java's `VillagerGoalPackages.getFullLookBehavior`, at priority 5.
 *
 * @javaSource VillagerGoalPackages.getFullLookBehavior
 */
function fullLookBehavior(): PrioritizedBehavior {
    return [
        5,
        new RunOne([
            [setEntityLookTarget(ofType('minecraft:cat'), 8), 8],
            [setEntityLookTarget(ofType('minecraft:villager'), 8), 2],
            [setEntityLookTarget(ofType('minecraft:player'), 8), 2],
            [setEntityLookTarget((entity) => entity.typeTags.has('minecraft:creature'), 8), 1],
            [setEntityLookTarget((entity) => entity.typeTags.has('minecraft:water_creature'), 8), 1],
            [setEntityLookTarget((entity) => entity.typeTags.has('minecraft:axolotls'), 8), 1],
            [setEntityLookTarget((entity) => entity.typeTags.has('minecraft:underground_water_creature'), 8), 1],
            [setEntityLookTarget((entity) => entity.typeTags.has('minecraft:water_ambient'), 8), 1],
            [setEntityLookTarget((entity) => entity.typeTags.has('minecraft:monster'), 8), 1],
            [new DoNothing(30, 60), 2]
        ])
    ];
}

/**
 * Java's `VillagerGoalPackages.getMinimalLookBehavior`, at priority 5.
 *
 * @javaSource VillagerGoalPackages.getMinimalLookBehavior
 */
function minimalLookBehavior(): PrioritizedBehavior {
    return [
        5,
        new RunOne([
            [setEntityLookTarget(ofType('minecraft:villager'), 8), 2],
            [setEntityLookTarget(ofType('minecraft:player'), 8), 2],
            [new DoNothing(30, 60), 8]
        ])
    ];
}

/**
 * How near a point of interest a path has to end for the point to count as reached, the valid
 * range Java's `PoiTypes` registers each type with: six blocks for a meeting point's bell, one
 * for a bed and every job site.
 * @javaSee PoiType.validRange()I
 */
const poiValidRange = (type: string): number => (type === 'minecraft:meeting' ? 6 : 1);

/**
 * Java's `AcquirePoi.JitteredLinearRetry`: how long a villager waits before it tries a point of
 * interest it found no path to again. Each try adds 40 to 80 ticks to the wait, up to 400, and
 * the record is dropped once 400 ticks pass without a try.
 * @javaSource AcquirePoi$JitteredLinearRetry.markAttempt
 * @javaSource AcquirePoi$JitteredLinearRetry.shouldRetry
 * @javaSource AcquirePoi$JitteredLinearRetry.isStillValid
 */
class JitteredLinearRetry {
    private previousAttemptTimestamp = 0;
    private nextScheduledAttemptTimestamp = 0;
    private currentDelay = 0;

    public constructor(
        private readonly randomInt: (bound: number) => number,
        timestamp: number
    ) {
        this.markAttempt(timestamp);
    }

    /** Whether the position may be tried again at `timestamp`. */
    public shouldRetry(timestamp: number): boolean {
        return timestamp >= this.nextScheduledAttemptTimestamp;
    }

    /** Records a try at `timestamp` and pushes the next one further out. */
    public markAttempt(timestamp: number): void {
        this.previousAttemptTimestamp = timestamp;
        this.currentDelay = Math.min(this.currentDelay + this.randomInt(40) + 40, 400);
        this.nextScheduledAttemptTimestamp = timestamp + this.currentDelay;
    }

    /** Whether the record still counts, which it does for 400 ticks after its last try. */
    public isStillValid(timestamp: number): boolean {
        return timestamp - this.previousAttemptTimestamp < 400;
    }
}

/** How a villager's {@link acquirePoi} claims. */
interface AcquirePoiOptions {
    /** The memory the claim is written to first, when it is not the one it is for. */
    readonly potentialMemory?: typeof MemoryModuleTypes.POTENTIAL_JOB_SITE;
    /** Whether a baby claims nothing. */
    readonly onlyIfAdult: boolean;
    /** The entity event a claim broadcasts, the happy villager's particles for a bed or a bell. */
    readonly entityEvent?: number;
    /** Whether a point of interest found may be claimed, beyond having a free ticket. */
    readonly valid?: (world: BrainWorld, pos: BlockPos) => boolean;
}

/** How many of the nearest free points of interest {@link acquirePoi} looks for a path to. */
const ACQUIRE_POI_BATCH = 5;

/**
 * Java's `AcquirePoi`: claims a point of interest and writes it into a memory.
 *
 * It is the behavior that makes a villager take a job or a bed, and it is also the one that makes
 * two villagers compete: the ticket is taken through {@link BrainWorld.claimPoi}, and the second
 * villager to reach the bed gets nothing. A job site is claimed as a potential one, which
 * `AssignProfessionFromJobSite` makes the villager's once it reaches it, so a villager with either
 * memory looks for none.
 *
 * It first runs 0 to 19 ticks after the brain is built and then every 20 to 39, never every
 * tick. Each run takes the five nearest points of interest with a ticket free and claims the
 * nearest it can walk to; one it cannot reach is skipped for a growing while, through
 * {@link JitteredLinearRetry}. Java's single `createPath` to all five ends at whichever a path
 * finds first; this asks {@link BrainNavigation.canReach} of each, nearest first.
 *
 * @param poiType - Which point-of-interest types it claims.
 * @param memory - The memory the claim is for, which has to be empty.
 * @param range - How far it looks.
 * @javaSource AcquirePoi.create(Ljava/util/function/Predicate;Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;ZLjava/util/Optional;Ljava/util/function/BiPredicate;)Lnet/minecraft/world/entity/ai/behavior/BehaviorControl;
 * @javaSource AcquirePoi.findPathToPois
 */
function acquirePoi(
    poiType: (type: string) => boolean,
    memory: typeof MemoryModuleTypes.HOME,
    range: number,
    { potentialMemory, onlyIfAdult, entityEvent, valid = () => true }: AcquirePoiOptions
): BehaviorControl {
    const written = potentialMemory ?? memory;
    let nextScheduledStart = 0;
    const retries = new Map<string, JitteredLinearRetry>();
    const builder = behavior('AcquirePoi').absent(memory);
    return (potentialMemory === undefined ? builder : builder.absent(potentialMemory)).build((context) => {
        const { world, body } = context;
        if (onlyIfAdult && body.baby) return false;
        const now = world.gameTime();
        if (nextScheduledStart === 0) {
            nextScheduledStart = now + world.randomInt(20);
            return false;
        }
        if (now < nextScheduledStart) return false;
        nextScheduledStart = now + 20 + world.randomInt(20);

        for (const [key, retry] of retries) if (!retry.isStillValid(now)) retries.delete(key);
        // Java tests the retry of every point of interest in range, marking a try on each it lets
        // through, before it sorts them and keeps the nearest five.
        const at = blockContaining(body.position);
        const due = (pos: BlockPos): boolean => {
            const retry = retries.get(blockKey(pos));
            if (retry === undefined) return true;
            if (!retry.shouldRetry(now)) return false;
            retry.markAttempt(now);
            return true;
        };
        const candidates = world
            .pointsOfInterest(at, range, poiType)
            .filter((poi) => poi.hasSpace && due(poi.pos))
            .sort((a, b) => distanceSquared(a.pos, at) - distanceSquared(b.pos, at))
            .slice(0, ACQUIRE_POI_BATCH)
            .filter((poi) => valid(world, poi.pos));
        const accuracy = Math.max(1, ...candidates.map((poi) => poiValidRange(poi.type)));
        const reached = candidates.find((poi) => body.navigation.canReach(bottomCenterOf(poi.pos), accuracy));
        if (reached !== undefined && world.claimPoi(reached.pos, body)) {
            body.brain.setMemory(written, { dimension: world.dimension, pos: reached.pos });
            if (entityEvent !== undefined) world.entityEvent?.(body, entityEvent);
            retries.clear();
            return true;
        }
        for (const poi of candidates) {
            const key = blockKey(poi.pos);
            if (!retries.has(key)) retries.set(key, new JitteredLinearRetry((bound) => world.randomInt(bound), now));
        }
        return true;
    });
}

/** Java's count of beds in {@link setClosestHomeAsWalkTarget}, which stops a batch at four. */
const CLOSEST_HOME_BATCH = 5;

/**
 * Java's `SetClosestHomeAsWalkTarget`: a villager resting with no bed of its own walks to the
 * nearest bed it can reach, claimed or not, which is how a homeless villager gathers where the
 * village sleeps.
 *
 * It runs at most every 20 to 39 ticks, and not at all when no bed lies within 48 blocks or the
 * nearest one is within two. Each run takes up to four beds it has not tried in the last 40 or so
 * ticks; Java's count stops at five and the fifth is left out. Java's single `createPath` to those
 * beds ends at whichever a path finds first; this asks {@link BrainNavigation.canReach} of each,
 * nearest first.
 * @javaSource SetClosestHomeAsWalkTarget.create
 */
export function setClosestHomeAsWalkTarget(speedModifier: number): BehaviorControl {
    const isHome = (type: string): boolean => type === 'minecraft:home';
    /** When each bed tried may be tried again, by its block. */
    const tried = new Map<string, number>();
    let lastUpdate = 0;
    return behavior('SetClosestHomeAsWalkTarget')
        .absent(MemoryModuleTypes.WALK_TARGET)
        .absent(MemoryModuleTypes.HOME)
        .build((context, walk) => {
            const { world, body } = context;
            const now = world.gameTime();
            if (now - lastUpdate < 20) return false;
            const at = blockContaining(body.position);
            const beds = [...world.pointsOfInterest(at, VILLAGER.poiAcquireRange, isHome)].sort(
                (a, b) => distanceSquared(a.pos, at) - distanceSquared(b.pos, at)
            );
            const [closest] = beds;
            if (closest === undefined || distanceSquared(closest.pos, at) <= 4) return false;
            lastUpdate = now + world.randomInt(20);
            let triedCount = 0;
            const untried = beds.filter((bed) => {
                const key = blockKey(bed.pos);
                if (tried.has(key)) return false;
                if (++triedCount >= CLOSEST_HOME_BATCH) return false;
                tried.set(key, lastUpdate + 40);
                return true;
            });
            const reached = untried.find((bed) =>
                body.navigation.canReach(bottomCenterOf(bed.pos), poiValidRange(bed.type))
            );
            if (reached !== undefined) {
                walk.set(walkTarget(reached.pos, speedModifier, 1));
            } else if (triedCount < CLOSEST_HOME_BATCH) {
                for (const [key, until] of tried) if (until < lastUpdate) tried.delete(key);
            }
            return true;
        });
}

/**
 * Java's `GoToPotentialJobSite`: walks to the job site a villager claimed, while it idles, works or
 * plays. A villager that stops before it takes the site gives the site up, for another to claim.
 *
 * @javaSource GoToPotentialJobSite.checkExtraStartConditions
 * @javaSource GoToPotentialJobSite.tick
 * @javaSource GoToPotentialJobSite.stop
 */
function goToPotentialJobSite(speedModifier: number): BehaviorControl {
    const walking = (context: BrainContext): boolean => {
        const activity = context.body.brain.getActiveNonCoreActivity();
        return (
            activity === undefined ||
            activity === Activities.IDLE ||
            activity === Activities.WORK ||
            activity === Activities.PLAY
        );
    };
    return new Behavior(
        'GoToPotentialJobSite',
        conditions([MemoryModuleTypes.POTENTIAL_JOB_SITE, 'value_present']),
        {
            checkExtraStartConditions: walking,
            canStillUse: walking,
            tick: (context) => {
                const site = context.body.brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE);
                if (site === undefined) return;
                context.body.brain.setMemory(MemoryModuleTypes.LOOK_TARGET, blockPosTracker(site.pos));
                context.body.brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
                    target: blockPosTracker(site.pos),
                    speedModifier,
                    closeEnoughDist: 1
                });
            },
            stop: (context) => {
                const site = context.body.brain.getMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE);
                if (site !== undefined && site.dimension === context.world.dimension) {
                    context.world.releasePoi(site.pos, context.body);
                }
                context.body.brain.eraseMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE);
            }
        },
        { minDuration: VILLAGER.goToJobSiteTicks }
    );
}

/**
 * Java's `AssignProfessionFromJobSite`: a villager within reach of the job site it claimed makes it
 * its own, with its happy particles, and an unemployed villager takes the profession that works
 * there, which rebuilds its brain for the work.
 *
 * @javaSource AssignProfessionFromJobSite.create
 */
function assignProfessionFromJobSite(profession: VillagerProfession): BehaviorControl {
    return behavior('AssignProfessionFromJobSite')
        .present(MemoryModuleTypes.POTENTIAL_JOB_SITE)
        .registered(MemoryModuleTypes.JOB_SITE)
        .build((context, potential, jobSite) => {
            const site = potential.get();
            if (!closerToCenterThan(site.pos, context.body.position, VILLAGER.jobSiteTakeDistance)) {
                return false;
            }
            potential.erase();
            jobSite.set(site);
            context.world.entityEvent?.(context.body, VILLAGER.happyVillagerEvent);
            if (profession.id !== NO_PROFESSION.id) return true;
            const poiType = context.world
                .pointsOfInterest(site.pos, 0, () => true)
                .find((poi) => poi.pos.x === site.pos.x && poi.pos.y === site.pos.y && poi.pos.z === site.pos.z)?.type;
            const working = poiType === undefined ? undefined : professionWorkingAt(poiType);
            if (working !== undefined) context.world.setVillagerProfession?.(context.body, working);
            return true;
        });
}

/**
 * Java's `ResetProfession`: a villager with a profession but no job site, which has not traded its
 * way past the first level, goes back to having none. A nitwit never had one to lose.
 *
 * @javaSource ResetProfession.create
 */
function resetProfession(profession: VillagerProfession): BehaviorControl {
    return behavior('ResetProfession')
        .absent(MemoryModuleTypes.JOB_SITE)
        .build((context) => {
            if (profession.id === NO_PROFESSION.id || profession.id === NITWIT.id) return false;
            const standing = context.world.villagerStanding?.(context.body);
            if (standing === undefined || standing.experience !== 0 || standing.level > 1) return false;
            context.world.setVillagerProfession?.(context.body, NO_PROFESSION.id);
            return true;
        });
}

/**
 * Java's `BlockTags.VILLAGERS_CAN_SLEEP_ON_BED`, which the vanilla datapack fills with every bed.
 * @javaSee BlockTags.VILLAGERS_CAN_SLEEP_ON_BED
 */
const VILLAGERS_CAN_SLEEP_ON_BED = 'minecraft:villagers_can_sleep_on_bed';

/**
 * Whether a villager may claim the bed at `pos` as its home: one it can sleep on, that nobody
 * lies in.
 * @javaSource VillagerGoalPackages.validateBedPoi
 */
const validateBedPoi = (world: BrainWorld, pos: BlockPos): boolean =>
    world.blockTagsAt(pos).has(VILLAGERS_CAN_SLEEP_ON_BED) && !world.isBedOccupied(pos);

/**
 * Java's `ValidateNearbyPoi`: forgets a point of interest within 16 blocks whose block is no longer
 * the right one, and a bed somebody else lies in, which it also gives up unless a villager
 * sleeps there.
 * @javaSource ValidateNearbyPoi.create
 * @javaSource ValidateNearbyPoi.bedIsOccupied
 * @javaSource ValidateNearbyPoi.bedIsOccupiedByVillager
 */
function validateNearbyPoi(poiType: (type: string) => boolean, memory: typeof MemoryModuleTypes.HOME): BehaviorControl {
    return behavior('ValidateNearbyPoi')
        .present(memory)
        .build((context, slot) => {
            const { body, world } = context;
            const { dimension, pos } = slot.get();
            if (dimension !== world.dimension || !closerToCenterThan(pos, body.position, 16)) return false;
            const stillThere = world
                .pointsOfInterest(pos, 1, poiType)
                .some((found) => found.pos.x === pos.x && found.pos.y === pos.y && found.pos.z === pos.z);
            if (!stillThere) {
                slot.erase();
            } else if (
                world.blockTagsAt(pos).has(VILLAGERS_CAN_SLEEP_ON_BED) &&
                world.isBedOccupied(pos) &&
                !body.isSleeping()
            ) {
                slot.erase();
                if (!world.isVillagerSleepingIn(pos)) world.releasePoi(pos, body);
            }
            return true;
        });
}

/** How many positions {@link setWalkTargetFromBlockMemory} draws toward a far block before it gives the block up. */
const FAR_POI_DRAWS = 1000;

/**
 * Java's `SetWalkTargetFromBlockMemory`: walks to a remembered block, such as a villager's bed at
 * night. Past `tooFarDistance` it walks to a position drawn toward the block, and it gives the
 * block up, releasing its ticket, when the block is in another dimension, when no draw lands
 * within that distance, or when the walk has failed to reach its target for longer than
 * `tooLongUnreachableDuration` ticks. Every distance is a Manhattan one between block positions.
 *
 * Java draws with `DefaultRandomPos.getPosTowards(mob, 15, 7, target, π/2)`; the draw here is
 * {@link BrainWorld.randomPos}'s land draw toward the block, which has no angle limit.
 * @javaSource SetWalkTargetFromBlockMemory.create
 */
function setWalkTargetFromBlockMemory(
    memory: typeof MemoryModuleTypes.HOME,
    speedModifier: number,
    closeEnoughDist: number,
    tooFarDistance: number,
    tooLongUnreachableDuration: number
): BehaviorControl {
    return behavior('SetWalkTargetFromBlockMemory')
        .registered(MemoryModuleTypes.CANT_REACH_WALK_TARGET_SINCE)
        .absent(MemoryModuleTypes.WALK_TARGET)
        .present(memory)
        .build((context, cantReachSince, walk, poi) => {
            const target = poi.get();
            const now = context.world.gameTime();
            const since = cantReachSince.tryGet();
            const giveUp = (): true => {
                if (target.dimension === context.world.dimension) context.world.releasePoi(target.pos, context.body);
                poi.erase();
                cantReachSince.set(now);
                return true;
            };
            if (target.dimension !== context.world.dimension) return giveUp();
            if (since !== undefined && now - since > tooLongUnreachableDuration) return giveUp();
            const at = blockContaining(context.body.position);
            const distance = distanceManhattan(target.pos, at);
            if (distance > tooFarDistance) {
                const towards = bottomCenterOf(target.pos);
                for (let draw = 0; draw < FAR_POI_DRAWS; draw++) {
                    const drawn = context.world.randomPos(context.body, {
                        xzRange: 15,
                        yRange: 7,
                        medium: 'land',
                        towards
                    });
                    if (drawn !== undefined && distanceManhattan(blockContaining(drawn), at) <= tooFarDistance) {
                        walk.set(walkTarget(drawn, speedModifier, closeEnoughDist));
                        return true;
                    }
                }
                return giveUp();
            }
            if (distance > closeEnoughDist) {
                walk.set(walkTarget(target.pos, speedModifier, closeEnoughDist));
            }
            return true;
        });
}

/** Java's `WorkAtPoi`: the behavior that makes a villager actually restock, at the job site. */
function workAtPoi(): BehaviorControl {
    return behavior('WorkAtPoi')
        .present(MemoryModuleTypes.JOB_SITE)
        .registered(MemoryModuleTypes.LAST_WORKED_AT_POI)
        .build((context, jobSite, lastWorked) => {
            const site = jobSite.get();
            if (
                site.dimension !== context.world.dimension ||
                distanceSquared(bottomCenterOf(site.pos), context.body.position) > 1.75 * 1.75
            ) {
                return false;
            }
            lastWorked.set(context.world.gameTime());
            context.world.villagerRestock(context.body);
            // Java's `WorkAtComposter`, which a farmer's `WorkAtPoi` becomes at a composter.
            if (context.world.blockAt(site.pos) === 'minecraft:composter') {
                context.world.villagerTask(context.body, 'work_at_composter', site.pos);
            }
            context.world.emitGameEvent('minecraft:block_change', bottomCenterOf(site.pos), context.body);
            return true;
        });
}

/** How close a villager has to be to the block it farms, in blocks. */
const FARM_REACH = 2;
/** Java's `HarvestFarmland` and `UseBonemeal` walk at this fraction of the villager's speed. */
const FARM_SPEED = 0.5;

/**
 * Java's `HarvestFarmland` and `UseBonemeal`: a farmer walks to a spot the host picked and works it.
 * Anyone who is not a farmer never starts either.
 */
export function farmTask(name: string, task: 'harvest_farmland' | 'use_bonemeal', farmer: boolean): BehaviorControl {
    let spot: BlockPos | undefined;
    let done = false;
    return new Behavior(
        name,
        conditions(),
        {
            checkExtraStartConditions: (context) => {
                if (!farmer) return false;
                spot = context.world.villagerWorkSpot(context.body, task);
                done = false;
                return spot !== undefined;
            },
            start: (context) => {
                if (spot === undefined) return;
                const brain = context.body.brain;
                brain.setMemory(MemoryModuleTypes.LOOK_TARGET, blockPosTracker(spot));
                brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
                    target: blockPosTracker(spot),
                    speedModifier: FARM_SPEED,
                    closeEnoughDist: 1
                });
            },
            canStillUse: () => !done && spot !== undefined,
            tick: (context) => {
                if (
                    spot === undefined ||
                    distanceSquared(bottomCenterOf(spot), context.body.position) > FARM_REACH ** 2
                ) {
                    return;
                }
                context.world.villagerTask(context.body, task, spot);
                done = true;
            },
            stop: () => {
                spot = undefined;
            }
        },
        { minDuration: 20, maxDuration: 200 }
    );
}

/** How long `ShowTradesToPlayer` holds one item before it shows the next, in ticks. */
const SHOW_TRADE_INTERVAL = 40;

/**
 * Java's `ShowTradesToPlayer`: a grown villager talking to a player within about four blocks holds
 * up the items of its trades, one after the other, and empties its hand when it stops.
 */
export function showTradesToPlayer(minDuration: number, maxDuration: number): BehaviorControl {
    let shownAt = 0;
    return new Behavior(
        'ShowTradesToPlayer',
        conditions([MemoryModuleTypes.INTERACTION_TARGET, 'value_present']),
        {
            checkExtraStartConditions: (context) => {
                const target = context.body.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET);
                return (
                    target !== undefined &&
                    target.type === 'minecraft:player' &&
                    target.alive &&
                    !context.body.baby &&
                    distanceSquared(target.position, context.body.position) <= 17
                );
            },
            start: (context, timestamp) => {
                shownAt = timestamp;
                context.world.villagerShowTrade(context.body, true);
            },
            canStillUse: (context) => {
                const target = context.body.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET);
                return (
                    target !== undefined &&
                    target.alive &&
                    distanceSquared(target.position, context.body.position) <= 17
                );
            },
            tick: (context, timestamp) => {
                if (timestamp - shownAt < SHOW_TRADE_INTERVAL) return;
                shownAt = timestamp;
                context.world.villagerShowTrade(context.body, true);
            },
            stop: (context) => {
                context.world.villagerShowTrade(context.body, false);
            }
        },
        { minDuration, maxDuration }
    );
}

/** Java's `TradeWithVillager`: food and seeds change hands between two villagers who meet. */
export function tradeWithVillager(): BehaviorControl {
    return new OneShot('TradeWithVillager', [MemoryModuleTypes.INTERACTION_TARGET], (context) => {
        const partner = context.body.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET);
        if (partner === undefined || partner.type !== 'minecraft:villager') return false;
        if (distanceSquared(partner.position, context.body.position) > 5 * 5) return false;
        return context.world.villagerTask(context.body, 'trade_with_villager', partner);
    });
}

/** Java's `GiveGiftToHero`: a villager thanks the hero of its village, every so often. */
export function giveGiftToHero(): BehaviorControl {
    let nextGift = 0;
    return new OneShot('GiveGiftToHero', [MemoryModuleTypes.NEAREST_VISIBLE_PLAYER], (context, timestamp) => {
        const player = context.body.brain.getMemory(MemoryModuleTypes.NEAREST_VISIBLE_PLAYER);
        if (context.body.baby || player === undefined || timestamp < nextGift) return false;
        if (!context.world.isVillageHero(player)) return false;
        if (distanceSquared(player.position, context.body.position) > 5 * 5) return false;
        if (!context.world.villagerTask(context.body, 'give_gift_to_hero', player)) return false;
        nextGift = timestamp + 600 + context.world.randomInt(6000);
        return true;
    });
}

/** How long two villagers stay together before a child is born, in ticks. */
const LOVE_DURATION = 300;

/**
 * Java's `VillagerMakeLove`: the two walk to each other, and when they have stayed a while the
 * host decides whether a child comes.
 */
export function villagerMakeLove(): BehaviorControl {
    let birthTime = 0;
    let born = false;
    return new Behavior(
        'VillagerMakeLove',
        conditions([MemoryModuleTypes.BREED_TARGET, 'value_present']),
        {
            checkExtraStartConditions: (context) => {
                const partner = context.body.brain.getMemory(MemoryModuleTypes.BREED_TARGET);
                return (
                    partner !== undefined &&
                    partner.type === 'minecraft:villager' &&
                    context.world.villagerCanBreed(context.body, partner)
                );
            },
            start: (context, timestamp) => {
                birthTime = timestamp + LOVE_DURATION;
                born = false;
                const partner = context.body.brain.getMemory(MemoryModuleTypes.BREED_TARGET);
                if (partner === undefined) return;
                context.body.brain.setMemory(MemoryModuleTypes.LOOK_TARGET, entityTracker(partner));
                context.body.brain.setMemory(MemoryModuleTypes.WALK_TARGET, {
                    target: entityTracker(partner),
                    speedModifier: VILLAGER.baseSpeedModifier,
                    closeEnoughDist: 2
                });
            },
            canStillUse: (context) => !born && context.body.brain.hasMemoryValue(MemoryModuleTypes.BREED_TARGET),
            tick: (context, timestamp) => {
                const partner = context.body.brain.getMemory(MemoryModuleTypes.BREED_TARGET);
                if (partner === undefined || timestamp < birthTime) return;
                if (distanceSquared(partner.position, context.body.position) > 5) return;
                context.world.villagerTask(context.body, 'make_love', partner);
                born = true;
            },
            stop: (context) => {
                context.body.brain.eraseMemory(MemoryModuleTypes.BREED_TARGET);
            }
        },
        { minDuration: LOVE_DURATION + 50, maxDuration: LOVE_DURATION + 50 }
    );
}

/** Java's `VillagerPanicTrigger`: a hostile or an attacker forces the `panic` activity. */
function villagerPanicTrigger(): BehaviorControl {
    return behavior('VillagerPanicTrigger').build((context) => {
        const brain = context.body.brain;
        const threatened =
            brain.hasMemoryValue(MemoryModuleTypes.NEAREST_HOSTILE) ||
            brain.hasMemoryValue(MemoryModuleTypes.HURT_BY_ENTITY);
        if (!threatened) {
            return false;
        }
        if (brain.getActiveNonCoreActivity() !== Activities.PANIC) {
            brain.eraseMemory(MemoryModuleTypes.PATH);
            brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
            brain.eraseMemory(MemoryModuleTypes.LOOK_TARGET);
            brain.eraseMemory(MemoryModuleTypes.BREED_TARGET);
            brain.eraseMemory(MemoryModuleTypes.INTERACTION_TARGET);
        }
        brain.setActiveActivityIfPossible(Activities.PANIC);
        return true;
    });
}

/** Java's `VillagerCalmDown`: leaves `panic` once nothing is threatening the villager. */
function villagerCalmDown(): BehaviorControl {
    return behavior('VillagerCalmDown').build((context) => {
        const brain = context.body.brain;
        const threatened =
            brain.hasMemoryValue(MemoryModuleTypes.NEAREST_HOSTILE) ||
            brain.hasMemoryValue(MemoryModuleTypes.HURT_BY_ENTITY);
        if (threatened) {
            return false;
        }
        brain.eraseMemory(MemoryModuleTypes.HURT_BY);
        brain.updateActivityFromSchedule(context.world.gameTime(), context.world.dayTime());
        return true;
    });
}

/** Java's `ReactToBell`: a rung bell sends everyone to `hide`. */
function reactToBell(): BehaviorControl {
    return behavior('ReactToBell')
        .present(MemoryModuleTypes.HEARD_BELL_TIME)
        .build((context) => {
            context.body.brain.setActiveActivityIfPossible(Activities.HIDE);
            return true;
        });
}

/**
 * Java's `SetHiddenState.create(15, 3)`: counts the hide down, then goes back to the schedule.
 *
 * The second Java argument, the three-block close-enough distance, belongs to
 * {@link locateHidingPlace} rather than to the countdown, so it does not appear here.
 *
 * @javaSource SetHiddenState.create
 */
function setHiddenState(seconds: number): BehaviorControl {
    return timedState('SetHiddenState', seconds * 20, {
        eraseOnStop: [MemoryModuleTypes.HEARD_BELL_TIME, MemoryModuleTypes.HIDING_PLACE],
        onStop: (context) =>
            context.body.brain.updateActivityFromSchedule(context.world.gameTime(), context.world.dayTime())
    });
}

/** Java's `LocateHidingPlace`: finds a `minecraft:home` point of interest and runs for it. */
function locateHidingPlace(radius: number, speedModifier: number, closeEnough: number): BehaviorControl {
    return behavior('LocateHidingPlace')
        .registered(MemoryModuleTypes.WALK_TARGET)
        .registered(MemoryModuleTypes.HIDING_PLACE)
        .build((context, walkTarget, hidingPlace) => {
            const home = context.world.pointsOfInterest(
                blockContaining(context.body.position),
                radius,
                (type) => type === 'minecraft:home'
            )[0];
            if (home === undefined) {
                return false;
            }
            hidingPlace.set({ dimension: context.world.dimension, pos: home.pos });
            walkTarget.set({ target: blockPosTracker(home.pos), speedModifier, closeEnoughDist: closeEnough });
            return true;
        });
}

/**
 * How long after it woke a villager stays up, and how long after it got out of bed before
 * `SleepInBed` lays it down again.
 * @javaSee SleepInBed.COOLDOWN_AFTER_BEING_WOKEN
 */
const SLEEP_COOLDOWN = { afterWoken: 100, afterStop: 40 } as const;

/**
 * Java's `SleepInBed`: lays a villager standing beside the bed it claimed down in it, keeps it
 * there while it rests on the mattress, and gets it up when the behavior stops.
 *
 * It runs only while the bed is free, in the villager's dimension, and once 100 ticks have
 * passed since the villager last woke. It closes the doors the villager left open on its way
 * in and forgets where it was walking. A villager it got out of bed waits 40 ticks before it
 * lies down again.
 * @javaSource SleepInBed.checkExtraStartConditions
 * @javaSource SleepInBed.canStillUse
 * @javaSource SleepInBed.start
 * @javaSource SleepInBed.stop
 */
export function sleepInBed(): BehaviorControl {
    let nextOkStartTime = 0;
    return new Behavior(
        'SleepInBed',
        conditions(
            [MemoryModuleTypes.HOME, 'value_present'],
            [MemoryModuleTypes.LAST_WOKEN, 'registered'],
            [MemoryModuleTypes.LAST_SLEPT, 'registered'],
            [MemoryModuleTypes.WALK_TARGET, 'registered'],
            [MemoryModuleTypes.CANT_REACH_WALK_TARGET_SINCE, 'registered']
        ),
        {
            checkExtraStartConditions: ({ body, world }) => {
                if (body.conditions.has(EntityCondition.PASSENGER)) return false;
                const home = body.brain.getMemory(MemoryModuleTypes.HOME);
                if (home === undefined || home.dimension !== world.dimension) return false;
                const lastWoken = body.brain.getMemory(MemoryModuleTypes.LAST_WOKEN);
                if (lastWoken !== undefined) {
                    const awake = world.gameTime() - lastWoken;
                    if (awake > 0 && awake < SLEEP_COOLDOWN.afterWoken) return false;
                }
                return (
                    closerToCenterThan(home.pos, body.position, 2) &&
                    world.blockTagsAt(home.pos).has(VILLAGERS_CAN_SLEEP_ON_BED) &&
                    !world.isBedOccupied(home.pos)
                );
            },
            canStillUse: ({ body }) => {
                const home = body.brain.getMemory(MemoryModuleTypes.HOME);
                if (home === undefined) return false;
                return (
                    body.brain.isActive(Activities.REST) &&
                    body.position.y > home.pos.y + 0.4 &&
                    closerToCenterThan(home.pos, body.position, 1.14)
                );
            },
            // Never on a clock: the villager sleeps for as long as `canStillUse` holds.
            timedOut: () => false,
            start: (context, timestamp) => {
                if (timestamp <= nextOkStartTime) return;
                const brain = context.body.brain;
                const doors = brain.getMemory(MemoryModuleTypes.DOORS_TO_CLOSE);
                if (doors !== undefined) closeDoorsThatIHaveOpenedOrPassedThrough(context, undefined, undefined, doors);
                const home = brain.getMemory(MemoryModuleTypes.HOME);
                if (home !== undefined && context.body.startSleeping(home.pos)) {
                    brain.setMemory(MemoryModuleTypes.LAST_SLEPT, timestamp);
                }
                brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                brain.eraseMemory(MemoryModuleTypes.CANT_REACH_WALK_TARGET_SINCE);
            },
            stop: ({ body }, timestamp) => {
                if (!body.isSleeping()) return;
                body.stopSleeping();
                nextOkStartTime = timestamp + SLEEP_COOLDOWN.afterStop;
            }
        }
    );
}

/**
 * Java's `WakeUp`: gets a villager out of bed once the schedule has moved it out of `rest`.
 * @javaSource WakeUp.create
 */
export function wakeUp(): BehaviorControl {
    return new OneShot('WakeUp', [], ({ body }) => {
        if (body.brain.isActive(Activities.REST) || !body.isSleeping()) return false;
        body.stopSleeping();
        return true;
    });
}

/** Whether two block positions are the same block. */
const sameBlock = (a: BlockPos, b: BlockPos): boolean => a.x === b.x && a.y === b.y && a.z === b.z;

/** The point-of-interest type at a block, if one is there. */
const poiTypeAt = (world: BrainWorld, pos: BlockPos): string | undefined =>
    world.pointsOfInterest(pos, 0, () => true).find((poi) => sameBlock(poi.pos, pos))?.type;

/** A living villager near the body other than itself, with its profession and its brain. */
interface NearbyVillager {
    readonly mob: BrainMob;
    readonly profession: VillagerProfession;
}

/** The living villagers the body remembers near it, nearest first, each with its brain. */
const nearbyVillagers = (context: BrainContext): readonly NearbyVillager[] => {
    const { body, world } = context;
    const nearest = body.brain.getMemory(MemoryModuleTypes.NEAREST_LIVING_ENTITIES) ?? [];
    return nearest.flatMap((entity) => {
        if (entity.id === body.id || !entity.alive) return [];
        const profession = world.villagerProfessionOf?.(entity);
        const mob = profession === undefined ? undefined : world.brainMobOf?.(entity);
        return mob === undefined ? [] : [{ mob, profession: villagerProfession(profession) }];
    });
};

/**
 * Java's `PoiCompetitorScan`: of the villagers near the body holding the same job site, with a
 * profession that works there, the one with the most trading experience keeps it, and each
 * other forgets it. A tie goes to the later of the two, so the body keeps the site only with
 * more experience than every rival. A villager whose standing the host cannot read keeps its site.
 * @javaSource PoiCompetitorScan.create
 * @javaSource PoiCompetitorScan.competesForSameJobsite
 * @javaSource PoiCompetitorScan.selectWinner
 */
export function poiCompetitorScan(): BehaviorControl {
    return behavior('PoiCompetitorScan')
        .present(MemoryModuleTypes.JOB_SITE)
        .present(MemoryModuleTypes.NEAREST_LIVING_ENTITIES)
        .build((context, jobSite) => {
            const { body, world } = context;
            const site = jobSite.get();
            const type = poiTypeAt(world, site.pos);
            if (type === undefined) return true;
            // A host that cannot say what a trader earned keeps it out of the contest, so it never
            // loses a site it may have the better claim to. Java always knows.
            const experience = (mob: BrainMob) => world.villagerStanding?.(mob)?.experience;
            const rivals = nearbyVillagers(context).filter(({ mob, profession }) => {
                const theirs = mob.brain.getMemory(MemoryModuleTypes.JOB_SITE);
                return (
                    theirs !== undefined &&
                    theirs.dimension === site.dimension &&
                    sameBlock(theirs.pos, site.pos) &&
                    profession.heldJobSite(type)
                );
            });
            rivals.reduce<BrainMob>((winner, { mob }) => {
                const mine = experience(winner);
                const theirs = experience(mob);
                if (mine === undefined || theirs === undefined) return winner;
                const [kept, lost] = mine > theirs ? [winner, mob] : [mob, winner];
                lost.brain.eraseMemory(MemoryModuleTypes.JOB_SITE);
                return kept;
            }, body);
            return true;
        });
}

/**
 * Java's `YieldJobSite`: an unemployed adult walking to a job site gives it up to a villager near
 * it whose profession works there, one that has no site to go to and either has no job site and
 * can reach this one, or holds this very one. The body forgets the site and where it was going,
 * and a neighbor with no job site takes the site as its own to walk to.
 * @param profession - The body's own profession, which has to be none.
 * @javaSource YieldJobSite.create
 * @javaSource YieldJobSite.nearbyWantsJobsite
 * @javaSource YieldJobSite.canReachPos
 */
export function yieldJobSite(profession: VillagerProfession, speedModifier: number): BehaviorControl {
    return behavior('YieldJobSite')
        .present(MemoryModuleTypes.POTENTIAL_JOB_SITE)
        .absent(MemoryModuleTypes.JOB_SITE)
        .present(MemoryModuleTypes.NEAREST_LIVING_ENTITIES)
        .registered(MemoryModuleTypes.WALK_TARGET)
        .registered(MemoryModuleTypes.LOOK_TARGET)
        .build((context, potential) => {
            const { body, world } = context;
            if (body.baby || profession.id !== NO_PROFESSION.id) return false;
            const { pos } = potential.get();
            const type = poiTypeAt(world, pos);
            if (type === undefined) return true;
            const taker = nearbyVillagers(context).find(({ mob, profession: theirs }) => {
                const brain = mob.brain;
                if (brain.hasMemoryValue(MemoryModuleTypes.POTENTIAL_JOB_SITE) || !theirs.heldJobSite(type))
                    return false;
                const held = brain.getMemory(MemoryModuleTypes.JOB_SITE);
                // A job site's point of interest is valid within one block of it.
                return held === undefined ? mob.navigation.canReach(bottomCenterOf(pos), 1) : sameBlock(held.pos, pos);
            });
            if (taker === undefined) return true;
            body.brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
            body.brain.eraseMemory(MemoryModuleTypes.LOOK_TARGET);
            potential.erase();
            // Java's tickets name no holder, so the one the body took is the one the taker gives
            // back when its walk ends. A host's tickets name theirs, so the claim moves with the site.
            world.releasePoi(pos, body);
            if (!taker.mob.brain.hasMemoryValue(MemoryModuleTypes.JOB_SITE)) {
                world.claimPoi(pos, taker.mob);
                setWalkAndLookTargets(taker.mob, blockPosTracker(pos), speedModifier, 1);
                taker.mob.brain.setMemory(MemoryModuleTypes.POTENTIAL_JOB_SITE, { dimension: world.dimension, pos });
            }
            return true;
        });
}

/** Java's `getCorePackage`, the one package every villager always runs. */
export function corePackage(profession: VillagerProfession, speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [0, swim(0.8)],
        [0, interactWithDoor()],
        [0, lookAtTargetSink(45, 90)],
        [0, villagerPanicTrigger()],
        [0, wakeUp()],
        [0, reactToBell()],
        [0, setRaidStatus()],
        [0, validateNearbyPoi(profession.heldJobSite, MemoryModuleTypes.JOB_SITE)],
        [0, validateNearbyPoi(profession.acquirableJobSite, MemoryModuleTypes.POTENTIAL_JOB_SITE)],
        [1, moveToTargetSink()],
        [2, poiCompetitorScan()],
        [3, lookAndFollowTradingPlayerSink(speedModifier)],
        [5, goToWantedItem(speedModifier, false, 4)],
        [
            6,
            acquirePoi(profession.acquirableJobSite, MemoryModuleTypes.JOB_SITE, VILLAGER.poiAcquireRange, {
                potentialMemory: MemoryModuleTypes.POTENTIAL_JOB_SITE,
                onlyIfAdult: true
            })
        ],
        [7, goToPotentialJobSite(speedModifier)],
        [8, yieldJobSite(profession, speedModifier)],
        [
            10,
            acquirePoi((type) => type === 'minecraft:home', MemoryModuleTypes.HOME, VILLAGER.poiAcquireRange, {
                onlyIfAdult: false,
                entityEvent: VILLAGER.happyVillagerEvent,
                valid: validateBedPoi
            })
        ],
        [
            10,
            acquirePoi(
                (type) => type === 'minecraft:meeting',
                MemoryModuleTypes.MEETING_POINT,
                VILLAGER.poiAcquireRange,
                {
                    onlyIfAdult: true,
                    entityEvent: VILLAGER.happyVillagerEvent
                }
            )
        ],
        [10, assignProfessionFromJobSite(profession)],
        [10, resetProfession(profession)]
    ];
}

/** Java's `SetRaidStatus`: periodically switches between the raid and pre-raid activities. */
function setRaidStatus(): BehaviorControl {
    return new OneShot('SetRaidStatus', [], (context) => {
        if (context.world.randomInt(20) !== 0) return false;
        const raid = context.world.villagerRaidState(context.body);
        if (raid === undefined) return false;
        const activity = raid.hasStarted && !raid.betweenWaves ? Activities.RAID : Activities.PRE_RAID;
        context.body.brain.setActiveActivityIfPossible(activity);
        return true;
    });
}

/**
 * Java's `ResetRaidStatus`: one tick in twenty, a villager whose raid is over goes back to its
 * schedule. The host drops a stopped or lost raid, so a villager with no raid where it stands is
 * one whose raid ended. It is the only way out of `raid` and `pre_raid`.
 * @javaSource ResetRaidStatus.create
 */
function resetRaidStatus(): BehaviorControl {
    return new OneShot('ResetRaidStatus', [], ({ body, world }) => {
        if (world.randomInt(20) !== 0) return false;
        if (world.villagerRaidState(body) !== undefined) return false;
        body.brain.setDefaultActivity(Activities.IDLE);
        body.brain.updateActivityFromSchedule(world.gameTime(), world.dayTime());
        return true;
    });
}

/** Lets a world-owned raid effect run from the corresponding brain activity. */
function villagerRaidEffect(name: string, effect: VillagerRaidEffect, interval = 0): BehaviorControl {
    let lastRun = Number.NEGATIVE_INFINITY;
    return new OneShot(name, [], (context, timestamp) => {
        if (effect === 'celebrate_victory' && context.world.villagerRaidState(context.body)?.victory !== true) {
            return false;
        }
        if (timestamp - lastRun < interval) return false;
        lastRun = timestamp;
        context.world.villagerRaidEffect(context.body, effect);
        return true;
    });
}

/** Java's `getWorkPackage`. The farmer's two farming weights differ from everyone else's. */
export function workPackage(profession: VillagerProfession, speedModifier: number): readonly PrioritizedBehavior[] {
    const isFarmer = profession.id === 'minecraft:farmer';
    return [
        minimalLookBehavior(),
        [
            5,
            new RunOne([
                [workAtPoi(), 7],
                [strollAroundPoi(MemoryModuleTypes.JOB_SITE, VILLAGER.strollSpeedModifier, 4), 2],
                [strollToPoi(MemoryModuleTypes.JOB_SITE, VILLAGER.strollSpeedModifier, 1, 10), 5],
                [strollToPoiList(speedModifier, 1, 6), 5],
                [farmTask('HarvestFarmland', 'harvest_farmland', isFarmer), isFarmer ? 2 : 5],
                [farmTask('UseBonemeal', 'use_bonemeal', isFarmer), isFarmer ? 4 : 7]
            ])
        ],
        [10, showTradesToPlayer(VILLAGER.showTradesDuration.min, VILLAGER.showTradesDuration.max)],
        [10, setLookAndInteract('minecraft:player', 4)],
        [
            2,
            setWalkTargetFromBlockMemory(
                MemoryModuleTypes.JOB_SITE,
                speedModifier,
                VILLAGER.jobSiteWalkRange,
                100,
                1200
            )
        ],
        [3, giveGiftToHero()],
        [99, updateActivityFromSchedule()]
    ];
}

/**
 * Java's `BlockTags.VILLAGER_BABIES_CAN_JUMP_ON_BED`, which the vanilla datapack fills with every
 * bed.
 * @javaSee BlockTags.VILLAGER_BABIES_CAN_JUMP_ON_BED
 */
const VILLAGER_BABIES_CAN_JUMP_ON_BED = 'minecraft:villager_babies_can_jump_on_bed';

/** The numbers `JumpOnBed` works to, in ticks. */
const JUMP_ON_BED = {
    /** How long a baby has to reach the bed before it gives up. */
    timeToReachBed: 100,
    /** A baby jumps three times, plus `nextInt(4)`. */
    minJumps: 3,
    extraJumps: 4,
    /** The ticks between one jump and the next. */
    jumpCooldown: 5
} as const;

/**
 * Java's `JumpOnBed`: a baby villager walks to the bed its {@link NearestBedSensor} found and
 * bounces on it three to six times, five ticks apart. It gives up when it has not reached the
 * bed in 100 ticks, and the behavior's default 60-tick run cuts the visit short regardless.
 *
 * Adults pass through the idle package's copy without acting.
 * @javaSource JumpOnBed.checkExtraStartConditions
 * @javaSource JumpOnBed.start
 * @javaSource JumpOnBed.canStillUse
 * @javaSource JumpOnBed.tick
 * @javaSource JumpOnBed.stop
 */
export function jumpOnBed(speedModifier: number): BehaviorControl {
    let targetBed: BlockPos | undefined;
    let remainingTimeToReachBed = 0;
    let remainingJumps = 0;
    let remainingCooldownUntilNextJump = 0;
    const isJumpable = (world: BrainWorld, pos: BlockPos): boolean =>
        world.blockTagsAt(pos).has(VILLAGER_BABIES_CAN_JUMP_ON_BED);
    const onBedSurface = ({ world, body }: BrainContext): boolean => isJumpable(world, blockContaining(body.position));
    const onOrOverBed = (context: BrainContext): boolean => {
        const at = blockContaining(context.body.position);
        return onBedSurface(context) || isJumpable(context.world, { x: at.x, y: at.y - 1, z: at.z });
    };
    return new Behavior(
        'JumpOnBed',
        conditions([MemoryModuleTypes.NEAREST_BED, 'value_present'], [MemoryModuleTypes.WALK_TARGET, 'value_absent']),
        {
            checkExtraStartConditions: (context) =>
                context.body.baby &&
                (onOrOverBed(context) || context.body.brain.hasMemoryValue(MemoryModuleTypes.NEAREST_BED)),
            start: ({ body, world }) => {
                const bed = body.brain.getMemory(MemoryModuleTypes.NEAREST_BED);
                if (bed === undefined) return;
                targetBed = bed;
                remainingTimeToReachBed = JUMP_ON_BED.timeToReachBed;
                remainingJumps = JUMP_ON_BED.minJumps + world.randomInt(JUMP_ON_BED.extraJumps);
                remainingCooldownUntilNextJump = 0;
                body.brain.setMemory(MemoryModuleTypes.WALK_TARGET, walkTarget(bed, speedModifier, 0));
            },
            canStillUse: (context) => {
                if (!context.body.baby || targetBed === undefined || !isJumpable(context.world, targetBed)) {
                    return false;
                }
                const over = onOrOverBed(context);
                const tiredOfWalking = !over && remainingTimeToReachBed <= 0;
                const tiredOfJumping = over && remainingJumps <= 0;
                return !tiredOfWalking && !tiredOfJumping;
            },
            tick: (context) => {
                if (!onOrOverBed(context)) {
                    remainingTimeToReachBed--;
                } else if (remainingCooldownUntilNextJump > 0) {
                    remainingCooldownUntilNextJump--;
                } else if (onBedSurface(context)) {
                    context.body.jump();
                    remainingJumps--;
                    remainingCooldownUntilNextJump = JUMP_ON_BED.jumpCooldown;
                }
            },
            stop: () => {
                targetBed = undefined;
                remainingTimeToReachBed = 0;
                remainingJumps = 0;
                remainingCooldownUntilNextJump = 0;
            }
        }
    );
}

/**
 * Whether a point of interest type marks a village: a job site, a bed or a meeting point. Java's
 * `PoiTypeTags.VILLAGE`, which the vanilla datapack fills with `#acquirable_job_site`,
 * `minecraft:home` and `minecraft:meeting`.
 * @javaSee PoiTypeTags.VILLAGE
 */
const isVillagePoi = (type: string): boolean =>
    type === 'minecraft:home' || type === 'minecraft:meeting' || JOB_SITE_POI_TYPES.includes(type);

/**
 * Java's `PoiManager.MAX_VILLAGE_DISTANCE`: the farthest, in chunk sections, `sectionsToVillage`
 * counts. A section farther from every village than this reads one more, 7.
 * @javaSource PoiManager.MAX_VILLAGE_DISTANCE
 */
const MAX_VILLAGE_DISTANCE = 6;

/** A chunk section, by its coordinates. */
interface SectionPos {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The chunk section a block lies in. */
const sectionOf = ({ x, y, z }: BlockPos): SectionPos => ({ x: x >> 4, y: y >> 4, z: z >> 4 });

/**
 * The block radius to search for points of interest so that every block in a chunk section up to
 * `sections` away from a block's own falls inside it: `sections + 1` sections along each axis,
 * since {@link BrainWorld.pointsOfInterest} bounds each axis by the radius.
 */
const reachOfSections = (sections: number): number => (sections + 1) * 16;

/** The chunk sections holding a village point of interest within `radius` blocks of `center`. */
function villageSections(world: BrainWorld, center: BlockPos, radius: number): readonly SectionPos[] {
    const sections = new Map<string, SectionPos>();
    for (const poi of world.pointsOfInterest(center, radius, isVillagePoi)) {
        const section = sectionOf(poi.pos);
        sections.set(blockKey(section), section);
    }
    return [...sections.values()];
}

/**
 * Java's `PoiManager.sectionsToVillage` over the village sections found around: how many chunk
 * sections lie between a block's section and the nearest one holding a village point of
 * interest, counting each of the 26 neighbors as one step, and 7 for none within six.
 *
 * Java keeps the number in a section tracker that it updates as points of interest come and go;
 * this measures it from the sections themselves, which is the level the tracker settles on.
 * @javaSee PoiManager.sectionsToVillage
 * @javaSee PoiManager$DistanceTracker.getLevelFromSource
 */
function sectionsAway(sections: readonly SectionPos[], pos: BlockPos): number {
    const at = sectionOf(pos);
    let nearest = MAX_VILLAGE_DISTANCE + 1;
    for (const section of sections) {
        const steps = Math.max(Math.abs(section.x - at.x), Math.abs(section.y - at.y), Math.abs(section.z - at.z));
        if (steps < nearest) nearest = steps;
    }
    return nearest;
}

/**
 * Java's `ServerLevel.isVillage(BlockPos)`: whether a village point of interest lies in the
 * position's chunk section or one of the 26 around it, which is `sectionsToVillage` of one or
 * less.
 * @javaSee ServerLevel.isVillage(Lnet/minecraft/core/BlockPos;)Z
 */
export function isVillage(world: BrainWorld, pos: BlockPos): boolean {
    return sectionsAway(villageSections(world, pos, reachOfSections(1)), pos) <= 1;
}

/** The numbers `PlayTagWithOtherKids` works to. */
const PLAY_TAG = {
    /** A tenth of the time it is asked, `nextInt(10) == 0`. */
    chance: 10,
    speedModifier: 0.6,
    /** A friend with more chasers than this is left alone. */
    maxChasers: 5,
    /** Draws for a spot in the village to run to, `LandRandomPos.getPos(mob, 20, 8)`. */
    fleeAttempts: 10,
    fleeXzRange: 20,
    fleeYRange: 8
} as const;

/**
 * Java's `PlayTagWithOtherKids`: one time in ten, a baby villager joins a game of tag with the
 * babies it sees. A baby somebody chases runs to a random spot that is still in the village. One
 * nobody chases runs after the friend with the fewest chasers, up to five, or else after any
 * friend.
 *
 * Java counts chasers in a `HashMap` keyed by entity, so among friends with as few chasers its
 * pick follows identity hash codes; this takes the first such friend it sees.
 * @javaSource PlayTagWithOtherKids.create
 */
export function playTagWithOtherKids(): BehaviorControl {
    const interactionTarget = (world: BrainWorld, kid: BrainEntity): BrainEntity | undefined =>
        world.brainMobOf?.(kid)?.brain.getMemory(MemoryModuleTypes.INTERACTION_TARGET);
    return behavior('PlayTagWithOtherKids')
        .present(MemoryModuleTypes.VISIBLE_VILLAGER_BABIES)
        .absent(MemoryModuleTypes.WALK_TARGET)
        .registered(MemoryModuleTypes.LOOK_TARGET)
        .registered(MemoryModuleTypes.INTERACTION_TARGET)
        .build((context, babies, walk, look, interaction) => {
            const { world, body } = context;
            if (world.randomInt(PLAY_TAG.chance) !== 0) return false;
            const friends = babies.get();
            const chaseKid = (kid: BrainEntity): void => {
                interaction.set(kid);
                look.set(entityTracker(kid));
                walk.set(walkTarget(entityTracker(kid), PLAY_TAG.speedModifier, 1));
            };
            if (friends.some((friend) => interactionTarget(world, friend)?.id === body.id)) {
                for (let attempt = 0; attempt < PLAY_TAG.fleeAttempts; attempt++) {
                    const spot = world.randomPos(body, {
                        xzRange: PLAY_TAG.fleeXzRange,
                        yRange: PLAY_TAG.fleeYRange,
                        medium: 'land'
                    });
                    if (spot !== undefined && isVillage(world, blockContaining(spot))) {
                        walk.set(walkTarget(spot, PLAY_TAG.speedModifier, 0));
                        break;
                    }
                }
                return true;
            }
            const chasers = new Map<string, { kid: BrainEntity; count: number }>();
            for (const friend of friends) {
                const chased = interactionTarget(world, friend);
                if (chased === undefined) continue;
                const entry = chasers.get(chased.id);
                if (entry === undefined) chasers.set(chased.id, { kid: chased, count: 1 });
                else entry.count++;
            }
            const beingChased = [...chasers.values()]
                .sort((a, b) => a.count - b.count)
                .find((entry) => entry.count > 0 && entry.count <= PLAY_TAG.maxChasers);
            const [anyFriend] = friends;
            const kid = beingChased?.kid ?? anyFriend;
            if (kid !== undefined) chaseKid(kid);
            return true;
        });
}

/** The numbers `SocializeAtBell` works to. */
const SOCIALIZE_AT_BELL = {
    /** A hundredth of the time it is asked, `nextInt(100) == 0`. */
    chance: 100,
    /** How close to the meeting point's center the villager must stand. */
    meetingDistance: 4,
    /** The farthest, squared, a villager it walks up to may be. */
    partnerDistSqr: 32,
    speedModifier: 0.3
} as const;

/**
 * Java's `SocializeAtBell`: one time in a hundred, a villager standing within four blocks of its
 * meeting point walks up to the nearest villager it sees within `sqrt(32)` blocks, looking at it.
 * It counts as having run once it sees any villager, even one too far to walk up to.
 * @javaSource SocializeAtBell.create
 */
export function socializeAtBell(): OneShot {
    const isVillager = (entity: BrainEntity): boolean => entity.type === 'minecraft:villager';
    return behavior('SocializeAtBell')
        .registered(MemoryModuleTypes.WALK_TARGET)
        .registered(MemoryModuleTypes.LOOK_TARGET)
        .present(MemoryModuleTypes.MEETING_POINT)
        .present(MemoryModuleTypes.NEAREST_VISIBLE_LIVING_ENTITIES)
        .absent(MemoryModuleTypes.INTERACTION_TARGET)
        .build((context, walk, look, meeting, visible, interaction) => {
            const { world, body } = context;
            const point = meeting.get();
            const seen = visible.get();
            if (
                world.randomInt(SOCIALIZE_AT_BELL.chance) !== 0 ||
                world.dimension !== point.dimension ||
                !closerToCenterThan(point.pos, body.position, SOCIALIZE_AT_BELL.meetingDistance) ||
                seen.findClosest(isVillager) === undefined
            ) {
                return false;
            }
            const partner = seen.findClosest(
                (entity) =>
                    isVillager(entity) &&
                    distanceSquared(entity.position, body.position) <= SOCIALIZE_AT_BELL.partnerDistSqr
            );
            if (partner !== undefined) {
                interaction.set(partner);
                look.set(entityTracker(partner));
                walk.set(walkTarget(entityTracker(partner), SOCIALIZE_AT_BELL.speedModifier, 1));
            }
            return true;
        });
}

/** The numbers `LookAndFollowTradingPlayerSink` works to. */
const FOLLOW_TRADING_PLAYER = {
    /** The farthest, squared, the player may stand. */
    maxDistSqr: 16,
    /** How close the villager walks up to the player. */
    closeEnough: 2
} as const;

/**
 * Java's `LookAndFollowTradingPlayerSink`: while a player has its trade screen open, a villager
 * looks at the player and walks up to within two blocks, until it is hurt, falls into water or the
 * player steps more than four blocks off, and then forgets where it was walking and looking.
 * @javaSource LookAndFollowTradingPlayerSink.checkExtraStartConditions
 * @javaSource LookAndFollowTradingPlayerSink.start
 * @javaSource LookAndFollowTradingPlayerSink.stop
 */
export function lookAndFollowTradingPlayerSink(speedModifier: number): BehaviorControl {
    const tradingPlayer = ({ body }: BrainContext): BrainEntity | undefined => {
        const player = body.tradingPlayer?.();
        if (
            player === undefined ||
            !body.alive ||
            body.conditions.has(EntityCondition.IN_WATER) ||
            body.wasHurtRecently?.() === true ||
            distanceSquared(player.position, body.position) > FOLLOW_TRADING_PLAYER.maxDistSqr
        ) {
            return undefined;
        }
        return player;
    };
    const follow = (context: BrainContext): void => {
        const player = tradingPlayer(context);
        if (player === undefined) return;
        const brain = context.body.brain;
        brain.setMemory(
            MemoryModuleTypes.WALK_TARGET,
            walkTarget(entityTracker(player), speedModifier, FOLLOW_TRADING_PLAYER.closeEnough)
        );
        brain.setMemory(MemoryModuleTypes.LOOK_TARGET, entityTracker(player));
    };
    return new Behavior(
        'LookAndFollowTradingPlayerSink',
        conditions([MemoryModuleTypes.WALK_TARGET, 'registered'], [MemoryModuleTypes.LOOK_TARGET, 'registered']),
        {
            checkExtraStartConditions: (context) => tradingPlayer(context) !== undefined,
            canStillUse: (context) => tradingPlayer(context) !== undefined,
            start: follow,
            tick: follow,
            stop: ({ body }) => {
                body.brain.eraseMemory(MemoryModuleTypes.WALK_TARGET);
                body.brain.eraseMemory(MemoryModuleTypes.LOOK_TARGET);
            }
        },
        // Java's `Integer.MAX_VALUE`: it runs for as long as the trade lasts.
        { minDuration: 2_147_483_647 }
    );
}

/** The ticks `StrollToPoiList` waits between strolls. */
const STROLL_TO_POI_LIST_INTERVAL = 100;

/**
 * Java's `StrollToPoiList`: while a villager works within `maxDistance` blocks of its job site, it
 * walks to one of the blocks its job site needs nearby, such as a farmer's farmland, picked at
 * random from what its {@link SecondaryPoiSensor} found, at most once every 100 ticks.
 * @javaSource StrollToPoiList.create
 */
export function strollToPoiList(speedModifier: number, closeEnough: number, maxDistance: number): OneShot {
    let nextOkStartTime = 0;
    return behavior('StrollToPoiList')
        .registered(MemoryModuleTypes.WALK_TARGET)
        .present(MemoryModuleTypes.SECONDARY_JOB_SITE)
        .present(MemoryModuleTypes.JOB_SITE)
        .build((context, walk, list, jobSite) => {
            const { world, body } = context;
            const sites = list.get();
            if (sites.length === 0) return false;
            const target = sites[world.randomInt(sites.length)];
            const site = jobSite.get();
            if (
                target === undefined ||
                target.dimension !== world.dimension ||
                !closerToCenterThan(site.pos, body.position, maxDistance)
            ) {
                return false;
            }
            const now = world.gameTime();
            if (now > nextOkStartTime) {
                walk.set(walkTarget(blockPosTracker(target.pos), speedModifier, closeEnough));
                nextOkStartTime = now + STROLL_TO_POI_LIST_INTERVAL;
            }
            return true;
        });
}

/** The numbers `GoToClosestVillage` works to. */
const GO_TO_CLOSEST_VILLAGE = {
    /** Spots drawn, at most, for one nearer the village. */
    attempts: 5,
    /** `LandRandomPos.getPos(mob, 15, 7, …)`. */
    xzRange: 15,
    yRange: 7,
    /** The candidates `RandomPos.generateRandomPos` scores for each spot. */
    candidates: 10
} as const;

/**
 * Java's `GoToClosestVillage`: a villager resting outside every village walks toward the nearest
 * one. Of five spots drawn up to 15 blocks off, each the best of ten by how few chunk sections it
 * lies from a village, it walks to the first that lies nearer than it stands, or else to the last
 * that lies as near.
 *
 * Java draws each spot's ten candidates inside `LandRandomPos` and scores them there; this draws
 * the ten from {@link BrainWorld.randomPos} and scores them itself.
 * @javaSource GoToClosestVillage.create
 */
export function goToClosestVillage(speedModifier: number, closeEnough: number): OneShot {
    return behavior('GoToClosestVillage')
        .absent(MemoryModuleTypes.WALK_TARGET)
        .build((context, walk) => {
            const { world, body } = context;
            const at = blockContaining(body.position);
            // One search covers every candidate: up to 15 blocks off, then six sections on.
            const sections = villageSections(
                world,
                at,
                GO_TO_CLOSEST_VILLAGE.xzRange + reachOfSections(MAX_VILLAGE_DISTANCE)
            );
            const away = (pos: Vec3): number => sectionsAway(sections, blockContaining(pos));
            const here = away(body.position);
            // Already in a village: `ServerLevel.isVillage`.
            if (here <= 1) return false;
            let chosen: Vec3 | undefined;
            for (let attempt = 0; attempt < GO_TO_CLOSEST_VILLAGE.attempts; attempt++) {
                let spot: Vec3 | undefined;
                for (let candidate = 0; candidate < GO_TO_CLOSEST_VILLAGE.candidates; candidate++) {
                    const drawn = world.randomPos(body, {
                        xzRange: GO_TO_CLOSEST_VILLAGE.xzRange,
                        yRange: GO_TO_CLOSEST_VILLAGE.yRange,
                        medium: 'land'
                    });
                    if (drawn !== undefined && (spot === undefined || away(drawn) < away(spot))) spot = drawn;
                }
                if (spot === undefined) continue;
                const there = away(spot);
                if (there < here) {
                    chosen = spot;
                    break;
                }
                if (there === here) chosen = spot;
            }
            if (chosen !== undefined) walk.set(walkTarget(chosen, speedModifier, closeEnough));
            return true;
        });
}

/** Java's `getPlayPackage`, the baby villager's whole day. */
export function playPackage(speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [0, moveToTargetSink({ minDuration: 80, maxDuration: 120 })],
        fullLookBehavior(),
        [5, playTagWithOtherKids()],
        [
            5,
            new RunOne(
                [
                    [interactWith('minecraft:villager', 8, MemoryModuleTypes.INTERACTION_TARGET, speedModifier, 2), 2],
                    [interactWith('minecraft:cat', 8, MemoryModuleTypes.INTERACTION_TARGET, speedModifier, 2), 1],
                    [randomStroll(speedModifier), 1],
                    [setWalkTargetFromLookTarget(speedModifier, 2), 1],
                    [jumpOnBed(speedModifier), 2],
                    [new DoNothing(20, 40), 2]
                ],
                new Map([[MemoryModuleTypes.VISIBLE_VILLAGER_BABIES, 'value_absent']])
            )
        ],
        [99, updateActivityFromSchedule()]
    ];
}

/** Java's `getRestPackage`. */
export function restPackage(speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [2, setWalkTargetFromBlockMemory(MemoryModuleTypes.HOME, speedModifier, VILLAGER.homeWalkRange, 150, 1200)],
        [3, validateNearbyPoi((type) => type === 'minecraft:home', MemoryModuleTypes.HOME)],
        [3, sleepInBed()],
        [
            5,
            new RunOne(
                [
                    [setClosestHomeAsWalkTarget(speedModifier), 1],
                    [randomStroll(speedModifier), 4],
                    [goToClosestVillage(speedModifier, 4), 2],
                    [new DoNothing(20, 40), 2]
                ],
                new Map([[MemoryModuleTypes.HOME, 'value_absent']])
            )
        ],
        minimalLookBehavior(),
        [99, updateActivityFromSchedule()]
    ];
}

/** Java's `getMeetPackage`. */
export function meetPackage(speedModifier: number): readonly PrioritizedBehavior[] {
    // Built once, not on each run: the stroll keeps its 180-tick wait between runs.
    const stroll = strollAroundPoi(MemoryModuleTypes.MEETING_POINT, VILLAGER.strollSpeedModifier, 40);
    const socialize = socializeAtBell();
    return [
        [
            2,
            triggerOneShuffled([
                [(context, timestamp) => stroll.trigger(context, timestamp), 2],
                [(context, timestamp) => socialize.trigger(context, timestamp), 2]
            ])
        ],
        [10, showTradesToPlayer(VILLAGER.showTradesDuration.min, VILLAGER.showTradesDuration.max)],
        [10, setLookAndInteract('minecraft:player', 4)],
        [
            2,
            setWalkTargetFromBlockMemory(
                MemoryModuleTypes.MEETING_POINT,
                speedModifier,
                VILLAGER.meetingWalkRange,
                100,
                200
            )
        ],
        [3, giveGiftToHero()],
        [3, validateNearbyPoi((type) => type === 'minecraft:meeting', MemoryModuleTypes.MEETING_POINT)],
        [
            3,
            new GateBehavior('ordered', 'run_one', [[tradeWithVillager(), 1]], {
                exitErasedMemories: [MemoryModuleTypes.INTERACTION_TARGET]
            })
        ],
        fullLookBehavior(),
        [99, updateActivityFromSchedule()]
    ];
}

/** Java's `getIdlePackage`. */
export function idlePackage(speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [
            2,
            new RunOne([
                [interactWith('minecraft:villager', 8, MemoryModuleTypes.INTERACTION_TARGET, speedModifier, 2), 2],
                [interactWith('minecraft:villager', 8, MemoryModuleTypes.BREED_TARGET, speedModifier, 2), 1],
                [interactWith('minecraft:cat', 8, MemoryModuleTypes.INTERACTION_TARGET, speedModifier, 2), 1],
                [randomStroll(speedModifier), 1],
                [setWalkTargetFromLookTarget(speedModifier, 2), 1],
                [jumpOnBed(speedModifier), 1],
                [new DoNothing(30, 60), 1]
            ])
        ],
        [3, giveGiftToHero()],
        [3, setLookAndInteract('minecraft:player', 4)],
        [3, showTradesToPlayer(VILLAGER.showTradesDuration.min, VILLAGER.showTradesDuration.max)],
        [
            3,
            new GateBehavior('ordered', 'run_one', [[tradeWithVillager(), 1]], {
                exitErasedMemories: [MemoryModuleTypes.INTERACTION_TARGET]
            })
        ],
        [
            3,
            new GateBehavior('ordered', 'run_one', [[villagerMakeLove(), 1]], {
                exitErasedMemories: [MemoryModuleTypes.BREED_TARGET]
            })
        ],
        fullLookBehavior(),
        [99, updateActivityFromSchedule()]
    ];
}

/** Java's `getPanicPackage`: the runaway speed is the base speed times 1.5. */
export function panicPackage(speedModifier: number): readonly PrioritizedBehavior[] {
    const runawaySpeed = speedModifier * VILLAGER.panicSpeedMultiplier;
    return [
        [0, villagerCalmDown()],
        [
            1,
            setWalkTargetAwayFrom(
                MemoryModuleTypes.NEAREST_HOSTILE,
                (entity) => entity.position,
                runawaySpeed,
                6,
                false
            )
        ],
        [
            1,
            setWalkTargetAwayFrom(MemoryModuleTypes.HURT_BY_ENTITY, (entity) => entity.position, runawaySpeed, 6, false)
        ],
        [3, randomStroll(runawaySpeed, 'land', { xzRange: 2, yRange: 2 })],
        minimalLookBehavior()
    ];
}

/** Java's `getPreRaidPackage`. */
export function preRaidPackage(speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [0, villagerRaidEffect('RingBell', 'ring_bell', 40)],
        [
            0,
            triggerOneShuffled([
                [
                    (context, timestamp) =>
                        setWalkTargetFromBlockMemory(
                            MemoryModuleTypes.MEETING_POINT,
                            speedModifier * 1.5,
                            2,
                            150,
                            200
                        ).tryStart(context, timestamp),
                    6
                ],
                [(context, timestamp) => randomStroll(speedModifier * 1.5).trigger(context, timestamp), 2]
            ])
        ],
        minimalLookBehavior(),
        [99, resetRaidStatus()]
    ];
}

/** Java's `getRaidPackage`. */
export function raidPackage(speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [0, villagerRaidEffect('MoveToSkySeeingSpot', 'move_to_sky_seeing_spot', 200)],
        // Every tick: Java's celebration rolls its cheer and its rockets tick by tick.
        [0, villagerRaidEffect('CelebrateVillagersSurvivedRaid', 'celebrate_victory')],
        [2, locateHidingPlace(VILLAGER.raidHideSearchDistance, speedModifier * 1.4, 1)],
        minimalLookBehavior(),
        [99, resetRaidStatus()]
    ];
}

/** Java's `getHidePackage`. */
export function hidePackage(speedModifier: number): readonly PrioritizedBehavior[] {
    return [
        [0, setHiddenState(VILLAGER.hiddenState.seconds)],
        [1, locateHidingPlace(VILLAGER.hideSearchDistance, speedModifier * 1.25, 2)],
        minimalLookBehavior()
    ];
}

/**
 * Java's `Villager.BRAIN_PROVIDER` activity supplier.
 *
 * `work` needs a job site and `meet` needs a meeting point, which is what keeps the schedule from
 * sending an unemployed villager to a workplace it does not have; both fall back to `idle` through
 * `setActiveActivityIfPossible`.
 *
 * The supplier is a lambda in `Villager`'s static initializer, whose fingerprint every other
 * constant of the class changes, so the `java.transcriptions` parity family reads the activities
 * and their conditions out of the jar and compares them with this list instead.
 *
 * @javaSee Villager.BRAIN_PROVIDER
 */
export function villagerActivities(profession: VillagerProfession, baby: boolean): readonly ActivityData[] {
    const speed = VILLAGER.baseSpeedModifier;
    const activities: ActivityData[] = [];
    if (baby) {
        activities.push(activityData(Activities.PLAY, playPackage(speed)));
    } else {
        activities.push(
            activityData(Activities.WORK, workPackage(profession, speed), {
                conditions: [[MemoryModuleTypes.JOB_SITE, 'value_present']]
            })
        );
    }
    activities.push(activityData(Activities.CORE, corePackage(profession, speed)));
    activities.push(
        activityData(Activities.MEET, meetPackage(speed), {
            conditions: [[MemoryModuleTypes.MEETING_POINT, 'value_present']]
        })
    );
    activities.push(activityData(Activities.REST, restPackage(speed)));
    activities.push(activityData(Activities.IDLE, idlePackage(speed)));
    activities.push(activityData(Activities.PANIC, panicPackage(speed)));
    activities.push(activityData(Activities.PRE_RAID, preRaidPackage(speed)));
    activities.push(activityData(Activities.RAID, raidPackage(speed)));
    activities.push(activityData(Activities.HIDE, hidePackage(speed)));
    return activities;
}

/** Builds a villager brain for a profession and an age. */
export function makeVillagerBrain(profession: VillagerProfession, baby: boolean): Brain {
    return new Brain({
        sensors: [
            new NearestLivingEntitySensor(),
            new PlayerSensor(),
            new NearestItemSensor(),
            new NearestBedSensor(),
            new HurtBySensor(),
            new VillagerHostilesSensor(),
            new VillagerBabiesSensor(),
            new SecondaryPoiSensor(profession.secondaryPoiBlocks),
            new GolemSensor()
        ],
        activities: villagerActivities(profession, baby),
        schedule: baby ? BABY_VILLAGER_SCHEDULE : VILLAGER_SCHEDULE
    });
}

/** The brains whose schedule {@link VILLAGER_BRAIN} has read once, as Java does when it builds one. */
const scheduleRead = new WeakSet<Brain>();

/**
 * The villager's registry entry. `makeBrain` reads the profession and the baby flag off the
 * options, and `updateActivity` goes through the schedule rather than a priority list.
 */
export const VILLAGER_BRAIN: BrainMobDefinition = {
    id: 'minecraft:villager',
    memories: [],
    sensorTypes: [
        'nearest_living_entities',
        'nearest_players',
        'nearest_items',
        'nearest_bed',
        'hurt_by',
        'villager_hostiles',
        'villager_babies',
        'secondary_pois',
        'golem_detected'
    ],
    alsoRunsGoals: false,
    makeBrain: (options?: BrainMobOptions) =>
        makeVillagerBrain(villagerProfession(options?.variant), options?.baby ?? false),
    /**
     * Reads the schedule once, on the brain's first tick, as `Villager.registerBrainGoals` does
     * when it builds the brain, and never again from here.
     *
     * Java's villager has no per-tick activity update: `Villager.customServerAiStep` only ticks
     * the brain. After the first read the schedule is read by the behaviors that own it, the
     * `UpdateActivityFromSchedule` each scheduled package ends with, `VillagerCalmDown`,
     * `SetHiddenState` and `ResetRaidStatus`. Reading it from here every tick would pull a
     * panicking villager back to its schedule once a second, and `VillagerPanicTrigger` would then
     * erase the walk target it was fleeing to.
     * @javaSee Villager.registerBrainGoals
     * @javaSee Villager.customServerAiStep
     */
    updateActivity: (context: BrainContext) => {
        const { brain } = context.body;
        if (scheduleRead.has(brain)) return;
        scheduleRead.add(brain);
        brain.updateActivityFromSchedule(context.world.gameTime(), context.world.dayTime());
    },
    /**
     * Remembers when the villager woke, which keeps `SleepInBed` from laying it down again for 100
     * ticks.
     * @javaSource Villager.stopSleeping
     */
    stoppedSleeping: ({ body, world }: BrainContext) =>
        body.brain.setMemory(MemoryModuleTypes.LAST_WOKEN, world.gameTime())
};
