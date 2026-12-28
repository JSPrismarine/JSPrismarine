/**
 * The `item-entities` mechanic of the `gameplay.mechanics` family: Java 26.3's `ItemEntity`, run
 * through the server's own dropped item system over the real content stack.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import type { ContentEntity } from '@jsprismarine/prismarine/content/world/adapter';
import { itemViewOf } from '@jsprismarine/prismarine/entity/data/droppedItems';
import { TestEntityWorld } from '@jsprismarine/prismarine/entity/data/testing';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { gameplayId } from './javaGameplay.ts';
import type { RealStack } from './serverStack.ts';
import { buildRealStack } from './serverStack.ts';

/** One gameplay identifier a scenario compares, such as `mechanic/item-entities`. */
interface ItemSubject {
    readonly id: string;
}

const MECHANIC: ItemSubject = { id: gameplayId('mechanic', 'item-entities') };

/** Java's `EntityType.ITEM` box: 0.25 wide and 0.25 tall. */
const JAVA_ITEM_WIDTH = 0.25;

/** How far Java's `mergeWithNeighbours` grows an item's box along x and z to find a neighbor. */
const JAVA_MERGE_INFLATE = 0.5;

/** Whether Java merges two resting stacks this far apart along x and z: their grown boxes meet. */
const javaMerges = (dx: number, dz: number): boolean => {
    const reach = JAVA_ITEM_WIDTH + JAVA_MERGE_INFLATE;
    return Math.abs(dx) < reach && Math.abs(dz) < reach;
};

let itemStack: RealStack | undefined;

/** A stack of its own, so ticking it moves nothing another scenario left in the shared one. */
const stack = (): RealStack => {
    itemStack ??= buildRealStack(new TestEntityWorld());
    return itemStack;
};

/** Where the stacks lie: on the test world's floor, far from anything another scenario placed. */
const GROUND: EntityPosition = { x: 70_000.5, y: 64, z: 70_000.5 };

/** Runs ticks the way the world does: each inside an open tick of the change log. */
const step = (real: RealStack, ticks = 1): void => {
    for (let tick = 0; tick < ticks; tick += 1) {
        real.runtime.store.beginTick();
        real.runtime.tick(tick);
        real.runtime.store.sealTick();
        real.world.advance();
    }
};

/** Removes every entity the scenario left, so the next pair starts alone. */
const clear = (real: RealStack): void => {
    real.runtime.store.beginTick();
    for (const entity of real.runtime.entities().toArray())
        if (entity.removed === undefined) real.runtime.remove(entity.id, 'parity item entity scenario step');
    real.runtime.store.sealTick();
};

/** Java `ItemEntity.FLOAT_HEIGHT`: a stack floats only while more than this of it is in fluid. */
const JAVA_FLOAT_HEIGHT = Math.fround(0.1);

/** Java `ItemEntity.setFluidMovement` lift, added while upward speed is below 0.06. */
const JAVA_FLUID_LIFT = Math.fround(0.0005);

/** Java `ItemEntity.setFluidMovement` upward-speed threshold for that lift. */
const JAVA_FLUID_LIFT_BELOW = Math.fround(0.06);

/** Java `Entity.getAirDrag` after the move. */
const JAVA_ITEM_AIR_DRAG = 0.98;

/** Java `ItemEntity.setUnderwaterMovement` sideways multiplier. */
const JAVA_WATER_HORIZONTAL = Math.fround(0.99);

/** Java `ItemEntity.setUnderLavaMovement` sideways multiplier. */
const JAVA_LAVA_HORIZONTAL = Math.fround(0.95);

/** Source fluid with air above is this tall, Java `FlowingFluid.getOwnHeight` of amount 8. */
const JAVA_SOURCE_FLUID_HEIGHT = 8 / 9;

/** Fills one column of a liquid in the test world, from `fromY` through `toY`. */
const fillColumn = (real: RealStack, x: number, z: number, fromY: number, toY: number, identifier: string): void => {
    for (let y = fromY; y <= toY; y += 1) real.world.setBlock({ x, y, z }, identifier);
};

/** Clears a column the scenario filled, so the next row finds air over the floor. */
const clearColumn = (real: RealStack, x: number, z: number, fromY: number, toY: number): void => {
    for (let y = fromY; y <= toY; y += 1) real.world.setBlock({ x, y, z }, 'minecraft:air');
};

/**
 * The scenarios that compare the server's dropped stacks with Java's, one row each. The merge
 * row's reference is `ItemEntity.mergeWithNeighbours`, which finds the neighbors in the item's
 * box inflated by 0.5, 0 and 0.5. The float row is `ItemEntity.setUnderwaterMovement`.
 */
