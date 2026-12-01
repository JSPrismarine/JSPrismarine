/**
 * The redstone families: the components themselves, buttons, pressure plates
 * and rails.
 *
 * `jsprismarine:redstone` covers 31 blocks that share no single rule, so the
 * family branches on the bare name once per hook. Each branch is small; what
 * they have in common is the power model in `rules/redstone.ts`.
 */
import { BLOCK_FACES } from '@jsprismarine/blocks';
import type { BlockFace, HookBlock, HookItem } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';

import { defineFamily } from '../family';
import {
    bottomCenterOf,
    CARDINAL_DIRECTIONS,
    COMPASS_DIRECTIONS,
    faceOfFacingDirection,
    HORIZONTAL_FACES,
    offset,
    opposite,
    rotateClockwise,
    rotateCounterClockwise
} from '../geometry';
import { AIR } from '../identifiers';
import { analogOutputOf } from '../rules/analog';
import { containerSignal, spillContainer } from '../rules/container';
import { isIgniter } from '../rules/heldItem';
import { dropBlockExperience } from '../rules/experience';
import { performPull, performPush, pistonFacing, planPush } from '../rules/piston';
import {
    BUTTON_PRESS_TICKS,
    MAX_POWER,
    OBSERVER_PULSE_TICKS,
    PRESSURE_PLATE_RELEASE_TICKS,
    REDSTONE_TICK,
    weightedPlateSignal,
    wireSignal
} from '../rules/redstone';
import { setJavaState } from '../rules/boneMeal';
import { setRodPowered } from '../rules/lightning';
import { tripwireConnectsTo } from '../rules/javaPlacement';
import { placementFacing } from '../rules/placement';
import {
    attachmentFaceOf,
    isAttachedToward,
    isFaceSturdyAt,
    popBlock,
    popTorchWithoutSupport,
    popWithoutAttachment
} from '../rules/support';
import { bareName, hasState, setStates, sibling, stateBoolean, stateNumber, stateString } from '../state';
import type { BlockWorld, WorldActions } from '../world';
import { cardinalFacing } from './openable';
import { dropSelf, waxOrScrapeHandler, weatherOnRandomTick } from './shared';

/** How long primed TNT burns before it goes off, in ticks. */
export const TNT_FUSE_TICKS = 80;

/** The two blocks a redstone lamp switches between. */
/** How many game ticks a lit lamp waits after losing power before it goes dark. */
const LAMP_OFF_TICKS = 4;

const LAMP_PAIR = { off: 'redstone_lamp', on: 'lit_redstone_lamp' } as const;

/** The two blocks a redstone torch switches between. */
const TORCH_PAIR = { off: 'unlit_redstone_torch', on: 'redstone_torch' } as const;

/** How long a redstone torch waits before acting on a support change. */
const TORCH_TOGGLE_TICKS = REDSTONE_TICK;

/** A torch burns out after this many off transitions in its recent window. */
const TORCH_MAX_RECENT_TOGGLES = 8;

/** The window used to count a redstone torch's off transitions. */
const TORCH_TOGGLE_WINDOW = 60;

/** How long a burnt-out torch waits before trying to light again. */
const TORCH_RESTART_TICKS = 160;

interface TorchToggle {
    readonly key: string;
    readonly tick: number;
}

const torchTogglesByWorld = new WeakMap<BlockWorld, TorchToggle[]>();

/** The two blocks a repeater switches between. */
const REPEATER_PAIR = { off: 'unpowered_repeater', on: 'powered_repeater' } as const;

/** The two blocks a comparator switches between. */
const COMPARATOR_PAIR = { off: 'unpowered_comparator', on: 'powered_comparator' } as const;

const swapPair = (
    world: WorldActions,
    block: HookBlock,
    pair: { readonly off: string; readonly on: string },
    on: boolean
): void => {
    const target = sibling(block.identifier, on ? pair.on : pair.off);
    if (target === block.identifier) return;
    world.setBlock(block.position, target, block.states);
    world.notifyNeighbors(block.position);
};

/**
 * Removes a piston head whose base is gone, dropping nothing. A head needs, behind it, a piston of
 * its own kind facing its way, or a block the piston is moving; Bedrock spells a head's facing as
 * its base does, with the horizontal values reversed.
 *
 * @javaSource PistonHeadBlock.canSurvive
 * @javaSource PistonHeadBlock.isFittingBase
 * @javaSource PistonHeadBlock.updateShape
 */
const removeHeadWithoutBase = (world: WorldActions, head: HookBlock, changed: BlockFace): void => {
    const facing = pistonFacing(head);
    if (facing === undefined || changed !== opposite(facing)) return;
    const base = world.getBlock(offset(head.position, opposite(facing)));
    if (base !== undefined && bareName(base.identifier) === 'moving_block') return;
    const kind = bareName(head.identifier) === 'sticky_piston_arm_collision' ? 'sticky_piston' : 'piston';
    if (base !== undefined && bareName(base.identifier) === kind && pistonFacing(base) === facing) return;
    world.setBlock(head.position, AIR);
};

/** Whether this is one of the two piston bases. */
const isPiston = (identifier: string): boolean => {
    const name = bareName(identifier);
    return name === 'piston' || name === 'sticky_piston';
};

/** The face the piston is mounted against, from Bedrock's `lever_direction`. */
const leverSupportFace = (block: HookBlock): BlockFace => {
    switch (stateString(block, 'lever_direction')) {
        case 'up_north_south':
        case 'up_east_west':
            return 'down';
        case 'down_north_south':
        case 'down_east_west':
            return 'up';
        case 'north':
            return 'south';
        case 'south':
            return 'north';
        case 'east':
            return 'west';
        case 'west':
            return 'east';
        default:
            return 'down';
    }
};

/** The strongest signal a block gives the piston from one direction. */
const pistonHasSignal = (world: WorldActions, position: HookBlock['position'], direction: BlockFace): boolean =>
    (world.redstoneSignal?.(position, direction) ?? world.redstonePower(position)) > 0;

/** Java's quasi-connectivity scan, expressed through the block world's redstone view. */
const pistonIsPowered = (world: WorldActions, block: HookBlock, pushDirection: BlockFace): boolean => {
    for (const direction of BLOCK_FACES) {
        if (direction === pushDirection) continue;
        if (pistonHasSignal(world, offset(block.position, direction), direction)) return true;
    }
    if (pistonHasSignal(world, block.position, 'down')) return true;

    const above = offset(block.position, 'up');
    for (const direction of BLOCK_FACES) {
        if (direction === 'down') continue;
        if (pistonHasSignal(world, offset(above, direction), direction)) return true;
    }
    return false;
};

