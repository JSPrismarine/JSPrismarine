/**
 * A storm's lightning, Java's `ServerLevel.tickThunder`.
 *
 * While it rains and thunders, each chunk the world ticks rolls one in 100000 a tick for a strike.
 * The bolt lands on the highest block in a random column of the chunk that blocks motion, or on a
 * living entity under open sky within three blocks of that column, and only where the rain falls.
 * On a strike a roll against the place's regional difficulty, one in a hundred per point, makes
 * it a skeleton horse trap instead: a visual bolt over a horse that springs when a player comes
 * near, unless the bolt hit a lightning rod.
 *
 * @javaSource ServerLevel.tickThunder
 * @javaSource ServerLevel.findLightningTargetAround
 */
import type { RandomSource } from '@jsprismarine/predicates';

import type { ContentPosition } from '../content/world/adapter';

/** The odds of a strike in one chunk on one stormy tick, `ServerLevel.tickThunder`'s 100000. */
export const THUNDER_ODDS = 100_000;

/** How far beside the struck column a living entity draws the bolt, the box's `inflate(3)`. */
const ENTITY_REACH = 3;

/** How far a lightning rod draws a bolt, `ServerLevel.findLightningRod`'s 128. */
export const LIGHTNING_ROD_REACH = 128;

/** What a storm reads of the world, and the two things a strike does to it. */
export interface ThunderWorld {
    readonly random: RandomSource;
    /** Whether it rains and thunders, `Level.isRaining` and `Level.isThundering`. */
    thundering(): boolean;
    /** The lowest block y of the dimension, `Level.getMinY`. */
    minY(): number;
    /** One past the highest block y of the dimension, `Level.getMaxY` plus one. */
    maxY(): number;
    /**
     * The `MOTION_BLOCKING` heightmap: one above the highest block in a column that blocks motion
     * or holds a fluid, and the dimension's floor less one in an empty column.
     */
    motionBlockingY(x: number, z: number): number;
    /**
     * The closest lightning rod within {@link LIGHTNING_ROD_REACH} blocks that is the highest
     * block of its column, `ServerLevel.findLightningRod`.
     */
    lightningRodNear(at: ContentPosition): ContentPosition | undefined;
    /** The block positions of the living entities under open sky in a box, `canSeeSky` at each. */
    livingUnderSky(min: ContentPosition, max: ContentPosition): readonly ContentPosition[];
    /** Whether rain falls on a block, `Level.isRainingAt`. */
    isRainingAt(at: ContentPosition): boolean;
    /** `DifficultyInstance.getEffectiveDifficulty` at a block. */
    regionalDifficulty(at: ContentPosition): number;
    /** Whether the `spawnMobs` game rule holds. */
    spawnsMobs(): boolean;
    /** Whether a block is in the `minecraft:lightning_rods` tag. */
    isLightningRod(at: ContentPosition): boolean;
    /** Spawns a skeleton horse trap standing at a block's corner, where Java's `setPos` puts it. */
    spawnSkeletonTrap(at: ContentPosition): void;
    /** Spawns a lightning bolt on the middle of a block's floor, a flash and nothing more when `visualOnly`. */
    spawnLightning(at: ContentPosition, visualOnly: boolean): void;
}

/**
 * Where a bolt that falls on a column lands: on the closest lightning rod within 128 blocks of the
 * column's top that nothing stands over, or else the column's motion-blocking top unless a living
 * entity under open sky stands within three blocks of the column at any height, when it is a
 * random one of those. An empty column's bolt lands two above the floor.
 *
 * @javaSource ServerLevel.findLightningTargetAround
 */
const lightningTargetAround = (world: ThunderWorld, x: number, z: number): ContentPosition => {
    const top = { x, y: world.motionBlockingY(x, z), z };
    const rod = world.lightningRodNear(top);
    if (rod !== undefined) return { ...rod, y: rod.y + 1 };
    const living = world.livingUnderSky(
        { x: x - ENTITY_REACH, y: top.y - ENTITY_REACH, z: z - ENTITY_REACH },
        { x: x + 1 + ENTITY_REACH, y: world.maxY() + 1 + ENTITY_REACH, z: z + 1 + ENTITY_REACH }
    );
    if (living.length > 0) return living[world.random.nextInt(living.length)] ?? top;
    if (top.y === world.minY() - 1) return { ...top, y: top.y + 2 };
    return top;
};

/**
 * Rolls one chunk's storm for one tick, and strikes when the roll comes up.
 *
 * @returns Whether a bolt struck.
 */
export const tickThunder = (world: ThunderWorld, chunkX: number, chunkZ: number): boolean => {
    if (!world.thundering() || world.random.nextInt(THUNDER_ODDS) !== 0) return false;
    // Java draws the column from the random tick generator, `getBlockRandomPos`; this draws it from
    // the level's, which only changes which column a strike that has already happened picks.
    const x = chunkX * 16 + world.random.nextInt(16);
    const z = chunkZ * 16 + world.random.nextInt(16);
    const at = lightningTargetAround(world, x, z);
    if (!world.isRainingAt(at)) return false;

    const trap =
        world.spawnsMobs() &&
        world.random.nextFloat() < world.regionalDifficulty(at) * 0.01 &&
        !world.isLightningRod({ ...at, y: at.y - 1 });
    if (trap) world.spawnSkeletonTrap(at);
    world.spawnLightning(at, trap);
    return true;
};
