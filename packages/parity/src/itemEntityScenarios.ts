/**
 * The `item-entities` mechanic of the `gameplay.mechanics` family: Java 26.3's `ItemEntity`, run
 * through the server's own dropped item system over the real content stack.
 */
import type { EntityPosition } from '@jsprismarine/entities';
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

/** Fills one column of water in the test world, from `fromY` through `toY`. */
const fillWater = (real: RealStack, x: number, z: number, fromY: number, toY: number): void => {
    for (let y = fromY; y <= toY; y += 1) real.world.setBlock({ x, y, z }, 'minecraft:water');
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
                fillWater(real, x, z, GROUND.y, GROUND.y + 4);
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
    }
];
