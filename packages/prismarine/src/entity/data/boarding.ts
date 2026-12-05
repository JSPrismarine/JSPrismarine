/**
 * Who may get on a vehicle, read off the vehicle's `minecraft:rideable`.
 *
 * Java decides boarding in each vehicle's `canAddPassenger` and `interact` overrides; Bedrock
 * writes the same answers as data, and the server reads the data so a pack's vehicle boards as
 * its definition says. A boat seats two and a chest boat one, as `AbstractBoat.getMaxPassengers`
 * and `AbstractChestBoat.getMaxPassengers` say, and the definitions' `seat_count` says the same.
 * A saddled pig seats a player and an unsaddled one only a baby undead, as `Pig.mobInteract`
 * checks `isSaddled` and the definitions swap the rideable's `family_types`.
 */
import type { RideableParams } from '@jsprismarine/entities/riding';
import { isRideableParams } from '@jsprismarine/entities/riding';

import type { DataEntity, RiderSeat } from './DataEntity';

/** The parsed `minecraft:rideable` an entity has now, or undefined when it carries none. */
export const rideableOf = (vehicle: DataEntity): RideableParams | undefined => {
    const params = vehicle.instance.componentParams('minecraft:rideable');
    return isRideableParams(params) ? params : undefined;
};

/** Why an entity cannot board a vehicle, or undefined when it can. */
export type BoardingRefusal = 'not rideable' | 'full' | 'family' | 'sneaking' | 'no interaction';

/**
 * Whether a rider of the given families finds a seat on a vehicle carrying `riders` already.
 *
 * @param rideable - The vehicle's `minecraft:rideable`.
 * @param riders - How many ride it now.
 * @param families - The rider's type families.
 * @returns Why it cannot, or undefined when it can.
 */
export const seatRefusal = (
    rideable: RideableParams | undefined,
    riders: number,
    families: readonly string[]
): BoardingRefusal | undefined => {
    if (rideable === undefined) return 'not rideable';
    if (riders >= rideable.seatCount) return 'full';
    if (rideable.familyTypes.length > 0 && !rideable.familyTypes.some((family) => families.includes(family)))
        return 'family';
    return undefined;
};

/**
 * Whether a player's click boards a vehicle: the rideable offers the interaction, which its
 * `interact_text` says, and a sneaking player passes it by when `crouching_skip_interact` holds,
 * as Java's `AbstractBoat.interact` and `Minecart.interact` pass when `isSecondaryUseActive`.
 *
 * @javaSee AbstractBoat.interact
 * @javaSee Minecart.interact
 */
export const clickRefusal = (
    rideable: RideableParams | undefined,
    riders: number,
    sneaking: boolean
): BoardingRefusal | undefined => {
    if (rideable === undefined) return 'not rideable';
    if (rideable.interactText === undefined) return 'no interaction';
    if (sneaking && rideable.crouchingSkipInteract) return 'sneaking';
    return seatRefusal(rideable, riders, ['player']);
};

/**
 * How far above its seat a player sits, as Bedrock Dedicated Server sends a player's seat
 * offset: a boat's seat at -0.2 is sent at 1.02001, and a saddled pig's at 0.63 at 1.85001. The
 * sum is taken in 32-bit floats, as a horse's seat at 1.1 shows: it is sent at 2.3200102, one
 * float above where the sum rounds in doubles.
 * @bdsSee ride-boat
 * @bdsSee ride-pig
 * @bdsSee ride-horse
 */
const PLAYER_SEAT_HEIGHT = 1.22001;

/**
 * The seat the rider at `index` of `count` is shown in: its offset, and the turning the seat
 * allows and gives it.
 *
 * @param rideable - The vehicle's `minecraft:rideable`.
 * @param index - The rider's place in the order they got on.
 * @param count - How many ride.
 * @param player - Whether the rider is a player.
 * @param evaluate - Evaluates a seat's Molang `rotate_rider_by` for the rider.
 */
export const riderSeatOf = (
    rideable: RideableParams,
    index: number,
    count: number,
    player: boolean,
    evaluate: (source: string) => number | undefined
): RiderSeat | undefined => {
    const fitting = rideable.seats.filter((seat) => seat.minRiderCount <= count && count <= seat.maxRiderCount);
    const seat = fitting[index] ?? rideable.seats[index] ?? rideable.seats[0];
    if (seat === undefined) return undefined;
    const [x, y, z] = seat.position;
    const rotate = seat.rotateRiderBy;
    return {
        offset: { x, y: player ? Math.fround(Math.fround(y) + Math.fround(PLAYER_SEAT_HEIGHT)) : y, z },
        lockDegrees: seat.lockRiderRotation,
        rotationDegrees: typeof rotate === 'string' ? (evaluate(rotate) ?? 0) : (rotate ?? null)
    };
};

/**
 * How far below a vehicle's passenger point a player's feet sit, Java's vehicle attachment for a
 * player, which has its legs bent over the seat.
 * @javaSource Avatar.DEFAULT_VEHICLE_ATTACHMENT
 */
const PLAYER_VEHICLE_ATTACHMENT = 0.6;

/**
 * The seat a rider forced onto a vehicle with no `minecraft:rideable` sits in, as `/ride` seats
 * one: Java's passenger point of a type that names none, the top of the vehicle's box, less the
 * rider's own vehicle attachment, and shown as every seat is. It locks no turning and turns nobody.
 *
 * @param height - The vehicle's box height.
 * @param player - Whether the rider is a player.
 * @javaSee Entity.getPassengerAttachmentPoint
 * @javaSee Entity.getVehicleAttachmentPoint
 */
export const forcedSeatOf = (height: number, player: boolean): RiderSeat => ({
    offset: { x: 0, y: height + (player ? PLAYER_SEAT_HEIGHT - PLAYER_VEHICLE_ATTACHMENT : 0), z: 0 },
    lockDegrees: 181,
    rotationDegrees: null
});

/** Whether two seats are the same, so an unchanged seat is not written again. */
export const sameSeat = (left: RiderSeat | undefined, right: RiderSeat | undefined): boolean =>
    left === right ||
    (left !== undefined &&
        right !== undefined &&
        left.offset.x === right.offset.x &&
        left.offset.y === right.offset.y &&
        left.offset.z === right.offset.z &&
        left.lockDegrees === right.lockDegrees &&
        left.rotationDegrees === right.rotationDegrees);
