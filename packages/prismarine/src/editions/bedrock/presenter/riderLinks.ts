/**
 * The `SetActorLink` changes that take a Bedrock client from the riders it was shown on a vehicle
 * to the riders the vehicle has now.
 */
import type { ActorLink } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';
import { ActorLinkType } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';

/** The link a rider in seat `index` has: the first one rides and steers, the rest are passengers. */
const linkTypeOf = (index: number): ActorLink['type'] => (index === 0 ? ActorLinkType.Riding : ActorLinkType.Passenger);

/**
 * One link between a vehicle and a rider, which Bedrock Dedicated Server sends as the rider's
 * own doing.
 * @bdsSee ride-boat
 */
const linkOf = (vehicle: bigint, rider: bigint, type: ActorLink['type']): ActorLink => ({
    targetA: vehicle,
    targetB: rider,
    type,
    immediate: false,
    passengerInitiated: true,
    vehicleAngularVelocity: 0
});

/**
 * The links that change what a client shows: a removing link for each rider that got off, then a
 * link for each rider that got on or moved between the steering seat and a passenger's.
 *
 * @param vehicle - The vehicle's runtime id.
 * @param before - The riders the client was shown, in seat order.
 * @param after - The riders now, in seat order.
 */
export const riderLinkChanges = (
    vehicle: bigint,
    before: readonly bigint[],
    after: readonly bigint[]
): readonly ActorLink[] => [
    ...before.filter((rider) => !after.includes(rider)).map((rider) => linkOf(vehicle, rider, ActorLinkType.None)),
    ...after.flatMap((rider, index) => {
        const was = before.indexOf(rider);
        return was >= 0 && linkTypeOf(was) === linkTypeOf(index) ? [] : [linkOf(vehicle, rider, linkTypeOf(index))];
    })
];
