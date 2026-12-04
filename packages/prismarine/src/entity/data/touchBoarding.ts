/**
 * A boat or a minecart that touches a mob takes it on board, as Java's do.
 *
 * Java's `AbstractBoat.tick` looks for the bodies it can push in its box grown by 0.2 across and
 * shrunk by 0.01 up and down, and seats each one that fits: a living body narrower than the boat,
 * riding nothing, not in the `cannot_be_pushed_onto_boats` tag (players, fish, squid and the
 * like), while the boat has a seat free and no player sits in front. `OldMinecartBehavior`'s
 * `pushAndPickupEntities` does the same for a rideable minecart moving at 0.1 a tick or more, for
 * any pushable body that is no player, iron golem or minecart, while the cart carries nobody.
 * Either way the body gets on as `startRiding` without force does, which a body that left a
 * vehicle in the last 60 ticks may not, Java's `boardingCooldown`.
 *
 * Bedrock writes the same wish as the rideable's `pull_in_entities`, which a boat and a minecart
 * set, and the server boards only through a vehicle whose definition sets it. A camel and a
 * zombie nautilus set it too, and Java's pull in nobody, so only Java's two kinds of vehicle do.
 *
 * @javaSee AbstractBoat.tick
 * @javaSee OldMinecartBehavior.pushAndPickupEntities
 */
import type { EntityPosition } from '@jsprismarine/entities';

import type { DataEntity } from './DataEntity';
import { rideableOf } from './boarding';

/**
 * How many ticks a body that left a vehicle waits before it boards one again, which
 * `Entity.removePassenger` sets.
 *
 * @javaSee Entity.removePassenger
 */
export const BOARDING_COOLDOWN_TICKS = 60;

/**
 * The squared speed across the ground a minecart picks bodies up at, `MINECART_RIDABLE_THRESHOLD`.
 *
 * @javaSee OldMinecartBehavior.pushAndPickupEntities
 */
const MINECART_PICKUP_SPEED_SQUARED = 0.01;

/** How far a boat's or a minecart's search box grows on each side across, `inflate(0.2, …)`. */
const REACH_ACROSS = 0.2;

/** How far a boat's search box shrinks at the top and the bottom, `inflate(…, -0.01, …)`. */
const BOAT_REACH_SHRINK = 0.01;

/** The Java entity type tag of the bodies a boat never seats. */
const CANNOT_BE_PUSHED_ONTO_BOATS = 'minecraft:cannot_be_pushed_onto_boats';

/** The mob a minecart pushes instead of seating, beside players and other minecarts. */
const IRON_GOLEM = 'minecraft:iron_golem';

/** What touch boarding reads of the world and how it seats a body. */
export interface TouchBoardingHost {
    /** The game tick, which the boarding cooldown counts in. */
    gameTime(): number;
    /** Every live entity whose box meets the given box. */
    inBox(min: EntityPosition, max: EntityPosition): readonly DataEntity[];
    /** The type families of an entity's active definition. */
    familiesOf(entity: DataEntity): readonly string[];
    /** The Java entity type tags an entity's type is in. */
    tagsOf(entity: DataEntity): readonly string[];
    /** Whether a body can be pushed, Java's `isPushable`, which no player body here is. */
    isPushable(entity: DataEntity): boolean;
    /** Who rides an entity, by runtime id, in the order they got on. */
    ridersOf(id: number): readonly number[];
    /** What an entity rides, by runtime id. */
    vehicleOf(id: number): number | undefined;
    /** The player who steers a vehicle, or undefined when none does. */
    controllingPlayerOf(vehicle: DataEntity): number | undefined;
    /** Puts a body on a vehicle where its rideable has a seat for it, `startRiding` without force. */
    board(riderId: number, vehicleId: number): boolean;
}

