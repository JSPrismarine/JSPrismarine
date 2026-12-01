/**
 * Tripwire hooks and the string between them, as Java's `TripWireHookBlock` and `TripWireBlock`
 * decide them, read and written through the Java states the mapping gives each Bedrock state.
 *
 * Two hooks facing each other across a line of string attach to it. Anything standing in the
 * string powers it, which powers both hooks; cutting the string, or taking a hook away, lets them
 * go, with one last pulse when they were attached.
 */
import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';
import type { JavaBlockState } from '@jsprismarine/mapping';

import { offset, opposite } from '../geometry';
import type { HorizontalFace } from '../geometry';
import { javaStateOf } from '../state';
import type { WorldActions } from '../world';
import { setJavaState } from './boneMeal';

const HOOK = 'minecraft:tripwire_hook';
const WIRE = 'minecraft:tripwire';

/** The farthest a hook looks along its string for the hook facing it, Java's `WIRE_DIST_MAX`. */
const WIRE_DIST_MAX = 42;

/** How long a hook or a pressed string waits before it checks again, Java's `RECHECK_PERIOD`. */
export const TRIPWIRE_RECHECK_TICKS = 10;

const HORIZONTAL: readonly HorizontalFace[] = ['north', 'south', 'west', 'east'];

const facingOf = (state: JavaBlockState): HorizontalFace | undefined =>
    HORIZONTAL.find((face) => face === state.properties['facing']);

const flag = (state: JavaBlockState, property: string): boolean => state.properties[property] === 'true';

/** The Java state at a position, or undefined for an unloaded or unmapped block. */
const javaStateAt = (world: WorldActions, position: BlockPosition): JavaBlockState | undefined => {
    const block = world.getBlock(position);
    return block === undefined ? undefined : javaStateOf(block);
};

/** Writes a Java state at a position, telling its neighbors, Java's `setBlockAndUpdate`. */
const writeAt = (
    world: WorldActions,
    at: HookBlock,
    position: BlockPosition,
    name: string,
    properties: Readonly<Record<string, string>>
): void => {
    setJavaState(world, { ...at, position }, name, properties);
};

/**
 * Tells a hook's neighbors, and those of the block it hangs on, that it changed, since a powered
 * hook strongly powers that block.
 *
 * @javaSource TripWireHookBlock.notifyNeighbors
 */
const notifyHookNeighbors = (world: WorldActions, position: BlockPosition, facing: HorizontalFace): void => {
    world.notifyNeighbors(position);
    world.notifyNeighbors(offset(position, opposite(facing)));
};

/**
 * The sound a hook makes as it changes, the first of: a click as it powers, a click as it lets go
 * of the power, a sound as it attaches to its string, and one as it detaches. It plays for every
 * client. A detaching
 * hook's pitch is 1.2 over a roll between 0.9 and 1.1; 1.2 stands for it.
 *
 * @javaSource TripWireHookBlock.emitState
 */
const emitHookState = (
    world: WorldActions,
    position: BlockPosition,
    attached: boolean,
    powered: boolean,
    wasAttached: boolean,
    wasPowered: boolean
): void => {
    if (powered && !wasPowered)
        world.playSound(position, 'minecraft:block.tripwire.click_on', { volume: 0.4, pitch: 0.6 });
    else if (!powered && wasPowered)
        world.playSound(position, 'minecraft:block.tripwire.click_off', { volume: 0.4, pitch: 0.5 });
    else if (attached && !wasAttached)
        world.playSound(position, 'minecraft:block.tripwire.attach', { volume: 0.4, pitch: 0.7 });
    else if (!attached && wasAttached)
        world.playSound(position, 'minecraft:block.tripwire.detach', { volume: 0.4, pitch: 1.2 });
};

/** What a caller tells {@link calculateHookState} about why it runs. */
export interface HookRecalculation {
    /** Whether the hook is being taken away, so only the hook facing it and the string change. */
    readonly isBeingDestroyed: boolean;
    /** Whether a hook whose state changes tells its neighbors. */
    readonly canUpdate: boolean;
    /** How far along the string the piece that changed is, or -1 when no piece did. */
    readonly wireSource: number;
    /** The changed piece's state, which may no longer be in the world. */
    readonly wireSourceState?: JavaBlockState;
}

/**
 * Works out whether a hook and the hook facing it across the string are attached and powered, and
 * writes both, and the string's `attached`, to match.
 *
 * @javaSource TripWireHookBlock.calculateState
 */
