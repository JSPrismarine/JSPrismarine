/**
 * Java's `Block.updateFromNeighbourShapes` for the blocks whose state is their neighbors': stairs
 * take a corner, fences, panes and bars connect, and walls rise.
 *
 * A legacy structure template is saved with whatever shape its blocks had in the editor, and
 * `StructureTemplate.placeInWorld` settles every block it places against what now stands beside
 * it. A piece built in code marks its fences and bars for the chunk's post-processing, which does
 * the same. Both read and write Java states, which is what a {@link StructureWriter} speaks.
 *
 * @javaSee Block.updateFromNeighbourShapes
 */
import type { BlockState } from '@jsprismarine/features';

import type { StructureWriter } from './javaStructureWorld';

/**
 * What the shape rules read: the block at a position, whether a state's face is sturdy, and a
 * block's tags. A writer answers all three; a template piece answers the first with its own
 * blocks beyond the chunk it is writing, which is what stands there once the next chunk places
 * them.
 */
export interface ShapeReader {
    blockAt(x: number, y: number, z: number): BlockState;
    isFaceSturdy(state: BlockState, face: 'north' | 'east' | 'south' | 'west' | 'up' | 'down'): boolean;
    hasTag(identifier: string, tag: string): boolean;
}

/** A writer as a {@link ShapeReader}, optionally seeing some positions as other states. */
export const shapeReaderOf = (
    writer: StructureWriter,
    beyond?: (x: number, y: number, z: number) => BlockState | undefined
): ShapeReader => ({
    blockAt: (x, y, z) => beyond?.(x, y, z) ?? writer.blockAt(x, y, z),
    isFaceSturdy: (state, face) => writer.isFaceSturdy?.(state, face) ?? false,
    hasTag: (identifier, tag) => writer.hasTag(identifier, tag)
});

type Side = 'north' | 'east' | 'south' | 'west';

const STEP: Readonly<Record<Side | 'up' | 'down', readonly [number, number, number]>> = {
    north: [0, 0, -1],
    east: [1, 0, 0],
    south: [0, 0, 1],
    west: [-1, 0, 0],
    up: [0, 1, 0],
    down: [0, -1, 0]
};

const OPPOSITE: Readonly<Record<Side, Side>> = { north: 'south', south: 'north', east: 'west', west: 'east' };

const COUNTER_CLOCKWISE: Readonly<Record<Side, Side>> = {
    north: 'west',
    west: 'south',
    south: 'east',
    east: 'north'
};

/**
 * Java's `BlockBehaviour.UPDATE_SHAPE_ORDER`, as far as the horizontal sides go.
 *
 * @javaSee BlockBehaviour.UPDATE_SHAPE_ORDER
 */
const SIDES: readonly Side[] = ['west', 'east', 'north', 'south'];

const isSide = (value: string | undefined): value is Side =>
    value === 'north' || value === 'east' || value === 'south' || value === 'west';

const axisOf = (side: Side): 'x' | 'z' => (side === 'east' || side === 'west' ? 'x' : 'z');

const isStairs = (state: BlockState): boolean => state.name.endsWith('_stairs');

const isFence = (state: BlockState): boolean => state.name.endsWith('_fence');

const isGate = (state: BlockState): boolean => state.name.endsWith('_fence_gate');

/** Java's `IronBarsBlock`: the panes, the bars and the copper bars. */
const isBars = (state: BlockState): boolean =>
    state.name.endsWith('glass_pane') || state.name.endsWith('_bars') || state.name === 'minecraft:iron_bars';

const isWall = (state: BlockState): boolean => state.name.endsWith('_wall') && !state.name.endsWith('_sign');

/**
 * Java's `Block.isExceptionForConnection`: blocks a fence, a pane or a wall will not join, sturdy
 * face or not.
 *
 * @javaSource Block.isExceptionForConnection
 */
const isExceptionForConnection = (writer: ShapeReader, state: BlockState): boolean =>
    state.name.endsWith('_leaves') ||
    state.name === 'minecraft:barrier' ||
    state.name === 'minecraft:carved_pumpkin' ||
    state.name === 'minecraft:jack_o_lantern' ||
    state.name === 'minecraft:melon' ||
    state.name === 'minecraft:pumpkin' ||
    writer.hasTag(state.name, 'minecraft:shulker_boxes');

/**
 * Java's `FenceGateBlock.connectsToDirection`: a gate joins on the two sides its hinges face.
 *
 * @javaSource FenceGateBlock.connectsToDirection
 */
