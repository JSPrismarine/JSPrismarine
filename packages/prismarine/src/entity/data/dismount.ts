/**
 * Where a vehicle lets a rider off, as Java's `getDismountLocationForPassenger` overrides decide.
 *
 * A boat sets its rider down beside it, on the side the rider faces; a minecart tries the cells
 * around its own, in the order its motion favors; anything else, or a vehicle with no room
 * beside it, puts the rider on top of itself.
 */
import type { EntityPosition } from '@jsprismarine/entities';

import { bodyCanOccupy } from './collision';
import type { DataEntity } from './DataEntity';
import type { EntityBox } from './facts';
import type { EntityBlockView } from './navigationView';

/** The block reads a dismount needs. */
export type DismountWorld = Pick<EntityBlockView, 'collisionAt' | 'blockAt' | 'isWater'>;

/** `Mth.SQRT_OF_TWO`, as a float. */
const SQRT_OF_TWO = Math.fround(Math.SQRT2);

/**
 * The offset that takes a rider clear of its vehicle's side, toward where it faces: Java's
 * `Entity.getCollisionHorizontalEscapeVector`.
 *
 * @param vehicleWidth - The vehicle's width, in blocks.
 * @param riderWidth - The rider's width, in blocks.
 * @param yaw - Where the rider faces, in degrees.
 * @javaSource Entity.getCollisionHorizontalEscapeVector
 */
export const escapeVector = (vehicleWidth: number, riderWidth: number, yaw: number): EntityPosition => {
    const reach = (vehicleWidth + riderWidth + 1.0e-5) / 2;
    const radians = yaw * (Math.PI / 180);
    const x = -Math.sin(radians);
    const z = Math.cos(radians);
    const longest = Math.max(Math.abs(x), Math.abs(z));
    return { x: (x * reach) / longest, y: 0, z: (z * reach) / longest };
};

/**
 * The height of a cell's floor, as Java's `BlockGetter.getBlockFloorHeight` reads it: the top of
 * the cell's own boxes, or, for an empty cell, how far the block below reaches into it, which is
 * no floor at all below a full block's height.
 *
 * @javaSee BlockGetter.getBlockFloorHeight(Lnet/minecraft/world/phys/shapes/VoxelShape;Ljava/util/function/Supplier;)D
 */
export const floorHeight = (world: DismountWorld, cell: EntityPosition): number => {
    const top = (boxes: ReturnType<DismountWorld['collisionAt']>): number | undefined =>
        boxes === undefined || boxes.length === 0 ? undefined : Math.max(...boxes.map((box) => box[4]));
    const own = top(world.collisionAt(cell));
    if (own !== undefined) return own;
    const below = top(world.collisionAt({ x: cell.x, y: cell.y - 1, z: cell.z })) ?? 0;
    return below >= 1 ? below - 1 : Number.NEGATIVE_INFINITY;
};

/**
 * A floor a rider can stand on: one there at all, and lower than a full block.
 *
 * @javaSource DismountHelper.isBlockFloorValid
 */
const validFloor = (height: number): boolean => Number.isFinite(height) && height < 1;

/**
 * The top of a vehicle, which is where a vehicle with no rule of its own puts a rider.
 *
 * @javaSource Entity.getDismountLocationForPassenger
 */
const onTop = (vehicle: DataEntity): EntityPosition => ({
    x: vehicle.position.x,
    y: vehicle.position.y + vehicle.facts.box.height,
    z: vehicle.position.z
});

/**
 * Where a boat lets its rider off: beside it, on the side the rider faces, standing on the floor
 * of the cell there or the one below, unless that cell is water.
 *
 * @javaSource AbstractBoat.getDismountLocationForPassenger
 */
const besideBoat = (vehicle: DataEntity, yaw: number, box: EntityBox, world: DismountWorld): EntityPosition => {
    const escape = escapeVector(vehicle.facts.box.width * SQRT_OF_TWO, box.width, yaw);
    const x = vehicle.position.x + escape.x;
    const z = vehicle.position.z + escape.z;
    const cell = {
        x: Math.floor(x),
        y: Math.floor(vehicle.position.y + vehicle.facts.box.height),
        z: Math.floor(z)
    };
    const below = { ...cell, y: cell.y - 1 };
    if (!world.isWater(below)) {
        const candidates: EntityPosition[] = [];
        const floor = floorHeight(world, cell);
        if (validFloor(floor)) candidates.push({ x, y: cell.y + floor, z });
        const floorBelow = floorHeight(world, below);
        if (validFloor(floorBelow)) candidates.push({ x, y: below.y + floorBelow, z });
        for (const at of candidates) if (bodyCanOccupy(at, box, world)) return at;
    }
    return onTop(vehicle);
};

/**
 * The cells around a minecart's own, nearest first, in the order Java's
 * `DismountHelper.offsetsForDirection` lists them for a cart facing `yaw`: the two sides, then
 * the corners behind, then the cells behind and ahead, then the corners ahead.
 *
 * @javaSee DismountHelper.offsetsForDirection
 */
const offsetsAround = (yaw: number): readonly (readonly [number, number])[] => {
    const radians = yaw * (Math.PI / 180);
    const forward: readonly [number, number] = [Math.round(-Math.sin(radians)), Math.round(Math.cos(radians))];
    const [fx, fz] = forward;
    const right: readonly [number, number] = [-fz, fx];
    const [rx, rz] = right;
    const left: readonly [number, number] = [fz, -fx];
    const [lx, lz] = left;
    return [
        left,
        right,
        [lx - fx, lz - fz],
        [rx - fx, rz - fz],
        [-fx, -fz],
        [fx, fz],
        [lx + fx, lz + fz],
        [rx + fx, rz + fz]
    ];
};

/**
 * Where a minecart lets its rider off: the first cell around its own, at the cart's height or a
 * block above or below, where the rider stands on a floor and fits.
 *
 * @javaSee AbstractMinecart.getDismountLocationForPassenger
 */
const besideMinecart = (vehicle: DataEntity, box: EntityBox, world: DismountWorld): EntityPosition => {
    const base = {
        x: Math.floor(vehicle.position.x),
        y: Math.floor(vehicle.position.y),
        z: Math.floor(vehicle.position.z)
    };
    for (const [dx, dz] of offsetsAround(vehicle.body.yaw)) {
        for (const dy of [0, 1, -1]) {
            const cell = { x: base.x + dx, y: base.y + dy, z: base.z + dz };
            const floor = floorHeight(world, cell);
            if (!validFloor(floor)) continue;
            const at = { x: cell.x + 0.5, y: cell.y + floor, z: cell.z + 0.5 };
            if (bodyCanOccupy(at, box, world)) return at;
        }
    }
    return onTop(vehicle);
};

/**
 * Where a vehicle lets a rider off.
 *
 * @param vehicle - The vehicle.
 * @param families - The vehicle's type families, which tell a boat and a minecart apart.
 * @param yaw - Where the rider faces, in degrees.
 * @param box - The rider's collision box.
 * @param world - The blocks around.
 */
export const dismountLocation = (
    vehicle: DataEntity,
    families: readonly string[],
    yaw: number,
    box: EntityBox,
    world: DismountWorld
): EntityPosition => {
    if (families.includes('boat')) return besideBoat(vehicle, yaw, box, world);
    if (families.includes('minecart')) return besideMinecart(vehicle, box, world);
    return onTop(vehicle);
};
