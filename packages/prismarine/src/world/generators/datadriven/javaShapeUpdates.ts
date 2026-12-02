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
 * A wall's sides recomputed against its neighbors, all four or just one, and its post raised to
 * match: a side the block above covers stands tall, and the post rises at an end, a corner or a
 * lone post.
 *
 * @javaSource WallBlock.shouldRaisePost
 */
const wallState = (
    writer: ShapeReader,
    state: BlockState,
    at: readonly [number, number, number],
    sides: readonly Side[] = SIDES
): BlockState => {
    const above = writer.blockAt(at[0], at[1] + 1, at[2]);
    const aboveSolid = writer.isFaceSturdy(above, 'down');
    const covers = (side: Side): boolean =>
        isWall(above) ? (above.properties[side] ?? 'none') !== 'none' : aboveSolid;

    const properties: Record<string, string> = { ...state.properties };
    for (const side of sides) {
        const { state: neighbor, sturdy } = neighborOf(writer, at, side);
        properties[side] = wallConnects(writer, neighbor, sturdy, side) ? (covers(side) ? 'tall' : 'low') : 'none';
    }

    const none = (side: Side): boolean => (properties[side] ?? 'none') === 'none';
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
 * Java's `DoorBlock.updateShape` from the door's other half: a half takes the state of the door
 * above or below it, keeping only which half it is, and a half with no door there becomes air.
 *
 * @javaSource DoorBlock.updateShape
 */
const doorState = (writer: ShapeReader, state: BlockState, at: readonly [number, number, number]): BlockState => {
    const half = state.properties.half ?? 'lower';
    const other = writer.blockAt(at[0], at[1] + (half === 'lower' ? 1 : -1), at[2]);
    if (!isDoor(other) || other.properties.half === half) return { name: 'minecraft:air', properties: {} };
    return { name: other.name, properties: { ...other.properties, half } };
};

/**
 * The state a block settles to against its neighbors, or the same state for one that does not:
 * Java's `Block.updateFromNeighbourShapes` for one block.
 *
 * @javaSee Block.updateFromNeighbourShapes
 */
export const settled = (writer: ShapeReader, state: BlockState, at: readonly [number, number, number]): BlockState => {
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

/** A side of a block, the six faces `updateShapeAtEdge` walks. */
type Face = Side | 'up' | 'down';

/**
 * A block's shape update from one side only: what it becomes when the block on that side
 * changes, the rest of its state left as it was.
 *
 * @javaSee BlockBehaviour.updateShape
 */
const settledToward = (
    writer: ShapeReader,
    state: BlockState,
    at: readonly [number, number, number],
    face: Face
): BlockState => {
    if (face === 'up' || face === 'down') {
        // A wall rises or drops its sides with what stands above it; a door half follows the
        // half on the side the change came from.
        if (isWall(state) && face === 'up') return wallState(writer, state, at);
        if (isDoor(state) && (state.properties.half === 'lower') === (face === 'up')) {
            return doorState(writer, state, at);
        }
        return state;
    }
    if (isStairs(state) && 'shape' in state.properties) {
        return { name: state.name, properties: { ...state.properties, shape: stairShape(writer, state, at) } };
    }
    if (isWall(state)) return wallState(writer, state, at, [face]);
    const fence = isFence(state) && !isGate(state);
    if (fence || isBars(state)) {
        const { state: neighbor, sturdy } = neighborOf(writer, at, face);
        const joins = fence
            ? fenceConnects(writer, state, neighbor, sturdy, face)
            : barsConnect(writer, neighbor, sturdy);
        return { name: state.name, properties: { ...state.properties, [face]: joins ? 'true' : 'false' } };
    }
    return state;
};

const FACE_STEPS: ReadonlyArray<readonly [Face, readonly [number, number, number]]> = [
    ['west', [-1, 0, 0]],
    ['east', [1, 0, 0]],
    ['down', [0, -1, 0]],
    ['up', [0, 1, 0]],
    ['north', [0, 0, -1]],
    ['south', [0, 0, 1]]
];

const FACE_OPPOSITE: Readonly<Record<Face, Face>> = {
    west: 'east',
    east: 'west',
    down: 'up',
    up: 'down',
    north: 'south',
    south: 'north'
};

/**
 * Java's `StructureTemplate.updateShapeAtEdge` for a template placed without a known shape: each
 * block outside the template that faces one of its blocks updates its shape toward it, so a
 * fence beside the template joins a wall the template put next to it. The template's own blocks
 * are settled after, which is the other half of each face.
 *
 * @javaSee StructureTemplate.updateShapeAtEdge(Lnet/minecraft/world/level/LevelAccessor;ILnet/minecraft/world/phys/shapes/DiscreteVoxelShape;III)V
 */
export const updateShapesAtEdge = (
    writer: StructureWriter,
    positions: readonly (readonly [number, number, number])[],
    reader: ShapeReader,
    write: (x: number, y: number, z: number, state: BlockState) => void
): void => {
    const inside = new Set(positions.map((at) => at.join(',')));
    for (const [x, y, z] of positions) {
        for (const [face, [dx, dy, dz]] of FACE_STEPS) {
            const at = [x + dx, y + dy, z + dz] as const;
            if (inside.has(at.join(','))) continue;
            const state = writer.blockAt(at[0], at[1], at[2]);
            const next = settledToward(reader, state, at, FACE_OPPOSITE[face]);
            if (!sameState(state, next)) write(at[0], at[1], at[2], next);
        }
    }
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
