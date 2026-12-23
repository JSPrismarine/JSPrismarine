/**
 * Dropped item stacks as entities of the store.
 *
 * A `minecraft:item` is a data entity like any mob: a resolved type, which the entity overlay's
 * built-in definition supplies, and an `EntityInstance` whose `jsprismarine:item` component state
 * holds the stack, its age, its pickup delay and who may take it. Its position and its speed are
 * the body's logged fields. Every change goes through a logged setter, so an update that throws is
 * undone like any other entity's ([ADR 0012](../../../../../docs/adr/0012-the-change-log-is-the-history.md)),
 * and the stack is a plain record that is replaced, never an object changed in place.
 *
 * {@link DroppedItems} is the system the runtime's entity pass runs for each one, in ascending
 * runtime id order: age and despawn, the pickup delay, the move against loaded chunks only,
 * hazards and the void, merging with a neighboring stack and pickup by a player. A stack merged or
 * taken earlier in the tick has left the store and the index, so nothing later in the tick finds it
 * (ADR 0007).
 *
 * How an item moves is what an unpinned Bedrock Dedicated Server sent for dropped and thrown items,
 * tick by tick: gravity, then the move, then drag, sideways and on the ground stronger than in the
 * air. A fall from rest covers 0.04, 0.0792, 0.1176 blocks. The numbers are the definition's.
 * In water or lava deep enough to cover the item's float height, Java replaces that gravity with
 * fluid movement: the stack keeps most of its sideways speed and gains a small upward push, so
 * kelp and every other dropped item rise to the surface instead of sinking.
 */
import type { BedrockCollisionBox } from '@jsprismarine/blocks/geometry';
import type { EntityPosition } from '@jsprismarine/entities';
import { isRecord } from '@jsprismarine/entities';
import type { ComponentStateRecord } from '@jsprismarine/entities/componentState';
import { defineComponentState, stateField } from '@jsprismarine/entities/componentState';

import type { StoredItemStack } from '../../inventory/persistence';
import { isStoredItemStack, itemDropOf } from '../../inventory/persistence';
import { DamageCause, damageCauseOf } from '../DamageCause';
import {
    FIRE_BLOCK_DAMAGE,
    HAZARD_DAMAGE,
    HAZARD_INTERVAL,
    ON_FIRE_DAMAGE,
    ON_FIRE_INTERVAL,
    VOID_DEPTH,
    igniteByContact
} from '../Environment';
import { LAVA, WATER, liquidOf } from '../../world/physics/BlockRules';
import { sameDrop } from '../equipment';
import { hazardOf } from '../ai/BlockView';
import type { BoxBounds, CellShape } from './collision';
import { boundsHitSolid, closestOpenFace, sweepAxis } from './collision';
import type { DataEntity } from './DataEntity';
import type { SpawnOptions } from './scene';
import { PrismarineEntityErrors } from '@jsprismarine/errors/prismarine/entity';

/** The type of every dropped stack. */
export const ITEM_ENTITY = 'minecraft:item';

/** The host component that makes a data entity a dropped stack, and holds its tuning. */
export const ITEM_COMPONENT = 'jsprismarine:item';

/**
 * How tall a player's body is, which the pickup reach is measured against.
 *
 * Measured to the body rather than to a point: a stack lying at someone's feet is further from
 * their eyes than the reach itself, so no amount of standing on an item ever picked it up.
 */
const PLAYER_BODY_HEIGHT = 1.8;

/** How far beyond its box an item looks for a hazard it rests against, such as a cactus's side. */
const HAZARD_CONTACT = 0.001;

/** The harm of the first hazard among the blocks a stack touches, which are listed from the feet up. */
const hazardIn = (touched: readonly string[]): string | undefined => {
    for (const block of touched) {
        const harm = hazardOf(block);
        if (harm !== undefined) return harm;
    }
    return undefined;
};

/**
 * How fast a stack stuck in a block is pushed out, in blocks a tick. Java's
 * `Entity.moveTowardsClosestSpace` rolls between 0.1 and 0.3; this is the middle of that roll, so
 * the push needs no random source.
 */
const CLOSEST_SPACE_PUSH = 0.2;

/**
 * How deep a stack has to sit in water or lava before Java floats it rather than letting it fall.
 *
 * @javaSource ItemEntity.FLOAT_HEIGHT
 */
const FLOAT_HEIGHT = Math.fround(0.1);

/**
 * Sideways speed kept each tick in water, as a double of Java's `0.99F`.
 *
 * @javaSource ItemEntity.setUnderwaterMovement
 */
const WATER_HORIZONTAL = Math.fround(0.99);

/**
 * Sideways speed kept each tick in lava, as a double of Java's `0.95F`.
 *
 * @javaSource ItemEntity.setUnderLavaMovement
 */
const LAVA_HORIZONTAL = Math.fround(0.95);

/**
 * Vertical speed below which fluid movement adds {@link FLUID_LIFT}.
 *
 * @javaSource ItemEntity.setFluidMovement
 */
