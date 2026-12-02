import { describe, expect, it } from 'vitest';

import type { ContentItemDrop, ContentPosition } from '../content/world/adapter';
import { MOVE_ITEM_SPEED, NO_COOLDOWN_TIME, pushItemsTick } from './hopper';
import type { HopperBlock, HopperClock, HopperContainer, HopperFace, HopperItemEntity, HopperWorld } from './hopper';

const stone = (count: number): ContentItemDrop => ({ identifier: 'minecraft:stone', count });
const dirt = (count: number): ContentItemDrop => ({ identifier: 'minecraft:dirt', count });

/** A container of plain slots, with the timers of a hopper when it is given some. */
class Slots implements HopperContainer {
    public readonly slots: (ContentItemDrop | undefined)[];

    public constructor(
        size: number,
        items: readonly (ContentItemDrop | undefined)[] = [],
        public readonly clock?: HopperClock
    ) {
        this.slots = Array.from({ length: size }, (_, slot) => items[slot]);
    }

    public get size(): number {
        return this.slots.length;
    }

    public item(slot: number): ContentItemDrop | undefined {
        return this.slots[slot];
    }

    public setItem(slot: number, item: ContentItemDrop | undefined): void {
        this.slots[slot] = item;
    }

    public slotsForFace(): readonly number[] {
        return this.slots.map((_, slot) => slot);
    }

    public canPlaceItem(): boolean {
        return true;
    }

    public canTakeItem(): boolean {
        return true;
    }

    public counts(): (number | undefined)[] {
        return this.slots.map((slot) => slot?.count);
    }
}

const keyOf = (at: ContentPosition): string => `${at.x},${at.y},${at.z}`;

/** A world of containers by position and dropped stacks lying over the hopper at the origin. */
class FakeWorld implements HopperWorld {
    public gameTime = 0;
    public readonly containers = new Map<string, HopperContainer>();
    public readonly lying = new Map<number, ContentItemDrop>();
    public blockedAbove = false;

    public maxStackOf(): number {
        return 64;
    }

    public containerAt(at: ContentPosition): HopperContainer | undefined {
        return this.containers.get(keyOf(at));
    }

    public blocksPickup(): boolean {
        return this.blockedAbove;
    }

    public itemsAbove(): readonly HopperItemEntity[] {
        return [...this.lying].map(([id, item]) => ({ id, item }));
    }

    public takeItem(id: number, count: number): ContentItemDrop | undefined {
        const item = this.lying.get(id);
        if (item === undefined) return undefined;
        const taken = Math.min(count, item.count);
        if (taken === item.count) this.lying.delete(id);
        else this.lying.set(id, { ...item, count: item.count - taken });
        return { ...item, count: taken };
    }
}

const newClock = (): HopperClock => ({ cooldown: NO_COOLDOWN_TIME, tickedGameTime: 0 });

const hopperAt = (
    world: FakeWorld,
    position: ContentPosition,
    facing: HopperFace,
    items: readonly (ContentItemDrop | undefined)[] = [],
    enabled = true
): HopperBlock & { container: Slots & { clock: HopperClock } } => {
    const container = new Slots(5, items, newClock()) as Slots & { clock: HopperClock };
    world.containers.set(keyOf(position), container);
    return { position, facing, enabled, container };
};

/** Runs game ticks of hoppers in order, each tick advancing the game time. */
const run = (world: FakeWorld, hoppers: readonly HopperBlock[], ticks: number): void => {
    for (let tick = 0; tick < ticks; tick++) {
        world.gameTime++;
        for (const hopper of hoppers) pushItemsTick(world, hopper);
    }
};

const ORIGIN = { x: 0, y: 0, z: 0 };
const BELOW = { x: 0, y: -1, z: 0 };
const ABOVE = { x: 0, y: 1, z: 0 };

