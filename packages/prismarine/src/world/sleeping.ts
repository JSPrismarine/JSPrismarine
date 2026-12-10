/**
 * Sleeping through the night, as Java decides it: who may lie down in a bed and when, how many of
 * a dimension's players have to be asleep, and for how long, before the night is skipped, and
 * where the clock goes when it is.
 *
 * These are the rules alone, over plain numbers and positions, so a player's sleep and a
 * villager's read the same ones; the server's entity runtime holds the state they run on.
 */

/**
 * How long a player has to sleep before its sleep counts toward skipping the night, and the most
 * its sleep counter holds.
 * @javaSee Player.isSleepingLongEnough
 */
export const DEEP_SLEEP_TICKS = 100;

/**
 * Where the sleep counter of a player who just got up runs to before it starts again from 0,
 * which is how long the client keeps the screen dark after waking.
 * @javaSee Player.tick
 */
export const WAKE_UP_TICKS = 110;

/** The length of one day on the Overworld's clock. */
export const DAY_TICKS = 24_000;

/**
 * The day time the night skips to, the next morning: the `minecraft:wake_up_from_sleep` marker
 * of the Overworld's day timeline is tick 0 of every day.
 * @param dayTime - The day time now.
 * @javaSource ClockTimeMarker.resolveTimeToMoveTo
 */
export const morningAfter = (dayTime: number): number => {
    const phase = ((dayTime % DAY_TICKS) + DAY_TICKS) % DAY_TICKS;
    return dayTime + (phase === 0 ? DAY_TICKS : DAY_TICKS - phase);
};

/** One player, as a dimension's sleep count reads it. */
export interface SleepCounted {
    /** Whether it watches as a spectator, which leaves it out of the count. */
    readonly spectator: boolean;
    /** Whether it lies in a bed. */
    readonly sleeping: boolean;
    /** Whether it has slept for {@link DEEP_SLEEP_TICKS}. */
    readonly sleptLongEnough: boolean;
}

/** How many of a dimension's players are there to sleep, and how many of them do. */
export interface SleepCount {
    /** The players who are not spectators. */
    readonly active: number;
    /** Those of them asleep. */
    readonly sleeping: number;
}

/**
 * The players of a dimension, counted.
 * @javaSee SleepStatus.update
 */
export const sleepCountOf = (players: readonly SleepCounted[]): SleepCount => {
    const active = players.filter((player) => !player.spectator);
    return { active: active.length, sleeping: active.filter((player) => player.sleeping).length };
};

/**
 * Whether a new count is worth telling the players about: somebody is or was asleep, and the
 * count moved.
 * @javaSource SleepStatus.update
 */
export const sleepCountChanged = (before: SleepCount, after: SleepCount): boolean =>
    (before.sleeping > 0 || after.sleeping > 0) &&
    (before.active !== after.active || before.sleeping !== after.sleeping);

/**
 * How many players have to sleep for the night to pass: the `players_sleeping_percentage` share
 * of those there, rounded up, and at least one.
 * @param percentage - The game rule's value.
 * @param active - The players who are not spectators.
 * @javaSource SleepStatus.sleepersNeeded
 */
export const sleepersNeeded = (percentage: number, active: number): number =>
    Math.max(1, Math.ceil(Math.fround((active * percentage) / 100)));

/**
 * Whether enough players are asleep for the night to pass once they have slept long enough.
 * @javaSource SleepStatus.areEnoughSleeping
 */
export const enoughSleeping = (count: SleepCount, percentage: number): boolean =>
    count.sleeping >= sleepersNeeded(percentage, count.active);

/**
 * Whether enough players have slept long enough for the night to pass now.
 * @javaSource SleepStatus.areEnoughDeepSleeping
 */
export const enoughDeepSleeping = (count: SleepCount, players: readonly SleepCounted[], percentage: number): boolean =>
    players.filter((player) => player.sleptLongEnough).length >= sleepersNeeded(percentage, count.active);

/**
 * Whether the night can be slept through at all: a `players_sleeping_percentage` past 100 asks
 * for more players than there are, and the bed only sets the spawn.
 * @javaSource ServerLevel.canSleepThroughNights
 */
export const canSleepThroughNights = (percentage: number): boolean => percentage <= 100;