const FLUID_LIFT_BELOW = Math.fround(0.06);

/**
 * Upward speed fluid movement adds while the stack is slower than {@link FLUID_LIFT_BELOW}.
 *
 * @javaSource ItemEntity.setFluidMovement
 */
const FLUID_LIFT = Math.fround(0.0005);

/**
 * How far Java shrinks a body's box before it asks which cells hold fluid.
 *
 * @javaSource Entity.getFluidInteractionBox
 */
const FLUID_INTERACTION_INSET = 0.001;

/**
 * The fluid in one cell: water or lava, how many ninths of the cell it fills, and whether it is a
 * source. Java's `FlowingFluid.hasSameAbove` treats a source and a flowing block as different
 * types, so a source above flowing water does not raise that cell's height to 1.
 *
 * @javaSee FlowingFluid.hasSameAbove
 */
export interface ItemFluid {
    readonly kind: 'water' | 'lava';
    readonly amount: number;
    readonly source: boolean;
}

/** The Java damage type tag each cause belongs to, which `minecraft:damage_resistant` names. */
const RESISTED_TAGS: Readonly<Record<string, string>> = {
    [DamageCause.Fire]: 'minecraft:is_fire',
    [DamageCause.Lava]: 'minecraft:is_fire',
    [DamageCause.Explosion]: 'minecraft:is_explosion'
};

/** A stack as component state holds it: a stored stack, as a plain record. */
export const isStackState = (value: unknown): value is ComponentStateRecord => isStoredItemStack(value);

/**
 * One dropped stack's state.
 */
export const itemState = defineComponentState(ITEM_COMPONENT, {
    stack: isStackState,
    age: stateField.number,
    pickupDelay: stateField.number
});

/** The logged field a dropped stack's state is written as, which holds its stack. */
export const ITEM_STATE_FIELD = `component:${itemState.component}`;

/**
 * The stack a dropped stack's logged state holds, for a reader of the change log.
 * @param state - The value of {@link ITEM_STATE_FIELD}.
 * @returns The stack, or undefined when the state holds none.
 */
export const itemStackOfState = (state: unknown): StoredItemStack | undefined =>
    itemState.is(state) && isStoredItemStack(state.stack) ? state.stack : undefined;

/** What a dropped stack starts with or comes back from a save with. */
export interface ItemStart {
    /** The stack. */
    readonly stack: StoredItemStack;
    /** Ticks it has already lain in the world. */
    readonly age?: number;
    /**
     * Ticks before a player may take it; the definition's `thrown_pickup_delay` for a thrown
     * stack and its `pickup_delay` for any other when absent.
     */
    readonly pickupDelay?: number;
    /** Whether a player threw it. */
    readonly thrown?: boolean;
    /** Its speed in blocks per tick; still when absent. */
    readonly motion?: EntityPosition;
    /**
     * Whether the position given is the one the item reports, as a saved record holds it, rather
     * than where it lies.
     */
    readonly reported?: boolean;
}

/** One dropped stack's state, read back. */
export interface ItemView {
    readonly stack: StoredItemStack;
    readonly age: number;
    readonly pickupDelay: number;
}

/** The numbers of `jsprismarine:item`. */
export interface ItemTuning {
    readonly gravity: number;
    readonly airDrag: number;
    readonly groundDrag: number;
    /** Sideways speed below which an item has stopped sliding. */
    readonly slideStop: number;
    /** How far above where an item lies the position it reports is, as BDS reports it. */
    readonly positionOffset: number;
    /** How far below its feet an item looks to decide it has landed. */
    readonly groundProbe: number;
    /** Ticks a block or world drop waits before a player can take it. */
    readonly pickupDelay: number;
    /** Ticks a stack a player threw waits. */
    readonly thrownPickupDelay: number;
    /** Ticks after which a stack leaves the world. */
    readonly despawnAge: number;
    /** How near a player's body has to be, in blocks. */
    readonly pickupRange: number;
    /** How near two stacks of the same thing have to be to become one, in blocks. */
    readonly mergeRange: number;
}

const TUNING_FIELDS = {
    gravity: 'gravity',
    airDrag: 'air_drag',
    groundDrag: 'ground_drag',
    slideStop: 'slide_stop',
    positionOffset: 'position_offset',
    groundProbe: 'ground_probe',
    pickupDelay: 'pickup_delay',
    thrownPickupDelay: 'thrown_pickup_delay',
    despawnAge: 'despawn_age',
    pickupRange: 'pickup_range',
    mergeRange: 'merge_range'
} as const satisfies Record<keyof ItemTuning, string>;

const tunings = new WeakMap<object, ItemTuning>();

/**
 * The tuning a dropped stack's definition declares.
 * @throws {TypeError} When the component leaves a number out, which fails the update that asked.
 */
