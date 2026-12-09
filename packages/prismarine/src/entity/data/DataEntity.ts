/**
 * One live data-driven entity: a type reference plus component state.
 *
 * What used to be a subclass per species is a reference to a resolved
 * `EntityType` and an `EntityInstance` holding the components that are active
 * now. A zombie differs from a cow in what its definition says, not in what
 * class it is, so this file is the only entity "class" the data-driven path
 * has.
 *
 * The body is split out of the entity because the actuator the goals drive has
 * to exist before the `EntityInstance` does: a goal component builds its
 * `GoalSupport` while the instance is being constructed, and that reads the
 * actuator straight away. So a {@link MobBody} is made first, the actuator
 * wraps it, and the entity is the pair.
 */
import type { EntityInstance, EntityPosition } from '@jsprismarine/entities';
import { isRecord } from '@jsprismarine/entities';
import { hypot3 } from '@jsprismarine/math';
import type { Brain, BrainMobDefinition } from '@jsprismarine/entity-brains';
import type { SchoolMembership } from '@jsprismarine/entity-goals/world';
import { randomUUID } from 'node:crypto';

import type { ServerContent } from '../../content/ServerContent';
import { EntityInventory, mobLayout } from '../../inventory/EntityInventory';
import type { InventoryContainer, MobInventoryContainer } from '../../inventory/EntityInventory';
import { slotCountOf } from '../../inventory/ItemContainer';
import type { Item } from '../../item/Item';
import type { SlotValue } from '../../inventory/slotLog';
import type { PlainData } from '../../world/changelog/PlainData';
import { samePlain } from '../../world/changelog/PlainData';
import { DamageLog } from './damageLog';
import type { StatusEffect } from '../StatusEffect';
import { movementWithEffects } from '../movementEffects';
import type { MobEquipmentSlot } from '../equipment';
import { MOB_EQUIPMENT_SLOTS } from '../equipment';
import type { EntityFacts } from './facts';
import { liveFactsOf } from './facts';
import { moveOnAxis, stepUp } from './collision';
import { ObservedMap, ObservedSet, WatchedSet } from './observedCollections';
import { entityEyePosition } from './position';
import { walkStride } from './travel';

/** How close to its destination an entity has to be to have arrived, in blocks. */
const ARRIVAL_RADIUS = 0.25;

/** How many ticks of no progress make a walk stuck, which is what a brain reads. */
const STUCK_TICKS = 100;

/**
 * How high a walker's feet rise over a ledge without jumping, Java's default `step_height`
 * attribute: a slab, a carpet or a two-layer snow cover is walked onto, a full block is jumped.
 */
const MAX_UP_STEP = 0.6;

/** How far apart two positions may be and still count as the same, in blocks. */
const MOVEMENT_EPSILON = 1e-6;

/** Below this many blocks per tick an impulse has spent itself, so the body stops. */
const IMPULSE_FLOOR = 0.003;

/** The movement rules the world supplies when a body takes its step. */
export interface MobBodyStepOptions {
    /** Whether this entity's active navigation may move freely on the vertical axis. */
    readonly allowVertical: boolean;
    /** Whether the active navigation component permits a jump. */
    readonly canJump: boolean;
    /** The height of one step the entity may jump, in blocks. */
    readonly stepHeight: number;
    /**
     * How high the entity's feet rise over a ledge without a jump, Java's `step_height`
     * attribute for its type. Absent means `MAX_UP_STEP`, Java's default.
     */
    readonly maxUpStep?: number;
    /**
     * The share of this tick's walk a block the body is stuck in lets through, Java's
     * `Entity.stuckSpeedMultiplier`: a cobweb's 0.25. Absent when nothing holds the body.
     */
    readonly stuckSpeed?: number;
    /** The farthest the step may take the body down, Java's 0.15 for a body in a ladder. Absent means no limit. */
    readonly maxDescent?: number;
    /** Whether the entity's collision box fits at the proposed position. */
    readonly canOccupy: (position: EntityPosition) => boolean;
    /** The Java friction of the block under the entity, which a walk on land accelerates against. */
    readonly groundFriction: number;
    /**
     * The block speed factor under the entity, Java's `Entity.getBlockSpeedFactor`. Absent means 1.
     *
     * @javaSee Entity.getBlockSpeedFactor
     */
    readonly speedFactor?: number;
    /**
     * Where a body standing at a waypoint has its feet. A path waypoint sits on top of the cell
     * below it, and a slab or a carpet there holds the feet lower than that.
     */
    readonly floorAt?: (waypoint: EntityPosition) => number;
    /**
     * Draws how many ticks the entity waits on the ground before its next hop, for a mob that
     * moves by hopping, as `minecraft:movement.jump` does. Absent for a mob that walks.
     */
    readonly nextHopDelay?: () => number;
    /**
     * The most degrees the entity's move control turns its body toward the waypoint in one
     * tick, 90 for Java's `MoveControl`. A walker that has to turn further walks along the
     * heading it reached, as Java's travel moves a mob along its body's facing. Absent turns the
     * entity at once.
     */
    readonly maxTurn?: number;
    /**
     * The share of the remaining turn toward the waypoint the body takes each tick, for a mob
     * that eases its own body rather than having a move control turn it: Java's `Squid.aiStep`
     * eases a tenth of the way. The mob moves toward the waypoint whatever it faces. Takes
     * precedence over {@link MobBodyStepOptions.maxTurn}.
     *
     * @javaSee Squid.aiStep
     */
    readonly turnShare?: number;
}

/** An angle in degrees, wrapped into the half-open range -180 to 180. */
const wrapDegrees = (degrees: number): number => {
    const wrapped = degrees % 360;
    if (wrapped >= 180) return wrapped - 360;
    if (wrapped < -180) return wrapped + 360;
    return wrapped;
};

/** The yaw that faces from one position toward another across the ground, in degrees. */
const yawToward = (from: EntityPosition, to: EntityPosition): number =>
    (Math.atan2(to.z - from.z, to.x - from.x) * 180) / Math.PI - 90;

/**
 * Turns from one heading toward another by at most `maxTurn` degrees, as Java's
 * `MoveControl.rotlerp` does. A turn that fits lands on the target exactly.
 */
const turnToward = (from: number, to: number, maxTurn: number): number => {
    const change = wrapDegrees(to - from);
    if (Math.abs(change) <= maxTurn) return to;
    return wrapDegrees(from + Math.sign(change) * maxTurn);
};

/**
 * The most degrees a walking mob's head turns from its body, Java's `Mob.getMaxHeadYRot`.
 *
 * @javaSource Mob.getMaxHeadYRot
 */
const MAX_HEAD_TURN = 75;

/** Java's default jump power for an entity without a jump component or attribute. */
const DEFAULT_JUMP_POWER = 0.42;

/**
 * Java's `LivingEntity.jumpInLiquid` upward impulse, in blocks per tick.
 *
 * @javaSource LivingEntity.jumpInLiquid
 */
const FLUID_JUMP_IMPULSE = 0.04;

/**
 * Where a rider sits on its vehicle, as a Bedrock client is shown it: the offset from the
 * vehicle, and how far the rider may turn from the seat's facing and is turned by it.
 */