/** Whether the matching piston head is in front of this piston base. */
const pistonHasHead = (world: WorldActions, block: HookBlock, facing: BlockFace): boolean => {
    const sticky = bareName(block.identifier) === 'sticky_piston';
    const headName = sticky ? 'sticky_piston_arm_collision' : 'piston_arm_collision';
    return bareName(world.getBlock(offset(block.position, facing))?.identifier ?? '') === headName;
};

/** Stores the static arm state the Bedrock client uses to draw an extended piston. */
const setPistonArmState = (world: WorldActions, block: HookBlock, extended: boolean): void => {
    const state = extended ? 2 : 0;
    world.setBlockData(block.position, {
        pistonArm: {
            progress: extended ? 1 : 0,
            lastProgress: extended ? 1 : 0,
            state,
            newState: state,
            sticky: bareName(block.identifier) === 'sticky_piston'
        }
    });
};

/** Tells each affected piston position's neighbors once the move is complete. */
const notifyPistonChanges = (world: WorldActions, positions: readonly HookBlock['position'][]): void => {
    const notified = new Set<string>();
    for (const position of positions) {
        const key = `${position.x},${position.y},${position.z}`;
        if (notified.has(key)) continue;
        notified.add(key);
        world.notifyNeighbors(position);
    }
};

/** Extends or retracts a piston to match its current signal and head. */
const updatePiston = (world: WorldActions, block: HookBlock, receivedPower?: number): void => {
    const facing = pistonFacing(block);
    if (facing === undefined) return;

    const powered =
        receivedPower === undefined
            ? pistonIsPowered(world, block, facing)
            : receivedPower > 0 || pistonIsPowered(world, block, facing);
    const extended = pistonHasHead(world, block, facing);
    if (powered === extended) return;

    const headPosition = offset(block.position, facing);
    if (powered) {
        const plan = planPush(world, block.position, facing);
        if (plan.blocked || !performPush(world, block.position, facing, false)) return;
        const head = sibling(
            block.identifier,
            bareName(block.identifier) === 'sticky_piston' ? 'sticky_piston_arm_collision' : 'piston_arm_collision'
        );
        world.setBlock(headPosition, head, { facing_direction: stateNumber(block, 'facing_direction') }, false);
        setPistonArmState(world, block, true);
        world.playSound(block.position, 'minecraft:piston.out');
        world.redstoneActivated?.({ kind: 'piston', position: block.position, extending: true });
        notifyPistonChanges(world, [
            block.position,
            headPosition,
            ...plan.moved.flatMap((position) => [position, offset(position, facing)]),
            ...plan.destroyedBlocks
        ]);
    } else {
        const sticky = bareName(block.identifier) === 'sticky_piston';
        world.setBlock(headPosition, AIR, undefined, false);
        const pulled = sticky && performPull(world, block.position, facing, false);
        setPistonArmState(world, block, false);
        world.playSound(block.position, 'minecraft:piston.in');
        world.redstoneActivated?.({ kind: 'piston', position: block.position, extending: false });
        notifyPistonChanges(
            world,
            pulled ? [block.position, headPosition, offset(block.position, facing, 2)] : [block.position, headPosition]
        );
    }
};

/** The face of the block supporting a torch, as Bedrock's `torch_facing_direction` spells it. */
const torchSupportFace = (block: HookBlock): BlockFace => {
    const facing = stateString(block, 'torch_facing_direction');
    switch (facing) {
        case 'north':
        case 'south':
        case 'east':
        case 'west':
            return facing;
        case 'top':
        case 'unknown':
        default:
            return 'down';
    }
};

/** Whether the block holding a redstone torch is powered. */
const torchIsSuppressed = (world: WorldActions, block: HookBlock): boolean =>
    world.redstonePower(offset(block.position, torchSupportFace(block))) > 0;

/** Whether a torch's current state disagrees with the signal at its support. */
const torchNeedsTick = (world: WorldActions, block: HookBlock): boolean =>
    (bareName(block.identifier) === TORCH_PAIR.on) === torchIsSuppressed(world, block);

/** Books one delayed inversion when a redstone torch's support signal changed. */
const scheduleTorchToggle = (world: WorldActions, block: HookBlock): void => {
    if (torchNeedsTick(world, block)) world.scheduleTick(block.position, TORCH_TOGGLE_TICKS);
};

/** Counts recent torch off transitions for one behavior world. */
const torchToggledTooOften = (world: BlockWorld, block: HookBlock, tick: number, record: boolean): boolean => {
    const key = `${block.dimension}:${block.position.x},${block.position.y},${block.position.z}`;
    const toggles = (torchTogglesByWorld.get(world) ?? []).filter(
        (toggle) => tick - toggle.tick <= TORCH_TOGGLE_WINDOW
    );
    if (record) toggles.push({ key, tick });
    torchTogglesByWorld.set(world, toggles);
    return toggles.filter((toggle) => toggle.key === key).length >= TORCH_MAX_RECENT_TOGGLES;
};

/** How many entities stand on a weighted plate per step of its signal. */
const PLATE_WEIGHTS: Readonly<Record<string, number>> = {
    light_weighted_pressure_plate: 1,
    heavy_weighted_pressure_plate: 10
};

/**
 * The signal from behind a comparator, including its analog block output.
 *
 * Containers answer with their fill level, and counter states answer with
 * their value. Redstone wire and other sources use the directional signal
 * path so a comparator reads only the face it points toward.
 */
export const comparatorInput = (world: WorldActions, block: HookBlock): number => {
    const output = cardinalFacing(block);
    const behind = offset(block.position, opposite(output));
    const inputBlock = world.getBlock(behind);
    const wireSignal =
        inputBlock !== undefined && bareName(inputBlock.identifier) === 'redstone_wire'
            ? stateNumber(inputBlock, 'redstone_signal')
            : 0;
    const signal = Math.max(
        wireSignal,
        world.redstoneSignal?.(behind, opposite(output)) ?? world.redstonePower(behind)
    );
    const analog = comparatorAnalogOutput(world, behind, inputBlock);
    if (analog !== undefined) return analog;

    if (signal < MAX_POWER && (world.redstoneConductor?.(behind) ?? false)) {
        const through = offset(behind, opposite(output));
        const throughBlock = world.getBlock(through);
        const throughAnalog = comparatorAnalogOutput(world, through, throughBlock);
        if (throughAnalog !== undefined) return throughAnalog;
    }

    return signal;
};