export const itemTuningOf = (entity: DataEntity): ItemTuning => {
    const params = entity.instance.componentParams(ITEM_COMPONENT);
    if (!isRecord(params))
        throw new PrismarineEntityErrors.MissingItemComponent({
            identifier: entity.identifier,
            itemComponent: ITEM_COMPONENT
        });
    const cached = tunings.get(params);
    if (cached !== undefined) return cached;

    const tuning: Record<string, number> = {};
    for (const [field, key] of Object.entries(TUNING_FIELDS)) {
        const value = params[key];
        if (typeof value !== 'number')
            throw new PrismarineEntityErrors.ItemComponentFieldNotNumber({ itemComponent: ITEM_COMPONENT, key });
        tuning[field] = value;
    }
    const read: ItemTuning = {
        gravity: tuning['gravity']!,
        airDrag: tuning['airDrag']!,
        groundDrag: tuning['groundDrag']!,
        slideStop: tuning['slideStop']!,
        positionOffset: tuning['positionOffset']!,
        groundProbe: tuning['groundProbe']!,
        pickupDelay: tuning['pickupDelay']!,
        thrownPickupDelay: tuning['thrownPickupDelay']!,
        despawnAge: tuning['despawnAge']!,
        pickupRange: tuning['pickupRange']!,
        mergeRange: tuning['mergeRange']!
    };
    tunings.set(params, read);
    return read;
};

/** Whether a data entity is a dropped stack this system runs. */
export const isDroppedItem = (entity: DataEntity): boolean => entity.instance.hasComponent(ITEM_COMPONENT);

/** A stored stack as a component state record. */
export const stackRecord = (stack: StoredItemStack): ComponentStateRecord => ({
    name: stack.name,
    count: stack.count,
    ...(stack.meta === undefined ? {} : { meta: stack.meta }),
    ...(stack.damage === undefined ? {} : { damage: stack.damage }),
    ...(stack.customName === undefined ? {} : { customName: stack.customName }),
    ...(stack.lore === undefined ? {} : { lore: [...stack.lore] }),
    ...(stack.enchantments === undefined ? {} : { enchantments: { ...stack.enchantments } }),
    ...(stack.contents === undefined
        ? {}
        : { contents: stack.contents.map((slot) => (slot === null ? null : stackRecord(slot))) })
});

/** A state record for a stack and the rest of an item's state. */
const stateRecord = (view: ItemView): Parameters<typeof writeState>[1] => ({
    stack: stackRecord(view.stack),
    age: view.age,
    pickupDelay: view.pickupDelay
});

const writeState = (entity: DataEntity, state: NonNullable<ReturnType<typeof readState>>): void =>
    entity.instance.componentState.set(itemState, state);

const readState = (entity: DataEntity) => entity.instance.componentState.get(itemState);

/**
 * A dropped stack's state, or undefined when the entity holds none, which is a stack nothing can
 * be made of.
 */
export const itemViewOf = (entity: DataEntity): ItemView | undefined => {
    const state = readState(entity);
    if (state === undefined || !isStoredItemStack(state.stack)) return undefined;
    return {
        stack: state.stack,
        age: state.age,
        pickupDelay: state.pickupDelay
    };
};

/** Replaces part of a dropped stack's state, through the one logged write. */
/**
 * Whether two stacks are the same item with the same data, whatever their counts, so one may
 * draw the other in: Java's `ItemStack.isSameItemSameComponents`, as far as a stack carries. A
 * renamed or enchanted stack keeps what makes it so.
 *
 * @javaSource ItemStack.isSameItemSameComponents
 */
const sameItem = (left: StoredItemStack, right: StoredItemStack): boolean =>
    sameDrop(itemDropOf({ ...left, count: 0 }), itemDropOf({ ...right, count: 0 }));

const updateView = (entity: DataEntity, view: ItemView, change: Partial<ItemView>): ItemView => {
    const next: ItemView = { ...view, ...change };
    writeState(entity, stateRecord(next));
    return next;
};

/**
 * Writes a new item's state, which {@link DroppedItems.spawn} does before the entity enters the
 * log, so the state is part of the form it enters with.
 */
export const startItem = (entity: DataEntity, start: ItemStart): void => {
    const tuning = itemTuningOf(entity);
    writeState(
        entity,
        stateRecord({
            stack: start.stack,
            age: start.age ?? 0,
            pickupDelay: start.pickupDelay ?? (start.thrown === true ? tuning.thrownPickupDelay : tuning.pickupDelay)
        })
    );
    if (start.motion !== undefined) entity.body.velocity = start.motion;
    // Spawned where the stack lies, and reported above it, as BDS reports every item.
    if (start.reported === true) return;
    const at = entity.position;
    entity.position = { x: at.x, y: at.y + tuning.positionOffset, z: at.z };
};

/** A player as the pickup reads one: where its feet are, who it is, and whether it only watches. */
export interface ItemTaker {
    readonly id: number;
    readonly position: EntityPosition;
    /** A spectator takes nothing, so a stack stays for the next player in reach. */
    readonly spectator?: boolean;
}