export type RiderSeat = {
    readonly offset: { readonly x: number; readonly y: number; readonly z: number };
    /** `lock_rider_rotation`, in degrees; 181 locks nothing. */
    readonly lockDegrees: number;
    /** `rotate_rider_by` for this rider, in degrees, or null for a seat that turns nobody. */
    readonly rotationDegrees: number | null;
};

/**
 * The body fields a save or a replay digest reads, each held once and written through one
 * setter that reports the change ({@link MobBody.onWrite}).
 */
export interface LoggedBodyState {
    position: EntityPosition;
    yaw: number;
    /** Where the head faces, in degrees, which a look turns apart from the body: Java's `yHeadRot`. */
    headYaw: number;
    pitch: number;
    velocity: EntityPosition;
    nameTag: string | undefined;
    color: number | undefined;
    home: EntityPosition | undefined;
    ownerIdentity: string | undefined;
    curedBy: string | undefined;
    sitting: boolean;
    sleeping: boolean;
    loveTicks: number;
    breedCooldown: number;
    beamTarget: EntityPosition | undefined;
    /** The bed a body lies in, or undefined while it is up: see {@link DataEntity.sleepingPos}. */
    sleepingPos: EntityPosition | undefined;
    showBottom: boolean | undefined;
    canPickUpLoot: boolean | undefined;
    invulnerable: boolean;
    /** Whether the entity makes no sound: see {@link MobBody.silent}. */
    silent: boolean;
    fuseTicks: number | undefined;
    /** A trader's level, from zero, or undefined for an entity that has not drawn offers. */
    tradeTier: number | undefined;
    fireTicks: number;
    /** Ticks since the entity died, Java's `DeathTime`; 0 while it lives. */
    deathTime: number;
    /** The online owner's runtime id, or undefined while its owner is offline or absent. */
    owner: number | undefined;
    /** The status effect clock, as its reading at one update ({@link StatusEffectClock}). */
    statusEffectClock: StatusEffectClock | undefined;
    /**
     * The actor record tags this server does not model, as network NBT bytes, which the next save
     * writes back, such as the actor's `UniqueID`.
     */
    actorTags: Uint8Array | undefined;
    projectileAge: number;
    projectileStuck: boolean;
    /**
     * How many times the server has moved the entity instantly ({@link MobBody.teleportTo}). Only a
     * change is read: a tick that writes it tells clients to snap to the entity's new place
     * instead of gliding there.
     */
    teleports: number;
    /**
     * How many slots the `inventory` container has, which the active `minecraft:inventory`
     * decides. Logged so that undoing a shrink gives the slots back before the slot entries that
     * emptied them are written back into them.
     */
    inventorySize: number;
    /** The seat a rider sits in, as its last vehicle placed it, or undefined for one that never rode. */
    seat: RiderSeat | undefined;
    /** Which paddles a boat's controller rows with, as `riding.ts`'s paddle bits. */
    paddles: number;
    /**
     * How many more ticks a horse stands on its hind legs; 0 while it does not.
     * @javaSee AbstractHorse.standCounter
     */
    standTicks: number;
    /**
     * Whether a camel dashes.
     * @javaSee Camel.DASH
     */
    dashing: boolean;
    /**
     * How many ticks until a camel can dash again.
     * @javaSee Camel.dashCooldown
     */
    dashCooldown: number;
    /** The player steering this vehicle, whose client moves it, or undefined while none does. */
    steeredBy: number | undefined;
}

/**
 * How many ticks an entity's status effects have been ticked, which is the clock of an effect
 * that never runs out, logged as its reading at one update: `age` at the update of tick `tick`,
 * and one more for each tick since while the updates run tick after tick. So it is written at
 * the entity's first update and after a gap, and not every tick.
 */
export type StatusEffectClock = { readonly age: number; readonly tick: number };

/**
 * The conditions a client is shown, out of the many a body keeps: being in water, which a
 * swimming mob's metadata shows, and standing on the ground, which a move carries.
 */
export const SHOWN_CONDITIONS = ['in_water', 'on_ground'] as const;

/** One of {@link SHOWN_CONDITIONS}. */
export type ShownCondition = (typeof SHOWN_CONDITIONS)[number];

/** The logged field of a shown condition, which holds whether the body has it. */
export const conditionField = (condition: ShownCondition): `condition:${ShownCondition}` => `condition:${condition}`;

/** The name of one {@link LoggedBodyState} field, or of a collection the body reports. */
export type LoggedBodyField =
    keyof LoggedBodyState | 'tags' | 'statusEffects' | 'equipmentInventorySlots' | `condition:${ShownCondition}`;

/** What {@link MobBody.onWrite} receives: one field, with its value before and after a change. */
export type BodyWriteObserver = (field: LoggedBodyField, before: unknown, after: unknown) => void;

/** What {@link MobBody.onSlotWrite} receives: one slot the body carries, with its value before and after. */
export type BodySlotObserver = (
    container: InventoryContainer,
    slot: number,
    before: SlotValue,
    after: SlotValue
) => void;

/**
 * Whether two values of a logged field are the same, comparing positions by coordinates, and
 * numbers with `Object.is`, so a zero that changes sign is a change.
 */
const sameValue = (left: unknown, right: unknown): boolean => {
    if (Object.is(left, right)) return true;
    if (!isRecord(left) || !isRecord(right)) return false;
    return (
        typeof left['x'] === 'number' &&
        Object.is(left['x'], right['x']) &&
        Object.is(left['y'], right['y']) &&
        Object.is(left['z'], right['z']) &&
        Object.keys(left).length === 3 &&
        Object.keys(right).length === 3
    );
};

/**
 * Everything about a live entity that exists before its components do.
 *
 * The split is forced rather than chosen: a goal component builds its
 * `GoalSupport` while the `EntityInstance` is being constructed, and that
 * support reads the actuator and the goal world there and then. So everything
 * those two seams touch has to exist first, which is where it is - the
 * position, the walk, the attack target, the home and the carried item.
 *
 * Both AI systems drive this one object: `EntityActuator` for the goals and
 * `BrainNavigation` for the brains. The camel and the happy ghast run both,
 * and they have to agree about where the entity is.
 */
export class MobBody {
    /**
     * Told whenever the entity moves, so an index over positions can keep up.
     *
     * `EntityRuntime` sets it to refile the body in its spatial index.
     * An accessor rather than a field because the index is wrong the instant
     * it misses a move, and there are five places that write a position: the
     * walk, the impulse, a knockback, a teleport and being carried.
     */
    public onMove: (() => void) | undefined;

    /**
     * Told about every change to a field a save or a digest reads, with the value before and
     * after it.
     *
     * `EntityRuntime` sets it to append the change to the world's change log. A write
     * that leaves a field as it was is not reported, and a position is compared by its
     * coordinates.
     */
    public onWrite: BodyWriteObserver | undefined;

    /**
     * Takes the impulses aimed at a body whose client owns its movement, such as a player's.
     *
     * Set by `EntityRuntime` for those bodies only. The server cannot move such a body, so
     * {@link MobBody.push} hands the impulse here, where it becomes an occurrence replication
     * sends to the client, and the body's velocity stays as it was.
     */
    public onImpulse: ((impulse: EntityPosition) => void) | undefined;

    /**
     * Told by {@link MobBody.needsSync}. `EntityRuntime` sets it so replication sends the entity's
     * movement on this tick rather than at its next update interval.
     */
    public onNeedsSync: (() => void) | undefined;

