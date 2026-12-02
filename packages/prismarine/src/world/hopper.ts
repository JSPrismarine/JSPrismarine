/**
 * A hopper block moving items, transcribed from Java's `HopperBlockEntity`.
 *
 * Every game tick an enabled hopper off its cooldown pushes one item from its first nonempty slot
 * into the container it faces, then, unless it is full, pulls one item from the container above it
 * or takes a dropped stack lying in its suck box. Either move puts it on an eight-tick cooldown.
 *
 * This module decides the moves and nothing else. {@link HopperWorld} answers what is around a
 * hopper: the containers next to it, the item entities above it and whether the block above it
 * blocks them, and `world/hopperWorld.ts` answers it from a live world.
 *
 * Not yet transcribed: a hopper reading from or into an entity container such as a chest minecart
 * (`getEntityContainer`), the containers whose slots take only some items (the brewing stand, the
 * crafter, the composter, the chiseled bookshelf, the decorated pot and the jukebox), and Java's
 * `entityInside`, which also tries a pickup when an item entity's own tick finds it inside the
 * hopper's block. The suck box covers the same space on the hopper's own tick.
 */
import type { ContentItemDrop, ContentPosition } from '../content/world/adapter';
import { sameDrop } from '../entity/equipment';

/**
 * How many game ticks a hopper waits after it moved an item.
 *
 * @javaSource HopperBlockEntity.MOVE_ITEM_SPEED
 */
export const MOVE_ITEM_SPEED = 8;

/** A hopper's cooldown before it has ever moved anything, Java's `NO_COOLDOWN_TIME`. */
export const NO_COOLDOWN_TIME = -1;

/** One of the six directions, as Java's `Direction` names them. */
export type HopperFace = 'down' | 'up' | 'north' | 'south' | 'west' | 'east';

const OFFSETS: Readonly<Record<HopperFace, ContentPosition>> = {
    down: { x: 0, y: -1, z: 0 },
    up: { x: 0, y: 1, z: 0 },
    north: { x: 0, y: 0, z: -1 },
    south: { x: 0, y: 0, z: 1 },
    west: { x: -1, y: 0, z: 0 },
    east: { x: 1, y: 0, z: 0 }
};

const OPPOSITES: Readonly<Record<HopperFace, HopperFace>> = {
    down: 'up',
    up: 'down',
    north: 'south',
    south: 'north',
    west: 'east',
    east: 'west'
};

/** The block one step from a position in a direction. */
export const offsetTo = (at: ContentPosition, face: HopperFace): ContentPosition => {
    const by = OFFSETS[face];
    return { x: at.x + by.x, y: at.y + by.y, z: at.z + by.z };
};

/**
 * The opposite direction.
 *
 * @javaSource Direction.getOpposite
 */
export const oppositeOf = (face: HopperFace): HopperFace => OPPOSITES[face];

/**
 * A hopper's timers, which Java keeps on the block entity: the cooldown it counts down, and the
 * game tick it last ran, which a hopper passing an item to another reads.
 */
export interface HopperClock {
    /** Java's `cooldownTime`. */
    cooldown: number;
    /** Java's `tickedGameTime`. */
    tickedGameTime: number;
}

/**
 * A container a hopper reads from or writes into, Java's `Container`, with what
 * `WorldlyContainer` adds for a container whose faces lead to different slots.
 */
export interface HopperContainer {
    /** How many slots it has. */
    readonly size: number;
    /** The stack in a slot, or undefined for an empty one. */
    item(slot: number): ContentItemDrop | undefined;
    /** Puts a stack in a slot, or empties it. */
    setItem(slot: number, item: ContentItemDrop | undefined): void;
    /**
     * The slots a face leads to, in order, Java's `getSlotsForFace`; every slot for a container
     * that is not worldly.
     */
    slotsForFace(face: HopperFace): readonly number[];
    /**
     * Whether a stack may go into a slot through a face, Java's `canPlaceItem` and, for a worldly
     * container given a face, `canPlaceItemThroughFace`.
     */
    canPlaceItem(slot: number, item: ContentItemDrop, face: HopperFace | undefined): boolean;
    /** Whether a stack may leave a slot through a face, Java's `canTakeItemThroughFace`. */
    canTakeItem(slot: number, item: ContentItemDrop, face: HopperFace): boolean;
    /** The timers of a container that is a hopper, which an item moving into it can set. */
    readonly clock?: HopperClock;
}

/** A dropped stack a hopper can take. */
export interface HopperItemEntity {
    readonly id: number;
    readonly item: ContentItemDrop;
}

