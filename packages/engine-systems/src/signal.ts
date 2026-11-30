/**
 * The redstone power model: who emits what, and how it reaches a position.
 *
 * Transcribed from `net.minecraft.world.level.SignalGetter` and the per-block
 * `getSignal`, `getDirectSignal`, `ownSignal` and `shouldRedstoneWireConnectTo`
 * overrides in the 26.3 server jar. Power runs 0 to 15, and every function here
 * is a pure read: nothing in this file writes a block.
 *
 * The direction argument throughout is Java's: a query about the block at
 * `target.relative(d)` passes `d`, so `d` points from the block being powered
 * toward the block doing the powering.
 *
 * The `wiresSignal` argument is Java's `RedstoneWireBlock.shouldSignal`. A wire
 * working out its own strength turns it off, so that no wire, and no block a
 * wire powers, counts toward it; a wire only takes power from another wire
 * through the one-less rule in `RedstoneWireEvaluator.getIncomingWireSignal`.
 */

import { bedrockBlockStateToJava } from '@jsprismarine/mapping';

import { hasSturdyTopFace, isFullCube, isRedstoneConductor } from './blockRules';
import type { BlockPosition, BlockRef, Direction, HorizontalDirection, WorldAccess } from './world';
import { DIRECTIONS, clockWise, counterClockWise, opposite, relative } from './world';

const booleanState = (block: BlockRef, state: string): boolean => {
    const value = block.states[state];
    return value === true || value === 1;
};

const numberState = (block: BlockRef, state: string): number => {
    const value = block.states[state];
    return typeof value === 'number' ? value : 0;
};

const SIGNAL_STATE = 'redstone_signal';
const REDSTONE_WIRE = 'minecraft:redstone_wire';

/** A block's Java state: its id without the namespace and its properties. */
interface JavaSignalState {
    readonly name: string;
    readonly properties: Readonly<Record<string, string>>;
}

const NOT_MAPPED: JavaSignalState = { name: '', properties: {} };

/** Java states by Bedrock state, since the signal rules ask the same few states over and over. */
const javaStates = new Map<string, JavaSignalState>();

/**
 * The Java state a Bedrock block stands for. The signal rules are Java's, written over Java's
 * property words: a Bedrock state's own spelling differs block to block, as a floor lever facing
 * south keeps its power in an inverted `open_bit`, and reading it through the mapping keeps one
 * reading for every block.
 */
const javaOf = (block: BlockRef): JavaSignalState => {
    const key = `${block.name}${JSON.stringify(block.states)}`;
    const cached = javaStates.get(key);
    if (cached !== undefined) return cached;
    const mapped = bedrockBlockStateToJava(block.name, block.states);
    const java =
        mapped.kind === 'mapped'
            ? { name: mapped.java.name.replace(/^minecraft:/, ''), properties: mapped.java.properties }
            : NOT_MAPPED;
    javaStates.set(key, java);
    return java;
};

const powered = (java: JavaSignalState): boolean => java.properties['powered'] === 'true';
const lit = (java: JavaSignalState): boolean => java.properties['lit'] === 'true';
const power = (java: JavaSignalState): number => Number(java.properties['power'] ?? 0);
const javaFacing = (java: JavaSignalState): Direction | undefined => {
    const facing = java.properties['facing'];
    return facing === 'down' ||
        facing === 'up' ||
        facing === 'north' ||
        facing === 'south' ||
        facing === 'west' ||
        facing === 'east'
        ? facing
        : undefined;
};

const isButton = (name: string): boolean => name.endsWith('_button');
const isWeightedPlate = (name: string): boolean => name.endsWith('weighted_pressure_plate');
const isPressurePlate = (name: string): boolean => name.endsWith('_pressure_plate');
const isLightningRod = (name: string): boolean => name.endsWith('lightning_rod');
const isSculkSensor = (name: string): boolean => name === 'sculk_sensor' || name === 'calibrated_sculk_sensor';
const isRedstoneTorch = (name: string): boolean => name === 'redstone_torch' || name === 'redstone_wall_torch';
const isDiode = (name: string): boolean => name === 'repeater' || name === 'comparator';

