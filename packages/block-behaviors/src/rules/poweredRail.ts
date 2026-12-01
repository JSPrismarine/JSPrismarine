/**
 * Powered and activator rails, as Java's `PoweredRailBlock` passes power along them: a rail is
 * powered when redstone reaches it, or when a powered rail of its own kind within eight rails along
 * its line is.
 */
import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';
import type { JavaBlockState } from '@jsprismarine/mapping';

import { offset } from '../geometry';
import { javaStateOf } from '../state';
import { setJavaState } from './boneMeal';
import type { WorldActions } from '../world';

/** The Java rails that pass power along themselves. */
const POWERED_RAILS: ReadonlySet<string> = new Set(['minecraft:powered_rail', 'minecraft:activator_rail']);

/** How many rails along a line power reaches from the rail that has it. */
const MAX_SEARCH_DEPTH = 8;

/** Whether a Java state is a powered or activator rail. */
export const isPoweredRail = (state: JavaBlockState | undefined): state is JavaBlockState =>
    state !== undefined && POWERED_RAILS.has(state.name);

const hasNeighborSignal = (world: WorldActions, position: BlockPosition): boolean => world.redstonePower(position) > 0;

/**
 * Whether the rail at a position is one of the same kind, on the same line, and powered by redstone
 * or by a rail further along.
 *
 * @javaSource PoweredRailBlock.isSameRailWithPower
 */
const isSameRailWithPower = (
    world: WorldActions,
    position: BlockPosition,
    kind: string,
    forward: boolean,
    depth: number,
    shape: string
): boolean => {
    const block = world.getBlock(position);
    const state = block === undefined ? undefined : javaStateOf(block);
    if (block === undefined || state?.name !== kind) return false;
    const other = state.properties['shape'] ?? '';
    if (shape === 'east_west' && ['north_south', 'ascending_north', 'ascending_south'].includes(other)) return false;
    if (shape === 'north_south' && ['east_west', 'ascending_east', 'ascending_west'].includes(other)) return false;
    if (state.properties['powered'] !== 'true') return false;
    return hasNeighborSignal(world, position) || findPoweredRailSignal(world, block, state, forward, depth + 1);
};

/**
 * Whether power reaches a rail from the rails along its line in one direction, up to eight rails
 * away, stepping up or down a slope as the rail does.
 *
 * @javaSource PoweredRailBlock.findPoweredRailSignal
 */
const findPoweredRailSignal = (
    world: WorldActions,
    block: HookBlock,
    state: JavaBlockState,
    forward: boolean,
    depth: number
): boolean => {
    if (depth >= MAX_SEARCH_DEPTH) return false;
    let { x, y, z } = block.position;
    let checkBelow = true;
    let shape = state.properties['shape'] ?? '';
    switch (shape) {
        case 'north_south':
            z += forward ? 1 : -1;
            break;
        case 'east_west':
            x += forward ? -1 : 1;
            break;
        case 'ascending_east':
            if (forward) x--;
            else {
                x++;
                y++;
                checkBelow = false;
            }
            shape = 'east_west';
            break;
        case 'ascending_west':
            if (forward) {
                x--;
                y++;
                checkBelow = false;
            } else x++;
            shape = 'east_west';
            break;
        case 'ascending_north':
            if (forward) z++;
            else {
                z--;
                y++;
                checkBelow = false;
            }
            shape = 'north_south';
            break;
        case 'ascending_south':
            if (forward) {
                z++;
                y++;
                checkBelow = false;
            } else z--;
            shape = 'north_south';
            break;
        default:
            break;
    }
    const next = { x, y, z };
    if (isSameRailWithPower(world, next, state.name, forward, depth, shape)) return true;
    return checkBelow && isSameRailWithPower(world, offset(next, 'down'), state.name, forward, depth, shape);
};

/**
 * Powers or unpowers a powered or activator rail to match the redstone reaching it and the rails
 * along its line, then tells the block below it, and above it on a slope.
 *
 * @javaSource PoweredRailBlock.updateState
 */
export const updatePoweredRail = (world: WorldActions, block: HookBlock): void => {
    const state = javaStateOf(block);
    if (!isPoweredRail(state)) return;
    const powered = state.properties['powered'] === 'true';
    const should =
        hasNeighborSignal(world, block.position) ||
        findPoweredRailSignal(world, block, state, true, 0) ||
        findPoweredRailSignal(world, block, state, false, 0);
    if (should === powered) return;
    setJavaState(world, block, state.name, { ...state.properties, powered: String(should) });
    world.notifyNeighbors(offset(block.position, 'down'));
    if (state.properties['shape']?.startsWith('ascending_') === true)
        world.notifyNeighbors(offset(block.position, 'up'));
};