/** The analog output a comparator reads from a block or its block entity. */
const comparatorAnalogOutput = (
    world: WorldActions,
    position: HookBlock['position'],
    block: HookBlock | undefined
): number | undefined => {
    const data = world.getBlockData(position);
    if (typeof data?.analogOutput === 'number') return Math.min(MAX_POWER, Math.max(0, data.analogOutput));
    if (data?.items !== undefined) return containerSignal(data);
    if (block === undefined) return undefined;
    return analogOutputOf(block);
};

const isRepeater = (identifier: string): boolean => {
    const name = bareName(identifier);
    return name === REPEATER_PAIR.off || name === REPEATER_PAIR.on;
};

const isComparator = (identifier: string): boolean => {
    const name = bareName(identifier);
    return name === COMPARATOR_PAIR.off || name === COMPARATOR_PAIR.on;
};

/** The signal a diode reads from the block at its input. */
const diodeInputSignal = (world: WorldActions, block: HookBlock): number => {
    const output = cardinalFacing(block);
    const input = offset(block.position, opposite(output));
    const source = world.getBlock(input);
    const wireSignal =
        source !== undefined && bareName(source.identifier) === 'redstone_wire'
            ? stateNumber(source, 'redstone_signal')
            : 0;
    return Math.max(wireSignal, world.redstoneSignal?.(input, opposite(output)) ?? world.redstonePower(input));
};

/** The strongest direct signal from one side of a repeater or comparator. */
const diodeSideSignal = (world: WorldActions, block: HookBlock, side: 'repeater' | 'comparator'): number => {
    const facing = cardinalFacing(block);
    const sides = [rotateClockwise(facing), rotateCounterClockwise(facing)];
    let signal = 0;
    for (const face of sides) {
        const position = offset(block.position, face);
        const neighbor = world.getBlock(position);
        if (neighbor === undefined) continue;

        const name = bareName(neighbor.identifier);
        if (side === 'repeater') {
            if (isRepeater(neighbor.identifier) || isComparator(neighbor.identifier)) {
                signal = Math.max(
                    signal,
                    world.redstoneDirectSignal?.(position, face) ??
                        world.redstoneSignal?.(position, face) ??
                        world.redstonePower(position)
                );
            }
            continue;
        }

        if (name === 'redstone_block') {
            signal = MAX_POWER;
        } else if (name === 'redstone_wire') {
            signal = Math.max(signal, stateNumber(neighbor, 'redstone_signal'));
        } else {
            signal = Math.max(
                signal,
                world.redstoneDirectSignal?.(position, face) ??
                    world.redstoneSignal?.(position, face) ??
                    world.redstonePower(position)
            );
        }
    }
    return signal;
};

/** Whether a repeater is receiving the strong output of a diode on either side. */
const repeaterIsLocked = (world: WorldActions, block: HookBlock): boolean =>
    diodeSideSignal(world, block, 'repeater') > 0;

/** Whether a diode's output faces into the back or side of another diode. */
const diodeShouldPrioritize = (world: WorldActions, block: HookBlock): boolean => {
    const facing = cardinalFacing(block);
    const next = world.getBlock(offset(block.position, facing));
    return (
        next !== undefined &&
        (isRepeater(next.identifier) || isComparator(next.identifier)) &&
        cardinalFacing(next) !== opposite(facing)
    );
};

/** The comparator's analog result, after compare or subtract side input. */
const comparatorOutputSignal = (world: WorldActions, block: HookBlock): number => {
    const input = comparatorInput(world, block);
    if (input === 0) return 0;
    const side = diodeSideSignal(world, block, 'comparator');
    if (side > input) return 0;
    return stateBoolean(block, 'output_subtract_bit') ? input - side : input;
};

/** Whether a repeater or comparator currently wants to output power. */
const diodeShouldTurnOn = (world: WorldActions, block: HookBlock): boolean => {
    if (isRepeater(block.identifier)) return diodeInputSignal(world, block) > 0;
    const input = comparatorInput(world, block);
    if (input === 0) return false;
    const side = diodeSideSignal(world, block, 'comparator');
    if (input > side) return true;
    return input === side && !stateBoolean(block, 'output_subtract_bit');
};

/** Schedules a diode's delayed state transition when its current output is stale. */
const scheduleDiodeUpdate = (world: WorldActions, block: HookBlock): void => {
    const repeater = isRepeater(block.identifier);
    if (repeater && repeaterIsLocked(world, block)) return;
    if (!repeater && world.willTickThisTick?.(block.position)) return;

    const powered = bareName(block.identifier) === (repeater ? REPEATER_PAIR.on : COMPARATOR_PAIR.on);
    const shouldTurnOn = diodeShouldTurnOn(world, block);
    const delay = repeater ? (stateNumber(block, 'repeater_delay') + 1) * REDSTONE_TICK : REDSTONE_TICK;

    if (repeater) {
        if (powered === shouldTurnOn || world.willTickThisTick?.(block.position)) return;
        const priority = diodeShouldPrioritize(world, block) ? 'extremely_high' : powered ? 'very_high' : 'high';
        world.scheduleTick(block.position, delay, 'block', priority);
        return;
    }

    const output = comparatorOutputSignal(world, block);
    const data = world.getBlockData(block.position);
    const stored = typeof data?.comparatorOutput === 'number' ? data.comparatorOutput : 0;
    if (output === stored && powered === shouldTurnOn) return;
    world.scheduleTick(block.position, delay, 'block', diodeShouldPrioritize(world, block) ? 'high' : 'normal');
};

/** Changes a diode's powered identifier and notifies the output side. */
const swapDiodePower = (world: WorldActions, block: HookBlock, powered: boolean): void => {
    const pair = isRepeater(block.identifier) ? REPEATER_PAIR : COMPARATOR_PAIR;
    const wasPowered = bareName(block.identifier) === pair.on;
    if (wasPowered !== powered) swapPair(world, block, pair, powered);
    world.notifyNeighbors(offset(block.position, cardinalFacing(block)));
};