/**
 * The direction from a lever's or button's support to it, the one way it powers strongly:
 * up on a floor, down from a ceiling, and the way it faces on a wall.
 */
const attachedDirectionOf = (java: JavaSignalState): Direction => {
    const face = java.properties['face'];
    if (face === 'floor') return 'up';
    if (face === 'ceiling') return 'down';
    return javaFacing(java) ?? 'up';
};

/** The strongest signal redstone carries, which is Java's `Redstone.SIGNAL_MAX`. */
export const SIGNAL_MAX = 15;

/** No signal, which is Java's `Redstone.SIGNAL_NONE`. */
export const SIGNAL_NONE = 0;

/** Java's `BlockState.getOwnSignal`: the power a block emits before direction is considered. */
export const ownSignalOf = (world: WorldAccess, at: BlockPosition, block: BlockRef): number => {
    if (block.name === REDSTONE_WIRE) return numberState(block, SIGNAL_STATE);
    const java = javaOf(block);
    const { name } = java;
    if (name === 'redstone_block') return SIGNAL_MAX;
    if (isRedstoneTorch(name)) return lit(java) ? SIGNAL_MAX : SIGNAL_NONE;
    if (isWeightedPlate(name) || name === 'daylight_detector' || name === 'target' || isSculkSensor(name)) {
        return power(java);
    }
    // A Bedrock lever keeps its power in `open_bit` whichever way it faces, where the mapping
    // inverts the bit for a floor or ceiling lever facing south or east to draw Java's model.
    if (name === 'lever') return booleanState(block, 'open_bit') ? SIGNAL_MAX : SIGNAL_NONE;
    if (
        isButton(name) ||
        isPressurePlate(name) ||
        name === 'observer' ||
        name === 'detector_rail' ||
        name === 'repeater' ||
        isLightningRod(name) ||
        name === 'tripwire_hook' ||
        name === 'lectern'
    ) {
        return powered(java) ? SIGNAL_MAX : SIGNAL_NONE;
    }
    if (name === 'comparator') return world.getBlockEntityData(at)?.comparatorOutput ?? SIGNAL_NONE;
    return SIGNAL_NONE;
};

/** Java's `BlockState.isSignalSource`. */
export const isSignalSource = (block: BlockRef): boolean => {
    if (block.name === REDSTONE_WIRE) return true;
    const { name } = javaOf(block);
    return (
        name === 'redstone_block' ||
        name === 'observer' ||
        name === 'lever' ||
        name === 'detector_rail' ||
        name === 'daylight_detector' ||
        name === 'target' ||
        name === 'tripwire_hook' ||
        name === 'lectern' ||
        name === 'jukebox' ||
        name === 'trapped_chest' ||
        isRedstoneTorch(name) ||
        isButton(name) ||
        isPressurePlate(name) ||
        isDiode(name) ||
        isLightningRod(name) ||
        isSculkSensor(name)
    );
};

/** Whether a wire next to a block connects to it, Java's `shouldRedstoneWireConnectTo`. */
export const connectsToWire = (block: BlockRef, direction: Direction | undefined): boolean => {
    if (block.name === REDSTONE_WIRE) return true;
    const java = javaOf(block);
    if (java.name === 'repeater') {
        const facing = javaFacing(java);
        return facing !== undefined && (facing === direction || opposite(facing) === direction);
    }
    if (java.name === 'observer') return direction === javaFacing(java);
    return isSignalSource(block) && direction !== undefined;
};

/**
 * Java's `BlockState.getSignal`: the weak power a block gives one neighbor.
 *
 * @javaSee RedstoneWireBlock.getSignal
 * @param wiresSignal - False while a wire works out its own strength, which silences every wire.
 */