/** What {@link DroppedItems} needs from the runtime and the server behind it. */
export interface DroppedItemsHost {
    /** Creates one entity of the store, as `EntityRuntime.spawn` does. */
    spawn(identifier: string, at: EntityPosition, options: SpawnOptions): DataEntity | undefined;
    /** Every member of the store, by runtime id. */
    byId(id: number): DataEntity | undefined;
    /** Dropped stacks within a horizontal radius, in ascending runtime id order. */
    itemsWithin(x: number, z: number, radius: number): readonly DataEntity[];
    /**
     * The collision boxes of the block at a position, normalized to its cell, or undefined when its
     * chunk is not loaded.
     */
    collisionAt(position: EntityPosition): readonly BedrockCollisionBox[] | undefined;
    /** The block at a position, or undefined when its chunk is not loaded. */
    blockAt(position: EntityPosition): string | undefined;
    /**
     * The fluid Java's `BlockState.getFluidState` reports at a cell: a liquid block, or the water
     * a waterlogged block keeps in its second layer. `null` when the cell holds none. Undefined
     * when its chunk is not loaded.
     *
     * @javaSee BlockBehaviour$BlockStateBase.getFluidState
     */
    fluidAt(position: EntityPosition): ItemFluid | null | undefined;
    /** The players of the dimension this tick, in the order the world holds them. */
    players(): readonly ItemTaker[];
    /** The lowest block y of the dimension. */
    minY(): number;
    /** One past the highest block y of the dimension. */
    maxY(): number;
    /** The level clock, which the hazard cadence counts. */
    gameTime(): number;
    /**
     * Whether an item survives a kind of damage on the ground, by Java damage type tag: netherite
     * survives `minecraft:is_fire` and a nether star `minecraft:is_explosion`.
     */
    resists(name: string, tag: string): boolean;
    /** The most of one item a stack holds. */
    maxCount(name: string): number;
    /** Takes an entity out of the store. */
    remove(id: number, reason: string): void;
    /**
     * Runs a blow on a stack through the store's damage pipeline, which removes it when it dies.
     * @returns Whether it took health off the stack.
     */
    damage(id: number, amount: number, cause: string): boolean;
    /**
     * Gives a stack to a player, with the take animation and the advancement.
     * @returns How many of the stack's items did not fit.
     */
    give(playerId: number, itemId: number, stack: StoredItemStack): number;
    /** Tells clients a stack's count changed, the one way a client hears that a merge happened. */
    stackChanged(itemId: number, count: number): void;
    /** Plays the hiss of a stack that lava burned away, where it lay. */
    burnedAway?(itemId: number, at: EntityPosition): void;
}

/**
 * The squared change in a stack's speed in one tick, in blocks a tick, past which Java syncs it at
 * once.
 *
 * @javaSee ItemEntity.tick
 */
const SHARP_SPEED_CHANGE_SQUARED = 0.01;

/** The squared length of the change from one speed to another. */
const squaredChange = (before: EntityPosition, after: EntityPosition): number =>
    (after.x - before.x) ** 2 + (after.y - before.y) ** 2 + (after.z - before.z) ** 2;

/** The dropped stacks of one runtime, and the system that runs each of them once a tick. */
export class DroppedItems {
    public constructor(private readonly host: DroppedItemsHost) {}

    /**
     * Puts a stack on the ground.
     * @param lying - Where the stack lies; the entity reports itself the definition's
     *   `position_offset` above it.
     * @returns The entity, or undefined when the content declares no dropped item or the stack is
     *   empty.
     */
    public spawn(lying: EntityPosition, start: ItemStart): DataEntity | undefined {
        if (start.stack.count <= 0) return undefined;
        const entity = this.host.spawn(ITEM_ENTITY, lying, {
            prepare: (prepared) => {
                if (isDroppedItem(prepared)) startItem(prepared, start);
            }
        });
        // A pack's own `minecraft:item` without the host component holds no stack to drop.
        if (entity !== undefined && !isDroppedItem(entity)) {
            this.host.remove(entity.id, 'invalid_spawn_data');
            return undefined;
        }
        return entity;
    }

    /** Takes a stack out of the store, which a kill does. */
    public remove(id: number, reason: string): void {
        this.host.remove(id, reason);
    }

    /** Whether an entity is either no dropped stack or one with a stack, so it may enter the world. */
    public isValid(entity: DataEntity): boolean {
        return !isDroppedItem(entity) || itemViewOf(entity) !== undefined;
    }

