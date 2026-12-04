/**
 * Repeaters and comparators, as Java's `DiodeBlock`, `RepeaterBlock` and `ComparatorBlock` decide
 * them, read and written through the Java states the mapping gives each Bedrock state.
 *
 * A diode's Java `facing` names its input side: the signal comes in from `facing` and goes out
 * the other way. Bedrock's `minecraft:cardinal_direction` carries the same word, so reading the
 * Java state rather than the Bedrock one keeps the two from being confused.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import type { JavaBlockState } from '@jsprismarine/mapping';

import { offset, opposite, rotateClockwise, rotateCounterClockwise } from '../geometry';
import type { HorizontalFace } from '../geometry';
import { analogOutputOf, detectorRailSignal } from './analog';
import { setJavaState } from './boneMeal';
import { containerSignal } from './container';
import { MAX_POWER } from './redstone';
import { bareName, javaStateOf } from '../state';
import type { BlockTickPriority, WorldActions } from '../world';

const REPEATER = 'minecraft:repeater';
const COMPARATOR = 'minecraft:comparator';

/**
 * Whether a Java state is a repeater or a comparator.
 *
 * @javaSee DiodeBlock.isDiode
 */
export const isJavaDiode = (state: JavaBlockState | undefined): state is JavaBlockState =>
    state?.name === REPEATER || state?.name === COMPARATOR;

const HORIZONTAL: readonly HorizontalFace[] = ['north', 'south', 'west', 'east'];

/** A diode's Java `facing`: the side its input is on. */
const facingOf = (state: JavaBlockState): HorizontalFace =>
    HORIZONTAL.find((face) => face === state.properties['facing']) ?? 'north';

const poweredOf = (state: JavaBlockState): boolean => state.properties['powered'] === 'true';

/** What a diode needs from its world beyond the block it is. */
interface Diode {
    readonly block: HookBlock;
    readonly state: JavaBlockState;
}

const diodeAt = (world: WorldActions, position: BlockPosition): Diode | undefined => {
    const block = world.getBlock(position);
    if (block === undefined) return undefined;
    const state = javaStateOf(block);
    return isJavaDiode(state) ? { block, state } : undefined;
};

/** Reads a diode from a hook's block, or undefined when the block is not one. */
export const diodeOf = (block: HookBlock): Diode | undefined => {
    const state = javaStateOf(block);
    return isJavaDiode(state) ? { block, state } : undefined;
};

/**
 * The signal the block at a position gives toward the receiver.
 *
 * @javaSee SignalGetter.getSignal
 */
const signalFrom = (world: WorldActions, position: BlockPosition, directionToSource: BlockFace): number =>
    world.redstoneSignal?.(position, directionToSource) ?? world.redstonePower(position);

/**
 * The strong signal the block at a position gives toward the receiver.
 *
 * @javaSee SignalGetter.getDirectSignal
 */
const directSignalFrom = (world: WorldActions, position: BlockPosition, directionToSource: BlockFace): number =>
    world.redstoneDirectSignal?.(position, directionToSource) ?? signalFrom(world, position, directionToSource);

/**
 * The repeater's delay in game ticks, two for each of its `delay` steps, and a comparator's two.
 *
 * @javaSource RepeaterBlock.getDelay
 * @javaSource ComparatorBlock.getDelay
 */
const delayOf = (diode: Diode): number =>
    diode.state.name === REPEATER ? Number(diode.state.properties['delay'] ?? 1) * 2 : 2;

/**
 * The signal at a diode's input: the input block's signal toward it, or a wire's own power.
 *
 * @javaSource DiodeBlock.getInputSignal
 */
const diodeInputSignal = (world: WorldActions, diode: Diode): number => {
    const facing = facingOf(diode.state);
    const input = offset(diode.block.position, facing);
    const signal = signalFrom(world, input, facing);
    if (signal >= MAX_POWER) return signal;
    const inputBlock = world.getBlock(input);
    const wire =
        inputBlock !== undefined && bareName(inputBlock.identifier) === 'redstone_wire'
            ? Number(javaStateOf(inputBlock)?.properties['power'] ?? 0)
            : 0;
    return Math.max(signal, wire);
};

/** What a comparator reads as an analog signal from a block, or undefined when it has none. */
const analogSignalAt = (world: WorldActions, position: BlockPosition): number | undefined => {
    const data = world.getBlockData(position);
    if (typeof data?.analogOutput === 'number') return Math.min(MAX_POWER, Math.max(0, data.analogOutput));
    if (data?.items !== undefined) return containerSignal(data);
    const block = world.getBlock(position);
    if (block === undefined) return undefined;
    if (bareName(block.identifier) === 'detector_rail') return detectorRailSignal(world, block);
    return analogOutputOf(block);
};

/**
 * A comparator's input: its rear signal, replaced by the analog signal of the block behind it, or,
 * when that block conducts and the signal is under full strength, of the block behind that one.
 *
 * @javaSource ComparatorBlock.getInputSignal
 */