    /**
     * Has the body's movement sent on this tick rather than at its next update interval: Java's
     * `Entity.needsSync`, which a jump, a knockback or a push sets, and a dropped stack whose speed
     * changed sharply, as when it lands.
     *
     * @javaSee Entity.needsSync
     */
    public needsSync(): void {
        this.onNeedsSync?.();
    }

    /**
     * The block jump factor where the body stands, Java's `Entity.getBlockJumpFactor`: 0.5 on
     * honey, 1 elsewhere. `EntityRuntime` sets it to read the world.
     *
     * @javaSee Entity.getBlockJumpFactor
     */
    public blockJumpFactor: () => number = () => 1;

    /**
     * The boolean facts a brain reads off the body, such as `on_ground` or `aggressive`. The
     * {@link SHOWN_CONDITIONS} are logged.
     */
    public readonly conditions = new WatchedSet<string>(SHOWN_CONDITIONS);

    /** The entity's dynamic string tags, shared with `/tag` and `has_tag` filters. */
    public readonly tags = new ObservedSet<string>();

    /** The entity's active status effects, which its store actor shows clients. */
    public readonly statusEffects = new ObservedMap<string, StatusEffect>();

    /** Who the entity is fighting, by runtime id, or undefined when it is fighting nobody. */
    public target: number | undefined;

    /** The fields a save reads, each behind an accessor below that reports its changes. */
    private readonly logged: LoggedBodyState;

    /** Set while {@link MobBody.restore} writes, which keeps the side effects of a setter from running. */
    private restoring = false;

    /** Where the entity faces, in degrees. */
    public get yaw(): number {
        return this.logged.yaw;
    }

    public set yaw(yaw: number) {
        this.write('yaw', yaw);
        // Whatever turns the body turns the head with it, unless a look turned the head this tick.
        if (!this.looked) this.write('headYaw', yaw);
    }

    /**
     * Where the entity's head faces, in degrees, Java's `yHeadRot`. A look turns it; the body's
     * {@link MobBody.yaw} is what the walk steers, and the head stays within
     * {@link MAX_HEAD_TURN} of it while the body walks.
     */
    public get headYaw(): number {
        return this.logged.headYaw;
    }

    public set headYaw(headYaw: number) {
        this.write('headYaw', headYaw);
    }

    /** The entity's head pitch, in degrees. */
    public get pitch(): number {
        return this.logged.pitch;
    }

    public set pitch(pitch: number) {
        this.write('pitch', pitch);
    }

    /** The custom name set by an accepted name tag. */
    public get nameTag(): string | undefined {
        return this.logged.nameTag;
    }

    public set nameTag(nameTag: string | undefined) {
        this.write('nameTag', nameTag);
    }

    /** The palette color set by an accepted dye, overriding `minecraft:color` from the definition. */
    public get color(): number | undefined {
        return this.logged.color;
    }

    public set color(color: number | undefined) {
        this.write('color', color);
    }

    /** Ticks remaining on an active `minecraft:explode` fuse, if this component is lit. */
    public get fuseTicks(): number | undefined {
        return this.logged.fuseTicks;
    }

    public set fuseTicks(fuseTicks: number | undefined) {
        this.write('fuseTicks', fuseTicks);
    }

    /**
     * A trader's level, from zero for a novice, which a villager's badge shows, or undefined for an
     * entity that has drawn no offers.
     */
    public get tradeTier(): number | undefined {
        return this.logged.tradeTier;
    }

    public set tradeTier(tradeTier: number | undefined) {
        this.write('tradeTier', tradeTier);
    }

    /**
     * The block an end crystal's beam points at, or undefined for no beam.
     *
     * Sent to the client as the `BLOCK_TARGET` actor data. The client treats the zero
     * position the same as an absent key, so clearing a beam it has already seen means
     * writing `{ x: 0, y: 0, z: 0 }` rather than undefined.
     */
    public get beamTarget(): EntityPosition | undefined {
        return this.logged.beamTarget;
    }

    public set beamTarget(beamTarget: EntityPosition | undefined) {
        this.write('beamTarget', beamTarget);
    }

    /**
     * The bed the entity lies in, by the block of it the body was put in, or undefined while it
     * is up. Its presence is what being asleep in a bed means; a fox's or a cat's nap is
     * {@link sleeping}, which lies in no bed.
     * @javaSee LivingEntity.getSleepingPos
     * @javaSee LivingEntity.isSleeping
     */
    /**
     * The seat this body last sat in. It stays once the body gets off, as a Bedrock client keeps
     * the seat it was last sent.
     */
    public get seat(): RiderSeat | undefined {
        return this.logged.seat;
    }

    public set seat(seat: RiderSeat | undefined) {
        this.write('seat', seat);
    }

    /** Which paddles a boat's controller rows with, as `riding.ts`'s paddle bits. */
    public get paddles(): number {
        return this.logged.paddles;
    }

    public set paddles(paddles: number) {
        this.write('paddles', paddles);
    }

    /**
     * How many more ticks a horse stands on its hind legs; it stands while this is above 0.
     * @javaSee AbstractHorse.isStanding
     */
    public get standTicks(): number {
        return this.logged.standTicks;
    }

    public set standTicks(standTicks: number) {
        this.write('standTicks', standTicks);
    }

    /**
     * Whether a camel dashes.
     * @javaSee Camel.isDashing
     */
    public get dashing(): boolean {
        return this.logged.dashing;
    }

    public set dashing(dashing: boolean) {
        this.write('dashing', dashing);
    }

    /**
     * How many ticks until a camel can dash again.
     * @javaSee Camel.getJumpCooldown
     */
    public get dashCooldown(): number {
        return this.logged.dashCooldown;
    }

    public set dashCooldown(dashCooldown: number) {
        this.write('dashCooldown', dashCooldown);
    }

    /** The player steering this vehicle, whose client moves it, or undefined while none does. */
    public get steeredBy(): number | undefined {
        return this.logged.steeredBy;
    }

    public set steeredBy(steeredBy: number | undefined) {
        this.write('steeredBy', steeredBy);
    }

    public get sleepingPos(): EntityPosition | undefined {
        return this.logged.sleepingPos;
    }

    public set sleepingPos(sleepingPos: EntityPosition | undefined) {
        this.write('sleepingPos', sleepingPos);
    }

    /**
     * Whether an end crystal draws its bedrock base plate.
     *
     * Undefined keeps the client's default, which is to draw it; the end crystal item
     * spawns with false, as Java's `EndCrystalItem.useOn` does.
     *
     * @javaSee EndCrystalItem.useOn
     */
    /**
     * Whether a mob whose pickup goal declares `pickup_based_on_chance` picks up items: Java's
     * `Mob.canPickUpLoot`, which `Zombie.finalizeSpawn` and `AbstractSkeleton.finalizeSpawn` roll
     * once. Undefined until the first pickup asks, which rolls it.
     */
    public get canPickUpLoot(): boolean | undefined {
        return this.logged.canPickUpLoot;
    }

    public set canPickUpLoot(canPickUpLoot: boolean | undefined) {
        this.write('canPickUpLoot', canPickUpLoot);
    }

    public get showBottom(): boolean | undefined {
        return this.logged.showBottom;
    }

    public set showBottom(showBottom: boolean | undefined) {
        this.write('showBottom', showBottom);
    }