    /**
     * One dropped stack's tick, in the order the legacy item ran it: age and despawn, the pickup
     * delay, the move, then hazards, a merge and a pickup.
     */
    public update(entity: DataEntity): void {
        const tuning = itemTuningOf(entity);
        let view = itemViewOf(entity);
        if (view === undefined) {
            this.host.remove(entity.id, 'invalid_spawn_data');
            return;
        }

        view = updateView(entity, view, {
            age: view.age + 1,
            pickupDelay: view.age + 1 >= tuning.despawnAge ? view.pickupDelay : Math.max(0, view.pickupDelay - 1)
        });
        if (view.age >= tuning.despawnAge) {
            this.host.remove(entity.id, 'despawn');
            return;
        }

        const before = entity.body.velocity;
        this.move(entity, tuning);
        // Java's `ItemEntity.tick` has a stack whose speed changed sharply synced at once, so a
        // client sees it land where it lands rather than at its next update interval.
        if (squaredChange(before, entity.body.velocity) > SHARP_SPEED_CHANGE_SQUARED) entity.body.needsSync();
        if (entity.position.y < this.host.minY() - VOID_DEPTH) {
            this.host.remove(entity.id, 'fell_out_of_world');
            return;
        }
        const touched = this.touchedBlocks(entity, tuning);
        if (this.ignite(entity, touched) || this.burn(entity, view, touched)) {
            // Lava hisses as it takes a stack and fire does not, which is all a client hears of it.
            // @bdsSee burn-item-in-lava
            // @bdsSee burn-item-in-fire
            if (touched.some((block) => liquidOf(block) === LAVA)) this.host.burnedAway?.(entity.id, entity.position);
            return;
        }
        this.merge(entity, view, tuning);
        if (entity.removed !== undefined) return;
        this.pickUp(entity, tuning);
    }

    /**
     * Hurts a dropped stack through the store's damage pipeline, which takes health off it with
     * no grace period, as Java's `ItemEntity.hurt`, and removes it when it dies.
     * @returns Whether the blow landed.
     * @javaSource Entity.hurt
     */
    public hurt(entity: DataEntity, amount: number, cause: string): boolean {
        if (itemViewOf(entity) === undefined || amount <= 0) return false;
        return this.host.damage(entity.id, amount, cause);
    }

    /**
     * Whether a stack survives a kind of damage, because its item's `minecraft:damage_resistant`
     * names the damage: netherite survives fire and a nether star a blast. The store's damage
     * pipeline asks this as a guard, so a blast the runtime deals is turned aside too.
     * @param cause - The cause, by the server's name or Bedrock's.
     */
    public resistsDamage(entity: DataEntity, cause: string): boolean {
        const view = itemViewOf(entity);
        const tag = RESISTED_TAGS[damageCauseOf(cause)];
        return view !== undefined && tag !== undefined && this.host.resists(view.stack.name, tag);
    }

    /**
     * Takes up to `count` items out of a stack, which is what a mob picking it up does.
     * @returns The stack that was taken, or undefined when nothing of that id lies there.
     */
    public take(id: number, count?: number): StoredItemStack | undefined {
        const entity = this.host.byId(id);
        if (entity === undefined || entity.removed !== undefined || !isDroppedItem(entity)) return undefined;
        const view = itemViewOf(entity);
        if (view === undefined) return undefined;

        const available = view.stack.count;
        const taken = Math.min(available, count === undefined ? available : Math.max(0, Math.floor(count)));
        if (taken <= 0) return undefined;

        const remaining = available - taken;
        if (remaining === 0) this.host.remove(id, 'picked_up');
        else {
            updateView(entity, view, { stack: { ...view.stack, count: remaining } });
            this.host.stackChanged(id, remaining);
        }
        return { ...view.stack, count: taken };
    }

