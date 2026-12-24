/**
 * The decoration families: signs, banners, heads, beds, cakes, candles,
 * torches and lanterns.
 *
 * Four of them hang on something and pop when it goes, which is the rule
 * they share; the rest each own one small state machine.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';

import { defineFamily } from '../family';
import { faceOfFacingDirection, offset, opposite } from '../geometry';
import { AIR, isWater } from '../identifiers';
import { isIgniter } from '../rules/heldItem';
import { placedRotationSegment } from '../rules/javaPlacement';
import { placementFacing, placementLookingVertical } from '../rules/placement';
import {
    breakBlock,
    isAttachedToward,
    popTorchWithoutSupport,
    popWithoutAttachment,
    popWithoutSupport
} from '../rules/support';
import { bareName, hasState, setStates, stateBoolean, stateNumber, stateString } from '../state';
import type { HorizontalFace } from '../geometry';
import type { WorldActions } from '../world';
import { applyToSign, BLANK_SIGN, facesFrontText, SIGN_FIELD, signStateOf } from '../rules/sign';
import { dropSelf, waxOrScrapeHandler, weatherOnRandomTick } from './shared';

/** How many bites a cake takes before it is gone. */
export const CAKE_BITES = 6;

/**
 * The support face for each Bedrock `torch_facing_direction` value.
 *
 * Bedrock names the direction from the torch back to its support; Java's wall-torch
 * `facing` state names the direction the torch points away from that support.
 */
export const TORCH_SUPPORT: Readonly<Record<string, BlockFace>> = {
    unknown: 'down',
    top: 'down',
    west: 'west',
    east: 'east',
    north: 'north',
    south: 'south'
};

/** The face a torch's support is on, falling back to the floor. */
export const torchSupport = (facing: string): BlockFace => TORCH_SUPPORT[facing] ?? 'down';

/**
 * Pops a sign or banner its Java survival rule no longer holds: a standing one needs a block
 * below it and a wall one a block behind it that Java calls solid, and a ceiling hanging sign the
 * center of the underside above it. A wall hanging sign hangs on whatever it was placed against,
 * since Java's never checks again.
 *
 * @javaSource StandingSignBlock.canSurvive
 * @javaSource WallSignBlock.canSurvive
 * @javaSource CeilingHangingSignBlock.canSurvive
 * @javaSource BannerBlock.canSurvive
 * @javaSource WallBannerBlock.canSurvive
 */
const popSignWithoutSupport = (world: WorldActions, block: HookBlock): void => {
    if (block.identifier.endsWith('_hanging_sign')) {
        if (stateBoolean(block, 'hanging')) popWithoutAttachment(world, block, 'up', 'center');
        return;
    }
    if (hasState(block, 'facing_direction')) {
        const face = faceOfFacingDirection(stateNumber(block, 'facing_direction'));
        if (face !== undefined) popWithoutAttachment(world, block, opposite(face), 'solid');
        return;
    }
    popWithoutAttachment(world, block, 'down', 'solid');
};

