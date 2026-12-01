/**
 * Doors, trapdoors and fence gates: the blocks a player opens.
 *
 * All three share one rule. A hand opens the wooden ones and a redstone
 * signal opens every one of them, iron included, and the state that holds it
 * open is `open_bit` in each case. What differs is the door's second half and
 * the hinge it picks when it is placed.
 */
import type { BlockPlaceEvent, BlockPosition, BlockStateValue, HookBlock } from '@jsprismarine/blocks';

import { defineFamily } from '../family';
import type { HorizontalFace } from '../geometry';
import {
    CARDINAL_DIRECTIONS,
    facingFromYaw,
    HORIZONTAL_FACES,
    offset,
    opposite,
    rotateClockwise,
    rotateCounterClockwise,
    WEIRDO_DIRECTIONS
} from '../geometry';
import { AIR, isReplaceable } from '../identifiers';
import type { BlockHalf } from '../rules/placement';
import { placedHalf, placementFacing } from '../rules/placement';
import { isFaceSturdyAt, isSolidSupport, popBlock } from '../rules/support';
import { setJavaState } from '../rules/boneMeal';
import { bareName, hasState, javaStateOf, setStates, stateBoolean, stateString } from '../state';
import type { WorldActions } from '../world';
import { dropSelf, isIronOperated, waxOrScrapeOnInteract, weatherOnRandomTick } from './shared';

/** The direction a block with `minecraft:cardinal_direction` faces. */
export const cardinalFacing = (block: HookBlock): HorizontalFace => {
    const value = stateString(block, 'minecraft:cardinal_direction', 'south');
    return CARDINAL_DIRECTIONS.find((face) => face === value) ?? 'south';
};

/** The other half of a door: the upper block from the lower one and back. */
export const otherHalf = (block: HookBlock): HookBlock['position'] =>
    offset(block.position, stateBoolean(block, 'upper_block_bit') ? 'down' : 'up');

/**
 * The hinge a door takes when it is placed, Java's `DoorBlock.getHinge`, as `door_hinge_bit`:
 * true for Java's right-hand hinge.
 *
 * Full blocks to the door's left, at it or above it, put the hinge on the left, and those to its
 * right on the right; a lower door half beside it puts the hinge on the far side so the two open
 * as a pair. When those leave it even, the hinge goes to the side of the cell the click missed.
 *
 * @param click - Where the click landed, relative to the door's own cell, when a player placed it.
 * @javaSource DoorBlock.getHinge
 */
export const doorHinge = (
    world: WorldActions,
    block: HookBlock,
    facing: HorizontalFace,
    click?: { readonly x: number; readonly z: number }
): boolean => {
    const left = rotateCounterClockwise(facing);
    const right = rotateClockwise(facing);
    const full = (position: BlockPosition): boolean => {
        const there = world.getBlock(position);
        return there !== undefined && (world.isFullCube?.(there) ?? isSolidSupport(world, position));
    };
    const leftAt = offset(block.position, left);
    const rightAt = offset(block.position, right);
    const weight =
        (full(leftAt) ? -1 : 0) +
        (full(offset(leftAt, 'up')) ? -1 : 0) +
        (full(rightAt) ? 1 : 0) +
        (full(offset(rightAt, 'up')) ? 1 : 0);
    const lowerDoor = (position: BlockPosition): boolean => {
        const there = world.getBlock(position);
        return there !== undefined && there.identifier === block.identifier && !stateBoolean(there, 'upper_block_bit');
    };
    const doorLeft = lowerDoor(leftAt);
    const doorRight = lowerDoor(rightAt);
    if ((doorLeft && !doorRight) || weight > 0) return true;
    if ((doorRight && !doorLeft) || weight < 0) return false;
    if (click === undefined) return false;
    const step = offset({ x: 0, y: 0, z: 0 }, facing);
    const leftHinge =
        (step.x >= 0 || click.z >= 0.5) &&
        (step.x <= 0 || click.z <= 0.5) &&
        (step.z >= 0 || click.x <= 0.5) &&
        (step.z <= 0 || click.x >= 0.5);
    return !leftHinge;
};

/**
 * Writes `open_bit` on both halves of a door at once.
 *
 * @param source - The runtime id of the player who opened or closed it, when one did.
 */