    /**
     * Moves the item one tick, in the order Java's `ItemEntity.tick` does: fluid movement or
     * gravity, then the move, then drag.
     *
     * Its collision box moves as Java's `Entity.move` moves one: up or down first, then along x and
     * then z, each stopped flush against the first block collision box in the way. Falling, it comes
     * to rest on the block's real shape: half a block up on a bottom slab, a sixteenth up on a
     * carpet, a block and a half up on a fence. Rising, it stops under a ceiling. A stack whose box
     * overlaps a block's shape, because it was dropped there or a block was placed on it, is pushed
     * out through the nearest face that is not a full cube instead, as Java's `ItemEntity` does.
     *
     * An item that would read a block of a chunk that is not loaded waits where it is, with the
     * speed it has, and writes nothing, so the probe never loads a chunk. An item at rest in air
     * writes nothing either. An item at rest in water or lava still takes fluid movement, so a
     * stack on the floor of a pool rises.
     *
     * @javaSource ItemEntity.tick
     * @javaSource Entity.move
     */
    private move(entity: DataEntity, tuning: ItemTuning): void {
        const position = entity.position;
        const motion = entity.body.velocity;
        const { width, height } = entity.facts.box;
        const half = width / 2;
        const boxAt = (x: number, feet: number, z: number): BoxBounds => ({
            min: { x: x - half, y: feet, z: z - half },
            max: { x: x + half, y: feet + height, z: z + half }
        });
        const feet = position.y - tuning.positionOffset;
        const bounds = boxAt(position.x, feet, position.z);

        const stuck = boundsHitSolid(bounds, this.cellShape);
        if (stuck === undefined) return;

        const fluid = this.fluidMotion(bounds);
        if (fluid === undefined) return;
        const floating = fluid !== null;

        // Fluid movement or gravity runs before a stuck stack is pushed out, so a waterlogged
        // block still floats the item.
        let motionX = motion.x;
        let motionY = motion.y;
        let motionZ = motion.z;
        if (fluid !== null) {
            motionX *= fluid.horizontal;
            motionZ *= fluid.horizontal;
            if (motionY < FLUID_LIFT_BELOW) motionY += FLUID_LIFT;
        } else motionY -= tuning.gravity;

        if (stuck) {
            this.pushOut(
                entity,
                tuning,
                { x: position.x, y: feet + height / 2, z: position.z },
                { x: motionX, y: motionY, z: motionZ }
            );
            return;
        }

        if (!floating && motion.x === 0 && motion.y === 0 && motion.z === 0) {
            const probe = -tuning.groundProbe;
            const below = sweepAxis(bounds, 'y', probe, this.cellShape);
            if (below !== feet + probe) return;
        }

        const nextFeet = sweepAxis(bounds, 'y', motionY, this.cellShape);
        if (nextFeet === undefined) return;
        const blockedY = nextFeet !== feet + motionY;
        const landed = blockedY && motionY < 0;
        if (blockedY) motionY = 0;

        const minX = sweepAxis(boxAt(position.x, nextFeet, position.z), 'x', motionX, this.cellShape);
        if (minX === undefined) return;
        let x = position.x + motionX;
        if (minX !== bounds.min.x + motionX) {
            x = minX + half;
            motionX = 0;
        }
        const minZ = sweepAxis(boxAt(x, nextFeet, position.z), 'z', motionZ, this.cellShape);
        if (minZ === undefined) return;
        let z = position.z + motionZ;
        if (minZ !== bounds.min.z + motionZ) {
            z = minZ + half;
            motionZ = 0;
        }

        const sideways = landed ? tuning.groundDrag : tuning.airDrag;
        motionX *= sideways;
        motionZ *= sideways;
        if (Math.abs(motionX) < tuning.slideStop) motionX = 0;
        if (Math.abs(motionZ) < tuning.slideStop) motionZ = 0;
        entity.body.velocity = { x: motionX, y: motionY * tuning.airDrag, z: motionZ };

        const next = { x, y: nextFeet + tuning.positionOffset, z };
        if (next.x === position.x && next.y === position.y && next.z === position.z) return;
        entity.position = next;
    }

    /**
     * One tick of a stack stuck in a block, as Java's `ItemEntity` runs it:
     * `moveTowardsClosestSpace` keeps three quarters of the speed `tick` already set, including
     * fluid movement or gravity, and sets the speed along the nearest open face's axis to
     * {@link CLOSEST_SPACE_PUSH}, then it moves through blocks and slows by the air drag on every
     * axis.
     * @param center - The middle of the stack's box, which picks the face.
     * @param motion - The speed after this tick's fluid movement or gravity.
     * @javaSee Entity.moveTowardsClosestSpace
     */
    private pushOut(entity: DataEntity, tuning: ItemTuning, center: EntityPosition, motion: EntityPosition): void {
        const face = closestOpenFace(center, this.cellShape);
        if (face === undefined) return;
        const kept = { x: motion.x * 0.75, y: motion.y * 0.75, z: motion.z * 0.75 };
        const pushed = { ...kept, [face.axis]: face.step * CLOSEST_SPACE_PUSH };
        const position = entity.position;
        const next = { x: position.x + pushed.x, y: position.y + pushed.y, z: position.z + pushed.z };
        // The push moves through blocks, so only whether every cell it ends in is loaded is asked:
        // a stack that would end in a chunk that is not loaded waits, as the sweep in `move` does.
        const { width, height } = entity.facts.box;
        const feet = next.y - tuning.positionOffset;
        const ends = {
            min: { x: next.x - width / 2, y: feet, z: next.z - width / 2 },
            max: { x: next.x + width / 2, y: feet + height, z: next.z + width / 2 }
        };
        if (boundsHitSolid(ends, (cell) => (this.cellShape(cell) === undefined ? undefined : [])) === undefined) return;
        entity.position = next;
        entity.body.velocity = {
            x: pushed.x * tuning.airDrag,
            y: pushed.y * tuning.airDrag,
            z: pushed.z * tuning.airDrag
        };
    }

    /**
     * The collision boxes of a block cell, or undefined when its chunk is not loaded. Above and
     * below the dimension's blocks is open, so a stack falls into the void.
     */
    private readonly cellShape: CellShape = (cell) => {
        if (cell.y < this.host.minY() || cell.y >= this.host.maxY()) return [];
        return this.host.collisionAt(cell);
    };

