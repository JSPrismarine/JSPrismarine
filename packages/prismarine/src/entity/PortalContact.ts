import type { Vector3 } from '@jsprismarine/math';

import type { PortalBlockRef } from '../world/portal/DimensionTravel';

/**
 * How many consecutive ticks inside a nether portal a traveler waits before it goes through.
 *
 * Java's `NetherPortalBlock.getPortalTransitionTime` returns 0 for anything that is not a player
 * and, for a player, the `players_nether_portal_default_delay` game rule (80) or
 * `players_nether_portal_creative_delay` (0) when the player is in creative. Bedrock's "one tick
 * in creative" is the same thing seen from the client.
 *
 * @javaSource NetherPortalBlock.getPortalTransitionTime
 */
export const PORTAL_TRANSITION_TICKS = {
    /** A player in survival, adventure or spectator mode: four seconds. */
    player: 80,
    /** A creative player: goes through on the first contact tick. */
    creative: 0,
    /** An item, a mob, a projectile: goes through on the first contact tick. */
    other: 0
} as const;

/**
 * How long an entity refuses portals after a dimension change.
 *
 * Java's `Entity.getDimensionChangingDelay` is 300 ticks, and `Player` and `VehicleEntity`
 * return 10 instead, so a mob waits fifteen seconds and a player half a second. An entity a
 * player rides in front of takes the player's delay: see {@link dimensionChangingDelayOf}.
 *
 * @javaSource Entity.getDimensionChangingDelay
 */
export const PORTAL_COOLDOWN_TICKS = {
    /** Fifteen seconds, which is what Bedrock writes to `PortalCooldown` on arrival. */
    entity: 300,
    /** Half a second, long enough to step out of the arrival portal. */
    player: 10
} as const;

/**
 * How long an entity that is not a player refuses portals after a dimension change: a boat, a
 * raft or a minecart, Java's `VehicleEntity`, and an entity whose first rider is a player wait a
 * player's half second, and anything else fifteen seconds.
 *
 * @param traveler - Whether the entity is a boat, a raft or a minecart, and whether a player
 *   rides it in front.
 * @javaSee VehicleEntity.getDimensionChangingDelay
 * @javaSee Entity.getDimensionChangingDelay
 */
export const dimensionChangingDelayOf = (traveler: {
    readonly vehicle: boolean;
    readonly playerInFront: boolean;
}): number =>
    traveler.vehicle || traveler.playerInFront ? PORTAL_COOLDOWN_TICKS.player : PORTAL_COOLDOWN_TICKS.entity;

/** A portal cooldown as it is held: whole ticks, never below zero. */
export const portalCooldownOf = (ticks: number): number => Math.max(0, Math.floor(ticks));

/** How much `portalTime` drops for every tick spent outside the portal. */
const DECAY_PER_TICK = 4;

/**
 * One entity's running contact with a portal, as Java's `PortalProcessor` keeps it.
 *
 * The world calls {@link PortalContact.touch} on every tick the entity's box overlaps a portal
 * block, and the entity calls {@link PortalContact.tick} once per tick from its own update.
 * The time inside climbs by one per touched tick and drops by four per tick outside, so a
 * player who steps out and back in does not start over, and the entity drops the contact once
 * {@link PortalContact.hasExpired} says the time has run back down to zero.
 */
export class PortalContact {
    private portalTime = 0;
    private insideThisTick = false;
    private entryPosition: Vector3;
    private portal: PortalBlockRef | undefined;

    /**
     * @param entryPosition - Where the entity stood when it first touched the portal.
     */
    public constructor(entryPosition: Vector3) {
        this.entryPosition = entryPosition;
    }

    /**
     * Records that the entity overlaps a portal block on the current tick.
     *
     * Several touches in one tick count once. The position is kept so the trip can be resolved
     * from where the entity stood, not from where it was when the contact began.
     *
     * @param portal - The portal block the entity overlaps, which the trip is resolved from
     * once the timer runs out. A touch without one leaves the last known block in place.
     */
    public touch(entryPosition: Vector3, portal?: PortalBlockRef): void {
        this.insideThisTick = true;
        this.entryPosition = entryPosition;
        if (portal !== undefined) this.portal = portal;
    }

    /**
     * Advances the contact by one tick.
     *
     * @param delayTicks - Ticks inside the portal before the trip starts, from
     * {@link PORTAL_TRANSITION_TICKS}. Zero fires on the first tick.
     * @returns `true` when the time inside has reached `delayTicks` this tick.
     */
    public tick(delayTicks: number): boolean {
        if (this.insideThisTick) {
            this.insideThisTick = false;
            this.portalTime += 1;
            return this.portalTime >= delayTicks;
        }

        this.portalTime = Math.max(this.portalTime - DECAY_PER_TICK, 0);
        return false;
    }

    /**
     * Whether the time inside has run back down to zero, so the contact can be dropped.
     */
    public hasExpired(): boolean {
        return this.portalTime <= 0;
    }

    /** Ticks accumulated inside the portal, after decay. */
    public getPortalTime(): number {
        return this.portalTime;
    }

    /** Where the entity most recently stood in the portal. */
    public getEntryPosition(): Vector3 {
        return this.entryPosition;
    }

    /** The portal block the entity most recently overlapped, or undefined when no touch named one. */
    public getPortal(): PortalBlockRef | undefined {
        return this.portal;
    }

    /**
     * Captures the contact as it is now, for the undo of a unit that advances it, since the change
     * log does not carry it.
     *
     * @returns What puts the contact back as it was.
     */
    public restorer(): () => void {
        const { portalTime, insideThisTick, entryPosition, portal } = this;
        return () => {
            this.portalTime = portalTime;
            this.insideThisTick = insideThisTick;
            this.entryPosition = entryPosition;
            this.portal = portal;
        };
    }
}