const setDoorOpen = (world: WorldActions, block: HookBlock, open: boolean, source?: string): void => {
    setStates(world, block, { open_bit: open });
    const other = world.getBlock(otherHalf(block));
    if (other !== undefined && other.identifier === block.identifier) {
        setStates(world, other, { open_bit: open });
    }
    world.playBlockSound(block.position, open ? 'door-open' : 'door-close', source);
};

/** Doors: two blocks, a hinge, and an iron variant that only redstone opens. */
export const doorFamily = defineFamily(
    'jsprismarine:door',
    'Places the upper half where the block above gives way, picks the hinge from its neighbors and the click, toggles both halves on interact and in a wind burst unless it is iron, follows redstone, and breaks with its other half.',
    {
        // Java's `DoorBlock.getStateForPlacement` refuses a door whose upper half has nowhere to
        // go: the block above has to give way, or the upper half would overwrite it.
        beforeOnPlayerPlace: (event, world) => {
            const above = world.getBlock(offset(event.block.position, 'up'));
            return above === undefined || above.identifier === AIR || isReplaceable(above.identifier)
                ? undefined
                : true;
        },
        onPlace: (event, world) => {
            if (!hasState(event.block, 'upper_block_bit')) return;
            if (stateBoolean(event.block, 'upper_block_bit')) return;

            // Java's `DoorBlock.getStateForPlacement` keeps the placer's horizontal
            // direction, but Bedrock spells a door's `minecraft:cardinal_direction` a
            // quarter turn clockwise of Java's `facing` (the Geyser-derived table maps Java
            // `north` to Bedrock `east`), so the state rotates while the hinge geometry
            // keeps the real facing. A placement the world performed reads the facing back
            // out of the already-Bedrock state.
            const facing = placementFacing(event) ?? rotateCounterClockwise(cardinalFacing(event.block));
            // Where the click landed on the door's cell: on the clicked block's face, which
            // shares the door's cell across the clicked face.
            const clicked = event.face === undefined ? undefined : offset(event.block.position, opposite(event.face));
            const click =
                clicked === undefined || event.faceLocation === undefined
                    ? undefined
                    : {
                          x: clicked.x + event.faceLocation.x - event.block.position.x,
                          z: clicked.z + event.faceLocation.z - event.block.position.z
                      };
            const hinge = doorHinge(world, event.block, facing, click);
            const stored = rotateClockwise(facing);

            setStates(world, event.block, {
                'minecraft:cardinal_direction': stored,
                door_hinge_bit: hinge,
                upper_block_bit: false
            });
            world.setBlock(offset(event.block.position, 'up'), event.block.identifier, {
                ...event.block.states,
                'minecraft:cardinal_direction': stored,
                door_hinge_bit: hinge,
                upper_block_bit: true
            });
        },
        onPlayerInteract: (event, world, context) => {
            if (event.sneaking && event.itemStack !== undefined) {
                return waxOrScrapeOnInteract(world, event.block, event.itemStack) ? true : undefined;
            }
            if (isIronOperated(context.identifier)) return undefined;
            setDoorOpen(world, event.block, !stateBoolean(event.block, 'open_bit'), event.player.entityId);
            return true;
        },
        onRedstoneUpdate: (event, world) => {
            const open = event.power > 0;
            if (open === stateBoolean(event.block, 'open_bit')) return;
            setDoorOpen(world, event.block, open);
        },
        /**
         * A wind burst swings the door from its lower half, unless it is iron or powered.
         *
         * @javaSource DoorBlock.onExplosionHit
         */
        onExplosionHit: (event, world, context) => {
            if (stateBoolean(event.block, 'upper_block_bit') || isIronOperated(context.identifier)) return;
            const upper = world.getBlock(otherHalf(event.block));
            const powered =
                world.redstonePower(event.block.position) > 0 ||
                (upper !== undefined && world.redstonePower(upper.position) > 0);
            if (powered) return;
            setDoorOpen(world, event.block, !stateBoolean(event.block, 'open_bit'));
        },
        onNeighborChanged: (event, world) => {
            // Java's `DoorBlock.updateShape`: the other half has to be the same door's other half,
            // and the lower half, by `canSurvive`, a sturdy top below it.
            const other = world.getBlock(otherHalf(event.block));
            const upper = stateBoolean(event.block, 'upper_block_bit');
            if (
                other === undefined ||
                other.identifier !== event.block.identifier ||
                stateBoolean(other, 'upper_block_bit') === upper
            ) {
                popBlock(world, event.block);
                return;
            }
            if (!upper && !isFaceSturdyAt(world, offset(event.block.position, 'down'), 'up', 'full')) {
                popBlock(world, event.block);
            }
        },
        onRandomTick: (event, world) => {
            weatherOnRandomTick(world, event.block);
        },
        onBreak: (event, world) => {
            const other = world.getBlock(otherHalf(event.brokenBlock));
            if (other !== undefined && other.identifier === event.brokenBlock.identifier) {
                world.setBlock(other.position, 'minecraft:air');
            }
            if (!stateBoolean(event.brokenBlock, 'upper_block_bit')) dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * The Java `facing` a placed trapdoor takes.
 *
 * Java's `TrapDoorBlock.getStateForPlacement` hangs the trapdoor on the side
 * face it was clicked against, and a click on the top or bottom of a block
 * opposes the placer's horizontal direction instead. A placement that
 * replaced the clicked block, such as short grass, takes the vertical branch
 * whichever face was clicked. A trapdoor placed where redstone power reaches
 * it starts open.
 *
 * @javaSource TrapDoorBlock.getStateForPlacement
 * @javaVerified vectors
 */
const trapdoorFacing = (event: BlockPlaceEvent): HorizontalFace | undefined => {
    const clicked = event.replacingClicked === true ? undefined : HORIZONTAL_FACES.find((face) => face === event.face);
    if (clicked !== undefined) return clicked;
    const facing = placementFacing(event);
    return facing === undefined ? undefined : opposite(facing);
};

/**
 * The half a placed trapdoor takes: `placedHalf`, except that a placement that replaced the
 * clicked block takes the top half unless the click was on a top face, as Java's vertical branch
 * does.
 *
 * @javaSource TrapDoorBlock.getStateForPlacement
 * @javaVerified vectors
 */
const trapdoorHalf = (event: BlockPlaceEvent): BlockHalf | undefined => {
    if (event.replacingClicked !== true || event.face === undefined) return placedHalf(event);
    return event.face === 'up' ? 'bottom' : 'top';
};

/** Trapdoors: one block, opened the same way a door is. */
export const trapdoorFamily = defineFamily(
    'jsprismarine:trapdoor',
    'Hangs on the clicked face or opposite the placer, takes its half from the click, toggles open_bit on interact and in a wind burst unless it is iron, follows redstone, and oxidizes when it is copper.',
    {
        onPlace: (event, world) => {
            const patch: Record<string, BlockStateValue> = {};

            // The Geyser-derived table spells the Java facing in the numeric
            // `direction` state on the weirdo order: east 0, west 1, south 2, north 3.
            // Java's half rule: the underside of a block and a click in the upper half of a
            // side face take the top.
            const facing = trapdoorFacing(event);
            if (facing !== undefined && hasState(event.block, 'direction')) {
                patch['direction'] = WEIRDO_DIRECTIONS.indexOf(facing);
            }
            const half = trapdoorHalf(event);
            if (half !== undefined && hasState(event.block, 'upside_down_bit')) {
                patch['upside_down_bit'] = half === 'top';
            }
            // Java's placement opens a trapdoor that power reaches, as it does a powered one.
            if (event.placedBy !== undefined && world.redstonePower(event.block.position) > 0) {
                patch['open_bit'] = true;
            }
            if (Object.keys(patch).length > 0) setStates(world, event.block, patch);
        },
        onPlayerInteract: (event, world, context) => {
            if (event.sneaking && event.itemStack !== undefined) {
                return waxOrScrapeOnInteract(world, event.block, event.itemStack) ? true : undefined;
            }
            if (isIronOperated(context.identifier)) return undefined;
            const open = !stateBoolean(event.block, 'open_bit');
            setStates(world, event.block, { open_bit: open });
            world.playBlockSound(
                event.block.position,
                open ? 'trapdoor-open' : 'trapdoor-close',
                event.player.entityId
            );
            return true;
        },
        onRedstoneUpdate: (event, world) => {
            const open = event.power > 0;
            if (open === stateBoolean(event.block, 'open_bit')) return;
            setStates(world, event.block, { open_bit: open });
            world.playBlockSound(event.block.position, open ? 'trapdoor-open' : 'trapdoor-close');
        },
        /**
         * A wind burst flips the trapdoor, unless it is iron or powered.
         *
         * @javaSource TrapDoorBlock.onExplosionHit
         */
        onExplosionHit: (event, world, context) => {
            if (isIronOperated(context.identifier) || world.redstonePower(event.block.position) > 0) return;
            const open = !stateBoolean(event.block, 'open_bit');
            setStates(world, event.block, { open_bit: open });
            world.playBlockSound(event.block.position, open ? 'trapdoor-open' : 'trapdoor-close');
        },
        onRandomTick: (event, world) => {
            weatherOnRandomTick(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Whether a block is a wall, which is what lowers a fence gate's model. */
const isWallNeighbor = (world: WorldActions, block: HookBlock, face: HorizontalFace): boolean => {
    const neighbor = world.getBlock(offset(block.position, face));
    return neighbor !== undefined && bareName(neighbor.identifier).endsWith('_wall');
};

/** Fence gates, which also drop into a wall beside them. */
export const fenceGateFamily = defineFamily(
    'jsprismarine:fence_gate',
    'Toggles open_bit on interact, in a wind burst and on redstone, and sets in_wall_bit when a wall sits on either side.',
    {
        onPlace: (event, world) => {
            if (event.placedBy !== undefined && hasState(event.block, 'minecraft:cardinal_direction')) {
                const facing = placementFacing(event);
                if (facing !== undefined) setStates(world, event.block, { 'minecraft:cardinal_direction': facing });
            }
            // Java's `FenceGateBlock.getStateForPlacement`: a gate placed beside power opens.
            if (event.placedBy !== undefined && world.redstonePower(event.block.position) > 0) {
                // The facing written above is in the world, not in the event's block.
                setStates(world, world.getBlock(event.block.position) ?? event.block, { open_bit: true });
            }
        },
        onPlayerInteract: (event, world) => {
            const open = !stateBoolean(event.block, 'open_bit');
            const java = javaStateOf(event.block);
            const yaw = event.player.yaw;
            // A gate opened from the side it faces swings to face the other way, away from the
            // player, as Java's `FenceGateBlock.useWithoutItem` turns it.
            const toward = open && yaw !== undefined && Number.isFinite(yaw) ? facingFromYaw(yaw) : undefined;
            if (java !== undefined && toward !== undefined && java.properties['facing'] === opposite(toward)) {
                setJavaState(world, event.block, java.name, { ...java.properties, facing: toward, open: 'true' });
            } else setStates(world, event.block, { open_bit: open });
            world.playBlockSound(
                event.block.position,
                open ? 'fence-gate-open' : 'fence-gate-close',
                event.player.entityId
            );
            return true;
        },
        onRedstoneUpdate: (event, world) => {
            const open = event.power > 0;
            if (open === stateBoolean(event.block, 'open_bit')) return;
            setStates(world, event.block, { open_bit: open });
            world.playBlockSound(event.block.position, open ? 'fence-gate-open' : 'fence-gate-close');
        },
        /**
         * A wind burst swings the gate, unless it is powered, and leaves it facing as it was.
         *
         * @javaSource FenceGateBlock.onExplosionHit
         */
        onExplosionHit: (event, world) => {
            if (world.redstonePower(event.block.position) > 0) return;
            const open = !stateBoolean(event.block, 'open_bit');
            setStates(world, event.block, { open_bit: open });
            world.playBlockSound(event.block.position, open ? 'fence-gate-open' : 'fence-gate-close');
        },
        onNeighborChanged: (event, world) => {
            if (!hasState(event.block, 'in_wall_bit')) return;
            const facing = cardinalFacing(event.block);
            const inWall =
                isWallNeighbor(world, event.block, rotateClockwise(facing)) ||
                isWallNeighbor(world, event.block, rotateCounterClockwise(facing));
            if (inWall !== stateBoolean(event.block, 'in_wall_bit'))
                setStates(world, event.block, { in_wall_bit: inWall });
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);
