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
    opposite
} from '../geometry';
import { AIR } from '../identifiers';
import { emptyContainer, spillContainer } from '../rules/container';
import { isIgniter, isShears } from '../rules/heldItem';
import { dropBlockExperience } from '../rules/experience';
import {
    checkTickOnNeighbor,
    diodeOf,
    placedDiode,
    tickDiode,
    updateLock,
    updateNeighborsInFront,
    useDiode
} from '../rules/diode';
import { isPoweredRail, updatePoweredRail } from '../rules/poweredRail';
import {
    isRailBlock,
    isStraightRail,
    potentialRailConnections,
    railConnections,
    updateRailShape
} from '../rules/railState';
import {
    checkTripwirePressed,
    disarmTripwire,
    recheckHook,
    removeHook,
    removeTripwire,
    updateTripwireSource
} from '../rules/tripwire';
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
import { bareName, hasState, javaStateOf, setStates, sibling, stateBoolean, stateNumber, stateString } from '../state';
import type { BlockEntityData, BlockWorld, WorldActions } from '../world';
import { dropSelf, waxOrScrapeHandler, weatherOnRandomTick } from './shared';
import { standOnSculkSensor, tickSculkSensor } from './world';

/**
 * How long a dispenser or dropper waits after power reaches it before it acts.
 *
 * @javaSee DispenserBlock.neighborChanged
 */
const DISPENSER_DELAY = 4;

/**
 * Whether a container's block entity holds any item, which is what Java's
 * `DispenserBlockEntity.getRandomSlot` finds a slot of. An empty one plays the fail click, Java's
 * level event `DISPENSER_FAIL`, at full volume and a pitch of 1.2.
 *
 * @javaSee DispenserBlock.dispenseFrom
 */
const holdsAnything = (data: BlockEntityData | undefined): boolean =>
    data?.items?.some((stack) => stack !== undefined && stack.count > 0) ?? false;

/** How loud a note block plays its note. */
const NOTE_VOLUME = 3;

/**
 * Asks a note block to play its note, which Java does with a block event the next tick, and only
 * with air above it. The note plays at its own pitch; every note block plays the harp, since the
 * server keeps no instrument for one.
 *
 * @javaSource NoteBlock.playNote
 * @javaSee NoteBlock.triggerEvent
 */
const playNote = (world: WorldActions, block: HookBlock): void => {
    if ((world.getBlock(offset(block.position, 'up'))?.identifier ?? AIR) !== AIR) return;
    world.scheduleTick(block.position, 1);
};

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
        // Java's `PistonBaseBlock.triggerEvent` rolls the pitch between 0.6 and 0.85; the middle stands for it.
        world.playSound(block.position, 'minecraft:block.piston.extend', { volume: 0.5, pitch: 0.725 });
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
        // Java rolls a retracting piston's pitch between 0.6 and 0.75.
        world.playSound(block.position, 'minecraft:block.piston.contract', { volume: 0.5, pitch: 0.675 });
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

/**
 * Whether the block holding a redstone torch gives it a signal: the signal that block sends toward
 * the torch, which for a block that conducts is the strong power reaching it. Weak power from a
 * powered block beside the support does not count.
 *
 * @javaSource RedstoneTorchBlock.hasNeighborSignal
 * @javaSource RedstoneWallTorchBlock.hasNeighborSignal
 */
const torchIsSuppressed = (world: WorldActions, block: HookBlock): boolean => {
    const face = torchSupportFace(block);
    const support = offset(block.position, face);
    return (world.redstoneSignal?.(support, face) ?? world.redstonePower(support)) > 0;
};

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
        case 'unpowered_comparator': {
            const diode = diodeOf(block);
            if (diode !== undefined) checkTickOnNeighbor(world, diode);
            return;
        }
        case 'dispenser':
        case 'dropper':
        case 'crafter': {
            // Java's `DispenserBlock.neighborChanged`: power marks it triggered with no sound, and
            // it acts four ticks later.
            const triggered = stateBoolean(block, 'triggered_bit');
            if (powered === triggered) return;
            setStates(world, block, { triggered_bit: powered });
            if (powered && bareName(block.identifier) !== 'crafter')
                world.scheduleTick(block.position, DISPENSER_DELAY);
            return;
        }
        case 'hopper': {
            // Bedrock's `toggle_bit` is Java's `enabled`, which power clears.
            const state = javaStateOf(block);
            const enabled = String(!powered);
            if (state !== undefined && state.properties['enabled'] !== enabled)
                setJavaState(world, block, state.name, { ...state.properties, enabled }, false);
            return;
        }
        case 'noteblock':
            if (powered) playNote(world, block);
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