/** What a hopper asks about the world around it. */
export interface HopperWorld {
    /**
     * The game tick now.
     *
     * @javaSee LevelAccessor.getGameTime
     */
    readonly gameTime: number;
    /** The most of one item a stack holds. */
    maxStackOf(item: ContentItemDrop): number;
    /**
     * The container in a block, or undefined for a block that is none, Java's `getContainerAt`
     * reading the block alone. Both halves of a double chest are one container.
     */
    containerAt(at: ContentPosition): HopperContainer | undefined;
    /**
     * Whether the block at a position keeps items from the hopper under it: a block whose
     * collision shape fills it, unless it is in `#minecraft:does_not_block_hoppers`.
     */
    blocksPickup(at: ContentPosition): boolean;
    /** The dropped stacks in the hopper's suck box, in the order Java lists them. */
    itemsAbove(hopper: ContentPosition): readonly HopperItemEntity[];
    /**
     * Takes up to `count` items from a dropped stack, removing the entity when none are left.
     * @returns What was taken, or undefined when the entity is gone.
     */
    takeItem(id: number, count: number): ContentItemDrop | undefined;
}

/** A hopper block, as its block state and block entity describe it. */
export interface HopperBlock {
    readonly position: ContentPosition;
    /** Java's `facing`, which is never `up`. */
    readonly facing: HopperFace;
    /** Java's `enabled`, which redstone power clears. */
    readonly enabled: boolean;
    /** Its five slots and its timers. */
    readonly container: HopperContainer & { readonly clock: HopperClock };
}

/** One stack fewer, or undefined for the last one. */
const less = (stack: ContentItemDrop): ContentItemDrop | undefined =>
    stack.count > 1 ? { ...stack, count: stack.count - 1 } : undefined;

const range = (size: number): number[] => Array.from({ length: size }, (_, slot) => slot);

/**
 * Whether every slot is empty.
 *
 * @javaSee Container.isEmpty
 */
const isEmpty = (container: HopperContainer): boolean => {
    for (let slot = 0; slot < container.size; slot++) if (container.item(slot) !== undefined) return false;
    return true;
};

/** @javaSource HopperBlockEntity.inventoryFull */
const inventoryFull = (world: HopperWorld, container: HopperContainer): boolean => {
    for (let slot = 0; slot < container.size; slot++) {
        const stack = container.item(slot);
        if (stack === undefined || stack.count !== world.maxStackOf(stack)) return false;
    }
    return true;
};

/**
 * Whether no slot a face leads to has room. An empty slot has room.
 *
 * @javaSource HopperBlockEntity.isFullContainer
 */
const isFullContainer = (world: HopperWorld, container: HopperContainer, face: HopperFace): boolean => {
    for (const slot of container.slotsForFace(face)) {
        const stack = container.item(slot);
        if (stack === undefined || stack.count < world.maxStackOf(stack)) return false;
    }
    return true;
};

/** @javaSource HopperBlockEntity.canMergeItems */
const canMergeItems = (world: HopperWorld, held: ContentItemDrop, stack: ContentItemDrop): boolean =>
    held.count < world.maxStackOf(held) && sameDrop({ ...held, count: 1 }, { ...stack, count: 1 });

/**
 * Puts what fits of a stack into one slot. A hopper that was empty and takes an item waits a full
 * cooldown before it passes it on, a tick less when it takes it from a hopper that ticked earlier
 * in the same game tick.
 *
 * @javaSource HopperBlockEntity.tryMoveInItem
 * @returns What is left of the stack, or undefined when all of it went in.
 */
const tryMoveInItem = (
    world: HopperWorld,
    from: HopperContainer | undefined,
    to: HopperContainer,
    stack: ContentItemDrop,
    slot: number,
    face: HopperFace | undefined
): ContentItemDrop | undefined => {
    const held = to.item(slot);
    if (!to.canPlaceItem(slot, stack, face)) return stack;

    let moved = false;
    let rest: ContentItemDrop | undefined = stack;
    const wasEmpty = isEmpty(to);
    if (held === undefined) {
        to.setItem(slot, stack);
        rest = undefined;
        moved = true;
    } else if (canMergeItems(world, held, stack)) {
        const count = Math.min(stack.count, world.maxStackOf(stack) - held.count);
        rest = stack.count > count ? { ...stack, count: stack.count - count } : undefined;
        to.setItem(slot, { ...held, count: held.count + count });
        moved = count > 0;
    }

    if (moved && wasEmpty && to.clock !== undefined && to.clock.cooldown <= MOVE_ITEM_SPEED) {
        const earlier = from?.clock !== undefined && to.clock.tickedGameTime >= from.clock.tickedGameTime ? 1 : 0;
        to.clock.cooldown = MOVE_ITEM_SPEED - earlier;
    }
    return rest;
};

/**
 * Puts a stack into a container, slot by slot: the slots the face leads to when there is a face,
 * every slot otherwise.
 *
 * @javaSource HopperBlockEntity.addItem(Lnet/minecraft/world/Container;Lnet/minecraft/world/Container;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/core/Direction;)Lnet/minecraft/world/item/ItemStack;
 * @returns What did not fit, or undefined when all of it went in.
 */
export const addItem = (
    world: HopperWorld,
    from: HopperContainer | undefined,
    to: HopperContainer,
    stack: ContentItemDrop,
    face: HopperFace | undefined
): ContentItemDrop | undefined => {
    const slots = face === undefined ? range(to.size) : to.slotsForFace(face);
    let rest: ContentItemDrop | undefined = stack;
    for (const slot of slots) {
        if (rest === undefined) break;
        rest = tryMoveInItem(world, from, to, rest, slot, face);
    }
    return rest;
};