const comparatorInputSignal = (world: WorldActions, diode: Diode): number => {
    let signal = diodeInputSignal(world, diode);
    const facing = facingOf(diode.state);
    const behind = offset(diode.block.position, facing);
    const analog = analogSignalAt(world, behind);
    if (analog !== undefined) return analog;
    if (signal < MAX_POWER && (world.redstoneConductor?.(behind) ?? false)) {
        const through = analogSignalAt(world, offset(behind, facing));
        if (through !== undefined) signal = through;
    }
    return signal;
};

/**
 * What a comparator at a block reads from behind it, or 0 when the block is not a comparator.
 *
 * @javaSee ComparatorBlock.getInputSignal
 */
export const comparatorInput = (world: WorldActions, block: HookBlock): number => {
    const diode = diodeOf(block);
    return diode?.state.name === COMPARATOR ? comparatorInputSignal(world, diode) : 0;
};

/**
 * The strongest signal into a diode's sides: only from other diodes for a repeater, and from any
 * source for a comparator, where a redstone block gives 15 and dust its own power.
 *
 * @javaSource DiodeBlock.getAlternateSignal
 * @javaSource SignalGetter.getControlInputSignal
 */
const alternateSignal = (world: WorldActions, diode: Diode): number => {
    const facing = facingOf(diode.state);
    const diodesOnly = diode.state.name === REPEATER;
    let signal = 0;
    for (const side of [rotateClockwise(facing), rotateCounterClockwise(facing)]) {
        const position = offset(diode.block.position, side);
        const neighbor = world.getBlock(position);
        if (neighbor === undefined) continue;
        const state = javaStateOf(neighbor);
        let control = 0;
        if (diodesOnly) control = isJavaDiode(state) ? directSignalFrom(world, position, side) : 0;
        else if (state?.name === 'minecraft:redstone_block') control = MAX_POWER;
        else if (state?.name === 'minecraft:redstone_wire') control = Number(state.properties['power'] ?? 0);
        else control = directSignalFrom(world, position, side);
        signal = Math.max(signal, control);
    }
    return signal;
};

/**
 * Whether a repeater is locked by a powered diode beside it. A comparator never is.
 *
 * @javaSource RepeaterBlock.isLocked
 */
const isLocked = (world: WorldActions, diode: Diode): boolean =>
    diode.state.name === REPEATER && alternateSignal(world, diode) > 0;

/**
 * What a comparator puts out: its input, nothing when a side is stronger, and the difference in
 * subtract mode.
 *
 * @javaSource ComparatorBlock.calculateOutputSignal
 */
const comparatorOutput = (world: WorldActions, diode: Diode): number => {
    const input = comparatorInputSignal(world, diode);
    if (input === 0) return 0;
    const side = alternateSignal(world, diode);
    if (side > input) return 0;
    return diode.state.properties['mode'] === 'subtract' ? input - side : input;
};

/**
 * Whether a diode should be on.
 *
 * @javaSource DiodeBlock.shouldTurnOn
 * @javaSource ComparatorBlock.shouldTurnOn
 */
const shouldTurnOn = (world: WorldActions, diode: Diode): boolean => {
    if (diode.state.name === REPEATER) return diodeInputSignal(world, diode) > 0;
    const input = comparatorInputSignal(world, diode);
    if (input === 0) return false;
    const side = alternateSignal(world, diode);
    if (input > side) return true;
    return input === side && diode.state.properties['mode'] === 'compare';
};

/**
 * Whether the block a diode points into is another diode not facing back at it, which takes the
 * diode's update first.
 *
 * @javaSource DiodeBlock.shouldPrioritize
 */
const shouldPrioritize = (world: WorldActions, diode: Diode): boolean => {
    const out = opposite(facingOf(diode.state));
    const front = diodeAt(world, offset(diode.block.position, out));
    return front !== undefined && facingOf(front.state) !== out;
};

/**
 * The output a comparator's block entity holds.
 *
 * @javaSee ComparatorBlockEntity.getOutputSignal
 */
const storedOutput = (world: WorldActions, position: BlockPosition): number => {
    const stored = world.getBlockData(position)?.comparatorOutput;
    return typeof stored === 'number' ? stored : 0;
};

/**
 * Tells the block a diode points into that the diode changed, and then that block's neighbors. The
 * host tells a position's six neighbors, so the diode hears its own notice back, which its tick
 * check shrugs off. A host that cannot tell one block alone is asked for the diode's neighbors
 * instead.
 *
 * @javaSource DiodeBlock.updateNeighborsInFront
 */
export const updateNeighborsInFront = (world: WorldActions, diode: Diode): void => {
    const front = offset(diode.block.position, opposite(facingOf(diode.state)));
    if (world.notifyNeighbor === undefined) world.notifyNeighbors(diode.block.position);
    else world.notifyNeighbor(front, diode.block.position);
    world.notifyNeighbors(front);
};