/** The horizontal faces in the order Java walks them, `Direction.Plane.HORIZONTAL`. */
const JAVA_HORIZONTAL_ORDER = ['north', 'east', 'south', 'west'] as const;

/**
 * Tells the dust at a position, and every block around it, that something next to it changed.
 *
 * @javaSource RedstoneWireBlock.checkCornerChangeAt
 */
const checkCornerChangeAt = (world: WorldActions, at: HookBlock['position']): void => {
    if (bareName(world.getBlock(at)?.identifier ?? '') !== 'redstone_wire') return;
    world.notifyNeighbors(at);
    for (const face of BLOCK_FACES) world.notifyNeighbors(offset(at, face));
};

/**
 * Tells the dust beside a position, and the dust a step up or down from it that meets it at a
 * corner, that it changed.
 *
 * @javaSource RedstoneWireBlock.updateNeighborsOfNeighboringWires
 */
const updateNeighborsOfNeighboringWires = (world: WorldActions, at: HookBlock['position']): void => {
    for (const face of JAVA_HORIZONTAL_ORDER) checkCornerChangeAt(world, offset(at, face));
    for (const face of JAVA_HORIZONTAL_ORDER) {
        const beside = offset(at, face);
        checkCornerChangeAt(world, offset(beside, (world.redstoneConductor?.(beside) ?? false) ? 'up' : 'down'));
    }
};