    /** Whether the entity refuses all damage, as the respawn sequence's crystals do. */
    public get invulnerable(): boolean {
        return this.logged.invulnerable;
    }

    public set invulnerable(invulnerable: boolean) {
        this.write('invulnerable', invulnerable);
    }

    /** Whether the entity makes no sound, Java's `Silent`, which `/summon` and `/data` set. */
    public get silent(): boolean {
        return this.logged.silent;
    }

    public set silent(silent: boolean) {
        this.write('silent', silent);
    }

    /** Ticks an ignited entity remains visibly on fire after leaving sunlight. */
    public get fireTicks(): number {
        return this.logged.fireTicks;
    }

    public set fireTicks(fireTicks: number) {
        this.write('fireTicks', fireTicks);
    }

    /**
     * Ticks since a living entity died, Java's `LivingEntity.deathTime`. It stays in the world
     * for its death animation, and `EntityRuntime` removes it once this reaches Java's limit.
     *
     * @javaSee LivingEntity.deathTime
     */
    public get deathTime(): number {
        return this.logged.deathTime;
    }

    public set deathTime(deathTime: number) {
        this.write('deathTime', deathTime);
    }

    /**
     * The entity's home position, from `minecraft:home` or a `set_home_position` event. The
     * instance keeps it, since its components set it while it is built; the body reads it from
     * there so the goals, the filters and the save all see the same home.
     */
    public get home(): EntityPosition | undefined {
        return this.instance?.homePosition ?? this.logged.home;
    }

    public set home(home: EntityPosition | undefined) {
        this.write('home', home);
        this.instance?.setHomePosition(home);
    }

    /**
     * What the entity holds and wears and carries, laid out by `mobLayout`: one slot each for the
     * main hand, the off hand and the body, four armor slots and an `inventory` container of the
     * size its `minecraft:inventory` gives ({@link MobBody.containerCapacity}).
     *
     * Every slot write reaches {@link MobBody.onSlotWrite}, and a write to a slot an equipment
     * slot reads moves {@link MobBody.equipmentRevision} and calls
     * {@link MobBody.onEquipmentChanged}. A store player's body leaves it empty: the player's own
     * inventory is the store player's.
     */
    public readonly inventory = new EntityInventory<MobInventoryContainer>(mobLayout(0));

    /**
     * Told about every write to a slot of {@link MobBody.inventory}, with the slot's logged value
     * before and after it. `EntityRuntime` sets it to log an `inventory-slot` entry.
     */
    public onSlotWrite: BodySlotObserver | undefined;

    /**
     * How many times an equipment slot has changed, by a slot write, an alias or an undo.
     *
     * A reader that caches what a mob shows compares this counter rather than encoding five
     * items per mob to find out whether anything changed. Equipment changes a handful of times
     * in a mob's life, so the steady state is this number not moving.
     */
    public equipmentRevision = 0;

    /**
     * Called after an equipment slot changes, once the entity's component state is active, with
     * whether the slot holds something now. An undo does not call it.
     */
    public onEquipmentChanged: ((slot: MobEquipmentSlot, equipped: boolean) => void) | undefined;

    /** How many slots the `inventory` container has, which the active `minecraft:inventory` decides. */
    public get containerCapacity(): number {
        return this.logged.inventorySize;
    }

    /**
     * Resizes the `inventory` container, as a llama's capacity follows its strength.
     *
     * The slots a shrink takes away are emptied first, each a logged slot write, and the size is
     * logged after them, so an undo restores the size before it writes the stacks back.
     * @param size - The new number of slots.
     * @returns The stacks that were in the slots that went, which the caller drops.
     */
    public setContainerCapacity(size: number): Item[] {
        const target = slotCountOf(size);
        if (target === this.logged.inventorySize) return [];
        const dropped = this.inventory.container('inventory').resize(target);
        this.write('inventorySize', target);
        return dropped;
    }

    /**
     * Equipment slots read and written through an `inventory` slot, such as a horse's armor or a
     * llama's carpet, by the container index. Logged as a field, and kept in step with
     * {@link MobBody.inventory}'s aliases.
     */
    public readonly equipmentInventorySlots = new ObservedMap<MobEquipmentSlot, number>();

    /**
     * Writes a logged value back into one slot without calling {@link MobBody.onSlotWrite} or
     * {@link MobBody.onEquipmentChanged}, which is how the entity store undoes a slot write.
     * @param container - The container an `inventory-slot` entry names.
     * @param content - The content build, which decides the item's maximum durability.
     * @returns Whether the body has that container and slot.
     */
    public restoreSlot(container: string, slot: number, value: PlainData, content?: ServerContent): boolean {
        this.restoring = true;
        try {
            return this.inventory.restoreSlot(container, slot, value, content);
        } finally {
            this.restoring = false;
        }
    }

    /**
     * Writes the alias map back without reporting it, which is how the entity store undoes a
     * change to {@link MobBody.equipmentInventorySlots}.
     */
    public restoreEquipmentInventorySlots(entries: Iterable<readonly [MobEquipmentSlot, number]>): void {
        this.restoring = true;
        try {
            this.equipmentInventorySlots.replace(entries);
            this.syncAliases();
        } finally {
            this.restoring = false;
        }
    }

    /** Points the inventory's aliases at the map, and reports each equipment slot that reads something else now. */
    private syncAliases(): void {
        for (const slot of MOB_EQUIPMENT_SLOTS) {
            const before = this.inventory.equipment(slot);
            const index = this.equipmentInventorySlots.get(slot);
            this.inventory.setAlias(slot, index === undefined ? undefined : { container: 'inventory', slot: index });
            const after = this.inventory.equipment(slot);
            if (after !== before) this.equipmentChanged(slot, after !== null);
        }
    }

    /** Hears one slot write, logs it, and reports the equipment slots that read it. */
    private slotWritten(container: InventoryContainer, slot: number, before: SlotValue, after: SlotValue): void {
        if (!this.restoring) this.onSlotWrite?.(container, slot, before, after);
        if (samePlain(before, after)) return;
        for (const equipment of MOB_EQUIPMENT_SLOTS) {
            const address = this.inventory.equipmentAddress(equipment);
            if (address?.container === container && address.slot === slot)
                this.equipmentChanged(equipment, after !== null);
        }
    }

    private equipmentChanged(slot: MobEquipmentSlot, equipped: boolean): void {
        this.equipmentRevision += 1;
        if (!this.restoring) this.onEquipmentChanged?.(slot, equipped);
    }

    /** Who has hurt the entity, with the running total each has dealt. */
    public readonly damage = new DamageLog();

    /** The entity's place in a fish school, which `minecraft:flocking` keeps. Not saved, as Java saves none. */
    public readonly school: SchoolMembership = { leader: undefined, size: 1 };

    /** Who last knocked the entity about, which `target_when_pushed` reads. */
    public lastPusher: number | undefined;

    /** The online owner's runtime id, or undefined while its owner is offline or absent. */
    public get owner(): number | undefined {
        return this.logged.owner;
    }

    public set owner(owner: number | undefined) {
        this.write('owner', owner);
    }

    /** The status effect clock as it was last written; see {@link StatusEffectClock}. */
    public get statusEffectClock(): StatusEffectClock | undefined {
        return this.logged.statusEffectClock;
    }

    public set statusEffectClock(clock: StatusEffectClock | undefined) {
        this.write('statusEffectClock', clock);
    }