export const weakSignalOf = (
    world: WorldAccess,
    at: BlockPosition,
    direction: Direction,
    wiresSignal = true
): number => {
    const block = world.getBlock(at);

    if (block.name === REDSTONE_WIRE) {
        if (!wiresSignal || direction === 'down') return SIGNAL_NONE;
        const wirePower = numberState(block, SIGNAL_STATE);
        if (wirePower === 0) return SIGNAL_NONE;
        if (direction === 'up') return wirePower;
        // Read from the neighbors rather than from the wire's stored shape, so a wire saved before
        // the shape was written, or by a host that never writes it, still powers what it points into.
        const side = opposite(direction);
        if (side === 'up' || side === 'down') return SIGNAL_NONE;
        return wireShapeOf(world, at)[side] === 'none' ? SIGNAL_NONE : wirePower;
    }

    const java = javaOf(block);
    const { name } = java;
    // `RedstoneTorchBlock.getSignal` gives nothing up, and `RedstoneWallTorchBlock.getSignal`
    // nothing toward the way it faces, which is into the block it hangs on.
    if (name === 'redstone_torch') return direction === 'up' ? SIGNAL_NONE : ownSignalOf(world, at, block);
    if (name === 'redstone_wall_torch') {
        return direction === javaFacing(java) ? SIGNAL_NONE : ownSignalOf(world, at, block);
    }
    if (isDiode(name) || name === 'observer') {
        return javaFacing(java) === direction ? ownSignalOf(world, at, block) : SIGNAL_NONE;
    }
    // `CalibratedSculkSensorBlock.getSignal` gives nothing toward the way it faces.
    if (name === 'calibrated_sculk_sensor') {
        return javaFacing(java) === direction ? SIGNAL_NONE : ownSignalOf(world, at, block);
    }
    return ownSignalOf(world, at, block);
};

/** Java's `BlockState.getDirectSignal`: the strong power a block gives one neighbor. */
export const strongSignalOf = (
    world: WorldAccess,
    at: BlockPosition,
    direction: Direction,
    wiresSignal = true
): number => {
    const block = world.getBlock(at);
    if (block.name === REDSTONE_WIRE) return weakSignalOf(world, at, direction, wiresSignal);

    const java = javaOf(block);
    const { name } = java;
    if (isRedstoneTorch(name)) return direction === 'down' ? weakSignalOf(world, at, direction) : SIGNAL_NONE;
    if (name === 'lever' || isButton(name)) {
        return attachedDirectionOf(java) === direction ? ownSignalOf(world, at, block) : SIGNAL_NONE;
    }
    // Each powers strongly only the block it faces or rests on.
    if (isLightningRod(name) || name === 'tripwire_hook') {
        return javaFacing(java) === direction ? ownSignalOf(world, at, block) : SIGNAL_NONE;
    }
    if (isPressurePlate(name) || name === 'detector_rail' || name === 'lectern') {
        return direction === 'up' ? ownSignalOf(world, at, block) : SIGNAL_NONE;
    }
    if (isSculkSensor(name)) return direction === 'up' ? weakSignalOf(world, at, direction) : SIGNAL_NONE;
    if (isDiode(name) || name === 'observer') return weakSignalOf(world, at, direction);
    return SIGNAL_NONE;
};

/** Java's `SignalGetter.getDirectSignalTo`: the strongest strong power at a position. */
export const directSignalTo = (world: WorldAccess, at: BlockPosition, wiresSignal = true): number => {
    let best = SIGNAL_NONE;
    for (const direction of DIRECTIONS) {
        best = Math.max(best, strongSignalOf(world, relative(at, direction), direction, wiresSignal));
        if (best >= SIGNAL_MAX) return SIGNAL_MAX;
    }
    return best;
};

/** The power a block gives its neighbor, including power re-emitted by a conductor. */
export const signalAt = (world: WorldAccess, at: BlockPosition, direction: Direction, wiresSignal = true): number => {
    const signal = weakSignalOf(world, at, direction, wiresSignal);
    if (!isRedstoneConductor(world.getBlock(at))) return signal;
    return Math.max(signal, directSignalTo(world, at, wiresSignal));
};

/** Java's `SignalGetter.getBestNeighborSignal`: the strongest power reaching a position. */
export const bestNeighborSignal = (world: WorldAccess, at: BlockPosition, wiresSignal = true): number => {
    let best = SIGNAL_NONE;
    for (const direction of DIRECTIONS) {
        const signal = signalAt(world, relative(at, direction), direction, wiresSignal);
        if (signal >= SIGNAL_MAX) return SIGNAL_MAX;
        if (signal > best) best = signal;
    }
    return best;
};