/**
 * The experience breaking a sculk sensor gives.
 *
 * @javaSource DropExperienceEntityBlock.spawnAfterBreak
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
            // Java's `TripWireHookBlock.setPlacedBy` attaches a hook a player puts down, and
            // `TripWireBlock.onPlace` tells the hooks of the string a new piece joins.
            if (name === 'tripwire_hook') {
                if (event.placedBy !== undefined) recheckHook(world, block, false);
                return;
            }
            if (name === 'trip_wire') {
                const state = javaStateOf(block);
                if (state !== undefined) updateTripwireSource(world, block, state);
                return;
            }
            // A hopper gets its block entity as it is placed, as Java's `HopperBlock` does, since the
            // server ticks a hopper through it: one never given a stack would otherwise never pick
            // anything up. A change of the hopper's own state, such as power locking it, runs this
            // too and keeps what it holds.
            if (name === 'hopper' && world.getBlockData(block.position) === undefined) {
                world.setBlockData(block.position, emptyContainer(block.identifier));
            }
            const diode = diodeOf(block);
            if (diode !== undefined) {
                // Java's `DiodeBlock.onPlace`, which every change of the diode's state runs, and
                // `setPlacedBy` for one a player put down.
                updateNeighborsInFront(world, diode);
                if (event.placedBy !== undefined) placedDiode(world, diode);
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

            const diode = diodeOf(block);
            if (diode !== undefined) {
                // Java's DiodeBlock.canSurvive needs a block below that holds a rigid block.
                if (event.face === 'down' && popWithoutAttachment(world, block, 'down', 'rigid')) return;
                // A repeater's lock follows its sides in `updateShape`, before `neighborChanged`
                // books its tick.
                if (updateLock(world, diode, event.face)) return;
                checkTickOnNeighbor(world, diode);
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
                // The note a note block was asked to play the tick before, Java's block event.
                case 'noteblock': {
                    const stored = world.getBlockData(block.position)?.['note'];
                    const note = typeof stored === 'number' ? stored : 0;
                    world.playSound(block.position, 'minecraft:block.note_block.harp', {
                        volume: NOTE_VOLUME,
                        pitch: 2 ** ((note - 12) / 12)
                    });
                    return;
                }
                // An empty dispenser or dropper clicks four ticks after power reaches it. One with
                // something in it would dispense, which issue #4044 tracks.
                case 'dispenser':
                case 'dropper':
                    if (!holdsAnything(world.getBlockData(block.position))) {
                        world.playSound(block.position, 'minecraft:block.dispenser.fail', { volume: 1, pitch: 1.2 });
                    }
                    return;
                // `TripWireHookBlock.tick` and `TripWireBlock.tick`: a hook rechecks its string,
                // and pressed string checks whether anything still stands in it.
                case 'tripwire_hook':
                    recheckHook(world, block, true);
                    return;
                case 'trip_wire':
                    if (javaStateOf(block)?.properties['powered'] === 'true') checkTripwirePressed(world, block);
                    return;
                case 'lit_redstone_lamp':
                    if (world.redstonePower(block.position) === 0) swapPair(world, block, LAMP_PAIR, false);
                    return;
                case 'sculk_sensor':
                case 'calibrated_sculk_sensor':
                    tickSculkSensor(world, block);
                    return;
                case 'observer': {
                    const powered = stateBoolean(block, 'powered_bit');
                    setStates(world, block, { powered_bit: !powered });
                    world.notifyNeighbors(block.position);
                    if (!powered) world.scheduleTick(block.position, OBSERVER_PULSE_TICKS);
                    return;
                }
                case 'powered_repeater':
                case 'unpowered_repeater':
                case 'powered_comparator':
                case 'unpowered_comparator': {
                    const diode = diodeOf(block);
                    if (diode !== undefined) tickDiode(world, diode);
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
                            // Java's level event 1502, `REDSTONE_TORCH_BURNOUT`, at its volume and the
                            // middle of the pitch the client rolls.
                            world.playSound(block.position, 'minecraft:block.redstone_torch.burnout', {
                                volume: 0.5,
                                pitch: 2.6
                            });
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
        /**
         * Anything standing in unpowered string presses it.
         *
         * @javaSource TripWireBlock.entityInside
         */
        /**
         * A sculk sensor hears what stands on it, as Java's `SculkSensorBlock.stepOn` does.
         *
         * @javaSee SculkSensorBlock.stepOn
         */
        onStandOn: (event, world) => {
            const name = bareName(event.block.identifier);
            if (name === 'sculk_sensor' || name === 'calibrated_sculk_sensor')
                standOnSculkSensor(world, event.block, event.entity.identifier);
        },
        onStepOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'trip_wire') return;
            if (javaStateOf(event.block)?.properties['powered'] !== 'true') checkTripwirePressed(world, event.block);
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
                case 'powered_comparator':
                case 'unpowered_comparator': {
                    const diode = diodeOf(block);
                    if (diode === undefined) return undefined;
                    useDiode(world, diode);
                    // A comparator clicks, a step higher into subtract mode; a repeater makes no sound.
                    const switched = world.getBlock(block.position);
                    const mode = switched === undefined ? undefined : javaStateOf(switched)?.properties['mode'];
                    if (mode !== undefined) {
                        world.playSound(block.position, 'minecraft:block.comparator.click', {
                            volume: 0.3,
                            pitch: mode === 'subtract' ? 0.55 : 0.5,
                            ...(event.player.entityId === undefined ? {} : { source: event.player.entityId })
                        });
                    }
                    return true;
                }
                case 'noteblock': {
                    const stored = world.getBlockData(block.position)?.['note'];
                    const note = (typeof stored === 'number' ? stored : 0) + 1;
                    world.setBlockData(block.position, { note: note % 25 });
                    playNote(world, block);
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
        /**
         * Dust that is gone tells the blocks around it, and the dust at its corners, a step up or
         * down, which none of its own neighbors would reach. A hook or string that is gone lets
         * the string go.
         *
         * @javaSource RedstoneWireBlock.affectNeighborsAfterRemoval
         * @javaSee TripWireHookBlock.affectNeighborsAfterRemoval
         */
        onRemove: (event, world) => {
            if (event.movedByPiston) return;
            const name = bareName(event.block.identifier);
            if (name === 'tripwire_hook') {
                removeHook(world, event.block);
                return;
            }
            if (name === 'trip_wire') {
                removeTripwire(world, event.block);
                return;
            }
            if (name !== 'redstone_wire') return;
            const at = event.block.position;
            for (const face of BLOCK_FACES) world.notifyNeighbors(offset(at, face));
            updateNeighborsOfNeighboringWires(world, at);
        },
        onBlockStateChange: (event, world) => {
            // A diode's state change runs Java's `DiodeBlock.onPlace`, which tells the block in
            // front of it and nothing else.
            const diode = diodeOf(event.block);
            if (diode !== undefined) {
                updateNeighborsInFront(world, diode);
                return;
            }
            // A component whose own state changed is a change its neighbors
            // must see, which is how an observer in front of it fires.
            world.notifyNeighbors(event.block.position);
        },
        onBreak: (event, world) => {
            // Shears disarm string before it goes, so its hooks let go without a pulse.
            if (bareName(event.brokenBlock.identifier) === 'trip_wire' && isShears(event.itemStack)) {
                disarmTripwire(world, event.brokenBlock);
            }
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
    // Java pulls a lever with no player, so every client hears it, the one that pulled it too.
    world.playSound(block.position, 'minecraft:block.lever.click', { volume: 0.3, pitch: open ? 0.6 : 0.5 });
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

/**
 * Tells a button's neighbors and the neighbors of the block it is on that it changed, since a
 * pressed button strongly powers that block.
 *
 * @javaSource ButtonBlock.updateNeighbours
 */
const updateButtonNeighbors = (world: WorldActions, block: HookBlock): void => {
    world.notifyNeighbors(block.position);
    const face = faceOfFacingDirection(stateNumber(block, 'facing_direction'));
    if (face !== undefined) world.notifyNeighbors(offset(block.position, opposite(face)));
};

const pressButton = (world: WorldActions, block: HookBlock, identifier: string, source?: string): void => {
    setStates(world, block, { button_pressed_bit: true });
    world.playBlockSound(block.position, 'button-click-on', source);
    updateButtonNeighbors(world, block);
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
            updateButtonNeighbors(world, event.block);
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

const isDetectorRail = (identifier: string): boolean => bareName(identifier) === 'detector_rail';

/**
 * Whether a rail has a block below that holds a rigid block, Java's `BaseRailBlock.canSurvive`.
 *
 * @javaSource BaseRailBlock.canSurvive
 */
const railSurvives = (world: WorldActions, block: HookBlock): boolean =>
    isAttachedToward(world, block.position, 'down', 'rigid');

/**
 * Whether a rail has lost what holds it, Java's `BaseRailBlock.shouldBeRemoved`: a block below
 * that holds a rigid block, and for a sloped rail the same of the block on its high side.
 *
 * @javaSource BaseRailBlock.shouldBeRemoved
 */
const railShouldBeRemoved = (world: WorldActions, block: HookBlock): boolean => {
    if (!railSurvives(world, block)) return true;
    const shape = javaStateOf(block)?.properties['shape'];
    const high = shape?.startsWith('ascending_') === true ? shape.slice('ascending_'.length) : undefined;
    const side = HORIZONTAL_FACES.find((face) => face === high);
    return side !== undefined && !isFaceSturdyAt(world, offset(block.position, side), 'up', 'rigid');
};

/**
 * Java's `DetectorRailBlock.checkPressed`: powers the rail while a minecart is on it and releases
 * it once none is, telling the rails it joins, its neighbors and the block below, which the rail
 * powers strongly, and then the comparators that read it. A powered rail checks again every second.
 *
 * @javaSource DetectorRailBlock.checkPressed
 */
const checkDetectorRail = (world: WorldActions, block: HookBlock): void => {
    if (!railSurvives(world, block)) return;
    const current = world.getBlock(block.position);
    if (current === undefined || current.identifier !== block.identifier) return;
    const powered = stateBoolean(current, 'rail_data_bit');
    const pressed = world.entitiesAt(current.position).some((entity) => isMinecart(entity.identifier));
    if (pressed !== powered) {
        setStates(world, current, { rail_data_bit: pressed });
        updatePowerToConnected(world, current);
        world.notifyNeighbors(current.position);
        world.notifyNeighbors(offset(current.position, 'down'));
    }
    if (pressed) world.scheduleTick(current.position, DETECTOR_RAIL_CHECK_TICKS);
    // A comparator behind the rail reads the minecart on it, whose contents may have changed
    // since the last check, so the rail tells it every time.
    world.updateNeighborForOutputSignal?.(current.position);
};

/**
 * Tells each rail a detector rail runs into that something changed, which is how a powered rail
 * on a slope above or below it hears of its power.
 *
 * @javaSource DetectorRailBlock.updatePowerToConnected
 */
const updatePowerToConnected = (world: WorldActions, block: HookBlock): void => {
    for (const position of railConnections(world, block)) {
        const rail = world.getBlock(position);
        if (rail !== undefined && isRailBlock(world, rail)) railNeighborChanged(world, rail, rail);
    }
};

/**
 * What a rail does when a neighbor changes: it breaks once nothing holds it, a powered or
 * activator rail follows the power reaching it, and a plain rail where three rails meet turns
 * again when a redstone component beside it changes.
 *
 * @param source - The block that changed, as Java names it: what stood there before a write,
 *   or the block telling its neighbors.
 * @javaSource BaseRailBlock.neighborChanged
 * @javaSource RailBlock.updateState
 */
const railNeighborChanged = (world: WorldActions, block: HookBlock, source: HookBlock | undefined): void => {
    const current = world.getBlock(block.position);
    if (current === undefined || current.identifier !== block.identifier) return;
    if (railShouldBeRemoved(world, current)) {
        popBlock(world, current);
        return;
    }
    const java = javaStateOf(current);
    if (java === undefined) return;
    if (isPoweredRail(java)) {
        updatePoweredRail(world, current);
        return;
    }
    if (
        !isStraightRail(java) &&
        source !== undefined &&
        world.isSignalSource?.(source) === true &&
        potentialRailConnections(world, current) === 3
    ) {
        updateRailShape(world, current, false);
    }
};

/**
 * A rail just placed: it joins the rails around it, a straight rail then hears of itself as a
 * neighbor would, and a detector rail looks for a minecart already on it.
 *
 * @javaSource BaseRailBlock.updateState(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Z)Lnet/minecraft/world/level/block/state/BlockState;
 * @javaSee DetectorRailBlock.onPlace
 */
const placeRail = (world: WorldActions, block: HookBlock): void => {
    const java = updateRailShape(world, block, true);
    if (java === undefined) return;
    const placed = world.getBlock(block.position);
    if (placed === undefined || placed.identifier !== block.identifier) return;
    if (isStraightRail(java)) railNeighborChanged(world, placed, placed);
    if (isDetectorRail(block.identifier)) checkDetectorRail(world, placed);
};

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

/** The ten rail shapes, the power a powered rail carries, and the minecart a detector rail detects. */
export const railFamily = defineFamily(
    'jsprismarine:rail',
    'Joins and curves into the rails around it, rises onto a rail one block higher, pops without a block below, sets rail_data_bit on the powered rails from the signal reaching them, and on a detector rail while a minecart is on it.',
    {
        onPlace: (event, world) => {
            placeRail(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            railNeighborChanged(world, event.block, event.previous ?? event.neighbor);
        },
        // `BaseRailBlock.affectNeighborsAfterRemoval`: a slope tells the block above it, and a
        // straight rail its own neighbors and those of the block below.
        onRemove: (event, world) => {
            if (event.movedByPiston) return;
            const java = javaStateOf(event.block);
            if (java === undefined) return;
            if (java.properties['shape']?.startsWith('ascending_') === true)
                world.notifyNeighbors(offset(event.block.position, 'up'));
            if (isStraightRail(java)) {
                world.notifyNeighbors(event.block.position);
                world.notifyNeighbors(offset(event.block.position, 'down'));
            }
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
            updatePoweredRail(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);