    /**
     * The actor record tags this server does not model, as network NBT bytes. A copy each way, so
     * a change to the bytes in place cannot reach the body, or the entries that logged them,
     * without a write.
     */
    public get actorTags(): Uint8Array | undefined {
        return this.logged.actorTags?.slice();
    }

    public set actorTags(tags: Uint8Array | undefined) {
        this.write('actorTags', tags?.slice());
    }

    /** Stable player identity behind {@link MobBody.owner}, retained across server restarts. */
    public get ownerIdentity(): string | undefined {
        return this.logged.ownerIdentity;
    }

    public set ownerIdentity(ownerIdentity: string | undefined) {
        this.write('ownerIdentity', ownerIdentity);
    }

    /**
     * The identity of the player who cured this villager. A zombie villager holds the player who
     * fed it the golden apple here, and the villager it becomes inherits it.
     */
    public get curedBy(): string | undefined {
        return this.logged.curedBy;
    }

    public set curedBy(curedBy: string | undefined) {
        this.write('curedBy', curedBy);
    }

    /** The player with the entity's trade screen open, by runtime id. */
    public tradingPlayer: number | undefined;

    /** Whether the entity is sat down, which the sit goals hold while they run. */
    public get sitting(): boolean {
        return this.logged.sitting;
    }

    public set sitting(sitting: boolean) {
        this.write('sitting', sitting);
    }

    /** Whether the entity is asleep, which the sleep and nap goals hold while they run. */
    public get sleeping(): boolean {
        return this.logged.sleeping;
    }

    public set sleeping(sleeping: boolean) {
        this.write('sleeping', sleeping);
    }

    /**
     * How many ticks the entity stays in love, which is what feeding it a
     * breeding item sets and what `minecraft:behavior.breed` spends.
     */
    public get loveTicks(): number {
        return this.logged.loveTicks;
    }

    public set loveTicks(loveTicks: number) {
        this.write('loveTicks', loveTicks);
    }

    /**
     * How many ticks before the entity may breed again, from Java's `AgeableMob.ageUp`.
     *
     * @javaSee AgeableMob.ageUp(I)V
     */
    public get breedCooldown(): number {
        return this.logged.breedCooldown;
    }

    public set breedCooldown(breedCooldown: number) {
        this.write('breedCooldown', breedCooldown);
    }

    /** Movement velocity in blocks per tick, including projectile flight. */
    public get velocity(): EntityPosition {
        return this.logged.velocity;
    }

    public set velocity(velocity: EntityPosition) {
        this.write('velocity', velocity);
    }

    /** Ticks spent in flight by `minecraft:projectile`, retained across a world restart. */
    public get projectileAge(): number {
        return this.logged.projectileAge;
    }

    public set projectileAge(projectileAge: number) {
        this.write('projectileAge', projectileAge);
    }

    /** Whether the projectile has stuck to a block and should remain there until expiry. */
    public get projectileStuck(): boolean {
        return this.logged.projectileStuck;
    }

    public set projectileStuck(projectileStuck: boolean) {
        this.write('projectileStuck', projectileStuck);
    }

    private instance: EntityInstance | undefined;
    private destination: EntityPosition | undefined;
    private speedMultiplier = 1;
    /** Blocks per tick a walk on land carries into the next tick, along the heading. */
    private walkMomentum = 0;
    /** How far the last step swam the body on each horizontal axis, which it drifts on with once the swim stops. */
    private swimDrift: { readonly x: number; readonly z: number } | undefined;
    /** Ticks a hopping mob still waits on the ground before its next hop. */
    private hopWait = 0;
    /** Draws a hopping mob's next wait, from the last step that walked it on land. */
    private hopDelay: (() => number) | undefined;
    /** Whether the body jumped this tick, which Java still travels as a tick on the ground. */
    private takingOff = false;
    /**
     * Whether an upward impulse other than a jump threw the body, a knockback or a push. Its walk
     * waits until it lands. A body that walked off a ledge steers on through its fall instead.
     */
    private thrown = false;
    /** Whether a look turned the head this tick, which {@link MobBody.settleHead} reads. */
    private looked = false;
    /** Ticks since the destination was set without the entity getting any closer. */
    private idleTicks = 0;
    /**
     * Whether the body's last step was stopped short across x or z, Java's
     * `Entity.horizontalCollision`, which `DoorInteractGoal` reads to find the door in the way.
     */
    public horizontalCollision = false;
    /**
     * The amount of powder snow's slowdown on the body's movement, 0 or less: Java's transient
     * `minecraft:powder_snow` modifier on `movement_speed`, which the runtime works out each tick
     * from the body's cold. Not saved, as Java does not save a transient modifier.
     */
    public frost = 0;
    private lastDistance = Number.POSITIVE_INFINITY;
    private live: EntityFacts;

    public constructor(
        /** The runtime id, unique for the length of the session. */
        public readonly id: number,
        position: EntityPosition,
        /** What the type's base components declare, which {@link MobBody.facts} falls back to. */
        public readonly typeFacts: EntityFacts
    ) {
        this.logged = {
            position,
            yaw: 0,
            headYaw: 0,
            pitch: 0,
            velocity: { x: 0, y: 0, z: 0 },
            nameTag: undefined,
            color: undefined,
            home: undefined,
            ownerIdentity: undefined,
            curedBy: undefined,
            sitting: false,
            sleeping: false,
            loveTicks: 0,
            breedCooldown: 0,
            beamTarget: undefined,
            sleepingPos: undefined,
            showBottom: undefined,
            canPickUpLoot: undefined,
            invulnerable: false,
            silent: false,
            fuseTicks: undefined,
            tradeTier: undefined,
            fireTicks: 0,
            deathTime: 0,
            owner: undefined,
            statusEffectClock: undefined,
            actorTags: undefined,
            projectileAge: 0,
            projectileStuck: false,
            teleports: 0,
            inventorySize: 0,
            seat: undefined,
            paddles: 0,
            standTicks: 0,
            dashing: false,
            dashCooldown: 0,
            steeredBy: undefined
        };
        this.live = typeFacts;
        this.tags.observer = (before) => this.report('tags', before, [...this.tags]);
        this.statusEffects.observer = (before) =>
            this.report(
                'statusEffects',
                before.map(([, effect]) => effect),
                [...this.statusEffects.values()]
            );
        this.equipmentInventorySlots.observer = (before) => {
            this.syncAliases();
            this.report('equipmentInventorySlots', before, [...this.equipmentInventorySlots]);
        };
        this.inventory.observe({
            slot: (container, slot, before, after) => this.slotWritten(container, slot, before, after),
            // A mob's layout has no hotbar, so its hand never moves.
            handSlot: () => undefined
        });
        this.conditions.observer = (condition, present) => {
            const shown = SHOWN_CONDITIONS.find((name) => name === condition);
            if (shown !== undefined) this.report(conditionField(shown), !present, present);
        };
    }

    /**
     * Writes a saved value back into one field without running the setter's side effects: no
     * {@link MobBody.onWrite} report and no slot report. A position still refiles the body in its index,
     * because the index is derived from the position, and a home still reaches the instance that
     * keeps it. This is how the entity store undoes a change.
     */
    public restore<K extends keyof LoggedBodyState>(field: K, value: LoggedBodyState[K]): void {
        this.restoring = true;
        try {
            this.logged[field] = value;
            if (field === 'inventorySize') this.inventory.container('inventory').resize(this.logged.inventorySize);
            if (field === 'position') this.onMove?.();
            // The instance holds the home the goals and filters read, so it goes back with the body.
            if (field === 'home') this.instance?.setHomePosition(this.logged.home);
        } finally {
            this.restoring = false;
        }
    }