/** Signs: a block entity of text, editable until honeycomb waxes it. */
export const signFamily = defineFamily(
    'jsprismarine:sign',
    'Keeps both faces of the sign in its block entity, colors the face a player looks at with a dye, makes it glow with a glow ink sac and takes the glow away with an ink sac, waxes it against edits with honeycomb, and pops a sign whose solid ground or wall goes, or a hanging sign whose ceiling stops holding its center.',
    {
        onPlace: (event, world) => {
            world.setBlockData(event.block.position, { [SIGN_FIELD]: BLANK_SIGN });
        },
        /**
         * A held dye, glow ink sac, ink sac or honeycomb goes on the face the player looks at and is
         * spent when it changed something; a waxed sign takes nothing and says so.
         *
         * @javaSource SignBlock.useItemOn
         * @javaSource SignBlock.useWithoutItem
         */
        onPlayerInteract: (event, world) => {
            const data = world.getBlockData(event.block.position);
            const sign = signStateOf(data);
            const applied = applyToSign(sign, facesFrontText(event.block, event.player), event.itemStack);
            if (applied !== undefined) {
                world.setBlockData(event.block.position, { ...data, [SIGN_FIELD]: applied.sign });
                world.playSound(event.block.position, applied.sound);
                return { consumed: true, consumesHeldItem: true };
            }
            // Java opens the editor here, which a Bedrock client does for itself; either way the
            // click is the sign's, and a block in hand does not go down against it.
            if (sign.waxed) world.playSound(event.block.position, 'block.sign.waxed_interact_fail');
            return true;
        },
        onNeighborChanged: (event, world) => {
            popSignWithoutSupport(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Banners, which are a sign's shape with a pattern list instead of text. */
export const bannerFamily = defineFamily(
    'jsprismarine:banner',
    'Keeps the base color and patterns in a block entity and pops when the solid block it stands on or hangs against goes.',
    {
        onPlace: (event, world) => {
            world.setBlockData(event.block.position, { patterns: [] });
        },
        onNeighborChanged: (event, world) => {
            popSignWithoutSupport(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Degrees in one of a head's sixteen rotation steps. */
const HEAD_ROTATION_STEP = 360 / 16;

/** Heads and skulls, which hold a rotation or a profile. */
export const headFamily = defineFamily(
    'jsprismarine:head',
    "Turns a standing head toward its placer in its block entity's rotation, keeps its profile there, and pops when the block it sits on goes.",
    {
        onPlace: (event, world) => {
            // Bedrock keeps a standing head's sixteen-way rotation in its block entity, in
            // degrees; a head on a wall faces away from it and keeps 0.
            const yaw = event.placedBy?.yaw;
            const standing = stateNumber(event.block, 'facing_direction', 1) === 1;
            const rotation =
                standing && yaw !== undefined && Number.isFinite(yaw)
                    ? placedRotationSegment(yaw) * HEAD_ROTATION_STEP
                    : 0;
            world.setBlockData(event.block.position, { rotation });
        },
        onNeighborChanged: (event, world) => {
            const face = faceOfFacingDirection(stateNumber(event.block, 'facing_direction', 1));
            if (face !== undefined && face !== 'up') {
                popWithoutSupport(world, event.block, opposite(face));
                return;
            }
            popWithoutSupport(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** The way a bed faces, Java's `facing`, read through the state mapping since Bedrock numbers it. */
const bedFacingOf = (block: HookBlock): HorizontalFace | undefined => {
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    const facing = java.kind === 'mapped' ? java.java.properties['facing'] : undefined;
    return (['north', 'south', 'west', 'east'] as const).find((face) => face === facing);
};

/** Where a bed's other half lies: the way it faces from its foot, or back from its head. */
export const bedOtherHalfOf = (block: HookBlock): BlockPosition | undefined => {
    const facing = bedFacingOf(block);
    if (facing === undefined) return undefined;
    return offset(block.position, stateBoolean(block, 'head_piece_bit') ? opposite(facing) : facing);
};

/** Beds: two blocks, a color and an occupant. */
export const bedFamily = defineFamily(
    'jsprismarine:bed',
    'Places the head half, takes occupied_bit from its other half, and breaks when the half the way it faces is gone; the server lays a sleeper down in it, and blows it up where beds do not work.',
    {
        onPlace: (event, world) => {
            if (stateBoolean(event.block, 'head_piece_bit')) return;
            world.setBlockData(event.block.position, { color: 'red' });
            if (event.placedBy === undefined) return;

            const facing = placementFacing(event);
            if (facing === undefined) return;
            const head = offset(event.block.position, facing);
            world.setBlock(head, event.block.identifier, { ...event.block.states, head_piece_bit: true });
        },
        onNeighborChanged: (event, world) => {
            // The head lies the way the bed faces from its foot.
            // Java's `BedBlock.updateShape`: the other half has to be this bed's other half, and
            // this half takes whether the bed is occupied from it.
            const half = bedOtherHalfOf(event.block);
            if (half !== undefined) {
                const other = world.getBlock(half);
                const head = stateBoolean(event.block, 'head_piece_bit');
                if (
                    other === undefined ||
                    other.identifier !== event.block.identifier ||
                    stateBoolean(other, 'head_piece_bit') === head
                ) {
                    breakBlock(world, event.block);
                    return;
                }
                const occupied = stateBoolean(other, 'occupied_bit');
                if (stateBoolean(event.block, 'occupied_bit') !== occupied) {
                    setStates(world, event.block, { occupied_bit: occupied });
                }
            }
            // A bed needs nothing under it: Java's `BedBlock` has no `canSurvive` of its own.
        },
        /**
         * A creative player breaking a bed's foot takes its head away quietly, so the head drops no
         * bed for losing its foot.
         *
         * @javaSource AbstractBedBlock.playerWillDestroy
         */
        onBreak: (event, world) => {
            if (event.preventsDrops === true && !stateBoolean(event.brokenBlock, 'head_piece_bit')) {
                const half = bedOtherHalfOf(event.brokenBlock);
                const head = half === undefined ? undefined : world.getBlock(half);
                if (
                    half !== undefined &&
                    head?.identifier === event.brokenBlock.identifier &&
                    stateBoolean(head, 'head_piece_bit')
                ) {
                    world.setBlock(half, AIR);
                }
            }
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** The cake, which loses a slice per use. */
export const cakeFamily = defineFamily(
    'jsprismarine:cake',
    'Takes a bite per use through bite_counter and disappears after the seventh.',
    {
        onPlayerInteract: (event, world) => {
            const bites = stateNumber(event.block, 'bite_counter');
            if (bites >= CAKE_BITES) {
                breakBlock(world, event.block);
                return true;
            }
            setStates(world, event.block, { bite_counter: bites + 1 });
            world.playSound(event.block.position, 'random.burp');
            return true;
        },
        onNeighborChanged: (event, world) => {
            popWithoutSupport(world, event.block);
        }
    }
);

/** Candles, up to four per block, lit by flint and steel and snuffed by hand. */
export const candleFamily = defineFamily(
    'jsprismarine:candle',
    'Lights to flint and steel, snuffs to a bare hand, goes out when water or a wind burst reaches it, lights to a burning projectile, and on a cake pops without a block underneath; the placement stacks up to four candles in one block.',
    {
        onPlayerInteract: (event, world) => {
            if (!hasState(event.block, 'lit')) return undefined;
            if (stateBoolean(event.block, 'lit')) {
                setStates(world, event.block, { lit: false });
                world.playSound(event.block.position, 'extinguish.candle');
                return true;
            }
            // An unlit candle needs a flame. A hand holding anything else is
            // the item's own interaction, such as adding another candle.
            if (!isIgniter(event.itemStack)) return undefined;
            setStates(world, event.block, { lit: true });
            world.playSound(event.block.position, 'ignite');
            return true;
        },
        /** @javaSource AbstractCandleBlock.onExplosionHit */
        onExplosionHit: (event, world) => {
            if (!stateBoolean(event.block, 'lit')) return;
            setStates(world, event.block, { lit: false });
            world.playSound(event.block.position, 'extinguish.candle');
        },
        /** @javaSource AbstractCandleBlock.onProjectileHit */
        onProjectileHit: (event, world) => {
            if (event.onFire && !stateBoolean(event.block, 'lit')) setStates(world, event.block, { lit: true });
        },
        onNeighborChanged: (event, world) => {
            // Java's CandleCakeBlock breaks without the block under it. A plain candle stays: its
            // `canSurvive` only guards placement, and its `updateShape` never asks it.
            if (bareName(event.block.identifier).endsWith('candle_cake') && popWithoutSupport(world, event.block))
                return;
            if (!stateBoolean(event.block, 'lit')) return;
            for (const face of ['up', 'north', 'south', 'west', 'east'] as const) {
                const neighbor = world.getBlock(offset(event.block.position, face));
                if (neighbor === undefined || !isWater(neighbor.identifier)) continue;
                setStates(world, event.block, { lit: false });
                world.playSound(event.block.position, 'random.fizz');
                return;
            }
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock, stateNumber(event.brokenBlock, 'candles') + 1);
        }
    }
);

/** Torches, which stand on a face and pop when it goes. */
export const torchFamily = defineFamily(
    'jsprismarine:torch',
    'Reads torch_facing_direction to find the face it stands on and pops when that face stops holding it.',
    {
        onNeighborChanged: (event, world) => {
            popTorchWithoutSupport(
                world,
                event.block,
                torchSupport(stateString(event.block, 'torch_facing_direction', 'top'))
            );
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * Whether a lantern survives hanging from the block above or standing on the one below: the face
 * of that block toward the lantern holds it at its center.
 *
 * @javaSource LanternBlock.canSurvive
 * @javaVerified vectors
 */
const lanternHeldToward = (world: WorldActions, block: HookBlock, toward: 'up' | 'down'): boolean =>
    isAttachedToward(world, block.position, toward, 'center');

/**
 * Whether a lantern hangs, Java's `LanternBlock.getStateForPlacement`: it tries the block it was
 * placed against first when that is above or below, then the vertical direction the placer looks
 * nearest to, hanging when the one tried is up, and takes the first of the two that holds it. A
 * placement that replaced the clicked block, such as short grass, goes by the look alone.
 *
 * @returns Undefined when neither the block above nor the one below can hold it.
 * @javaSource LanternBlock.getStateForPlacement
 * @javaVerified vectors
 */
const placedLanternHanging = (world: WorldActions, block: HookBlock, looking: 'up' | 'down'): boolean | undefined => {
    const order: readonly ('up' | 'down')[] = looking === 'up' ? ['up', 'down'] : ['down', 'up'];
    const support = order.find((face) => lanternHeldToward(world, block, face));
    return support === undefined ? undefined : support === 'up';
};

/** Lanterns, which sit on a block or hang from one. */
export const lanternFamily = defineFamily(
    'jsprismarine:lantern',
    'Hangs when the placer looks up and a block above holds it, checks the block above when it hangs and the one below when it stands, and waxes, scrapes and oxidizes when it is copper.',
    {
        beforeOnPlayerPlace: (event, world) => {
            // Only a block that can hang needs support above or below it. A sea lantern has no
            // `hanging` state and is a plain block in Java, so its placement is never refused.
            // Checking the block's own states keeps any other block whose name happens to match
            // 'lantern' from being misclassified as a lantern too.
            if (!hasState(event.block, 'hanging')) return undefined;
            return placedLanternHanging(world, event.block, 'down') === undefined ? true : undefined;
        },
        onPlace: (event, world) => {
            const looking = placementLookingVertical(event.placedBy);
            if (looking === undefined || !hasState(event.block, 'hanging')) return;
            // Java's `BlockPlaceContext.getNearestLookingDirections` puts the direction into the
            // clicked block first, unless the placement replaced that block.
            const into = event.replacingClicked === true ? undefined : event.face;
            const first = into === 'up' ? 'down' : into === 'down' ? 'up' : looking;
            const hanging = placedLanternHanging(world, event.block, first);
            if (hanging !== undefined) setStates(world, event.block, { hanging });
        },
        onNeighborChanged: (event, world) => {
            // A block that cannot hang, such as a sea lantern, does not pop when its support goes.
            if (!hasState(event.block, 'hanging')) return;
            popWithoutAttachment(world, event.block, stateBoolean(event.block, 'hanging') ? 'up' : 'down', 'center');
        },
        onPlayerInteract: waxOrScrapeHandler,
        onRandomTick: (event, world) => {
            weatherOnRandomTick(world, event.block);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);
