/**
 * Reads the trees out of a generated chunk and finds the ones Java could not have grown.
 *
 * Java builds every tree with `TreeFeature.validTreePos`: a log or a leaf goes only where the
 * world holds air or a block in `#replaceable_by_trees`, which lists leaves and never logs. So a
 * later tree's leaves can fill around an earlier tree's trunk but never cut through it, in
 * whichever order the two chunks decorated. A trunk interrupted by a leaf is a block Java never
 * produces.
 *
 * The check runs over the Bedrock state names the generator hands out, such as
 * `minecraft:oak_log[pillar_axis=y]`, because that is what a player sees.
 *
 * @javaSee TreeFeature.validTreePos
 */
import { BlockRuntimeIds } from '@jsprismarine/prismarine/block/state/BlockRuntimeIds';
import type Chunk from '@jsprismarine/prismarine/world/chunk/Chunk';

/** A leaf with the same upright log directly below and above it. */
export interface SeveredTrunk {
    /** World coordinates of the leaf. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** The trunk's log state. */
    readonly log: string;
    /** The leaf state that cut it. */
    readonly leaf: string;
}

/**
 * The logs of trees whose branches climb diagonally: a mangrove's and a cherry's branching
 * trunks and an acacia's bent one. Two branches of one such tree can pass a column a block
 * apart with a leaf between them, so the pattern says nothing about them.
 */
const BRANCHING_LOGS: ReadonlySet<string> = new Set([
    'minecraft:mangrove_log',
    'minecraft:cherry_log',
    'minecraft:acacia_log'
]);

/** Whether a state is an upright log of a straight-trunked tree: the part a leaf cannot replace. */
const isUprightLog = (state: string): boolean =>
    /^minecraft:[a-z_]+_(log|stem)\[/.test(state) &&
    state.includes('pillar_axis=y') &&
    !state.includes('stripped_') &&
    !BRANCHING_LOGS.has(state.slice(0, state.indexOf('[')));

/** Whether a state is a leaf block of any tree. */
const isLeaf = (state: string): boolean => /^minecraft:[a-z_]*leaves(\[|$)/.test(state);

/**
 * Every leaf that sits inside a straight trunk: the same upright log below and above it.
 *
 * A trunk is placed before its own foliage and leaves never replace a log, so one tree never
 * leaves this pattern; only two trees merged without seeing each other do.
 */
export const severedTrunks = (chunk: Chunk): SeveredTrunk[] => {
    const minY = chunk.getMinY();
    const maxY = chunk.getMaxY();
    const names = new Map<number, string>();
    const nameOf = (runtimeId: number): string => {
        let name = names.get(runtimeId);
        if (name === undefined) {
            name = BlockRuntimeIds.getState(runtimeId)?.toString() ?? '';
            names.set(runtimeId, name);
        }
        return name;
    };

    const found: SeveredTrunk[] = [];
    for (let x = 0; x < 16; x++) {
        for (let z = 0; z < 16; z++) {
            let below = nameOf(chunk.getBlockRuntimeId(x, minY, z, 0));
            let here = nameOf(chunk.getBlockRuntimeId(x, minY + 1, z, 0));
            for (let y = minY + 1; y < maxY; y++) {
                const above = nameOf(chunk.getBlockRuntimeId(x, y + 1, z, 0));
                if (isLeaf(here) && isUprightLog(below) && below === above) {
                    found.push({ x: chunk.getX() * 16 + x, y, z: chunk.getZ() * 16 + z, log: below, leaf: here });
                }
                below = here;
                here = above;
            }
        }
    }
    return found;
};