    /**
     * The one write path of the logged fields. An equal value is still stored, because caches
     * keyed by a position's identity read the new object as a move, and it is not reported.
     */
    private write<K extends keyof LoggedBodyState>(field: K, value: LoggedBodyState[K]): void {
        const before = this.logged[field];
        this.logged[field] = value;
        if (!sameValue(before, value)) this.report(field, before, value);
    }

    private report(field: LoggedBodyField, before: unknown, after: unknown): void {
        if (!this.restoring) this.onWrite?.(field, before, after);
    }

    /**
     * The entity's facts as its components make them now.
     *
     * Everything that reads a stat off a body reads it here, and `minecraft:movement`
     * is why: fifteen vanilla types, the zombie and the slime among them, declare it
     * only in a component group their spawn event adds, so the type's figure is zero
     * and a body that trusted it never moved a block.
     *
     * The type's own facts until {@link MobBody.watch} runs, because a body exists
     * before the component state does - a goal component reads the actuator while
     * the `EntityInstance` is still being built.
     */
    public get facts(): EntityFacts {
        return this.live;
    }

    /**
     * Points the body's facts at the component state, which is what makes them live.
     *
     * Called by {@link DataEntity}'s constructor, the first moment both halves of an
     * entity exist, so no caller has to remember to.
     */
    public watch(instance: EntityInstance): void {
        this.instance = instance;
        this.live = liveFactsOf(this.typeFacts, instance);
    }

    /** Where the entity is now. */
    public get position(): EntityPosition {
        return this.logged.position;
    }

    public set position(position: EntityPosition) {
        this.write('position', position);
        this.onMove?.();
    }

    /** The namespaced identifier, such as `minecraft:zombie`. */
    public get identifier(): string {
        return this.facts.identifier;
    }

    /** Whether a walk is under way. */
    public get walking(): boolean {
        return this.destination !== undefined;
    }

    /** Whether the entity has stopped making progress towards its destination. */
    public get stuck(): boolean {
        return this.destination !== undefined && this.idleTicks >= STUCK_TICKS;
    }

    /** Whether an impulse is still carrying the entity, which suspends its walk. */
    public get airborne(): boolean {
        const { x, y, z } = this.velocity;
        return Math.abs(x) > IMPULSE_FLOOR || Math.abs(y) > IMPULSE_FLOOR || Math.abs(z) > IMPULSE_FLOOR;
    }

    /** Adds to the entity's own velocity, which is what a leap or a charge is. */
    public push(velocity: EntityPosition): void {
        if (this.onImpulse !== undefined) {
            this.onImpulse(velocity);
            return;
        }
        this.velocity = {
            x: this.velocity.x + velocity.x,
            y: this.velocity.y + velocity.y,
            z: this.velocity.z + velocity.z
        };
        this.needsSync();
    }

    /** Drops the impulse, which is what landing does. */
    public land(): void {
        this.velocity = { x: 0, y: 0, z: 0 };
        this.thrown = false;
        this.conditions.delete('jumping');
        this.conditions.add('on_ground');
    }

    /** Jumps from the ground or applies Java's upward fluid impulse while swimming. */
    public jump(): void {
        const instance = this.instance;
        if (instance === undefined) return;

        if (this.conditions.has('in_water') || this.conditions.has('in_lava')) {
            this.push({ x: 0, y: FLUID_JUMP_IMPULSE, z: 0 });
            return;
        }

        if (!this.conditions.has('on_ground') || this.airborne) return;

        const navigation = instance.activeComponents().find((name) => name.startsWith('minecraft:navigation.'));
        if (navigation !== undefined) {
            const params = instance.componentParams(navigation);
            if (isRecord(params) && params.canJump === false) return;
        }

        // A hopper's move control owns its cadence, as Java's `SlimeMoveControl` does: a jump
        // a goal asks for during the wait is refused, and every hop starts the next wait.
        if (this.hopDelay !== undefined) {
            if (this.hopWait > 0) return;
            this.hopWait = this.hopDelay();
        }

        const params = instance.componentParams('minecraft:jump.static');
        // `LivingEntity.getJumpPower` scales the jump strength by the block's jump factor.
        const jumpPower =
            (isRecord(params) && typeof params.jumpPower === 'number' ? params.jumpPower : DEFAULT_JUMP_POWER) *
            this.blockJumpFactor();
        this.push({ x: 0, y: jumpPower, z: 0 });
        this.conditions.delete('on_ground');
        this.conditions.add('jumping');
        this.takingOff = true;
        if (jumpPower > 0) instance.trigger('minecraft:on_start_takeoff');
    }

    /**
     * The body's `movement_speed` with powder snow's slowdown and Speed and Slowness applied, as
     * Java's modifiers on the attribute apply them: the {@link frost} added to the base, then 20 %
     * more a level of Speed and 15 % less a level of Slowness, each scaling the total.
     *
     * @javaSee MobEffects.SPEED
     * @javaSee MobEffects.SLOWNESS
     */
    public get movement(): number {
        return movementWithEffects(this.facts.movement, this.statusEffects.values(), this.frost);
    }

    /**
     * Starts the body walking toward a position at a share of its {@link movement}.
     *
     * @param speedMultiplier - The goal's share of the movement speed, such as 1.25 for a panic.
     */
    public moveTo(position: EntityPosition, speedMultiplier: number): void {
        this.destination = position;
        this.speedMultiplier = speedMultiplier;
        this.idleTicks = 0;
        this.lastDistance = Number.POSITIVE_INFINITY;
    }

    /** Abandons the current walk. */
    public stopMoving(): void {
        this.destination = undefined;
    }

    /**
     * Drops the walk's momentum, for a tick the body takes no step. A goal that stops and
     * starts again within one tick, as a re-aimed path does, keeps it, as Java's velocity would.
     */
    public rest(): void {
        this.walkMomentum = 0;
        this.takingOff = false;
        this.horizontalCollision = false;
        this.swimDrift = undefined;
    }

    /**
     * Carries a body that swam last tick and has stopped on through the water, as Java's
     * `LivingEntity.travelInFluid` and the swimmers' own `travel` keep the velocity a swim built
     * up and scale it by the water drag each tick: the body moves on by the last swim times
     * `drag`, and keeps that times `drag` again as velocity for the physics to spend.
     *
     * @param drag - The share of its speed the mob keeps each tick in water.
     * @param canOccupy - Whether the body fits at a position, which stops the drift at a wall.
     */
    public driftInWater(drag: number, canOccupy: (position: EntityPosition) => boolean): void {
        const drift = this.swimDrift;
        this.swimDrift = undefined;
        if (drift === undefined || !this.conditions.has('in_water')) return;
        const from = this.position;
        let resolved = moveOnAxis(from, from.x + drift.x * drag, 'x', canOccupy);
        resolved = moveOnAxis(resolved, from.z + drift.z * drag, 'z', canOccupy);
        this.position = resolved;
        this.velocity = {
            x: this.velocity.x + (resolved.x - from.x) * drag,
            y: this.velocity.y,
            z: this.velocity.z + (resolved.z - from.z) * drag
        };
    }