const gateConnects = (gate: BlockState, side: Side): boolean => {
    const facing = gate.properties.facing;
    return isSide(facing) && axisOf(facing) !== axisOf(side);
};

/**
 * The state the block on a side of a position holds, and whether its face toward it is sturdy.
 *
 * A stair is read with the corner its neighbors give it. Bedrock keeps no corner, so a stair
 * read back from the world has lost the one its template saved, and the corner decides which of
 * its sides is whole. The template saved the corner its neighbors gave it, so the two agree.
 */
const neighborOf = (
    writer: ShapeReader,
    [x, y, z]: readonly [number, number, number],
    side: Side
): { readonly state: BlockState; readonly sturdy: boolean } => {
    const [dx, , dz] = STEP[side];
    const at = [x + dx, y, z + dz] as const;
    const read = writer.blockAt(at[0], at[1], at[2]);
    const state = isStairs(read)
        ? { name: read.name, properties: { ...read.properties, shape: stairShape(writer, read, at) } }
        : read;
    return { state, sturdy: writer.isFaceSturdy(state, OPPOSITE[side]) };
};

/**
 * Java's `StairBlock.getStairsShape`.
 *
 * @javaSource StairBlock.getStairsShape
 */
const stairShape = (writer: ShapeReader, state: BlockState, at: readonly [number, number, number]): string => {
    const facing = state.properties.facing;
    if (!isSide(facing)) return state.properties.shape ?? 'straight';
    const half = state.properties.half;
    const stairAt = (side: Side): BlockState | undefined => {
        const [dx, , dz] = STEP[side];
        const neighbor = writer.blockAt(at[0] + dx, at[1], at[2] + dz);
        return isStairs(neighbor) ? neighbor : undefined;
    };
    /** Java's `canTakeShape`: no stair facing and sitting the same way on that side. */
    const canTakeShape = (side: Side): boolean => {
        const neighbor = stairAt(side);
        return neighbor === undefined || neighbor.properties.facing !== facing || neighbor.properties.half !== half;
    };

    const front = stairAt(facing);
    const frontFacing = front?.properties.facing;
    if (front !== undefined && front.properties.half === half && isSide(frontFacing)) {
        if (axisOf(frontFacing) !== axisOf(facing) && canTakeShape(OPPOSITE[frontFacing])) {
            return frontFacing === COUNTER_CLOCKWISE[facing] ? 'outer_left' : 'outer_right';
        }
    }

    const back = stairAt(OPPOSITE[facing]);
    const backFacing = back?.properties.facing;
    if (back !== undefined && back.properties.half === half && isSide(backFacing)) {
        if (axisOf(backFacing) !== axisOf(facing) && canTakeShape(backFacing)) {
            return backFacing === COUNTER_CLOCKWISE[facing] ? 'inner_left' : 'inner_right';
        }
    }

    return 'straight';
};

/**
 * Java's `FenceBlock.connectsTo`: a sturdy face, a fence of the same kind, or a gate turned
 * across it.
 *
 * @javaSource FenceBlock.connectsTo
 */
const fenceConnects = (
    writer: ShapeReader,
    self: BlockState,
    neighbor: BlockState,
    sturdy: boolean,
    side: Side
): boolean => {
    const wooden = (state: BlockState): boolean => state.name !== 'minecraft:nether_brick_fence';
    if (isFence(neighbor) && !isGate(neighbor) && wooden(neighbor) === wooden(self)) return true;
    if (isGate(neighbor) && gateConnects(neighbor, OPPOSITE[side])) return true;
    return !isExceptionForConnection(writer, neighbor) && sturdy;
};

/**
 * Java's `IronBarsBlock.attachsTo`.
 *
 * @javaSource IronBarsBlock.attachsTo
 */
const barsConnect = (writer: ShapeReader, neighbor: BlockState, sturdy: boolean): boolean =>
    (!isExceptionForConnection(writer, neighbor) && sturdy) ||
    isBars(neighbor) ||
    writer.hasTag(neighbor.name, 'minecraft:walls');

/**
 * Java's `WallBlock.connectsTo`.
 *
 * @javaSource WallBlock.connectsTo
 */
const wallConnects = (writer: ShapeReader, neighbor: BlockState, sturdy: boolean, side: Side): boolean =>
    isWall(neighbor) ||
    writer.hasTag(neighbor.name, 'minecraft:walls') ||
    (!isExceptionForConnection(writer, neighbor) && sturdy) ||
    isBars(neighbor) ||
    (isGate(neighbor) && gateConnects(neighbor, OPPOSITE[side]));