describe('pushItemsTick', () => {
    it('moves one item into the container it faces, then waits eight ticks', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down', [stone(3)]);
        const chest = new Slots(27);
        world.containers.set(keyOf(BELOW), chest);

        run(world, [hopper], 1);
        expect(hopper.container.counts()[0]).toBe(2);
        expect(chest.counts()[0]).toBe(1);

        run(world, [hopper], MOVE_ITEM_SPEED - 1);
        expect(chest.counts()[0]).toBe(1);
        run(world, [hopper], 1);
        expect(chest.counts()[0]).toBe(2);
    });

    it('pushes from the first slot holding something into the first slot that takes it', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down', [undefined, dirt(1), stone(1)]);
        // Slot by slot, so an empty slot before a matching stack gets the item.
        const chest = new Slots(3, [stone(5), undefined, dirt(4)]);
        world.containers.set(keyOf(BELOW), chest);

        run(world, [hopper], 1);
        expect(hopper.container.slots[1]).toBeUndefined();
        expect(chest.slots).toEqual([stone(5), dirt(1), dirt(4)]);

        run(world, [hopper], MOVE_ITEM_SPEED);
        expect(chest.slots).toEqual([stone(6), dirt(1), dirt(4)]);
    });

    it('pulls one item from the container above, from its first slot holding something', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down');
        const chest = new Slots(27, [undefined, stone(2), dirt(1)]);
        world.containers.set(keyOf(ABOVE), chest);

        run(world, [hopper], 1);
        expect(chest.counts().slice(0, 3)).toEqual([undefined, 1, 1]);
        expect(hopper.container.slots[0]).toEqual(stone(1));
    });

    it('takes a dropped stack lying above it whole, removing the entity', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down');
        world.lying.set(7, stone(10));

        run(world, [hopper], 1);
        expect(world.lying.has(7)).toBe(false);
        expect(hopper.container.slots[0]).toEqual(stone(10));
        expect(hopper.container.clock.cooldown).toBe(MOVE_ITEM_SPEED);
    });

    it('takes nothing dropped when the block above blocks it', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down');
        world.lying.set(7, stone(10));
        world.blockedAbove = true;

        run(world, [hopper], 20);
        expect(world.lying.get(7)).toEqual(stone(10));
        expect(hopper.container.slots.every((slot) => slot === undefined)).toBe(true);
    });

    it('takes what fits of a stack, which counts as no move and sets no cooldown', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down', [stone(64), stone(64), stone(64), stone(64), stone(60)]);
        world.lying.set(1, stone(10));

        run(world, [hopper], 1);
        expect(world.lying.get(1)).toEqual(stone(6));
        expect(hopper.container.counts()).toEqual([64, 64, 64, 64, 64]);
        expect(hopper.container.clock.cooldown).toBe(0);
    });

    it('goes on to the next dropped stack when the first only partly fits', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down', [stone(64), stone(64), stone(64), stone(60), dirt(61)]);
        world.lying.set(1, stone(10));
        world.lying.set(2, dirt(3));

        run(world, [hopper], 1);
        expect(world.lying.get(1)).toEqual(stone(6));
        expect(world.lying.has(2)).toBe(false);
        expect(hopper.container.counts()).toEqual([64, 64, 64, 64, 64]);
        expect(hopper.container.clock.cooldown).toBe(MOVE_ITEM_SPEED);
    });

    it('does nothing while disabled', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down', [stone(1)], false);
        const chest = new Slots(27, [], undefined);
        world.containers.set(keyOf(BELOW), chest);
        world.lying.set(1, dirt(1));

        run(world, [hopper], 20);
        expect(hopper.container.slots[0]).toEqual(stone(1));
        expect(chest.slots[0]).toBeUndefined();
        expect(world.lying.has(1)).toBe(true);
    });

    it('pushes nothing into a container with no room, and still pulls', () => {
        const world = new FakeWorld();
        const hopper = hopperAt(world, ORIGIN, 'down', [stone(1)]);
        world.containers.set(keyOf(BELOW), new Slots(1, [dirt(64)]));
        world.containers.set(keyOf(ABOVE), new Slots(1, [dirt(1)]));

        run(world, [hopper], 1);
        expect(hopper.container.slots.slice(0, 2)).toEqual([stone(1), dirt(1)]);
    });

    it('gives a hopper that takes a pushed item the same cooldown whichever of the two ticks first', () => {
        const SIDE = { x: 1, y: 0, z: 0 };
        for (const sideFirst of [true, false]) {
            const world = new FakeWorld();
            const pusher = hopperAt(world, ORIGIN, 'east', [stone(1)]);
            const side = hopperAt(world, SIDE, 'down');

            run(world, sideFirst ? [side, pusher] : [pusher, side], 1);
            expect(side.container.slots[0], `side first: ${sideFirst}`).toEqual(stone(1));
            // Eight less the tick it ran after taking the item, or seven when it had already ticked.
            expect(side.container.clock.cooldown, `side first: ${sideFirst}`).toBe(MOVE_ITEM_SPEED - 1);
        }
    });

    it('moves an item through a chain at one hopper every eight ticks', () => {
        const world = new FakeWorld();
        const top = hopperAt(world, ORIGIN, 'down', [stone(1)]);
        const below = hopperAt(world, BELOW, 'down');
        const chest = new Slots(27);
        world.containers.set(keyOf({ x: 0, y: -2, z: 0 }), chest);

        run(world, [top, below], MOVE_ITEM_SPEED - 1);
        expect(below.container.slots[0]).toEqual(stone(1));
        expect(chest.slots[0]).toBeUndefined();
        run(world, [top, below], 1);
        expect(chest.slots[0]).toEqual(stone(1));
    });
});
