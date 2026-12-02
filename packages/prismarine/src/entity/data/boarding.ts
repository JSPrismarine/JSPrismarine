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
import type { EntityPosition } from '@jsprismarine/entities';
import type { RideableParams } from '@jsprismarine/entities/riding';
import { isRideableParams } from '@jsprismarine/entities/riding';

import type { DataEntity } from './DataEntity';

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
 * Where the rider at `index` of `count` sits: the seat the rideable gives that rider at that
 * count, turned with the vehicle. A seat's first coordinate runs along the vehicle's facing, as a
 * boat's two seats sit 0.2 ahead and 0.6 behind its middle, which Java's
 * `AbstractBoat.getPassengerAttachmentPoint` writes as the same offsets along its facing.
 *
 * @param vehicle - The vehicle, whose position and yaw the seat is relative to.
 * @param rideable - The vehicle's `minecraft:rideable`.
 * @param index - The rider's place in the order they got on.
 * @param count - How many ride.
 * @javaSee AbstractBoat.getPassengerAttachmentPoint
 */
export const seatPosition = (
    vehicle: DataEntity,
    rideable: RideableParams,
    index: number,
    count: number
): EntityPosition => {
    const fitting = rideable.seats.filter((seat) => seat.minRiderCount <= count && count <= seat.maxRiderCount);
    const seat = fitting[index] ?? rideable.seats[index] ?? rideable.seats[0];
    if (seat === undefined) return { ...vehicle.position };
    const [along, up, across] = seat.position;
    const radians = vehicle.body.yaw * (Math.PI / 180);
    const forward = { x: -Math.sin(radians), z: Math.cos(radians) };
    const side = { x: -forward.z, z: forward.x };
    return {
        x: vehicle.position.x + forward.x * along + side.x * across,
        y: vehicle.position.y + up,
        z: vehicle.position.z + forward.z * along + side.z * across
    };
};