/**
 * How many of a stack a container's slots take, which is what {@link addItem} with no face would
 * put in: an empty slot takes the rest of the stack, and a slot holding the same item tops up.
 */
const roomFor = (world: HopperWorld, to: HopperContainer, stack: ContentItemDrop): number => {
    let room = 0;
    for (let slot = 0; slot < to.size && room < stack.count; slot++) {
        if (!to.canPlaceItem(slot, stack, undefined)) continue;
        const held = to.item(slot);
        if (held === undefined) room = stack.count;
        else if (canMergeItems(world, held, stack)) room += world.maxStackOf(stack) - held.count;
    }
    return Math.min(room, stack.count);
};

/**
 * Takes what fits of a dropped stack. The entity goes once all of it is taken, and keeps the rest
 * otherwise.
 *
 * @javaSource HopperBlockEntity.addItem(Lnet/minecraft/world/Container;Lnet/minecraft/world/entity/item/ItemEntity;)Z
 * @returns Whether the whole stack was taken. A stack only partly taken reads as no move, so the
 *   hopper goes on to the next item entity and sets no cooldown for it.
 */
const addItemEntity = (world: HopperWorld, to: HopperContainer, lying: HopperItemEntity): boolean => {
    const room = roomFor(world, to, lying.item);
    if (room <= 0) return false;
    const taken = world.takeItem(lying.id, room);
    if (taken === undefined) return false;
    addItem(world, undefined, to, taken, undefined);
    return taken.count >= lying.item.count;
};

/** @javaSource HopperBlockEntity.tryTakeInItemFromSlot */
const tryTakeInItemFromSlot = (
    world: HopperWorld,
    hopper: HopperContainer,
    source: HopperContainer,
    slot: number,
    face: HopperFace
): boolean => {
    const stack = source.item(slot);
    if (stack === undefined || !source.canTakeItem(slot, stack, face)) return false;

    if (addItem(world, source, hopper, { ...stack, count: 1 }, undefined) !== undefined) return false;
    source.setItem(slot, less(stack));
    return true;
};

/**
 * Pulls one item from the container above, or else takes a dropped stack lying in the suck box
 * when the block above lets items through.
 *
 * @javaSource HopperBlockEntity.suckInItems
 */
export const suckInItems = (world: HopperWorld, hopper: HopperBlock): boolean => {
    const above = offsetTo(hopper.position, 'up');
    const source = world.containerAt(above);
    if (source !== undefined) {
        for (const slot of source.slotsForFace('down'))
            if (tryTakeInItemFromSlot(world, hopper.container, source, slot, 'down')) return true;
        return false;
    }

    if (world.blocksPickup(above)) return false;
    for (const lying of world.itemsAbove(hopper.position)) {
        if (addItemEntity(world, hopper.container, lying)) return true;
    }
    return false;
};

/**
 * Pushes one item, from the first slot whose item fits, into the container the hopper faces.
 *
 * @javaSource HopperBlockEntity.ejectItems
 */
export const ejectItems = (world: HopperWorld, hopper: HopperBlock): boolean => {
    const destination = world.containerAt(offsetTo(hopper.position, hopper.facing));
    if (destination === undefined) return false;

    const face = oppositeOf(hopper.facing);
    if (isFullContainer(world, destination, face)) return false;

    for (let slot = 0; slot < hopper.container.size; slot++) {
        const stack = hopper.container.item(slot);
        if (stack === undefined) continue;
        if (addItem(world, hopper.container, destination, { ...stack, count: 1 }, face) !== undefined) continue;
        hopper.container.setItem(slot, less(stack));
        return true;
    }
    return false;
};

/**
 * Pushes, then pulls, and starts the cooldown when either moved an item.
 *
 * @javaSource HopperBlockEntity.tryMoveItems
 */
const tryMoveItems = (world: HopperWorld, hopper: HopperBlock): boolean => {
    const { clock } = hopper.container;
    if (clock.cooldown > 0 || !hopper.enabled) return false;

    let moved = false;
    if (!isEmpty(hopper.container)) moved = ejectItems(world, hopper);
    // Java's `|=`, which pulls even when the push moved something.
    if (!inventoryFull(world, hopper.container)) moved = suckInItems(world, hopper) || moved;
    if (!moved) return false;

    clock.cooldown = MOVE_ITEM_SPEED;
    return true;
};

/**
 * One game tick of a hopper: the cooldown counts down, and a hopper off it tries to move.
 *
 * @javaSource HopperBlockEntity.pushItemsTick
 * @returns Whether it moved an item.
 */
export const pushItemsTick = (world: HopperWorld, hopper: HopperBlock): boolean => {
    const { clock } = hopper.container;
    clock.cooldown--;
    clock.tickedGameTime = world.gameTime;
    if (clock.cooldown > 0) return false;

    clock.cooldown = 0;
    return tryMoveItems(world, hopper);
};
