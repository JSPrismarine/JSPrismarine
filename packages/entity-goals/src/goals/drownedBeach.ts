import type { EntityPosition } from '@jsprismarine/entities';

import type { RegisterableGoal } from '../goal';
import { goal } from '../goal';
import { blockOf } from '../navigation/view';
import { bodySchema, numberAt } from '../params';
import type { GoalSupport } from '../support';

/**
 * Java's `Drowned$DrownedGoToBeachGoal`, which every drowned registers.
 *
 * At night, a drowned in water at most 3 blocks under the sea level searches the blocks around it
 * for a spot on land and walks onto it. Bedrock's drowned has no goal of this kind, so it carries
 * the server's namespace, and the server adds it to the drowned's file from Java's goal capture.
 */

/** The goal's name. */
export const DROWNED_GO_TO_BEACH = 'jsprismarine:behavior.drowned_go_to_beach';

/**
 * Java's `MoveToBlockGoal.nextStartTick` draw, `200 + random.nextInt(200)`, before `reducedTickDelay`.
 *
 * @javaSource MoveToBlockGoal.nextStartTick(Lnet/minecraft/world/entity/PathfinderMob;)I
 */
const SEARCH_DELAY = 200;

/**
 * `MoveToBlockGoal.GIVE_UP_TICKS`: how long the walk may go on without arriving.
 *
 * @javaSource MoveToBlockGoal.GIVE_UP_TICKS
 */
const GIVE_UP_TICKS = 1200;

/**
 * `MoveToBlockGoal.STAY_TICKS`: the base of the draw for how long the mob may stay.
 *
 * @javaSource MoveToBlockGoal.STAY_TICKS
 */
const STAY_TICKS = 1200;

/**
 * `MoveToBlockGoal.shouldRecalculatePath`: the walk is planned again every 40 ticks it has not arrived.
 *
 * @javaSource MoveToBlockGoal.shouldRecalculatePath
 */
const REPATH_TICKS = 40;

/**
 * `MoveToBlockGoal.acceptedDistance`: how close to the block above the target counts as arriving.
 *
 * @javaSource MoveToBlockGoal.acceptedDistance
 */
const ACCEPTED_DISTANCE = 1;

/** How far under the sea level the drowned may be: `getY() >= getSeaLevel() - 3`. */
const BELOW_SEA_LEVEL = 3;

/** What the goal's body declares: the arguments Java's drowned passes it. */
interface GoToBeachParams {
    readonly speedMultiplier: number;
    /** `searchRange`: how far around the drowned it searches, in blocks. */
    readonly searchRange: number;
    /** `verticalSearchRange`: how far up and down it searches, in blocks. */
    readonly searchHeight: number;
}

/**
 * Java's `MoveToBlockGoal.findNearestBlock`: rings outward from the mob's block, one layer at a
 * time from the one under its feet up and down in turn, the first block inside its home that the
 * goal accepts.
 *
 * @javaSource MoveToBlockGoal.findNearestBlock
 */
export const findNearestBlock = (
    origin: EntityPosition,
    searchRange: number,
    verticalSearchRange: number,
    accepts: (position: EntityPosition) => boolean
): EntityPosition | undefined => {
    const next = (value: number): number => (value > 0 ? -value : 1 - value);
    for (let dy = 0; dy <= verticalSearchRange; dy = next(dy)) {
        for (let ring = 0; ring < searchRange; ring += 1) {
            for (let dx = 0; dx <= ring; dx = next(dx)) {
                for (let dz = dx < ring && dx > -ring ? ring : 0; dz <= ring; dz = next(dz)) {
                    const position = { x: origin.x + dx, y: origin.y + dy - 1, z: origin.z + dz };
                    if (accepts(position)) return position;
                }
            }
        }
    }
    return undefined;
};

/**
 * `DrownedGoToBeachGoal.isValidTarget`: a block a mob can stand on, with two empty blocks over it.
 *
 * @javaSource Drowned$DrownedGoToBeachGoal.isValidTarget
 */