/**
 * Java's `WallBlock.updateShape` from its four sides and the block above it: a side the block
 * above covers stands tall, and the post rises at an end, a corner or a lone post.
 *
 * @javaSource WallBlock.shouldRaisePost
 */
const wallState = (writer: ShapeReader, state: BlockState, at: readonly [number, number, number]): BlockState => {
    const above = writer.blockAt(at[0], at[1] + 1, at[2]);
    const aboveSolid = writer.isFaceSturdy(above, 'down');
    const covers = (side: Side): boolean =>
        isWall(above) ? (above.properties[side] ?? 'none') !== 'none' : aboveSolid;

    const properties: Record<string, string> = { ...state.properties };
    for (const side of SIDES) {
        const { state: neighbor, sturdy } = neighborOf(writer, at, side);
        properties[side] = wallConnects(writer, neighbor, sturdy, side) ? (covers(side) ? 'tall' : 'low') : 'none';
    }

    const none = (side: Side): boolean => properties[side] === 'none';
    const tall = (side: Side): boolean => properties[side] === 'tall';
    let post: boolean;
    if (isWall(above) && above.properties.up === 'true') post = true;
    else if (
        (none('north') && none('south') && none('east') && none('west')) ||
        none('north') !== none('south') ||
        none('east') !== none('west')
    ) {
        post = true;
    } else if ((tall('north') && tall('south')) || (tall('east') && tall('west'))) post = false;
    else post = writer.hasTag(above.name, 'minecraft:wall_post_override') || aboveSolid;
    properties.up = post ? 'true' : 'false';
    return { name: state.name, properties };
};

const isDoor = (state: BlockState): boolean => state.name.endsWith('_door');

/**
 * Java's `DoorBlock.updateShape` from the door's other half: each half takes the other's facing,
 * hinge, power and whether it is open, so a door the template saved split stands as one door.
 *
 * @javaSource DoorBlock.updateShape
 */
const doorState = (writer: ShapeReader, state: BlockState, at: readonly [number, number, number]): BlockState => {
    const lower = state.properties.half === 'lower';
    const other = writer.blockAt(at[0], at[1] + (lower ? 1 : -1), at[2]);
    if (other.name !== state.name || other.properties.half === state.properties.half) return state;
    return { name: state.name, properties: { ...other.properties, half: state.properties.half ?? 'lower' } };
};

/** The state a block settles to against its neighbors, or the same state for one that does not. */
const settled = (writer: ShapeReader, state: BlockState, at: readonly [number, number, number]): BlockState => {
    if (isStairs(state) && 'shape' in state.properties) {
        return { name: state.name, properties: { ...state.properties, shape: stairShape(writer, state, at) } };
    }
    // A piece built in code writes a wall, a fence or a pane by its name alone, so these settle
    // whatever properties they arrive with.
    if (isWall(state)) return wallState(writer, state, at);
    if (isDoor(state)) return doorState(writer, state, at);

    const fence = isFence(state) && !isGate(state);
    if (fence || isBars(state)) {
        const properties: Record<string, string> = { ...state.properties };
        for (const side of SIDES) {
            const { state: neighbor, sturdy } = neighborOf(writer, at, side);
            const joins = fence
                ? fenceConnects(writer, state, neighbor, sturdy, side)
                : barsConnect(writer, neighbor, sturdy);
            properties[side] = joins ? 'true' : 'false';
        }
        return { name: state.name, properties };
    }
    return state;
};

const sameState = (a: BlockState, b: BlockState): boolean =>
    a.name === b.name &&
    Object.keys(a.properties).length === Object.keys(b.properties).length &&
    Object.entries(a.properties).every(([key, value]) => b.properties[key] === value);

/**
 * Settles each position against its neighbors, in order, writing the blocks whose shape changes.
 *
 * @param write - How a settled block is written. A template settles through the level, as Java's
 *   `StructureTemplate.placeInWorld` does, so the write marks nothing for post-processing the
 *   way a code piece's `placeBlock` marks its fences.
 *
 * @javaSource Block.updateFromNeighbourShapes
 */
export const settleShapes = (
    writer: StructureWriter,
    positions: Iterable<readonly [number, number, number]>,
    reader: ShapeReader = shapeReaderOf(writer),
    write: (x: number, y: number, z: number, state: BlockState) => void = (x, y, z, state) =>
        writer.setBlock(x, y, z, state)
): void => {
    for (const at of positions) {
        const state = writer.blockAt(at[0], at[1], at[2]);
        const next = settled(reader, state, at);
        if (!sameState(state, next)) write(at[0], at[1], at[2], next);
    }
};