const onRedstone = (event: { block: HookBlock; power: number }, world: WorldActions): void => {
    const block = event.block;
    const powered = event.power > 0;

    switch (bareName(block.identifier)) {
        case 'piston':
        case 'sticky_piston': {
            updatePiston(world, block, event.power);
            return;
        }
        case 'redstone_lamp':
        case 'lit_redstone_lamp':
            // Java lights a lamp at once but keeps it lit for four more ticks after power goes.
            if (powered) swapPair(world, block, LAMP_PAIR, true);
            else if (bareName(block.identifier) === 'lit_redstone_lamp')
                world.scheduleTick(block.position, LAMP_OFF_TICKS);
            return;
        case 'redstone_torch':
        case 'unlit_redstone_torch':
            scheduleTorchToggle(world, block);
            return;
        case 'powered_repeater':
        case 'unpowered_repeater':
        case 'powered_comparator':
        case 'unpowered_comparator':
            scheduleDiodeUpdate(world, block);
            return;
        case 'dispenser':
        case 'dropper':
        case 'crafter': {
            const triggered = stateBoolean(block, 'triggered_bit');
            if (powered === triggered) return;
            setStates(world, block, { triggered_bit: powered });
            if (powered) world.playSound(block.position, 'random.click');
            return;
        }
        case 'hopper':
            if (stateBoolean(block, 'toggle_bit') !== powered) setStates(world, block, { toggle_bit: powered });
            return;
        case 'noteblock':
            if (powered) world.playSound(block.position, 'note.harp');
            return;
        case 'tnt':
            if (powered) primeTnt(world, block);
            return;
        case 'bell':
            if (!powered) return;
            world.playSound(block.position, 'block.bell.hit');
            world.ringBell?.(block.position);
            return;
        default:
            return;
    }
};

/**
 * Sets a wire to the strength and the shape its surroundings give it, and tells the blocks around it.
 *
 * The shape goes into Bedrock's four `redstone_<side>` states, which is how the client knows which
 * way to draw the dust; a palette without them leaves the client to draw it, so nothing is written.
 *
 * A wire strongly powers the block under it and the blocks it points into, and those pass the
 * power on to their own neighbors, so a change of strength reaches the neighbors of each of the
 * wire's six neighbors as well as its own. That second ring also holds the wires one step up or
 * down, which is how a change runs along a staircase of wire.
 *
 * @javaSee RedstoneWireBlock.updateShape
 * @javaSource DefaultRedstoneWireEvaluator.updatePowerStrength
 */
const updateWire = (world: WorldActions, block: HookBlock): void => {
    const signal = wireSignal(world, block);
    const strengthChanged = signal !== stateNumber(block, 'redstone_signal');
    const shape = hasState(block, 'redstone_north') ? world.redstoneWireShape?.(block.position) : undefined;
    // Writing the states tells the wire's own neighbors; the loop below tells theirs.
    setStates(world, block, {
        redstone_signal: signal,
        ...(shape === undefined
            ? {}
            : {
                  redstone_north: shape.north,
                  redstone_south: shape.south,
                  redstone_west: shape.west,
                  redstone_east: shape.east
              })
    });
    if (!strengthChanged) return;
    for (const face of BLOCK_FACES) world.notifyNeighbors(offset(block.position, face));
};

/**
 * The experience breaking a sculk sensor gives.
 *
 * @javaSource SculkSensorBlock.spawnAfterBreak
 */
const SCULK_SENSOR_EXPERIENCE = { min: 5, max: 5 } as const;

