/**
 * How a rail joins the rails around it, Java's `RailState`.
 *
 * A rail placed beside other rails turns to run into them, and turns them to run into it: two
 * rails at a right angle make a plain rail curve, a rail one block higher makes it slope up, and
 * a rail that already joins two others is left alone. A powered, detector or activator rail joins
 * its neighbors the same way but never curves. Each rail reads its Java state through
 * `@jsprismarine/mapping`, so Bedrock's `rail_direction` numbering is spelled in one place.
 *
 * @javaSee RailState.place
 */
import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';
import type { JavaBlockState } from '@jsprismarine/mapping';
import { blocksTable } from '@jsprismarine/mapping/tables';

import { HORIZONTAL_FACES, offset } from '../geometry';
import { javaStateOf } from '../state';
import type { WorldActions } from '../world';
import { setJavaState } from './boneMeal';
import { placementRuleOf } from './javaPlacement';

/** Java's block tag for every rail, `BlockTags.RAILS`. */
const RAILS_TAG = 'minecraft:rails';

/** A shape only a rail that curves can take, which is what tells it apart from a straight one. */
const CURVED_SHAPE = 'south_east';

/**
 * Whether a block is a rail. The host's `minecraft:rails` tag answers when it has one; without
 * it, a rail is a block Java places as a `BaseRailBlock`.
 *
 * @javaSource BaseRailBlock.isRail(Lnet/minecraft/world/level/block/state/BlockState;)Z
 */
export const isRailBlock = (world: WorldActions, block: HookBlock): boolean => {
    const tagged = world.hasBlockTag?.(block, RAILS_TAG);
    if (tagged !== undefined) return tagged;
    const java = javaStateOf(block);
    return java !== undefined && placementRuleOf(java.name) === 'BaseRailBlock';
};

/**
 * Whether the block at a position is a rail.
 *
 * @javaSource BaseRailBlock.isRail(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;)Z
 */
const isRailAt = (world: WorldActions, position: BlockPosition): boolean => {
    const block = world.getBlock(position);
    return block !== undefined && isRailBlock(world, block);
};

/**
 * Whether a rail only runs straight, Java's `BaseRailBlock.isStraight`: the rails whose shape
 * property has no curves, which is every rail but the plain one.
 *
 * @javaSee BaseRailBlock.isStraight()Z
 */
export const isStraightRail = (state: JavaBlockState): boolean =>
    blocksTable.blocks[state.name]?.properties?.['shape']?.includes(CURVED_SHAPE) !== true;

const shapeOf = (state: JavaBlockState): string => state.properties['shape'] ?? 'north_south';

const sameState = (left: JavaBlockState | undefined, right: JavaBlockState): boolean =>
    left !== undefined &&
    left.name === right.name &&
    Object.keys(right.properties).length === Object.keys(left.properties).length &&
    Object.entries(right.properties).every(([property, value]) => left.properties[property] === value);

/**
 * One rail and the positions it runs into, which Java works out afresh each time a rail is
 * asked, and rewrites the rail with as it joins more neighbors.
 */
class RailState {
    private state: JavaBlockState;
    private readonly straight: boolean;
    private readonly connections: BlockPosition[] = [];

    public constructor(
        private readonly world: WorldActions,
        private readonly block: HookBlock,
        state: JavaBlockState
    ) {
        this.state = state;
        this.straight = isStraightRail(state);
        this.updateConnections(shapeOf(state));
    }

    public get position(): BlockPosition {
        return this.block.position;
    }

    /** The rail's state as it stands after whatever this has done to it. */
    public get current(): JavaBlockState {
        return this.state;
    }

    /** The positions the rail runs into, by its shape. */
    public get connected(): readonly BlockPosition[] {
        return this.connections;
    }

    /**
     * The two positions a shape runs into, one block up on a slope's high side.
     *
     * @javaSource RailState.updateConnections
     */
    private updateConnections(shape: string): void {
        const at = this.position;
        const up = (position: BlockPosition): BlockPosition => offset(position, 'up');
        const ends: Readonly<Record<string, readonly BlockPosition[]>> = {
            north_south: [offset(at, 'north'), offset(at, 'south')],
            east_west: [offset(at, 'west'), offset(at, 'east')],
            ascending_east: [offset(at, 'west'), up(offset(at, 'east'))],
            ascending_west: [up(offset(at, 'west')), offset(at, 'east')],
            ascending_north: [up(offset(at, 'north')), offset(at, 'south')],
            ascending_south: [offset(at, 'north'), up(offset(at, 'south'))],
            south_east: [offset(at, 'east'), offset(at, 'south')],
            south_west: [offset(at, 'west'), offset(at, 'south')],
            north_west: [offset(at, 'west'), offset(at, 'north')],
            north_east: [offset(at, 'east'), offset(at, 'north')]
        };
        this.connections.length = 0;
        this.connections.push(...(ends[shape] ?? []));
    }