/**
 * Books the diode's next tick when its output is stale, unless one already runs this tick.
 *
 * @javaSource DiodeBlock.checkTickOnNeighbor
 * @javaSource ComparatorBlock.checkTickOnNeighbor
 */
export const checkTickOnNeighbor = (world: WorldActions, diode: Diode): void => {
    const position = diode.block.position;
    if (diode.state.name === COMPARATOR) {
        if (world.willTickThisTick?.(position) === true) return;
        const output = comparatorOutput(world, diode);
        if (output === storedOutput(world, position) && poweredOf(diode.state) === shouldTurnOn(world, diode)) return;
        world.scheduleTick(position, 2, 'block', shouldPrioritize(world, diode) ? 'high' : 'normal');
        return;
    }
    if (isLocked(world, diode)) return;
    const powered = poweredOf(diode.state);
    if (powered === shouldTurnOn(world, diode) || world.willTickThisTick?.(position) === true) return;
    const priority: BlockTickPriority = shouldPrioritize(world, diode)
        ? 'extremely_high'
        : powered
          ? 'very_high'
          : 'high';
    world.scheduleTick(position, delayOf(diode), 'block', priority);
};

/**
 * Writes a diode's next Java state with no neighbor told, Java's flag 2. The write raises the
 * diode's own hook, which updates its front as Java's `onPlace` does.
 */
const writeDiode = (world: WorldActions, diode: Diode, properties: Readonly<Record<string, string>>): void => {
    setJavaState(world, diode.block, diode.state.name, { ...diode.state.properties, ...properties }, false);
};

/**
 * Recomputes a comparator's output, stores it, and switches it on or off to match.
 *
 * @javaSource ComparatorBlock.refreshOutputState
 */
const refreshOutputState = (world: WorldActions, diode: Diode): void => {
    const output = comparatorOutput(world, diode);
    const position = diode.block.position;
    const previous = storedOutput(world, position);
    const data = world.getBlockData(position);
    world.setBlockData(position, { ...data, signal: output, comparatorOutput: output });
    if (previous === output && diode.state.properties['mode'] !== 'compare') return;
    const should = shouldTurnOn(world, diode);
    const powered = poweredOf(diode.state);
    if (powered !== should) writeDiode(world, diode, { powered: String(should) });
    updateNeighborsInFront(world, diodeAt(world, diode.block.position) ?? diode);
};

/**
 * A diode's scheduled tick: a repeater turns on or off, and stays on for one delay more when it
 * turned on for a pulse already gone; a comparator refreshes its output.
 *
 * @javaSource DiodeBlock.tick
 * @javaSource ComparatorBlock.tick
 */
export const tickDiode = (world: WorldActions, diode: Diode): void => {
    if (diode.state.name === COMPARATOR) {
        refreshOutputState(world, diode);
        return;
    }
    if (isLocked(world, diode)) return;
    const powered = poweredOf(diode.state);
    const should = shouldTurnOn(world, diode);
    if (powered && !should) {
        writeDiode(world, diode, { powered: 'false' });
    } else if (!powered) {
        writeDiode(world, diode, { powered: 'true' });
        if (!should) world.scheduleTick(diode.block.position, delayOf(diode), 'block', 'very_high');
    }
};

/**
 * A repeater's lock follows the diodes beside it whenever a side changes.
 *
 * @javaSource RepeaterBlock.updateShape
 */
export const updateLock = (world: WorldActions, diode: Diode, face: BlockFace): boolean => {
    if (diode.state.name !== REPEATER) return false;
    const facing = facingOf(diode.state);
    if (face === 'up' || face === 'down' || face === facing || face === opposite(facing)) return false;
    const locked = String(isLocked(world, diode));
    if (diode.state.properties['locked'] === locked) return false;
    setJavaState(world, diode.block, REPEATER, { ...diode.state.properties, locked }, false);
    return true;
};

/**
 * A player using a diode: a repeater steps its delay, a comparator switches mode and refreshes.
 *
 * @javaSource RepeaterBlock.useWithoutItem
 * @javaSource ComparatorBlock.useWithoutItem
 */
export const useDiode = (world: WorldActions, diode: Diode): void => {
    if (diode.state.name === REPEATER) {
        const delay = (Number(diode.state.properties['delay'] ?? 1) % 4) + 1;
        setJavaState(world, diode.block, REPEATER, { ...diode.state.properties, delay: String(delay) });
        return;
    }
    const mode = diode.state.properties['mode'] === 'compare' ? 'subtract' : 'compare';
    setJavaState(world, diode.block, COMPARATOR, { ...diode.state.properties, mode }, false);
    const switched = diodeAt(world, diode.block.position);
    if (switched !== undefined) refreshOutputState(world, switched);
};

/**
 * A diode a player placed turns on at once when its input is already powered.
 *
 * @javaSource DiodeBlock.setPlacedBy
 */
export const placedDiode = (world: WorldActions, diode: Diode): void => {
    if (shouldTurnOn(world, diode)) world.scheduleTick(diode.block.position, 1);
};