    /**
     * How a stack in water or lava changes speed this tick, or `null` when it is not deep enough
     * in either fluid for Java to float it. Undefined when a cell the fluid scan reads is not
     * loaded.
     *
     * Water wins over lava when both cover the stack, as `ItemEntity.tick` asks water first.
     * Java 26.4 compares the height with `ItemEntity.FLOAT_HEIGHT`, not with the item's eye height.
     *
     * @javaSource ItemEntity.tick
     * @javaSource ItemEntity.setUnderwaterMovement
     * @javaSource ItemEntity.setUnderLavaMovement
     * @javaSource ItemEntity.setFluidMovement
     * @javaSee ItemEntity.FLOAT_HEIGHT
     * @javaSee Entity.isInWater
     * @javaSee Entity.isInLava
     */
    private fluidMotion(bounds: BoxBounds): { readonly horizontal: number } | null | undefined {
        const water = this.fluidHeight(bounds, 'water');
        if (water === undefined) return undefined;
        if (water > FLOAT_HEIGHT) return { horizontal: WATER_HORIZONTAL };
        const lava = this.fluidHeight(bounds, 'lava');
        if (lava === undefined) return undefined;
        if (lava > FLOAT_HEIGHT) return { horizontal: LAVA_HORIZONTAL };
        return null;
    }

    /**
     * How far a fluid of one kind covers the stack, as Java's `Entity.getFluidHeight` reports it:
     * the highest fluid surface the deflated box meets, less the box's feet.
     *
     * @javaSource Entity.getFluidHeight
     * @javaSource EntityFluidInteraction.update
     * @javaSource FlowingFluid.getHeight
     * @javaSource FlowingFluid.getOwnHeight
     * @javaSee FlowingFluid.hasSameAbove
     */
    private fluidHeight(bounds: BoxBounds, kind: ItemFluid['kind']): number | undefined {
        const minX = Math.floor(bounds.min.x + FLUID_INTERACTION_INSET);
        const maxX = Math.ceil(bounds.max.x - FLUID_INTERACTION_INSET) - 1;
        const minY = Math.floor(bounds.min.y + FLUID_INTERACTION_INSET);
        const maxY = Math.ceil(bounds.max.y - FLUID_INTERACTION_INSET) - 1;
        const minZ = Math.floor(bounds.min.z + FLUID_INTERACTION_INSET);
        const maxZ = Math.ceil(bounds.max.z - FLUID_INTERACTION_INSET) - 1;
        const interactionMinY = bounds.min.y + FLUID_INTERACTION_INSET;
        let height = 0;

        for (let y = minY; y <= maxY; y += 1)
            for (let x = minX; x <= maxX; x += 1)
                for (let z = minZ; z <= maxZ; z += 1) {
                    const fluid = this.fluidAtCell({ x, y, z });
                    if (fluid === undefined) return undefined;
                    if (fluid === null || fluid.kind !== kind) continue;
                    const above = this.fluidAtCell({ x, y: y + 1, z });
                    if (above === undefined) return undefined;
                    const sameAbove = above !== null && above.kind === fluid.kind && above.source === fluid.source;
                    const surface = y + (sameAbove ? 1 : fluid.amount / 9);
                    if (surface >= interactionMinY) height = Math.max(height, surface - bounds.min.y);
                }
        return height;
    }

    /**
     * The fluid in a cell, or `null` when it holds none. Outside the dimension's blocks is empty,
     * as the cells above and below a stack in the void are. Undefined when the chunk is not loaded.
     */
    private fluidAtCell(cell: EntityPosition): ItemFluid | null | undefined {
        if (cell.y < this.host.minY() || cell.y >= this.host.maxY()) return null;
        return this.host.fluidAt(cell);
    }

    /**
     * Burns or pricks a stack lying in fire, lava or against a cactus, at the cadence and the
     * damage a player standing in the same block takes.
     * @returns Whether the stack burned away.
     */
    private burn(entity: DataEntity, view: ItemView, touched: readonly string[]): boolean {
        if (this.host.gameTime() % HAZARD_INTERVAL !== 0) return false;
        const cause = hazardIn(touched);
        if (cause === undefined) return false;
        const damage = HAZARD_DAMAGE[cause];
        if (damage === undefined || view.stack.count <= 0) return false;
        this.hurt(entity, damage, cause);
        return entity.removed !== undefined;
    }

    /**
     * Keeps a stack's fire, which clients draw on it: lava and fire set it alight as they do any
     * entity, water puts it out, and while it burns it takes `onFire` damage once a second, which
     * burns away a stack taken out of the lava before long. A stack that resists fire never
     * catches.
     * @returns Whether the fire burned the stack away.
     * @javaSee Entity.baseTick
     * @javaSee Entity.lavaIgnite
     * @javaSee BaseFireBlock.fireIgnite
     */
    private ignite(entity: DataEntity, touched: readonly string[]): boolean {
        const { body } = entity;
        if (this.resistsDamage(entity, DamageCause.Fire)) {
            body.fireTicks = 0;
            return false;
        }
        if (touched.some((block) => liquidOf(block) === WATER)) {
            body.fireTicks = 0;
            return false;
        }
        if (body.fireTicks > 0) {
            if (body.fireTicks % ON_FIRE_INTERVAL === 0) this.hurt(entity, ON_FIRE_DAMAGE, 'fire_tick');
            if (entity.removed !== undefined) return true;
            body.fireTicks -= 1;
        }
        body.fireTicks = igniteByContact(
            body.fireTicks,
            touched.some((block) => liquidOf(block) === LAVA),
            touched.some((block) => block in FIRE_BLOCK_DAMAGE)
        );
        return false;
    }