export const calculateHookState = (
    world: WorldActions,
    hook: HookBlock,
    state: JavaBlockState,
    recalculation: HookRecalculation
): void => {
    const facing = facingOf(state);
    if (facing === undefined) return;
    const { isBeingDestroyed, canUpdate, wireSource, wireSourceState } = recalculation;
    const wasAttached = flag(state, 'attached');
    const wasPowered = flag(state, 'powered');
    let attached = !isBeingDestroyed;
    let powered = false;
    let length = 0;
    const wires: (JavaBlockState | undefined)[] = [];
    for (let i = 1; i < WIRE_DIST_MAX; i++) {
        const piece = javaStateAt(world, offset(hook.position, facing, i));
        if (piece?.name === HOOK) {
            if (facingOf(piece) === opposite(facing)) length = i;
            break;
        }
        if (piece?.name !== WIRE && i !== wireSource) {
            wires[i] = undefined;
            attached = false;
            continue;
        }
        const wire = i === wireSource ? (wireSourceState ?? piece) : piece;
        if (wire === undefined) continue;
        const armed = !flag(wire, 'disarmed');
        powered ||= armed && flag(wire, 'powered');
        wires[i] = wire;
        if (i === wireSource) {
            world.scheduleTick(hook.position, TRIPWIRE_RECHECK_TICKS);
            attached &&= armed;
        }
    }
    attached &&= length > 1;
    powered &&= attached;
    const next = { attached: String(attached), powered: String(powered) };
    if (length > 0) {
        const other = offset(hook.position, facing, length);
        writeAt(world, hook, other, HOOK, { ...next, facing: opposite(facing) });
        notifyHookNeighbors(world, other, opposite(facing));
        emitHookState(world, other, attached, powered, wasAttached, wasPowered);
    }
    emitHookState(world, hook.position, attached, powered, wasAttached, wasPowered);
    if (!isBeingDestroyed) {
        writeAt(world, hook, hook.position, HOOK, { ...next, facing });
        if (canUpdate) notifyHookNeighbors(world, hook.position, facing);
    }
    if (wasAttached === attached) return;
    for (let i = 1; i < length; i++) {
        const wire = wires[i];
        if (wire === undefined) continue;
        const position = offset(hook.position, facing, i);
        const there = javaStateAt(world, position);
        if (there?.name !== WIRE && there?.name !== HOOK) continue;
        writeAt(world, hook, position, wire.name, { ...wire.properties, attached: String(attached) });
    }
};

/**
 * A hook that is taken away while attached or powered lets the hook facing it and the string go,
 * and tells the block it hung on when it was powering it.
 *
 * @javaSource TripWireHookBlock.onRemoved
 */
export const removeHook = (world: WorldActions, hook: HookBlock): void => {
    const state = javaStateOf(hook);
    if (state?.name !== HOOK) return;
    const powered = flag(state, 'powered');
    if (flag(state, 'attached') || powered) {
        calculateHookState(world, hook, state, { isBeingDestroyed: true, canUpdate: false, wireSource: -1 });
    }
    const facing = facingOf(state);
    if (powered && facing !== undefined) notifyHookNeighbors(world, hook.position, facing);
};

/** A hook rechecks its string, on its scheduled tick or when a player places it. */
export const recheckHook = (world: WorldActions, hook: HookBlock, canUpdate: boolean): void => {
    const state = javaStateOf(hook);
    if (state?.name !== HOOK) return;
    calculateHookState(world, hook, state, { isBeingDestroyed: false, canUpdate, wireSource: -1 });
};

/**
 * Tells the hooks at the ends of the string a piece belongs to that the piece changed. Java looks
 * south and west only: a hook at either end finds the whole string from there.
 *
 * @javaSource TripWireBlock.updateSource
 */
export const updateTripwireSource = (world: WorldActions, wire: HookBlock, state: JavaBlockState): void => {
    for (const direction of ['south', 'west'] as const) {
        for (let i = 1; i < WIRE_DIST_MAX; i++) {
            const position = offset(wire.position, direction, i);
            const block = world.getBlock(position);
            const there = block === undefined ? undefined : javaStateOf(block);
            if (block !== undefined && there?.name === HOOK) {
                if (facingOf(there) === opposite(direction)) {
                    calculateHookState(world, block, there, {
                        isBeingDestroyed: false,
                        canUpdate: true,
                        wireSource: i,
                        wireSourceState: state
                    });
                }
                break;
            }
            if (there?.name !== WIRE) break;
        }
    }
};

/**
 * Marks string disarmed, as shears do just before they break it, so the hooks it held let go
 * without the pulse a cut string gives them. Nothing around it is told.
 *
 * @javaSource TripWireBlock.playerWillDestroy
 */
export const disarmTripwire = (world: WorldActions, wire: HookBlock): void => {
    const state = javaStateOf(wire);
    if (state?.name !== WIRE) return;
    setJavaState(world, wire, WIRE, { ...state.properties, disarmed: 'true' }, false);
};

/**
 * String that is cut tells its hooks as if it were powered, which is the hooks' last pulse.
 *
 * @javaSource TripWireBlock.affectNeighborsAfterRemoval
 */
export const removeTripwire = (world: WorldActions, wire: HookBlock): void => {
    const state = javaStateOf(wire);
    if (state?.name !== WIRE) return;
    updateTripwireSource(world, wire, { ...state, properties: { ...state.properties, powered: 'true' } });
};

/**
 * Powers string while anything stands in it and releases it once nothing does, telling its hooks
 * each time, and checks again while it is powered.
 *
 * @javaSource TripWireBlock.checkPressed(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Ljava/util/List;)V
 */
export const checkTripwirePressed = (world: WorldActions, wire: HookBlock): void => {
    const state = javaStateOf(wire);
    if (state?.name !== WIRE) return;
    const was = flag(state, 'powered');
    const pressed = world.entitiesAt(wire.position).length > 0;
    if (pressed !== was) {
        const next = { ...state.properties, powered: String(pressed) };
        setJavaState(world, wire, WIRE, next);
        updateTripwireSource(world, wire, { ...state, properties: next });
    }
    if (pressed) world.scheduleTick(wire.position, TRIPWIRE_RECHECK_TICKS);
};

/** Whether a block is tripwire string, by its Java state. */
export const isTripwire = (block: HookBlock): boolean => javaStateOf(block)?.name === WIRE;

/** Whether a block is a tripwire hook, by its Java state. */
export const isTripwireHook = (block: HookBlock): boolean => javaStateOf(block)?.name === HOOK;