export const itemEntityScenarios: readonly BehaviorScenario<ItemSubject>[] = [
    {
        name: 'item-entity-merge',
        java: "Two resting stacks of the same item merge when one's box, grown by 0.5 along x and z, meets the other's: centers less than 0.75 apart along each.",
        reference: "Java ItemEntity's merge with the stacks in its inflated box",
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            try {
                // Apart along one axis, then along both, each side of Java's edge.
                for (const [dx, dz] of [
                    [0.4, 0],
                    [0.7, 0],
                    [0.8, 0],
                    [0, 0.7],
                    [0.7, 0.7],
                    [0.5, 0.8]
                ] as const) {
                    real.runtime.store.beginTick();
                    const pair = [GROUND, { x: GROUND.x + dx, y: GROUND.y, z: GROUND.z + dz }].map((at) =>
                        real.runtime.droppedItems.spawn(at, { stack: { name: 'minecraft:cobblestone', count: 1 } })
                    );
                    real.runtime.store.sealTick();
                    const [first, second] = pair;
                    if (first === undefined || second === undefined) return 'the server spawned no dropped stack';
                    for (const item of pair) if (item !== undefined) item.body.velocity = { x: 0, y: 0, z: 0 };

                    step(real);
                    const merged = second.removed === 'merged' && itemViewOf(first)?.stack.count === 2;
                    clear(real);
                    const java = javaMerges(dx, dz);
                    if (merged !== java)
                        return `stacks ${dx} apart along x and ${dz} along z ${merged ? 'merge' : 'stay two'}, Java ${java ? 'merges them' : 'leaves two'}`;
                }
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
            }
        }
    },
    {
        name: 'item-entity-float',
        java: 'A dropped item in water rises toward the surface instead of sinking to the floor.',
        reference: 'Java ItemEntity.setUnderwaterMovement and ItemEntity.FLOAT_HEIGHT',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            const x = Math.floor(GROUND.x);
            const z = Math.floor(GROUND.z);
            try {
                fillColumn(real, x, z, GROUND.y, GROUND.y + 4, 'minecraft:water');
                real.runtime.store.beginTick();
                const item = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + 0.5, z: GROUND.z },
                    { stack: { name: 'minecraft:kelp', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (item === undefined) return 'the server spawned no dropped stack';
                const start = item.position.y;
                step(real, 240);
                if (item.removed !== undefined) return `the kelp stack left the world as ${item.removed}`;
                if (item.position.y <= start)
                    return `kelp in water stayed at ${item.position.y} from ${start}, Java floats it up`;
                if (item.position.y <= GROUND.y + 3)
                    return `kelp in water only reached ${item.position.y}, Java carries it toward the surface`;
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
                clearColumn(real, x, z, GROUND.y, GROUND.y + 4);
            }
        }
    },
    {
        name: 'item-entity-water-tick',
        java: 'From rest in water, one ItemEntity tick raises a stack by 0.0005, keeps 0.99 of sideways speed, then applies 0.98 air drag. Lift stops once upward speed is at least 0.06.',
        reference: 'Java ItemEntity.setUnderwaterMovement, setFluidMovement, FLOAT_HEIGHT and Entity.getAirDrag',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            const x = Math.floor(GROUND.x);
            const z = Math.floor(GROUND.z);
            try {
                fillColumn(real, x, z, GROUND.y, GROUND.y + 4, 'minecraft:water');
                real.runtime.store.beginTick();
                const resting = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + 0.5, z: GROUND.z },
                    { stack: { name: 'minecraft:cobblestone', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (resting === undefined) return 'the server spawned no dropped stack';
                resting.body.velocity = { x: 0.1, y: 0, z: 0 };
                const start = resting.position.y;
                step(real);
                const rise = resting.position.y - start;
                if (Math.abs(rise - JAVA_FLUID_LIFT) > 1e-9)
                    return `a resting stack rose ${rise} in water, Java rises ${JAVA_FLUID_LIFT}`;
                if (Math.abs(resting.body.velocity.x - 0.1 * JAVA_WATER_HORIZONTAL * JAVA_ITEM_AIR_DRAG) > 1e-9)
                    return `sideways speed in water is ${resting.body.velocity.x}, Java keeps ${0.1 * JAVA_WATER_HORIZONTAL * JAVA_ITEM_AIR_DRAG}`;
                if (Math.abs(resting.body.velocity.y - JAVA_FLUID_LIFT * JAVA_ITEM_AIR_DRAG) > 1e-9)
                    return `upward speed from rest is ${resting.body.velocity.y}, Java leaves ${JAVA_FLUID_LIFT * JAVA_ITEM_AIR_DRAG}`;
                clear(real);

                real.runtime.store.beginTick();
                const capped = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + 0.5, z: GROUND.z },
                    { stack: { name: 'minecraft:cobblestone', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (capped === undefined) return 'the server spawned no dropped stack';
                capped.body.velocity = { x: 0, y: JAVA_FLUID_LIFT_BELOW, z: 0 };
                step(real);
                if (Math.abs(capped.body.velocity.y - JAVA_FLUID_LIFT_BELOW * JAVA_ITEM_AIR_DRAG) > 1e-9)
                    return `upward speed at 0.06 became ${capped.body.velocity.y}, Java adds no lift and keeps ${JAVA_FLUID_LIFT_BELOW * JAVA_ITEM_AIR_DRAG}`;
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
                clearColumn(real, x, z, GROUND.y, GROUND.y + 4);
            }
        }
    },
    {
        name: 'item-entity-lava-tick',
        java: 'A fire-resistant stack in lava floats with the same 0.0005 lift as water, and keeps 0.95 of sideways speed before 0.98 air drag.',
        reference: 'Java ItemEntity.setUnderLavaMovement and setFluidMovement',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            const x = Math.floor(GROUND.x);
            const z = Math.floor(GROUND.z);
            try {
                fillColumn(real, x, z, GROUND.y, GROUND.y + 4, 'minecraft:lava');
                real.runtime.store.beginTick();
                const item = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + 0.5, z: GROUND.z },
                    { stack: { name: 'minecraft:netherite_ingot', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (item === undefined) return 'the server spawned no dropped stack';
                item.body.velocity = { x: 0.1, y: 0, z: 0 };
                const start = item.position.y;
                step(real);
                if (item.removed !== undefined) return `the netherite stack left the world as ${item.removed}`;
                const rise = item.position.y - start;
                if (Math.abs(rise - JAVA_FLUID_LIFT) > 1e-9)
                    return `netherite rose ${rise} in lava, Java rises ${JAVA_FLUID_LIFT}`;
                if (Math.abs(item.body.velocity.x - 0.1 * JAVA_LAVA_HORIZONTAL * JAVA_ITEM_AIR_DRAG) > 1e-9)
                    return `sideways speed in lava is ${item.body.velocity.x}, Java keeps ${0.1 * JAVA_LAVA_HORIZONTAL * JAVA_ITEM_AIR_DRAG}`;
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
                clearColumn(real, x, z, GROUND.y, GROUND.y + 4);
            }
        }
    },
    {
        name: 'item-entity-float-threshold',
        java: 'A stack floats only while water covers more than FLOAT_HEIGHT 0.1 of its box. Eye height 0.2125 is not the threshold: 0.05 of water still falls, and 0.15 of water still floats.',
        reference: 'Java ItemEntity.tick, ItemEntity.FLOAT_HEIGHT and FlowingFluid.getOwnHeight',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            const x = Math.floor(GROUND.x);
            const z = Math.floor(GROUND.z);
            try {
                real.world.setBlock({ x, y: GROUND.y, z }, 'minecraft:water');
                real.runtime.store.beginTick();
                const shallow = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + JAVA_SOURCE_FLUID_HEIGHT - 0.05, z: GROUND.z },
                    { stack: { name: 'minecraft:cobblestone', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (shallow === undefined) return 'the server spawned no dropped stack';
                shallow.body.velocity = { x: 0, y: 0, z: 0 };
                step(real);
                if (shallow.body.velocity.y >= 0)
                    return `a stack with 0.05 of water over its feet has upward speed ${shallow.body.velocity.y}, Java still applies gravity below FLOAT_HEIGHT ${JAVA_FLOAT_HEIGHT}`;
                clear(real);

                real.runtime.store.beginTick();
                const between = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + JAVA_SOURCE_FLUID_HEIGHT - 0.15, z: GROUND.z },
                    { stack: { name: 'minecraft:cobblestone', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (between === undefined) return 'the server spawned no dropped stack';
                between.body.velocity = { x: 0, y: 0, z: 0 };
                step(real);
                if (between.body.velocity.y <= 0)
                    return `a stack with 0.15 of water over its feet has speed ${between.body.velocity.y}, Java floats it because 0.15 is above FLOAT_HEIGHT ${JAVA_FLOAT_HEIGHT}`;
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
                real.world.setBlock({ x, y: GROUND.y, z }, 'minecraft:air');
            }
        }
    },
    {
        name: 'item-entity-fluid-current',
        java: 'Flowing water pushes a dropped item along the current, as Entity.updateFluidInteraction does at the end of ItemEntity.tick.',
        reference: 'Java ItemEntity.tick and Entity.updateFluidInteraction',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            const x = Math.floor(GROUND.x);
            const z = Math.floor(GROUND.z);
            try {
                real.world.setBlock({ x, y: GROUND.y, z }, 'minecraft:flowing_water', { liquid_depth: 1 });
                real.world.setBlock({ x: x - 1, y: GROUND.y, z }, 'minecraft:water');
                real.runtime.store.beginTick();
                const item = real.runtime.droppedItems.spawn(
                    { x: GROUND.x, y: GROUND.y + 0.2, z: GROUND.z },
                    { stack: { name: 'minecraft:cobblestone', count: 1 } }
                );
                real.runtime.store.sealTick();
                if (item === undefined) return 'the server spawned no dropped stack';
                item.body.velocity = { x: 0, y: 0, z: 0 };
                const startX = item.position.x;
                step(real, 10);
                if (item.position.x === startX)
                    return 'flowing water left the stack where it lay, Java pushes it along the current';
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
                real.world.setBlock({ x, y: GROUND.y, z }, 'minecraft:air');
                real.world.setBlock({ x: x - 1, y: GROUND.y, z }, 'minecraft:air');
            }
        }
    },
    {
        name: 'item-entity-despawn',
        java: 'A dropped stack despawns after five minutes (6000 ticks) of lying in the world.',
        reference: 'Java ItemEntity.tick and ItemEntity.LIFETIME',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            try {
                // One tick short of the lifetime is still there.
                real.runtime.store.beginTick();
                const young = real.runtime.droppedItems.spawn(GROUND, {
                    stack: { name: 'minecraft:cobblestone', count: 1 },
                    age: 5998
                });
                real.runtime.store.sealTick();
                if (young === undefined) return 'the server spawned no dropped stack';
                step(real);
                if (young.removed !== undefined)
                    return `a stack one tick short of its lifetime left as ${young.removed}, Java keeps it`;
                clear(real);

                real.runtime.store.beginTick();
                const old = real.runtime.droppedItems.spawn(GROUND, {
                    stack: { name: 'minecraft:cobblestone', count: 1 },
                    age: 5999
                });
                real.runtime.store.sealTick();
                if (old === undefined) return 'the server spawned no dropped stack';
                step(real);
                if (old.removed !== 'despawn')
                    return `a stack at its lifetime left as ${old.removed ?? 'still there'}, Java despawns it`;
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
            }
        }
    },
    {
        name: 'item-entity-pickup-delay',
        java: 'A dropped stack waits its pickup delay before a player may take it: ten ticks for a placed stack and forty for a thrown one.',
        reference: 'Java ItemEntity.pickupDelay and ItemEntity.tick',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const real = stack();
            const taker: ContentEntity = { id: 1, identifier: 'minecraft:player', position: GROUND };
            try {
                real.world.players = [taker];
                real.runtime.store.beginTick();
                const placed = real.runtime.droppedItems.spawn(GROUND, {
                    stack: { name: 'minecraft:cobblestone', count: 1 }
                });
                real.runtime.store.sealTick();
                if (placed === undefined) return 'the server spawned no dropped stack';
                // The placed stack's ten-tick delay: still there after nine ticks.
                step(real, 9);
                if (placed.removed !== undefined) return `a placed stack was taken after nine ticks, Java waits ten`;
                step(real);
                if (placed.removed !== 'picked_up')
                    return `a placed stack is still there after ten ticks, Java lets a player take it`;
                clear(real);

                real.world.players = [taker];
                real.runtime.store.beginTick();
                const thrown = real.runtime.droppedItems.spawn(GROUND, {
                    stack: { name: 'minecraft:cobblestone', count: 1 },
                    thrown: true
                });
                real.runtime.store.sealTick();
                if (thrown === undefined) return 'the server spawned no dropped stack';
                step(real, 39);
                if (thrown.removed !== undefined) return `a thrown stack was taken before forty ticks`;
                step(real);
                if (thrown.removed !== 'picked_up') return `a thrown stack is still there after forty ticks`;
                return undefined;
            } finally {
                real.world.players = [];
                clear(real);
            }
        }
    }
];