/** The kind of Java vehicle that boards what it touches, or undefined for one that boards nothing. */
const kindOf = (vehicle: DataEntity, families: readonly string[]): 'boat' | 'minecart' | undefined => {
    if (rideableOf(vehicle)?.pullInEntities !== true) return undefined;
    if (families.includes('boat')) return 'boat';
    if (families.includes('minecart')) return 'minecart';
    return undefined;
};

/** Seats the mobs a boat or a minecart touches, and keeps the boarding cooldown of the bodies that left one. */
export class TouchBoarding {
    /** The game tick each body that left a vehicle may board one again from, by runtime id. */
    private readonly cooldowns = new Map<number, number>();

    public constructor(private readonly host: TouchBoardingHost) {}

    /**
     * Starts the boarding cooldown of a body that left a vehicle, and forgets the ones that ran out.
     *
     * @javaSee Entity.removePassenger
     */
    public left(riderId: number): void {
        const now = this.host.gameTime();
        for (const [id, until] of this.cooldowns) if (until <= now) this.cooldowns.delete(id);
        this.cooldowns.set(riderId, now + BOARDING_COOLDOWN_TICKS);
    }

    /** Whether a body's boarding cooldown still runs. */
    private coolingDown(id: number): boolean {
        const until = this.cooldowns.get(id);
        return until !== undefined && until > this.host.gameTime();
    }

    /**
     * Seats what a boat or a minecart touches this tick, as the vehicle's tick ends.
     *
     * @javaSee AbstractBoat.tick
     * @javaSee OldMinecartBehavior.pushAndPickupEntities
     */
    public tick(vehicle: DataEntity): void {
        const { host } = this;
        const families = host.familiesOf(vehicle);
        const kind = kindOf(vehicle, families);
        if (kind === undefined) return;
        if (kind === 'minecart') {
            const { x, z } = vehicle.body.velocity;
            if (x * x + z * z < MINECART_PICKUP_SPEED_SQUARED) return;
        } else if (host.controllingPlayerOf(vehicle) !== undefined) return;

        const { position } = vehicle;
        const { width, height } = vehicle.facts.box;
        const across = width / 2 + REACH_ACROSS;
        const shrink = kind === 'boat' ? BOAT_REACH_SHRINK : 0;
        const touching = host.inBox(
            { x: position.x - across, y: position.y + shrink, z: position.z - across },
            { x: position.x + across, y: position.y + height - shrink, z: position.z + across }
        );
        for (const candidate of touching) {
            if (candidate.id === vehicle.id || candidate.removed !== undefined || !host.isPushable(candidate)) continue;
            if (host.vehicleOf(vehicle.id) === candidate.id || host.vehicleOf(candidate.id) !== undefined) continue;
            if (this.coolingDown(candidate.id)) continue;
            const seats =
                kind === 'boat' ? boatSeats(vehicle, candidate, host) : minecartSeats(vehicle, candidate, host);
            if (seats) host.board(candidate.id, vehicle.id);
        }
    }
}

/**
 * Whether a boat seats a body it touches: a living one narrower than the boat, in no
 * `cannot_be_pushed_onto_boats` tag. A full boat, which `board` refuses, pushes it instead.
 *
 * @javaSee AbstractBoat.hasEnoughSpaceFor
 */
const boatSeats = (boat: DataEntity, candidate: DataEntity, host: TouchBoardingHost): boolean =>
    candidate.instance.attributes.get('health') !== undefined &&
    candidate.facts.box.width < boat.facts.box.width &&
    !host.tagsOf(candidate).includes(CANNOT_BE_PUSHED_ONTO_BOATS);

/** Whether a minecart seats a body it touches: anything but an iron golem or a minecart, while it carries nobody. */
const minecartSeats = (cart: DataEntity, candidate: DataEntity, host: TouchBoardingHost): boolean =>
    host.ridersOf(cart.id).length === 0 &&
    candidate.identifier !== IRON_GOLEM &&
    !host.familiesOf(candidate).includes('minecart');