    /** Moves instantly, clears the current impulse, and counts a teleport, which clients snap to. */
    public teleportTo(position: EntityPosition): void {
        this.velocity = { x: 0, y: 0, z: 0 };
        this.conditions.delete('jumping');
        this.stopMoving();
        this.rest();
        this.position = position;
        this.teleports += 1;
    }

    /** How many times the server has moved the entity instantly; see {@link LoggedBodyState.teleports}. */
    public get teleports(): number {
        return this.logged.teleports;
    }

    public set teleports(teleports: number) {
        this.write('teleports', teleports);
    }

    /**
     * Points the entity's head at a position, as Java's `LookControl` turns `yHeadRot` and the
     * pitch and leaves the body's yaw to the move control. {@link MobBody.settleHead} lines the two
     * up once the tick's walk is done.
     */
    public lookAt(position: EntityPosition): void {
        const eye = entityEyePosition(this.position, this.facts.box.height);
        const dx = position.x - eye.x;
        const dz = position.z - eye.z;
        const dy = position.y - eye.y;
        this.headYaw = (Math.atan2(dz, dx) * 180) / Math.PI - 90;
        this.pitch = (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI;
        this.looked = true;
    }

    /** The pitch that points the eyes at a position, in degrees. */
    private pitchToward(position: EntityPosition): number {
        const eye = entityEyePosition(this.position, this.facts.box.height);
        return (-Math.atan2(position.y - eye.y, Math.hypot(position.x - eye.x, position.z - eye.z)) * 180) / Math.PI;
    }

    /**
     * Lines the head and the body up after the tick's walk, as Java's `LookControl` and
     * `BodyRotationControl` do: a head a look turned stays within {@link MAX_HEAD_TURN} of a body
     * that walks and turns the body after it when the body stands, and a head nothing looked with
     * follows the body.
     */
    public settleHead(): void {
        const looked = this.looked;
        this.looked = false;
        if (!looked) {
            this.headYaw = this.yaw;
            return;
        }
        if (!this.walking) {
            this.yaw = this.headYaw;
            return;
        }
        const turn = wrapDegrees(this.headYaw - this.yaw);
        if (Math.abs(turn) > MAX_HEAD_TURN) this.headYaw = wrapDegrees(this.yaw + Math.sign(turn) * MAX_HEAD_TURN);
    }

    /** Aims the head and the body at a position at once, for a turn that is not a look, such as a shot. */
    public faceAt(position: EntityPosition): void {
        this.lookAt(position);
        this.yaw = this.headYaw;
    }

    /**
     * Turns the body toward a position on the horizontal plane and leaves the pitch alone, as
     * Java's `MoveControl` turns a walker: where the head points is the look control's business.
     */
    private faceToward(position: EntityPosition, maxTurn?: number): void {
        const dx = position.x - this.position.x;
        const dz = position.z - this.position.z;
        if (dx === 0 && dz === 0) return;
        const target = (Math.atan2(dz, dx) * 180) / Math.PI - 90;
        this.yaw = maxTurn === undefined ? target : turnToward(this.yaw, target, maxTurn);
    }

    /**
     * Advances the walk by one tick.
     *
     * The step uses the entity's `minecraft:movement` on land and
     * `minecraft:underwater_movement` in water, scaled by whatever the goal
     * asked for, so a goal's `speed_multiplier` means the same thing here as it
     * does in the behavior pack.
     */
    public step(options?: MobBodyStepOptions): void {
        const blocked = this.horizontalCollision;
        this.horizontalCollision = false;
        const destination = this.destination;
        this.swimDrift = undefined;
        if (destination === undefined) return;
        const start = this.position;

        // A rise a step covers is walked up rather than jumped, as Java's `MoveControl` jumps only
        // above the entity's step height, and only once the body is within a block, or its own
        // width, of the waypoint across the ground, or once the rise stopped its last step.
        const floor = options?.floorAt?.(destination) ?? destination.y;
        const maxUpStep = options?.maxUpStep ?? MAX_UP_STEP;
        const apart = horizontalDistance(this.position, destination);
        if (
            options !== undefined &&
            !options.allowVertical &&
            options.canJump &&
            floor > this.position.y + maxUpStep &&
            floor <= this.position.y + options.stepHeight + ARRIVAL_RADIUS &&
            (blocked || apart * apart < Math.max(1, this.facts.box.width)) &&
            !this.airborne
        )
            this.jump();

        // An upward knockback or push carries a walker until it lands. Horizontal entity pushes and
        // knockback still combine with the navigation input, as they do in Java. A body in a fluid
        // swims on while it sinks or rises, as `LivingEntity.travelInFluid` applies the input every
        // tick, and a body falling off a ledge keeps steering, as Java's `travelInAir` does.
        const fluid = this.conditions.has('in_water') || this.conditions.has('in_lava');
        if (
            !fluid &&
            !this.conditions.has('jumping') &&
            options?.allowVertical !== true &&
            this.velocity.y > IMPULSE_FLOOR
        )
            this.thrown = true;
        if (this.thrown && !fluid && options?.allowVertical !== true && this.airborne) return;
        if (!this.airborne) this.thrown = false;

        const target = options?.allowVertical === false ? { ...destination, y: this.position.y } : destination;
        const remaining =
            options?.allowVertical === false
                ? horizontalDistance(this.position, target)
                : distance(this.position, target);
        // A waypoint below the feet is not reached by standing over it: Java's `MoveControl` walks
        // on to the waypoint itself, which takes a body wider than the gap past the ledge it
        // would otherwise stand on.
        const below = options?.allowVertical === false && floor < this.position.y - MOVEMENT_EPSILON;
        if (remaining <= (below ? MOVEMENT_EPSILON : ARRIVAL_RADIUS)) {
            if (!below) this.destination = undefined;
            return;
        }

        if (remaining < this.lastDistance - 1e-6) {
            this.lastDistance = remaining;
            this.idleTicks = 0;
        } else {
            this.idleTicks += 1;
        }

        const inWater = this.conditions.has('in_water');
        const movement = inWater ? this.facts.underwaterMovement : this.movement;
        const speed = movement * this.speedMultiplier;
        if (speed <= 0) return;

        // A walk on land follows Java's travel, where the speed is an acceleration that friction
        // balances, not a distance per tick. Flying, swimming and climbing keep the plain speed.
        let stride = speed;
        if (options !== undefined && !options.allowVertical && !inWater) {
            this.hopDelay = options.nextHopDelay;
            const tookOff = this.takingOff;
            this.takingOff = false;
            // A body no physics marks on the ground stands on it while no impulse carries it.
            const grounded = tookOff || this.conditions.has('on_ground') || !this.airborne;
            if (this.hopDelay !== undefined && grounded && !tookOff) {
                // Java's `SlimeMoveControl`: on the ground a hopper waits out its delay standing
                // still, then hops, and covers ground only on the way up and down.
                if (this.hopWait > 0) {
                    this.hopWait -= 1;
                    this.rest();
                    this.faceToward(destination, options.maxTurn);
                    return;
                }
                // This tick is the take-off, and it already travels as a tick on the ground.
                this.jump();
                this.takingOff = false;
            }
            const next = walkStride(this.walkMomentum, speed, grounded, options.groundFriction, options.speedFactor);
            this.walkMomentum = next.momentum;
            stride = next.stride;
            // Java's `Entity.move` scales a stuck body's movement and then zeroes its velocity.
            if (options.stuckSpeed !== undefined) {
                stride *= options.stuckSpeed;
                this.walkMomentum = 0;
            }
        }

        // A mob whose move control turns by a limited step faces the waypoint first and moves
        // along the heading it reached, which is the waypoint itself unless the turn was too wide.
        // The climb or dive keeps aiming at the waypoint, as Java's flying and swimming controls
        // set the vertical speed apart from the heading.
        const steered = options?.maxTurn !== undefined && options.turnShare === undefined;
        if (steered && options?.maxTurn !== undefined) {
            if (options.allowVertical) {
                this.yaw = turnToward(this.yaw, yawToward(this.position, destination), options.maxTurn);
                this.pitch = this.pitchToward(destination);
            } else this.faceToward(destination, options.maxTurn);
        }
        const scale = Math.min(stride, remaining) / remaining;
        const yaw = (this.yaw * Math.PI) / 180;
        const across = horizontalDistance(this.position, destination) * scale;
        // A body in a ladder slides down no faster than the limit, steered or not.
        const y = Math.max(
            this.position.y + (target.y - this.position.y) * scale,
            this.position.y - (options?.maxDescent ?? Number.POSITIVE_INFINITY)
        );
        const proposed = steered
            ? {
                  x: this.position.x - Math.sin(yaw) * across,
                  y,
                  z: this.position.z + Math.cos(yaw) * across
              }
            : {
                  x: this.position.x + (destination.x - this.position.x) * scale,
                  y,
                  z: this.position.z + (destination.z - this.position.z) * scale
              };

        if (options === undefined) {
            this.position = proposed;
        } else {
            let resolved = this.position;
            if (options.allowVertical) {
                resolved = moveOnAxis(resolved, proposed.y, 'y', options.canOccupy);
            }

            const from = resolved;
            resolved = moveOnAxis(resolved, proposed.x, 'x', options.canOccupy);
            resolved = moveOnAxis(resolved, proposed.z, 'z', options.canOccupy);
            if (!options.allowVertical && !this.airborne && (resolved.x !== proposed.x || resolved.z !== proposed.z))
                resolved = stepUp(from, proposed, resolved, maxUpStep, options.canOccupy);

            this.horizontalCollision = resolved.x !== proposed.x || resolved.z !== proposed.z;
            this.position = resolved;
        }
        if (inWater) this.swimDrift = { x: this.position.x - start.x, z: this.position.z - start.z };
        // A walker on land turns toward its waypoint, which lies at its feet, and keeps the pitch
        // its goal's look gave it: looking at the waypoint aimed it at the ground beside it.
        if (steered) return;
        const before = this.yaw;
        if (options === undefined || options.allowVertical) {
            this.yaw = yawToward(this.position, destination);
            this.pitch = this.pitchToward(destination);
        } else this.faceToward(destination);
        if (options?.turnShare !== undefined)
            this.yaw = wrapDegrees(before + wrapDegrees(this.yaw - before) * options.turnShare);
    }
}

/** What a caller says about an entity it creates. */
export interface DataEntityOptions {
    readonly body: MobBody;
    readonly instance: EntityInstance;
    /** Stable identity used to restore relationships that survive a server session. */
    readonly persistentIdentity?: string;
    /** Entity-specific fields supplied by the source that spawned it. */
    readonly spawnData?: Readonly<Record<string, unknown>>;
    /** The brain definition for one of the twenty Java brain mobs, when the type is one. */
    readonly brainMob?: BrainMobDefinition;
    /** The brain itself, built from {@link DataEntityOptions.brainMob}. */
    readonly brain?: Brain;
}

/** One live entity in the data-driven runtime. */
export class DataEntity {
    /** Where the entity is, where it is going, and what it is after. */
    public readonly body: MobBody;