/** A block position. */
export interface BedBlock {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/**
 * Whether a body at `at` can reach a bed's block: within 3 blocks of its bottom center across and
 * 2 up or down.
 * @javaSource ServerPlayer.isReachableBedBlock
 */
export const reachesBedBlock = (at: { x: number; y: number; z: number }, bed: BedBlock): boolean =>
    Math.abs(at.x - (bed.x + 0.5)) <= 3 && Math.abs(at.y - bed.y) <= 2 && Math.abs(at.z - (bed.z + 0.5)) <= 3;

/** How far a monster may be from a bed, across and up or down, and still keep a player from sleeping. */
export const NOT_SAFE_REACH = { across: 8, vertical: 5 } as const;

/**
 * The box around a bed a monster keeps a player out of it from: 8 blocks across and 5 up and
 * down from the bed's bottom center.
 * @javaSee ServerPlayer.startSleepInBed
 */
export const notSafeBoxOf = (bed: BedBlock): { min: BedBlock; max: BedBlock } => ({
    min: {
        x: bed.x + 0.5 - NOT_SAFE_REACH.across,
        y: bed.y - NOT_SAFE_REACH.vertical,
        z: bed.z + 0.5 - NOT_SAFE_REACH.across
    },
    max: {
        x: bed.x + 0.5 + NOT_SAFE_REACH.across,
        y: bed.y + NOT_SAFE_REACH.vertical,
        z: bed.z + 0.5 + NOT_SAFE_REACH.across
    }
});

/**
 * The entity types whose Java class is a `Monster`, the ones a player looks for around a bed
 * before it lies down. A slime, a phantom, a ghast and a shulker are hostile but no `Monster`, so
 * they let a player sleep. `packages/parity` checks this list against the classes of the pinned
 * jar.
 * @javaSee ServerPlayer.startSleepInBed
 * @javaSee Monster.isPreventingPlayerRest
 */
export const PLAYER_REST_PREVENTERS: ReadonlySet<string> = new Set([
    'minecraft:blaze',
    'minecraft:bogged',
    'minecraft:breeze',
    'minecraft:cave_spider',
    'minecraft:creaking',
    'minecraft:creeper',
    'minecraft:drowned',
    'minecraft:elder_guardian',
    'minecraft:enderman',
    'minecraft:endermite',
    'minecraft:evoker',
    'minecraft:frostbite',
    'minecraft:giant',
    'minecraft:guardian',
    'minecraft:husk',
    'minecraft:illusioner',
    'minecraft:parched',
    'minecraft:piglin',
    'minecraft:piglin_brute',
    'minecraft:pillager',
    'minecraft:ravager',
    'minecraft:silverfish',
    'minecraft:skeleton',
    'minecraft:spider',
    'minecraft:stray',
    'minecraft:vex',
    'minecraft:vindicator',
    'minecraft:warden',
    'minecraft:witch',
    'minecraft:wither',
    'minecraft:wither_skeleton',
    'minecraft:zoglin',
    'minecraft:zombie',
    'minecraft:zombie_villager',
    'minecraft:zombified_piglin'
]);

/**
 * The one `Monster` that keeps a player from sleeping only while it is angry at that player.
 * @javaSee ZombifiedPiglin.isPreventingPlayerRest
 */
export const RESTLESS_WHEN_ANGRY = 'minecraft:zombified_piglin';

/** Why a player may not lie down in a bed, as Java's `BedSleepingProblem` names it. */
export type BedSleepingProblem = 'too_far_away' | 'obstructed' | 'not_safe' | 'not_possible_now' | 'other';

/**
 * The translation key each problem is told with, Java's. `not_possible_now` is told with the bed
 * rule's own `error_message`, and `other` with nothing.
 * @javaSee Player$BedSleepingProblem.TOO_FAR_AWAY
 */
export const BED_PROBLEM_MESSAGES: Readonly<Record<'too_far_away' | 'obstructed' | 'not_safe', string>> = {
    too_far_away: 'block.minecraft.bed.too_far_away',
    obstructed: 'block.minecraft.bed.obstructed',
    not_safe: 'block.minecraft.bed.not_safe'
};

/** What a bed someone else lies in is told with, Java's. */
export const BED_OCCUPIED_MESSAGE = 'block.minecraft.bed.occupied';

/**
 * What a player whose spawn moved is told.
 * @javaSee ServerPlayer.SPAWN_SET_MESSAGE
 */
export const SPAWN_SET_MESSAGE = 'block.minecraft.set_spawn';

/** What the players of a dimension are told while some of them sleep, Java's. */
export const SLEEP_STATUS_MESSAGES = {
    /** Enough are asleep, so the night passes once they have slept long enough. */
    skipping: 'sleep.skipping_night',
    /** How many sleep, and how many have to: `%s/%s players sleeping`. */
    counting: 'sleep.players_sleeping'
} as const;