    /** The blocks the stack's box touches, from the feet up. */
    private touchedBlocks(entity: DataEntity, tuning: ItemTuning): string[] {
        const { x, z } = entity.position;
        const feet = entity.position.y - tuning.positionOffset;
        const half = entity.facts.box.width / 2 + HAZARD_CONTACT;
        const top = feet + entity.facts.box.height;
        const touched: string[] = [];
        for (let y = Math.floor(feet - HAZARD_CONTACT); y <= Math.floor(top); y += 1)
            for (let bx = Math.floor(x - half); bx <= Math.floor(x + half); bx += 1)
                for (let bz = Math.floor(z - half); bz <= Math.floor(z + half); bz += 1) {
                    const block = this.host.blockAt({ x: bx, y, z: bz });
                    if (block !== undefined) touched.push(block);
                }
        return touched;
    }

    /**
     * Draws a neighboring stack of the same thing into this one.
     *
     * A neighbor is a stack whose box meets this one's grown by the merge range sideways and not
     * at all up or down, as Java's `mergeWithNeighbours` finds them. Two 0.25 wide stacks merge
     * while their centers are less than 0.75 apart along each of x and z, so a pair thrown from
     * the same spot, which Java spreads at random, still meets a little way apart.
     *
     * Only the older of a pair absorbs, decided by runtime id, so two stacks meeting cannot each
     * swallow the other. All of it or none of it, as vanilla does: two stacks that will not both
     * fit are left as two. Read from the live index in runtime id order, so a stack another merge
     * took this tick has already left it and one that slid over this tick is found where it slid to.
     *
     * @javaSee ItemEntity.mergeWithNeighbours
     */
    private merge(entity: DataEntity, start: ItemView, tuning: ItemTuning): void {
        let view = start;
        if (view.stack.count >= this.maxCountOf(view.stack)) return;
        const max = this.maxCountOf(view.stack);
        const { x, y, z } = entity.position;
        // Every stack has the item's box, so a neighbor's center is less than a box width plus the
        // range away along x and z, and less than a box height up or down: the two boxes'
        // bottoms differ as their positions do.
        const { width, height } = entity.facts.box;
        const reach = width + tuning.mergeRange;

        // The index answers within a circle, which must take in the corners of the square.
        for (const other of this.host.itemsWithin(x, z, reach * Math.SQRT2)) {
            if (other === entity || other.removed !== undefined || other.id < entity.id) continue;
            const theirs = itemViewOf(other);
            if (theirs === undefined) continue;
            if (!sameItem(theirs.stack, view.stack)) continue;
            const at = other.position;
            if (Math.abs(at.x - x) >= reach || Math.abs(at.z - z) >= reach || Math.abs(at.y - y) >= height) continue;
            if (view.stack.count + theirs.stack.count > max) continue;

            // Java's `ItemEntity.merge`: the longer pickup delay and the younger age, so a stack
            // thrown a moment ago is not handed over at once, nor despawned with an old one.
            view = updateView(entity, view, {
                stack: { ...view.stack, count: view.stack.count + theirs.stack.count },
                pickupDelay: Math.max(view.pickupDelay, theirs.pickupDelay),
                age: Math.min(view.age, theirs.age)
            });
            this.host.remove(other.id, 'merged');
            this.host.stackChanged(entity.id, view.stack.count);
        }
    }

    /**
     * Gives the stack to the players standing close enough who are not spectators, in turn, and
     * takes it out of the world once one has taken all of it.
     *
     * A full inventory passes the stack on to the next player in reach. A partial fit leaves
     * what did not fit on the ground, and the next player in reach is offered that.
     */
    private pickUp(entity: DataEntity, tuning: ItemTuning): void {
        let view = itemViewOf(entity);
        if (view === undefined || view.pickupDelay > 0) return;

        for (const taker of this.host.players()) {
            if (taker.spectator === true || !this.reaches(entity, taker, tuning)) continue;
            const left = this.host.give(taker.id, entity.id, view.stack);
            if (left >= view.stack.count) continue;
            if (left <= 0) {
                this.host.remove(entity.id, 'picked_up');
                return;
            }
            view = updateView(entity, view, { stack: { ...view.stack, count: left } });
            this.host.stackChanged(entity.id, left);
        }
    }

    /**
     * Whether a player is close enough to take this stack, measured to their body: zero while the
     * stack lies beside the body, and only what lies beyond it counts.
     */
    private reaches(entity: DataEntity, player: ItemTaker, tuning: ItemTuning): boolean {
        const { x, z } = entity.position;
        const lying = entity.position.y - tuning.positionOffset;
        const feet = player.position.y;
        const head = feet + PLAYER_BODY_HEIGHT;
        const dy = lying < feet ? feet - lying : Math.max(0, lying - head);
        return Math.hypot(x - player.position.x, dy, z - player.position.z) <= tuning.pickupRange;
    }

    private maxCountOf(stack: StoredItemStack): number {
        return this.host.maxCount(stack.name);
    }
}