/** The redstone components: wire, the two delays, the observer, both pistons and the rest. */
export const redstoneFamily = defineFamily(
    'jsprismarine:redstone',
    'Branches by name over the 31 redstone blocks: wire fading, repeater and comparator delays, the observer pulse, piston push and pull, the lit and unlit block pairs, and the triggered containers.',
    {
        onPlace: (event, world) => {
            const block = event.block;
            const name = bareName(block.identifier);
            // Java's `RedstoneLampBlock.getStateForPlacement` lights a lamp placed beside power.
            if (name === LAMP_PAIR.off && event.placedBy !== undefined && world.redstonePower(block.position) > 0) {
                swapPair(world, block, LAMP_PAIR, true);
                return;
            }
            if (name === TORCH_PAIR.on || name === TORCH_PAIR.off) {
                if (popTorchWithoutSupport(world, block, torchSupportFace(block))) return;
                scheduleTorchToggle(world, block);
                for (const direction of BLOCK_FACES) world.notifyNeighbors(offset(block.position, direction));
                return;
            }
            if (name === 'redstone_wire') {
                if (popWireWithoutSupport(world, block)) return;
                updateWire(world, block);
                // The wires a step up or down beside it meet it through a corner, and hear about it
                // through the neighbors of its four sides, Java's `updateIndirectNeighbourShapes`.
                for (const face of HORIZONTAL_FACES) world.notifyNeighbors(offset(block.position, face));
                return;
            }
            if (name === 'lever') {
                const support = leverSupportFace(block);
                if (popWithoutAttachment(world, block, support, 'full')) return;
                world.notifyNeighbors(offset(block.position, support));
                return;
            }
            if (name === 'lectern') {
                // Java's `LecternBlock.getStateForPlacement` opposes the placer's horizontal
                // direction, so the reading face turns toward the player, and the identity
                // state mapping keeps that value in Bedrock's `minecraft:cardinal_direction`.
                if (event.placedBy === undefined || !hasState(block, 'minecraft:cardinal_direction')) return;
                const facing = placementFacing(event);
                if (facing !== undefined) {
                    setStates(world, block, { 'minecraft:cardinal_direction': opposite(facing) });
                }
                return;
            }
            if (isRepeater(block.identifier) || isComparator(block.identifier)) {
                scheduleDiodeUpdate(world, block);
                world.notifyNeighbors(offset(block.position, cardinalFacing(block)));
                return;
            }
            if (isPiston(block.identifier)) updatePiston(world, block);
        },
        onRedstoneUpdate: (event, world) => {
            onRedstone(event, world);
        },
        onNeighborChanged: (event, world) => {
            const block = event.block;
            const name = bareName(block.identifier);

            if (isRepeater(block.identifier) || isComparator(block.identifier)) {
                // Java's DiodeBlock.canSurvive needs a block below that holds a rigid block.
                if (event.face === 'down' && popWithoutAttachment(world, block, 'down', 'rigid')) return;
                scheduleDiodeUpdate(world, block);
                return;
            }

            if (name === 'redstone_wire') {
                if (popWireWithoutSupport(world, block)) return;
                updateWire(world, block);
                return;
            }

            if (name === 'piston_arm_collision' || name === 'sticky_piston_arm_collision') {
                removeHeadWithoutBase(world, block, event.face);
                return;
            }

            if (name === 'trip_wire') {
                connectTripwire(world, block, event.face, event.neighbor);
                return;
            }

            // Java's tripwire hook needs a sturdy face on the wall behind the way it faces, and a
            // bell a sturdy face on the floor or wall it stands or is mounted on, or a sturdy
            // center on the ceiling it hangs from.
            if (name === 'tripwire_hook') {
                const facing = CARDINAL_DIRECTIONS[stateNumber(block, 'direction')];
                if (
                    facing !== undefined &&
                    event.face === opposite(facing) &&
                    popWithoutAttachment(world, block, opposite(facing), 'full')
                )
                    return;
            }
            if (name === 'bell') {
                // A bell on one wall or between two names its wall in compass order, and Java's
                // `BellBlock.canSurvive` checks only that one, even between two walls.
                const attachment = stateString(block, 'attachment', 'standing');
                const attached =
                    attachment === 'side' || attachment === 'multiple'
                        ? COMPASS_DIRECTIONS[stateNumber(block, 'direction')]
                        : attachmentFaceOf(block, false);
                const needs = attached === 'up' ? 'center' : 'full';
                if (
                    attached !== undefined &&
                    event.face === attached &&
                    popWithoutAttachment(world, block, attached, needs)
                )
                    return;
            }

            if (name === 'observer') {
                const facing = block.states['minecraft:facing_direction'];
                if (typeof facing === 'string' && facing === event.face && !stateBoolean(block, 'powered_bit')) {
                    world.scheduleTick(block.position, OBSERVER_PULSE_TICKS);
                }
                return;
            }

            if (name === 'lever') {
                popWithoutAttachment(world, block, leverSupportFace(block), 'full');
                return;
            }

            if (isPiston(block.identifier)) {
                updatePiston(world, block);
                return;
            }

            if (name.endsWith('_torch')) {
                if (popTorchWithoutSupport(world, block, torchSupportFace(block))) return;
                scheduleTorchToggle(world, block);
            }
        },
        onTick: (event, world, context) => {
            const block = event.block;
            switch (bareName(block.identifier)) {
                case 'lit_redstone_lamp':
                    if (world.redstonePower(block.position) === 0) swapPair(world, block, LAMP_PAIR, false);
                    return;
                case 'observer': {
                    const powered = stateBoolean(block, 'powered_bit');
                    setStates(world, block, { powered_bit: !powered });
                    world.notifyNeighbors(block.position);
                    if (!powered) world.scheduleTick(block.position, OBSERVER_PULSE_TICKS);
                    return;
                }
                case 'powered_repeater':
                case 'unpowered_repeater': {
                    if (repeaterIsLocked(world, block)) return;
                    const powered = bareName(block.identifier) === REPEATER_PAIR.on;
                    const shouldTurnOn = diodeShouldTurnOn(world, block);
                    if (powered && !shouldTurnOn) {
                        swapDiodePower(world, block, false);
                    } else if (!powered) {
                        swapDiodePower(world, block, true);
                        if (!shouldTurnOn) {
                            world.scheduleTick(
                                block.position,
                                (stateNumber(block, 'repeater_delay') + 1) * REDSTONE_TICK,
                                'block',
                                'very_high'
                            );
                        }
                    }
                    return;
                }
                case 'powered_comparator':
                case 'unpowered_comparator': {
                    const output = comparatorOutputSignal(world, block);
                    const previousData = world.getBlockData(block.position);
                    const previousOutput =
                        typeof previousData?.comparatorOutput === 'number' ? previousData.comparatorOutput : 0;
                    world.setBlockData(block.position, { ...previousData, signal: output, comparatorOutput: output });

                    if (previousOutput === output && stateBoolean(block, 'output_subtract_bit')) return;

                    swapDiodePower(world, block, diodeShouldTurnOn(world, block));
                    const current = world.getBlock(block.position) ?? block;
                    if (stateBoolean(current, 'output_lit_bit') !== output > 0) {
                        setStates(world, current, { output_lit_bit: output > 0 });
                    }
                    return;
                }
                case 'redstone_torch':
                case 'unlit_redstone_torch': {
                    const lit = bareName(block.identifier) === TORCH_PAIR.on;
                    const suppressed = torchIsSuppressed(world, block);
                    if (lit !== suppressed) return;

                    if (lit) {
                        swapPair(world, block, TORCH_PAIR, false);
                        if (torchToggledTooOften(context.world, block, event.tick, true)) {
                            world.playSound(block.position, 'minecraft:random.fizz');
                            world.scheduleTick(block.position, TORCH_RESTART_TICKS);
                        }
                        return;
                    }

                    if (!torchToggledTooOften(context.world, block, event.tick, false)) {
                        swapPair(world, block, TORCH_PAIR, true);
                    }
                    return;
                }
                default:
                    return;
            }
        },
        onPlayerInteract: (event, world) => {
            const block = event.block;
            switch (bareName(block.identifier)) {
                // Java's `BellBlock.useWithoutItem` rings a bell a player strikes, as power does.
                case 'bell':
                    world.playSound(block.position, 'block.bell.hit');
                    world.ringBell?.(block.position);
                    return true;
                case 'tnt': {
                    if (!isIgniter(event.itemStack) || !primeTnt(world, block)) return undefined;
                    world.playSound(block.position, 'ignite');
                    world.notifyNeighbors(block.position);
                    return true;
                }
                case 'lever': {
                    pullLever(world, block, event.player.entityId);
                    return true;
                }
                case 'powered_repeater':
                case 'unpowered_repeater':
                    setStates(world, block, { repeater_delay: (stateNumber(block, 'repeater_delay') + 1) % 4 });
                    world.playSound(block.position, 'random.click');
                    return true;
                case 'powered_comparator':
                case 'unpowered_comparator':
                    setStates(world, block, { output_subtract_bit: !stateBoolean(block, 'output_subtract_bit') });
                    world.playSound(block.position, 'random.click');
                    return true;
                case 'noteblock': {
                    const stored = world.getBlockData(block.position)?.['note'];
                    const note = (typeof stored === 'number' ? stored : 0) + 1;
                    world.setBlockData(block.position, { note: note % 25 });
                    world.playSound(block.position, 'note.harp');
                    return true;
                }
                case 'daylight_detector':
                case 'daylight_detector_inverted': {
                    const inverted = bareName(block.identifier) === 'daylight_detector';
                    world.setBlock(
                        block.position,
                        sibling(block.identifier, inverted ? 'daylight_detector_inverted' : 'daylight_detector'),
                        block.states
                    );
                    return true;
                }
                case 'jukebox': {
                    const data = world.getBlockData(block.position);
                    const record = data?.items?.[0];
                    if (record !== undefined) {
                        // `JukeboxBlock.useWithoutItem` pops the disc out and the song stops.
                        world.dropItem(block.position, record);
                        world.setBlockData(block.position, { items: [undefined], capacity: 1 });
                        world.playRecord?.(block.position, undefined);
                        world.notifyNeighbors(block.position);
                        return true;
                    }
                    const song = recordSoundOf(event.itemStack);
                    if (song === undefined || event.itemStack === undefined) return undefined;
                    // `JukeboxPlayable.tryInsertIntoJukebox`: one of the held disc goes in and plays.
                    world.setBlockData(block.position, {
                        items: [{ identifier: event.itemStack.identifier, count: 1 }],
                        capacity: 1
                    });
                    world.playRecord?.(block.position, song);
                    world.notifyNeighbors(block.position);
                    return { consumed: true, consumesHeldItem: true };
                }
                case 'lectern': {
                    const data = world.getBlockData(block.position);
                    const page = typeof data?.['page'] === 'number' ? data['page'] : 0;
                    world.setBlockData(block.position, { ...data, page: page + 1 });
                    setStates(world, block, { powered_bit: true });
                    world.scheduleTick(block.position, REDSTONE_TICK);
                    return true;
                }
                default:
                    return undefined;
            }
        },
        /**
         * A wind burst pulls a lever and rings a bell.
         *
         * @javaSource LeverBlock.onExplosionHit
         * @javaSource BellBlock.onExplosionHit
         */
        onExplosionHit: (event, world) => {
            const name = bareName(event.block.identifier);
            if (name === 'lever') pullLever(world, event.block);
            if (name === 'bell') {
                world.playSound(event.block.position, 'block.bell.hit');
                world.ringBell?.(event.block.position);
            }
        },
        /**
         * A burning projectile primes TNT where it may change the world, and a projectile rings a
         * bell.
         *
         * @javaSource TntBlock.onProjectileHit
         * @javaSource BellBlock.onProjectileHit
         */
        onProjectileHit: (event, world) => {
            const name = bareName(event.block.identifier);
            if (name === 'tnt' && event.onFire && event.mayInteract) primeTnt(world, event.block);
            if (name === 'bell') {
                world.playSound(event.block.position, 'block.bell.hit');
                world.ringBell?.(event.block.position);
            }
        },
        onBlockStateChange: (event, world) => {
            // A component whose own state changed is a change its neighbors
            // must see, which is how an observer in front of it fires.
            world.notifyNeighbors(event.block.position);
        },
        onBreak: (event, world) => {
            // A hopper, a dispenser, a dropper or a crafter spills what it holds, which Java's
            // container block entities do as they go, `BlockEntity.preRemoveSideEffects`, and a
            // jukebox pops its disc, whose song stops.
            spillContainer(world, event.brokenBlock);
            if (bareName(event.brokenBlock.identifier) === 'jukebox') {
                world.playRecord?.(event.brokenBlock.position, undefined);
            }
            // A sculk sensor gives 5 experience, as Java's `SculkSensorBlock.spawnAfterBreak` does.
            if (bareName(event.brokenBlock.identifier).endsWith('sculk_sensor')) {
                dropBlockExperience(world, event, SCULK_SENSOR_EXPERIENCE);
            }
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * Connects a tripwire to the side a neighbor changed on, or takes the connection away, as Java's
 * `updateShape` does for each horizontal side.
 *
 * @javaSource TripWireBlock.updateShape
 */
const connectTripwire = (world: WorldActions, block: HookBlock, face: BlockFace, neighbor: HookBlock): void => {
    if (face === 'up' || face === 'down') return;
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    if (java.kind !== 'mapped') return;
    const beside = bedrockBlockStateToJava(neighbor.identifier, neighbor.states);
    const connects = String(tripwireConnectsTo(beside.kind === 'mapped' ? beside.java : undefined, face));
    if (java.java.properties[face] === connects) return;
    setJavaState(world, block, java.java.name, { ...java.java.properties, [face]: connects });
};

/**
 * The record a music disc plays in a jukebox, Bedrock's `record.<song>` sound event, or undefined
 * for an item that is no disc.
 *
 * @javaSee JukeboxPlayable.tryInsertIntoJukebox
 */
const recordSoundOf = (item: HookItem | undefined): string | undefined => {
    const song = item === undefined ? undefined : /^music_disc_(.+)$/.exec(bareName(item.identifier))?.[1];
    return song === undefined ? undefined : `record.${song}`;
};

/**
 * Lights TNT: the block goes and a primed TNT takes its place on the middle of its floor. With
 * `tnt_explodes` off it does not light, and the block stays.
 *
 * @returns Whether it lit.
 * @javaSource TntBlock.prime(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;)Z
 */
const primeTnt = (world: WorldActions, block: HookBlock): boolean => {
    if (world.tntExplodes?.() === false) return false;
    world.setBlock(block.position, AIR);
    world.spawnEntity(bottomCenterOf(block.position), 'minecraft:tnt', { fuse: TNT_FUSE_TICKS });
    return true;
};

/** Flips a lever and tells the blocks around it and around the block it hangs on. */
const pullLever = (world: WorldActions, block: HookBlock, source?: string): void => {
    const open = !stateBoolean(block, 'open_bit');
    setStates(world, block, { open_bit: open });
    world.playSound(block.position, 'random.click');
    world.notifyNeighbors(block.position);
    // The lever powers the block it hangs on, so what sits against that block has to hear about
    // the flip too, as Java's `updateNeighbours` sends it.
    world.notifyNeighbors(offset(block.position, leverSupportFace(block)));
    world.redstoneActivated?.({
        kind: 'lever',
        position: block.position,
        powered: open,
        ...(source === undefined ? {} : { source })
    });
};

/** Presses a button: it powers, clicks and schedules its release, wood for longer than stone. */
/** Whether a button is wooden: Java's `BlockSetType` lets arrows press those, and holds them 30 ticks. */
const isWoodenButton = (identifier: string): boolean => {
    const name = bareName(identifier);
    return !name.startsWith('stone_') && !name.startsWith('polished_blackstone_');
};

/** Whether a projectile is one of Java's `AbstractArrow`s: an arrow, a spectral arrow or a trident. */
const isArrow = (identifier: string): boolean => {
    const name = bareName(identifier);
    return name === 'arrow' || name === 'thrown_trident';
};

/** Whether an arrow is in a wooden button's block. */
const arrowIn = (world: WorldActions, button: HookBlock, identifier: string): boolean =>
    isWoodenButton(identifier) && world.entitiesAt(button.position).some((entity) => isArrow(entity.identifier));

const pressButton = (world: WorldActions, block: HookBlock, identifier: string, source?: string): void => {
    setStates(world, block, { button_pressed_bit: true });
    world.playBlockSound(block.position, 'button-click-on', source);
    world.notifyNeighbors(block.position);
    world.scheduleTick(block.position, BUTTON_PRESS_TICKS[isWoodenButton(identifier) ? 'wooden' : 'stone']);
    world.redstoneActivated?.({
        kind: 'button',
        position: block.position,
        ...(source === undefined ? {} : { source })
    });
};

/**
 * Lightning rods, at every stage of oxidation. Redstone never powers one: a bolt that strikes it
 * does, for 8 ticks, which `rules/lightning.ts` starts. An unwaxed rod weathers, and a rod takes
 * wax and an axe as copper does.
 */
export const lightningRodFamily = defineFamily(
    'jsprismarine:lightning_rod',
    'Powers for 8 ticks when lightning strikes it, weathers a stage per random tick unless waxed, and takes wax and an axe as copper does.',
    {
        /** @javaSource LightningRodBlock.tick */
        onTick: (event, world) => {
            if (stateBoolean(event.block, 'powered_bit')) setRodPowered(world, event.block, false);
        },
        onRandomTick: (event, world) => {
            weatherOnRandomTick(world, event.block);
        },
        onPlayerInteract: waxOrScrapeHandler,
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Buttons, which power the block they are on for a fixed time. */
export const buttonFamily = defineFamily(
    'jsprismarine:button',
    'Presses on interact, in a wind burst and, when wooden, to an arrow, powers for 30 ticks on wood and 20 on stone and polished blackstone, then releases on the scheduled tick unless an arrow still holds it.',
    {
        onPlayerInteract: (event, world, context) => {
            if (stateBoolean(event.block, 'button_pressed_bit')) return true;
            pressButton(world, event.block, context.identifier, event.player.entityId);
            return true;
        },
        /**
         * A wind burst presses a button that is not already pressed.
         *
         * @javaSource ButtonBlock.onExplosionHit
         */
        onExplosionHit: (event, world, context) => {
            if (!stateBoolean(event.block, 'button_pressed_bit')) pressButton(world, event.block, context.identifier);
        },
        onPlace: (event, world) => {
            const face = faceOfFacingDirection(stateNumber(event.block, 'facing_direction'));
            if (face === undefined) return;
            const support = opposite(face);
            if (popWithoutAttachment(world, event.block, support, 'full')) return;
            world.notifyNeighbors(offset(event.block.position, support));
        },
        /**
         * An arrow in a wooden button's block, such as one stuck in the wall behind it, presses it.
         *
         * @javaSource ButtonBlock.entityInside
         */
        onStepOn: (event, world, context) => {
            if (!isWoodenButton(context.identifier) || !isArrow(event.entity.identifier)) return;
            if (!stateBoolean(event.block, 'button_pressed_bit')) pressButton(world, event.block, context.identifier);
        },
        /**
         * A button releases when its time is up, unless an arrow is still in a wooden one, which
         * holds it down another stretch.
         *
         * @javaSource ButtonBlock.tick
         * @javaSource ButtonBlock.checkPressed
         */
        onTick: (event, world, context) => {
            if (!stateBoolean(event.block, 'button_pressed_bit')) return;
            if (arrowIn(world, event.block, context.identifier)) {
                world.scheduleTick(event.block.position, BUTTON_PRESS_TICKS.wooden);
                return;
            }
            setStates(world, event.block, { button_pressed_bit: false });
            world.playBlockSound(event.block.position, 'button-click-off');
            world.notifyNeighbors(event.block.position);
        },
        onNeighborChanged: (event, world) => {
            const face = faceOfFacingDirection(stateNumber(event.block, 'facing_direction'));
            if (face !== undefined) popWithoutAttachment(world, event.block, opposite(face), 'full');
        }
    }
);

/**
 * Whether a pressure plate stands: the block below has a rigid top face, or one that holds a
 * post at its center, so a plate goes on a fence or a wall but not on another plate.
 *
 * @javaSource BasePressurePlateBlock.canSurvive
 */
const pressurePlateSurvives = (world: WorldActions, block: HookBlock): boolean =>
    isAttachedToward(world, block.position, 'down', 'rigid') ||
    isAttachedToward(world, block.position, 'down', 'center');

/**
 * Whether a pressure plate senses an entity. The stone and polished blackstone plates take
 * Java's `MOBS` sensitivity and sense only living entities, so a dropped item or an arrow
 * leaves them up; the wooden and weighted plates sense every entity.
 *
 * @javaSee PressurePlateBlock.getSignalStrength
 */
const plateSenses = (world: WorldActions, plate: string, identifier: string): boolean =>
    !(plate.startsWith('stone_') || plate.startsWith('polished_blackstone_')) ||
    (world.isLivingEntity?.(identifier) ?? true);

/**
 * The signal a pressure plate puts out with `sensed` entities on it: full power for any on a
 * plain plate, and a step for each weight's worth on a weighted one.
 */
const plateSignal = (plate: string, sensed: number): number => {
    if (sensed === 0) return 0;
    const weight = PLATE_WEIGHTS[plate];
    return weight === undefined ? MAX_POWER : weightedPlateSignal(sensed, weight);
};

/** How many of the entities standing on a pressure plate it senses. */
const sensedOnPlate = (world: WorldActions, block: HookBlock, plate: string): number =>
    world.entitiesAt(block.position).filter((entity) => plateSenses(world, plate, entity.identifier)).length;

/** Pressure plates, including the two that count entities. */
export const pressurePlateFamily = defineFamily(
    'jsprismarine:pressure_plate',
    'Puts out redstone_signal while something it senses stands on it, with the stone plates sensing only living entities and the weighted plates counting entities, needs a rigid or center-holding block below, and releases on a scheduled tick.',
    {
        beforeOnPlayerPlace: (event, world) => (pressurePlateSurvives(world, event.block) ? undefined : true),
        onPlace: (event, world) => {
            if (!pressurePlateSurvives(world, event.block)) {
                popBlock(world, event.block);
                return;
            }
            world.notifyNeighbors(offset(event.block.position, 'down'));
        },
        onStepOn: (event, world, context) => {
            const plate = bareName(context.identifier);
            // The body that stepped on counts even when the world has not yet placed it in the block.
            const stepper = plateSenses(world, plate, event.entity.identifier) ? 1 : 0;
            const signal = plateSignal(plate, Math.max(sensedOnPlate(world, event.block, plate), stepper));
            const previousPower = stateNumber(event.block, 'redstone_signal');
            if (signal === 0 || signal === previousPower) return;
            setStates(world, event.block, { redstone_signal: signal });
            if (previousPower === 0) world.playBlockSound(event.block.position, 'pressure-plate-click-on');
            world.notifyNeighbors(event.block.position);
            world.scheduleTick(event.block.position, PRESSURE_PLATE_RELEASE_TICKS);
            world.redstoneActivated?.({
                kind: 'pressurePlate',
                position: event.block.position,
                power: signal,
                previousPower,
                ...(event.entity.entityId === undefined ? {} : { source: event.entity.entityId })
            });
        },
        onTick: (event, world, context) => {
            const plate = bareName(context.identifier);
            const signal = plateSignal(plate, sensedOnPlate(world, event.block, plate));
            const previousPower = stateNumber(event.block, 'redstone_signal');
            if (signal === previousPower) {
                if (signal > 0) world.scheduleTick(event.block.position, PRESSURE_PLATE_RELEASE_TICKS);
                return;
            }
            setStates(world, event.block, { redstone_signal: signal });
            if (signal === 0) world.playBlockSound(event.block.position, 'pressure-plate-click-off');
            else if (previousPower === 0) world.playBlockSound(event.block.position, 'pressure-plate-click-on');
            world.notifyNeighbors(event.block.position);
            world.redstoneActivated?.({
                kind: 'pressurePlate',
                position: event.block.position,
                power: signal,
                previousPower
            });
            if (signal > 0) world.scheduleTick(event.block.position, PRESSURE_PLATE_RELEASE_TICKS);
        },
        onNeighborChanged: (event, world) => {
            if (!pressurePlateSurvives(world, event.block)) popBlock(world, event.block);
        }
    }
);

/** How long a detector rail waits before it checks again whether a minecart is still on it, Java's 20. */
const DETECTOR_RAIL_CHECK_TICKS = 20;

/**
 * Whether an entity is one of Java's `AbstractMinecart`s, which are what a detector rail detects:
 * the minecart and its chest, hopper, TNT and command block kinds.
 */
const isMinecart = (identifier: string): boolean => bareName(identifier).endsWith('minecart');

/**
 * Java's `DetectorRailBlock.checkPressed`: powers the rail while a minecart is on it and releases
 * it once none is, telling the neighbors and the block below, which the rail powers strongly. A
 * powered rail checks again every second.
 *
 * @javaSource DetectorRailBlock.checkPressed
 */
const checkDetectorRail = (world: WorldActions, block: HookBlock): void => {
    const powered = stateBoolean(block, 'rail_data_bit');
    const pressed = world.entitiesAt(block.position).some((entity) => isMinecart(entity.identifier));
    if (pressed !== powered) {
        setStates(world, block, { rail_data_bit: pressed });
        world.notifyNeighbors(block.position);
        world.notifyNeighbors(offset(block.position, 'down'));
    }
    if (pressed) world.scheduleTick(block.position, DETECTOR_RAIL_CHECK_TICKS);
};

const isDetectorRail = (identifier: string): boolean => bareName(identifier) === 'detector_rail';

/**
 * Breaks a wire with nothing to lie on, Java's `RedstoneWireBlock.canSurviveOn`: a sturdy top
 * face below, or a hopper.
 *
 * @javaSource RedstoneWireBlock.canSurviveOn
 */
const popWireWithoutSupport = (world: WorldActions, block: HookBlock): boolean => {
    if (bareName(world.getBlock(offset(block.position, 'down'))?.identifier ?? '') === 'hopper') return false;
    return popWithoutAttachment(world, block, 'down', 'full');
};

/**
 * Breaks a rail with nothing to hold it, Java's `BaseRailBlock.shouldBeRemoved`: a block below
 * that holds a rigid block, and for a sloped rail the same of the block on its high side.
 *
 * @javaSource BaseRailBlock.shouldBeRemoved
 */
const popRailWithoutSupport = (world: WorldActions, block: HookBlock): boolean => {
    if (popWithoutAttachment(world, block, 'down', 'rigid')) return true;
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    const shape = java.kind === 'mapped' ? java.java.properties['shape'] : undefined;
    const high = shape?.startsWith('ascending_') === true ? shape.slice('ascending_'.length) : undefined;
    const side = HORIZONTAL_FACES.find((face) => face === high);
    if (side === undefined || isFaceSturdyAt(world, offset(block.position, side), 'up', 'rigid')) return false;
    popBlock(world, block);
    return true;
};

/** The ten rail shapes, the power a powered rail carries, and the minecart a detector rail detects. */
export const railFamily = defineFamily(
    'jsprismarine:rail',
    'Pops without a block below, sets rail_data_bit on the powered rails from the signal reaching them, and on a detector rail while a minecart is on it.',
    {
        onPlace: (event, world) => {
            popRailWithoutSupport(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            popRailWithoutSupport(world, event.block);
        },
        // `DetectorRailBlock.entityInside`: a minecart moving onto an unpowered detector rail.
        onStepOn: (event, world) => {
            if (!isDetectorRail(event.block.identifier) || stateBoolean(event.block, 'rail_data_bit')) return;
            if (isMinecart(event.entity.identifier)) checkDetectorRail(world, event.block);
        },
        onTick: (event, world) => {
            if (isDetectorRail(event.block.identifier) && stateBoolean(event.block, 'rail_data_bit'))
                checkDetectorRail(world, event.block);
        },
        onRedstoneUpdate: (event, world) => {
            // A detector rail's bit is its own output, which redstone reaching it does not set.
            if (!hasState(event.block, 'rail_data_bit') || isDetectorRail(event.block.identifier)) return;
            const powered = event.power > 0;
            if (powered !== stateBoolean(event.block, 'rail_data_bit')) {
                setStates(world, event.block, { rail_data_bit: powered });
            }
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);