    /**
     * Keeps only the ends that meet a rail running back into this one, moved to where that rail
     * stands.
     *
     * @javaSource RailState.removeSoftConnections
     */
    public removeSoftConnections(): void {
        for (let index = 0; index < this.connections.length; index++) {
            const end = this.connections[index];
            const rail = end === undefined ? undefined : railAt(this.world, end);
            if (rail?.connectsTo(this) === true) this.connections[index] = rail.position;
            else this.connections.splice(index--, 1);
        }
    }

    /**
     * Whether a rail stands at a position, or one block above or below it.
     *
     * @javaSource RailState.hasRail
     */
    private hasRail(position: BlockPosition): boolean {
        return (
            isRailAt(this.world, position) ||
            isRailAt(this.world, offset(position, 'up')) ||
            isRailAt(this.world, offset(position, 'down'))
        );
    }

    /** @javaSource RailState.connectsTo */
    private connectsTo(rail: RailState): boolean {
        return this.hasConnection(rail.position);
    }

    /**
     * Whether one of the rail's ends is in a position's column, at any height.
     *
     * @javaSource RailState.hasConnection
     */
    private hasConnection(position: BlockPosition): boolean {
        return this.connections.some((end) => end.x === position.x && end.z === position.z);
    }

    /**
     * How many of the four sides have a rail on them, at the rail's height or one off.
     *
     * @javaSource RailState.countPotentialConnections
     */
    public countPotentialConnections(): number {
        return HORIZONTAL_FACES.filter((face) => this.hasRail(offset(this.position, face))).length;
    }

    /**
     * Whether another rail may join this one: it already does, or this one has a free end.
     *
     * @javaSource RailState.canConnectTo
     */
    public canConnectTo(rail: RailState): boolean {
        return this.connectsTo(rail) || this.connections.length !== 2;
    }

    /**
     * Joins another rail and turns to run into it and into whatever this one already joined.
     *
     * @javaSource RailState.connectTo
     */
    public connectTo(rail: RailState): void {
        this.connections.push(rail.position);
        const at = this.position;
        const north = this.hasConnection(offset(at, 'north'));
        const south = this.hasConnection(offset(at, 'south'));
        const west = this.hasConnection(offset(at, 'west'));
        const east = this.hasConnection(offset(at, 'east'));
        let shape: string | undefined;
        if (north || south) shape = 'north_south';
        if (west || east) shape = 'east_west';
        if (!this.straight) {
            if (south && east && !north && !west) shape = 'south_east';
            if (south && west && !north && !east) shape = 'south_west';
            if (north && west && !south && !east) shape = 'north_west';
            if (north && east && !south && !west) shape = 'north_east';
        }
        shape = this.sloped(shape);
        this.write(shape ?? 'north_south');
    }

    /**
     * A straight shape turned into a slope toward a rail one block higher at either end, the
     * last end checked winning.
     */
    private sloped(shape: string | undefined): string | undefined {
        const at = this.position;
        const raised = (face: 'north' | 'south' | 'west' | 'east'): boolean =>
            isRailAt(this.world, offset(offset(at, face), 'up'));
        let sloped = shape;
        if (shape === 'north_south') {
            if (raised('north')) sloped = 'ascending_north';
            if (raised('south')) sloped = 'ascending_south';
        }
        if (shape === 'east_west') {
            if (raised('east')) sloped = 'ascending_east';
            if (raised('west')) sloped = 'ascending_west';
        }
        return sloped;
    }

    /**
     * Sets the rail's shape and writes it, telling the neighbors. Java's write of an unchanged
     * state does nothing, so this one does not either.
     */
    private write(shape: string): void {
        this.state = { name: this.state.name, properties: { ...this.state.properties, shape } };
        const standing = this.world.getBlock(this.position);
        if (sameState(standing === undefined ? undefined : javaStateOf(standing), this.state)) return;
        setJavaState(this.world, this.block, this.state.name, this.state.properties);
    }

    /**
     * Whether the rail at a position, or one block above or below it, may join this one.
     *
     * @javaSource RailState.hasNeighborRail
     */
    private hasNeighborRail(position: BlockPosition): boolean {
        const rail = railAt(this.world, position);
        if (rail === undefined) return false;
        rail.removeSoftConnections();
        return rail.canConnectTo(this);
    }

