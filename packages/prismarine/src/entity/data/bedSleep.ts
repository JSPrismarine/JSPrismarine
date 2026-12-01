/**
 * A body lying down in a bed and getting up again, which a player and a villager share: the body is put in the bed, the bed is
 * marked occupied, and getting up stands the body beside the bed again.
 *
 * What a player adds on top, the checks before it lies down and the night it sleeps through, is
 * the world's; this is the body's half alone.
 */
import { isFullCubeShape } from '@jsprismarine/blocks/geometry';

import type { ContentBlockAccess, ContentLevelFacts, ContentPosition } from '../../content/world/adapter';
import { bedRuleOf } from '../../world/bedRule';
import { respawnBlockKind } from '../../world/RespawnPoint';
import { overworldSkyDarken } from '../../world/skyDarken';
import type { BodyBlocks } from './collision';
import type { DataEntity } from './DataEntity';
import { isSet } from './doors';

/**
 * How high a bed's mattress is, and how far above it a body lies, which together put a
 * sleeper's feet at 0.6875 above the bed's block.
 * @javaSee AbstractBedBlock.getSleepHeight
 * @javaSee LivingEntity.setPosToBed(DLnet/minecraft/core/BlockPos;)V
 */
const SLEEP_HEIGHT = 0.5625 + 0.125;

/**
 * The sky darkness from which it counts as dark outside: bright is a darkness below 4.
 * @javaSee Level.isBrightOutside
 */
const DARK_SKY = 4;

/** The eight columns around a bed's block a body can stand up in, the sides first. */
const AROUND: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
];

/** The world a body sleeps in: its blocks, and the facts of its dimension. */
export interface BedSleepWorld {
    readonly blocks: Pick<ContentBlockAccess, 'get' | 'set' | 'destroy'>;
    readonly level: Pick<ContentLevelFacts, 'hasFixedTime' | 'dayTime' | 'weather' | 'attributes'>;
}

/**
 * Whether it is dark outside in a dimension: never under a fixed clock, and otherwise once the
 * sky has darkened to 4, at night or in a thunderstorm.
 * @javaSource Level.isDarkOutside
 */
export const isDarkOutside = (level: BedSleepWorld['level']): boolean =>
    level.hasFixedTime !== true && overworldSkyDarken(level.dayTime(), level.weather()) >= DARK_SKY;

/** Whether a block is a bed of either kind, which a body may lie in. */
export const isBed = (identifier: string | undefined): boolean =>
    identifier !== undefined && respawnBlockKind(identifier) === 'bed';

/** Whether a bed is marked occupied. */
export const isBedOccupied = (world: Pick<BedSleepWorld, 'blocks'>, at: ContentPosition): boolean => {
    const block = world.blocks.get(at);
    return isBed(block?.identifier) && isSet(block?.states['occupied_bit']);
};

/**
 * The villager asleep in the bed at `bed`, if one is: Java's villager is the brain registered
 * under `minecraft:villager`, whatever identifier it spawns under here.
 * @javaSee ValidateNearbyPoi.bedIsOccupiedByVillager
 * @javaSee AbstractBedBlock.kickVillagerOutOfBed
 */
export const sleepingVillagerIn = (
    entitiesIn: (min: ContentPosition, max: ContentPosition) => readonly DataEntity[],
    bed: ContentPosition
): DataEntity | undefined =>
    entitiesIn(bed, { x: bed.x + 1, y: bed.y + 1, z: bed.z + 1 }).find(
        (entity) => entity.brainMob?.id === 'minecraft:villager' && entity.body.sleepingPos !== undefined
    );

/** A cell's collision fills it, which is what Java's `isSuffocating` asks of a block a body would stand in. */
export const suffocatesIn = (blocks: Pick<BodyBlocks, 'collisionAt'>, at: ContentPosition): boolean => {
    const shape = blocks.collisionAt(at);
    return shape !== undefined && isFullCubeShape(shape);
};

/** Writes a bed's `occupied_bit`, which its other half takes from it on the neighbor update. */
const markOccupied = (world: BedSleepWorld, at: ContentPosition, occupied: boolean): void => {
    const block = world.blocks.get(at);
    if (!isBed(block?.identifier) || block === undefined) return;
    world.blocks.set(at, { identifier: block.identifier, states: { ...block.states, occupied_bit: occupied } }, true);
};