    /** Stable identity used by persistent relationships such as spawned leash holders. */
    public readonly persistentIdentity: string;

    /** The component state machine, which owns the events, properties and goals. */
    public readonly instance: EntityInstance;

    /** Entity-specific fields supplied by the source that spawned it. */
    public readonly spawnData: Readonly<Record<string, unknown>> | undefined;

    /** The brain definition, for one of the twenty mobs Bedrock's JSON cannot express. */
    public readonly brainMob: BrainMobDefinition | undefined;

    /**
     * The live brain, or undefined for a goal-only entity. A villager's is built again, with its
     * memories, when it takes or loses a profession.
     */
    public brain: Brain | undefined;

    /** Why the entity was taken out of the world, or undefined while it is still in it. */
    public removed: string | undefined;

    public constructor(options: DataEntityOptions) {
        this.body = options.body;
        this.persistentIdentity = options.persistentIdentity ?? randomUUID();
        this.instance = options.instance;
        this.spawnData = options.spawnData;
        this.brainMob = options.brainMob;
        this.brain = options.brain;
        this.body.watch(this.instance);
    }

    /** The runtime id, unique for the length of the session. */
    public get id(): number {
        return this.body.id;
    }

    /** The entity's facts as its active components make them now: its box, its stats and its families. */
    public get facts(): EntityFacts {
        return this.body.facts;
    }

    /** The namespaced identifier, such as `minecraft:zombie`. */
    public get identifier(): string {
        return this.body.identifier;
    }

    /** The boolean facts a brain reads off the body, such as `on_ground` or `aggressive`. */
    public get conditions(): Set<string> {
        return this.body.conditions;
    }

    /** Who the entity is fighting, by runtime id, or undefined when it is fighting nobody. */
    public get target(): number | undefined {
        return this.body.target;
    }

    public set target(id: number | undefined) {
        this.body.target = id;
    }

    /** Where the entity is now. */
    public get position(): EntityPosition {
        return this.body.position;
    }

    public set position(position: EntityPosition) {
        this.body.position = position;
    }

    /**
     * Whether the entity runs the goal scheduler.
     *
     * Every entity that is not a brain mob does, and so do the three that run
     * both systems: `Camel` and `HappyGhast` carry `registerGoals` as well as
     * `brainProvider` in Java, and `Tadpole` inherits `AbstractFish`'s, which
     * is what `alsoRunsGoals` records.
     */
    public get runsGoals(): boolean {
        return this.brainMob === undefined || this.brainMob.alsoRunsGoals;
    }

    /** Advances the walk by one tick. */
    public step(options?: MobBodyStepOptions): void {
        this.body.step(options);
    }
}

/** The straight-line distance between two positions. */
export const distance = (from: EntityPosition, to: EntityPosition): number =>
    hypot3(to.x - from.x, to.y - from.y, to.z - from.z);

/** The horizontal distance between two positions, ignoring height. */
const horizontalDistance = (from: EntityPosition, to: EntityPosition): number =>
    Math.hypot(to.x - from.x, to.z - from.z);

/**
 * The square of the straight-line distance between two positions.
 *
 * Squaring orders positions the same way the distance does and costs three
 * multiplications instead of a `Math.hypot`, so a scan that only compares,
 * either against a radius or against another candidate, uses this. Use
 * {@link distance} wherever the number itself is the answer, because a squared
 * distance is not one.
 */
export const squaredDistance = (from: EntityPosition, to: EntityPosition): number => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    return dx * dx + dy * dy + dz * dz;
};
