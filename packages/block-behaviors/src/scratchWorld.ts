/**
 * A world a hook can run against without changing the real one: block writes land in an
 * overlay that later reads see, and everything else that acts, such as a drop, a sound or a
 * scheduled tick, goes nowhere. Reads that the overlay does not hold go to the real world.
 *
 * The survival check before a placement uses it: it runs the family's own `onPlace` and
 * neighbor rules over the block as if it were placed, and looks whether the block is still
 * there afterwards.
 */
import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';

import { AIR } from './identifiers';
import type { WorldActions } from './world';

const keyOf = (position: BlockPosition): string => `${position.x},${position.y},${position.z}`;

/** The acting members a scratch world swallows; every member not listed here reads through. */
const SWALLOWED = new Set<string | symbol>([
    'redstoneActivated',
    'setLiquid',
    'moveBlock',
    'dropItem',
    'removeEntity',
    'moveEntity',
    'playSound',
    'playBlockSound',
    'ringBell',
    'spawnParticle',
    'scheduleTick',
    'setBlockData',
    'runCommand',
    'notifyNeighbors',
    'notifyNeighbor'
]);

/** A scratch world over `base`, with its block reads, `setBlock` and `destroyBlock` over its overlay. */
export const scratchWorld = (base: WorldActions): WorldActions => {
    const overlay = new Map<string, HookBlock>();
    const write = (position: BlockPosition, identifier: string, states: HookBlock['states'] = {}): void => {
        const below = base.getBlock(position);
        overlay.set(keyOf(position), {
            identifier,
            states,
            position,
            dimension: below?.dimension ?? 'minecraft:overworld',
            ...(below?.level === undefined ? {} : { level: below.level })
        });
    };
    const read = (position: BlockPosition): HookBlock | undefined =>
        overlay.get(keyOf(position)) ?? base.getBlock(position);
    const own: Partial<WorldActions> = {
        getBlock: read,
        blockStateAt: (x, y, z) => read({ x, y, z }),
        // The real world's cells do not show the overlay, so the fluid rules read block by block.
        fluidCells: () => undefined,
        setBlock: (position, identifier, states) => write(position, identifier, states),
        destroyBlock: (position) => {
            write(position, AIR);
            return true;
        },
        spawnEntity: () => -1
    };
    return new Proxy(base, {
        get: (target, property, receiver) => {
            if (Reflect.has(own, property)) return Reflect.get(own, property);
            if (SWALLOWED.has(property)) return () => undefined;
            const value: unknown = Reflect.get(target, property, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
        }
    });
};