const isBeach = (support: GoalSupport, position: EntityPosition): boolean => {
    const view = support.navigation();
    if (view === undefined) return false;
    const empty = (dy: number): boolean => {
        const above = { ...position, y: position.y + dy };
        return view.isPassable(above) && !view.isWater(above) && !view.isLava(above);
    };
    return empty(1) && empty(2) && view.isSolid(position);
};

/**
 * Whether the mob may use the block, by Java's `Mob.isWithinHome`: always, unless its home
 * restricts it and the block lies outside the radius.
 *
 * @javaSource Mob.isWithinHome(Lnet/minecraft/core/BlockPos;)Z
 */
const withinHome = (support: GoalSupport, position: EntityPosition): boolean => {
    const home = support.homeRestriction();
    if (home === undefined) return true;
    const center = blockOf(home.center);
    return (
        (position.x - center.x) ** 2 + (position.y - center.y) ** 2 + (position.z - center.z) ** 2 <
        home.radius * home.radius
    );
};

/**
 * The goal: Java's `MoveToBlockGoal` loop, with the drowned's own start conditions and target.
 *
 * @javaSource Drowned$DrownedGoToBeachGoal.canUse
 * @javaSource MoveToBlockGoal.canUse
 * @javaSource MoveToBlockGoal.canContinueToUse
 * @javaSource MoveToBlockGoal.start
 * @javaSource MoveToBlockGoal.tick
 */
export const drownedGoToBeach = goal<GoToBeachParams>({
    name: DROWNED_GO_TO_BEACH,
    controlFlags: ['move', 'jump'],
    schema: bodySchema((body) => ({
        speedMultiplier: numberAt(body, 'speed_multiplier', 1),
        searchRange: numberAt(body, 'search_range', 8),
        searchHeight: numberAt(body, 'search_height', 2)
    })),
    create: (params, support) => {
        let countdown = 0;
        let block: EntityPosition | undefined;
        let tryTicks = 0;
        let maxStayTicks = 0;
        /** Where the drowned walks: the middle of the block above the one it found. */
        const destination = (): EntityPosition | undefined =>
            block === undefined ? undefined : { x: block.x + 0.5, y: block.y + 1, z: block.z + 0.5 };
        const search = (): boolean => {
            if (countdown > 0) {
                countdown -= 1;
                return false;
            }
            countdown = Math.ceil((SEARCH_DELAY + support.randomInt(SEARCH_DELAY)) / 2);
            block = findNearestBlock(
                blockOf(support.position()),
                params.searchRange,
                params.searchHeight,
                (position) => withinHome(support, position) && isBeach(support, position)
            );
            return block !== undefined;
        };
        return {
            canStart: () => {
                if (!search()) return false;
                const seaLevel = support.world.seaLevel?.();
                return (
                    !support.isBrightOutside() &&
                    support.flag('in_water') &&
                    seaLevel !== undefined &&
                    support.position().y >= seaLevel - BELOW_SEA_LEVEL
                );
            },
            canContinue: () =>
                block !== undefined &&
                tryTicks >= -maxStayTicks &&
                tryTicks <= GIVE_UP_TICKS &&
                isBeach(support, block),
            start: () => {
                const target = destination();
                if (target !== undefined) support.navigator.moveTo(target, params.speedMultiplier);
                tryTicks = 0;
                maxStayTicks = support.randomInt(support.randomInt(STAY_TICKS) + STAY_TICKS) + STAY_TICKS;
            },
            tick: () => {
                const target = destination();
                if (target === undefined) return;
                const here = support.position();
                const reached =
                    (here.x - target.x) ** 2 + (here.y - (target.y + 0.5)) ** 2 + (here.z - target.z) ** 2 <
                    ACCEPTED_DISTANCE * ACCEPTED_DISTANCE;
                if (reached) {
                    tryTicks -= 1;
                    return;
                }
                tryTicks += 1;
                if (tryTicks % REPATH_TICKS === 0) support.navigator.moveTo(target, params.speedMultiplier);
                support.navigator.tick();
            },
            stop: () => {
                block = undefined;
                support.navigator.stop();
            },
            requiresUpdateEveryTick: () => true
        };
    }
});

/** The drowned's goals that Bedrock has none for. */
export const drownedGoals: readonly RegisterableGoal[] = [drownedGoToBeach];