/**
 * Lays a body down in a bed: the body goes onto the mattress at the middle of the bed's block,
 * the bed is marked occupied, the body stops, and the block is kept as where it sleeps.
 *
 * @param bed - The block the body lies in, the bed's head.
 * @returns Whether it lay down, which it does only in a bed.
 * @javaSource LivingEntity.startSleeping
 */
export const startSleeping = (world: BedSleepWorld, entity: DataEntity, bed: ContentPosition): boolean => {
    if (!isBed(world.blocks.get(bed)?.identifier)) return false;
    entity.body.position = { x: bed.x + 0.5, y: bed.y + SLEEP_HEIGHT, z: bed.z + 0.5 };
    markOccupied(world, bed, true);
    entity.body.sleepingPos = { x: bed.x, y: bed.y, z: bed.z };
    entity.body.velocity = { x: 0, y: 0, z: 0 };
    return true;
};

/**
 * Where a body getting out of a bed stands: in the first column around the bed with room for it,
 * on the floor of the bed's block, and on top of the bed when none has.
 *
 * Java searches the columns around both halves for a safe dismount, the way the bed faces first, with each block's collision shape; this keeps to
 * the head's columns and the two cells a body takes up, which is what the server's respawn beside
 * a bed reads too. Its fallback is Java's.
 * @javaSee AbstractBedBlock.findStandUpPosition
 */
export const standUpPosition = (
    blocks: Pick<BodyBlocks, 'collisionAt'>,
    bed: ContentPosition
): { x: number; y: number; z: number } => {
    for (const [dx, dz] of AROUND) {
        const feet = { x: bed.x + dx, y: bed.y, z: bed.z + dz };
        if (!suffocatesIn(blocks, feet) && !suffocatesIn(blocks, { ...feet, y: feet.y + 1 }))
            return { x: feet.x + 0.5, y: feet.y, z: feet.z + 0.5 };
    }
    // `LivingEntity.stopSleeping`'s own fallback: on top of the bed.
    return { x: bed.x + 0.5, y: bed.y + 1.1, z: bed.z + 0.5 };
};

/**
 * The yaw a body standing at `from` has looking at a bed's block, Java's turn of a sleeper
 * toward the bed it got out of.
 * @javaSee LivingEntity.stopSleeping
 */
const yawToward = (from: { x: number; z: number }, bed: ContentPosition): number => {
    const dx = bed.x + 0.5 - from.x;
    const dz = bed.z + 0.5 - from.z;
    const degrees = (Math.atan2(dz, dx) * 180) / Math.PI - 90;
    return ((((degrees + 180) % 360) + 360) % 360) - 180;
};

/**
 * Gets a body out of bed: the bed is no longer occupied, a bed whose rule breaks it when its
 * sleeper leaves breaks, and the body stands up beside the bed facing it. A bed that is gone, or
 * in a chunk that is not loaded, leaves the body where it is.
 *
 * @param blocks - The collision the body stands up against.
 * @returns Where it stood up, or undefined when it was not in bed or its bed was gone.
 * @javaSource LivingEntity.stopSleeping
 */
export const stopSleeping = (
    world: BedSleepWorld,
    blocks: Pick<BodyBlocks, 'collisionAt'>,
    entity: DataEntity
): ContentPosition | undefined => {
    const bed = entity.body.sleepingPos;
    if (bed === undefined) return undefined;
    entity.body.sleepingPos = undefined;
    const block = world.blocks.get(bed);
    if (block === undefined || !isBed(block.identifier)) return undefined;

    markOccupied(world, bed, false);
    // `AbstractBedBlock.onStopSleeping`: a straw bed in the Overworld breaks when it is left.
    if (bedRuleOf(block.identifier, world.level.attributes ?? new Map()).destroyOnLeave) world.blocks.destroy?.(bed);
    const stood = standUpPosition(blocks, bed);
    entity.body.position = stood;
    entity.body.yaw = yawToward(stood, bed);
    entity.body.pitch = 0;
    return stood;
};