    /**
     * Picks the rail's shape from the rails that may join it, writes it, and joins each of
     * those rails back. Where rails meet from three or four sides a plain rail curves toward the
     * south and the east, or with a redstone signal toward the south and the west.
     *
     * @param hasSignal - Whether redstone power reaches the rail.
     * @param first - Whether the rail was just placed, which writes it and joins its neighbors
     *   even when its shape stays.
     * @param fallback - The shape kept when no rail joins it.
     * @javaSource RailState.place
     */
    public place(hasSignal: boolean, first: boolean, fallback: string): void {
        const at = this.position;
        const north = this.hasNeighborRail(offset(at, 'north'));
        const south = this.hasNeighborRail(offset(at, 'south'));
        const west = this.hasNeighborRail(offset(at, 'west'));
        const east = this.hasNeighborRail(offset(at, 'east'));
        let shape: string | undefined;
        const northSouth = north || south;
        const eastWest = west || east;
        if (northSouth && !eastWest) shape = 'north_south';
        if (eastWest && !northSouth) shape = 'east_west';
        const southEast = south && east;
        const southWest = south && west;
        const northEast = north && east;
        const northWest = north && west;
        if (!this.straight) {
            if (southEast && !north && !west) shape = 'south_east';
            if (southWest && !north && !east) shape = 'south_west';
            if (northWest && !south && !east) shape = 'north_west';
            if (northEast && !south && !west) shape = 'north_east';
        }
        if (shape === undefined) {
            if (northSouth && eastWest) shape = fallback;
            else if (northSouth) shape = 'north_south';
            else if (eastWest) shape = 'east_west';
            if (!this.straight) {
                if (hasSignal) {
                    if (southEast) shape = 'south_east';
                    if (southWest) shape = 'south_west';
                    if (northEast) shape = 'north_east';
                    if (northWest) shape = 'north_west';
                } else {
                    if (northWest) shape = 'north_west';
                    if (northEast) shape = 'north_east';
                    if (southWest) shape = 'south_west';
                    if (southEast) shape = 'south_east';
                }
            }
        }
        const placed = this.sloped(shape) ?? fallback;
        this.updateConnections(placed);
        const standing = this.world.getBlock(at);
        const unchanged = sameState(standing === undefined ? undefined : javaStateOf(standing), {
            name: this.state.name,
            properties: { ...this.state.properties, shape: placed }
        });
        if (!first && unchanged) {
            this.state = { name: this.state.name, properties: { ...this.state.properties, shape: placed } };
            return;
        }
        this.write(placed);
        for (const end of [...this.connections]) {
            const rail = railAt(this.world, end);
            if (rail === undefined) continue;
            rail.removeSoftConnections();
            if (rail.canConnectTo(this)) rail.connectTo(this);
        }
    }
}

/**
 * The rail at a position, or one block above or below it.
 *
 * @javaSource RailState.getRail
 */
const railAt = (world: WorldActions, position: BlockPosition): RailState | undefined => {
    for (const at of [position, offset(position, 'up'), offset(position, 'down')]) {
        const block = world.getBlock(at);
        if (block === undefined || !isRailBlock(world, block)) continue;
        const state = javaStateOf(block);
        if (state !== undefined) return new RailState(world, block, state);
    }
    return undefined;
};

const railStateOf = (world: WorldActions, block: HookBlock): RailState | undefined => {
    if (!isRailBlock(world, block)) return undefined;
    const state = javaStateOf(block);
    return state === undefined ? undefined : new RailState(world, block, state);
};

/**
 * Reshapes a rail to join the rails around it and joins them back, as a rail does when it is
 * placed and a plain rail does where three rails meet and a signal changes.
 *
 * @param first - Whether the rail was just placed.
 * @returns The rail's Java state afterwards, or undefined for a block that is no rail.
 * @javaSource BaseRailBlock.updateDir
 */
export const updateRailShape = (world: WorldActions, block: HookBlock, first: boolean): JavaBlockState | undefined => {
    const rail = railStateOf(world, block);
    if (rail === undefined) return undefined;
    rail.place(world.redstonePower(block.position) > 0, first, shapeOf(rail.current));
    return rail.current;
};

/** How many of a rail's four sides have a rail beside it, at its height or one block off. */
export const potentialRailConnections = (world: WorldActions, block: HookBlock): number =>
    railStateOf(world, block)?.countPotentialConnections() ?? 0;

/**
 * The positions a rail's shape runs into, one block up on a slope's high side.
 *
 * @javaSource RailState.getConnections
 */
export const railConnections = (world: WorldActions, block: HookBlock): readonly BlockPosition[] =>
    railStateOf(world, block)?.connected ?? [];