/** Java's `SignalGetter.hasNeighborSignal`: whether any neighbor powers a position. */
export const hasNeighborSignal = (world: WorldAccess, at: BlockPosition): boolean => {
    for (const direction of DIRECTIONS) {
        if (signalAt(world, relative(at, direction), direction) > 0) return true;
    }
    return false;
};

/** Java's `SignalGetter.hasSignal` for one direction. */
export const hasSignal = (world: WorldAccess, at: BlockPosition, direction: Direction): boolean =>
    signalAt(world, at, direction) > 0;

/**
 * The power reaching a wire from everything but other wires, Java's `RedstoneWireBlock.getBlockSignal`.
 *
 * @javaSee RedstoneWireBlock.getBlockSignal
 */
export const blockSignalToWire = (world: WorldAccess, at: BlockPosition): number =>
    bestNeighborSignal(world, at, false);

/**
 * How a wire meets one horizontal side, Java's `RedstoneSide`: not at all, along the ground, or
 * up the face of the block beside it to a wire on top. Bedrock's `redstone_<side>` states take the
 * same three values.
 */
export type WireSide = 'none' | 'side' | 'up';

/** A wire's shape: how it meets each of its four horizontal sides. */
export type WireShape = Readonly<Record<HorizontalDirection, WireSide>>;

/**
 * How a wire connects along one horizontal side before its shape fills in where a run ends.
 *
 * Java's `isFaceSturdy` on the face toward the wire is read as a full cube, which is what turns a
 * climb into `up`; a slab or stair beside the wire draws `side` there instead.
 *
 * @javaSee RedstoneWireBlock.getConnectingSide(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Direction;)Lnet/minecraft/world/level/block/state/properties/RedstoneSide;
 */
export const wireConnectingSide = (world: WorldAccess, at: BlockPosition, side: HorizontalDirection): WireSide => {
    const canConnectUp = !isRedstoneConductor(world.getBlock(relative(at, 'up')));
    const neighborPos = relative(at, side);
    const neighbor = world.getBlock(neighborPos);

    if (canConnectUp && hasSturdyTopFace(neighbor)) {
        if (connectsToWire(world.getBlock(relative(neighborPos, 'up')), undefined))
            return isFullCube(neighbor) ? 'up' : 'side';
    }
    if (connectsToWire(neighbor, side)) return 'side';
    if (isRedstoneConductor(neighbor)) return 'none';
    return connectsToWire(world.getBlock(relative(neighborPos, 'down')), undefined) ? 'side' : 'none';
};

/**
 * A wire's shape, which is also the sides it powers.
 *
 * A wire meets each side it connects to, and also points along any side whose two perpendicular
 * sides both connect to nothing: a lone wire is a cross that powers all four sides, and a wire
 * connected on one side also points out of the opposite one, where a run ends. Java's player can
 * click a lone wire into a dot that powers nothing beside it; Bedrock has no such toggle, so a
 * wire here is always the cross Java places.
 *
 * @javaSee RedstoneWireBlock.getConnectionState
 */
export const wireShapeOf = (world: WorldAccess, at: BlockPosition): WireShape => {
    const connected = {
        north: wireConnectingSide(world, at, 'north'),
        south: wireConnectingSide(world, at, 'south'),
        west: wireConnectingSide(world, at, 'west'),
        east: wireConnectingSide(world, at, 'east')
    };
    const points = (side: HorizontalDirection): WireSide => {
        if (connected[side] !== 'none') return connected[side];
        const crossAxisFree = connected[clockWise(side)] === 'none' && connected[counterClockWise(side)] === 'none';
        return crossAxisFree ? 'side' : 'none';
    };
    return { north: points('north'), south: points('south'), west: points('west'), east: points('east') };
};

/** Whether a wire connects along one horizontal side. */
export const wireConnectsOnSide = (world: WorldAccess, at: BlockPosition, side: Direction): boolean =>
    side !== 'up' && side !== 'down' && wireConnectingSide(world, at, side) !== 'none';
