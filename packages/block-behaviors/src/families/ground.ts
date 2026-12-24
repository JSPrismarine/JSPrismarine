/**
 * The ground families: soil and the blocks that fall, ice, brittle ice, snow and the
 * dripstone and amethyst cluster.
 */
import type { BlockFace, BlockPlaceEvent, HookActor, HookBlock } from '@jsprismarine/blocks';
import { BLOCK_FACES } from '@jsprismarine/blocks';

import { defineFamily } from '../family';
import { offset, opposite } from '../geometry';
import { AIR, isWater, isWaterOrWaterPlant, WATER } from '../identifiers';
import {
    ATTACHED_BIT,
    canDripstoneSurvive,
    DRIPSTONE_THICKNESS,
    dripstoneThickness,
    fallStalactite,
    growSpeleothem,
    isDripstone,
    meltIcicle,
    placedTipDirection,
    cauldronTakesDrip,
    startsColumn,
    tipDirectionOf,
    transferDripstoneFluid
} from '../rules/dripstone';
import { FALL_DELAY, fallOneStep, isFallingBlock, scheduleFall } from '../rules/gravity';
import { hasSilkTouch } from '../rules/heldItem';
import type { LiquidState } from '../rules/fluid';
import { liquidStateOf } from '../rules/fluid';
import { dampensLightMoreThan } from '../rules/light';
import { placementLookingVertical } from '../rules/placement';
import { snowLayerSurvives } from '../rules/precipitation';
import { breakBlock, isSolidSupport, multifaceAttachesTo, popBlock, popWithoutAttachment } from '../rules/support';
import { bareName, blockStateAt, hasState, patchStates, setStates, sibling, stateNumber, stateString } from '../state';
import type { WorldActions, WorldBlockState } from '../world';
import { dropSelf } from './shared';

/** How far from a crop farmland looks for water before it dries out. */
export const FARMLAND_WATER_RANGE = 4;

/** The light level at which ice and snow melt. */
export const MELT_LIGHT = 12;

/** Java's `#minecraft:maintains_farmland`, which decides whether dry farmland stays farmland. */
export const MAINTAINS_FARMLAND_TAG = 'minecraft:maintains_farmland';

/**
 * Java's `#minecraft:maintains_farmland`, for a host that answers no tags at all.
 *
 * The tag is the source of truth and this is only reached when the stack declares no such
 * tag, so
 * these are the vanilla members written in Bedrock's spelling - `beetroot` for Java's
 * `beetroots` - minus what a tagless host cannot resolve: `#minecraft:fence_gates` is a nested
 * tag and `moving_piston` is a block this server does not have. Java's two attached stems are
 * not here because Bedrock has no block for them; an attached stem is a state of the stem.
 */
const MAINTAINS_FARMLAND_FALLBACK_NAMES: ReadonlySet<string> = new Set([
    'wheat',
    'carrots',
    'potatoes',
    'beetroot',
    'pumpkin_stem',
    'melon_stem',
    'torchflower_crop',
    'torchflower',
    'pitcher_crop'
]);

/**
 * Whether what stands on a farmland block keeps it from turning back to dirt.
 *
 * Java's `FarmlandBlock.shouldMaintainFarmland`, which is a tag rather than a shape: an attached
 * melon stem has no growth of its own and still holds the field, a fence gate over farmland
 * holds it, and a sweet berry bush - which does grow - does not.
 *
 * @javaSource FarmlandBlock.shouldMaintainFarmland
 */
const maintainsFarmland = (world: WorldActions, block: HookBlock): boolean => {
    const planted = world.getBlock(offset(block.position, 'up'));
    if (planted === undefined) return false;

    return (
        world.hasBlockTag?.(planted, MAINTAINS_FARMLAND_TAG) ??
        MAINTAINS_FARMLAND_FALLBACK_NAMES.has(bareName(planted.identifier))
    );
};

/** Whether water is within {@link FARMLAND_WATER_RANGE} of a farmland block. */
export const isHydrated = (world: WorldActions, block: HookBlock): boolean => {
    for (let x = -FARMLAND_WATER_RANGE; x <= FARMLAND_WATER_RANGE; x += 1) {
        for (let z = -FARMLAND_WATER_RANGE; z <= FARMLAND_WATER_RANGE; z += 1) {
            for (let y = 0; y <= 1; y += 1) {
                const found = blockStateAt(world, block.position.x + x, block.position.y + y, block.position.z + z);
                if (found !== undefined && isWater(found.identifier)) return true;
            }
        }
    }
    return false;
};

/** Whether water touches a concrete powder on any side but below, which is what turns it to concrete. */
const touchesWater = (world: WorldActions, block: HookBlock): boolean =>
    BLOCK_FACES.some((face) => {
        if (face === 'down') return false;
        const neighbor = world.getBlock(offset(block.position, face));
        return neighbor !== undefined && isWater(neighbor.identifier);
    });

/** Replaces a powder with the concrete of its color, keeping it where it is. */
const harden = (world: WorldActions, block: HookBlock): void => {
    world.setBlock(block.position, sibling(block.identifier, bareName(block.identifier).replace('_powder', '')));
    world.notifyNeighbors(block.position);
};

/** Concrete powder: it falls like sand and sets into concrete when water touches it. */
export const concretePowderFamily = defineFamily(
    'jsprismarine:concrete_powder',
    'Falls when nothing holds it up, and turns into concrete of its color when water touches any side but below, or when it falls into water.',
    {
        onPlace: (event, world) => {
            // Java's `ConcretePowderBlock.shouldSolidify` also hardens powder put into the water
            // it replaces.
            if (isWaterOrWaterPlant(event.previous?.identifier ?? AIR) || touchesWater(world, event.block)) {
                harden(world, event.block);
                return;
            }
            scheduleFall(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            if (touchesWater(world, event.block)) {
                harden(world, event.block);
                return;
            }
            scheduleFall(world, event.block);
        },
        onTick: (event, world) => {
            const enteringWater = isWater(world.getBlock(offset(event.block.position, 'down'))?.identifier ?? AIR);
            if (fallOneStep(world, event.block) !== 'fell') {
                if (touchesWater(world, event.block)) harden(world, event.block);
                return;
            }
            if (enteringWater) {
                const landed = world.getBlock(offset(event.block.position, 'down'));
                if (landed !== undefined) harden(world, landed);
            }
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** How many blocks a grass or mycelium block tries to spread onto per random tick. */
const GRASS_SPREAD_ATTEMPTS = 4;

/**
 * The light a block no light passes through dampens, Java's `LightEngine.MAX_LEVEL`.
 *
 * @javaSource LightEngine.MAX_LEVEL
 */
const OPAQUE_DAMPENING = 15;

/**
 * Java's `RandomSource.nextInt(bound)`, over the world's random draw.
 *
 * @javaSee RandomSource.nextInt(I)I
 */
const nextInt = (world: WorldActions, bound: number): number => Math.floor(world.random() * bound);

/** What a block over a lawn means to the grass, which its state alone decides. */
interface LawnCover {
    /** Whether it is a single snow layer, which grass lives under whatever else is there. */
    readonly thinSnow: boolean;
    /** Whether no light passes through it. */
    readonly opaque: boolean;
    /** The fluid the state holds of its own; a waterlogged block's is in the liquid layer. */
    readonly fluid: LiquidState | undefined;
}

/** {@link LawnCover} of each state a lawn has met: air and short grass stand over nearly all of one. */
const lawnCovers = new WeakMap<WorldBlockState, LawnCover>();

const lawnCoverOf = (world: WorldActions, above: WorldBlockState): LawnCover => {
    let cover = lawnCovers.get(above);
    if (cover === undefined) {
        cover = {
            thinSnow: bareName(above.identifier) === 'snow_layer' && stateNumber(above, 'height') === 0,
            opaque: dampensLightMoreThan(world, above, OPAQUE_DAMPENING - 1),
            fluid: liquidStateOf(above)
        };
        lawnCovers.set(above, cover);
    }
    return cover;
};

/**
 * Java's `SpreadingSnowyBlock.canStayAlive`, or with `spreading` its `canPropagate`: grass lives
 * under a single snow layer or anything light passes through, and dies under an opaque block or a
 * water source; it spreads only onto a block it could live on with no water above.
 *
 * Java reads the block above once for each check. This reads it, and its liquid layer, at most
 * once for both, because a lawn's random ticks make these the most frequent block reads an idle
 * world has. The opacity test also runs before the water source test, the reverse of Java's
 * order: both are reads that can only answer no, so the order changes no outcome, and dirt or
 * grass above a block, which is what most spread attempts find, then needs no liquid read.
 *
 * @javaSource SpreadingSnowyBlock.canStayAlive
 * @javaSource SpreadingSnowyBlock.canPropagate
 */
const grassFits = (world: WorldActions, x: number, y: number, z: number, spreading: boolean): boolean => {
    const above = blockStateAt(world, x, y + 1, z);
    const cover = above === undefined ? undefined : lawnCoverOf(world, above);
    // Grass lives under an unloaded block and under a single snow layer whatever they hold.
    const covered = cover !== undefined && !cover.thinSnow;
    if (covered && cover.opaque) return false;
    if (!covered && !spreading) return true;
    // A waterlogged block's water counts, which Bedrock keeps in the position's liquid layer.
    const fluid = cover?.fluid ?? liquidStateOf(world.getLiquid?.({ x, y: y + 1, z }));
    if (covered && fluid?.kind === 'water' && fluid.source) return false;
    return !spreading || fluid?.kind !== 'water';
};

/**
 * Whether pale hanging moss holds: under more moss or a block whose underside it attaches to.
 *
 * @javaSource HangingMossBlock.canStayAtPosition
 * @javaSource HangingMossBlock.updateShape
 * @javaSource HangingMossBlock.tick
 */
const hangingMossHolds = (world: WorldActions, moss: HookBlock): boolean =>
    world.getBlock(offset(moss.position, 'up'))?.identifier === moss.identifier ||
    multifaceAttachesTo(world, moss.position, 'up');

/**
 * Whether farmland or a dirt path can stay under the block above it: anything not solid, and for
 * farmland what the farmland tag keeps and for a path a fence gate.
 *
 * @javaSource FarmlandBlock.canSurvive
 * @javaSource PathBlock.canSurvive
 */
const tilledSoilSurvives = (world: WorldActions, block: HookBlock): boolean => {
    const at = offset(block.position, 'up');
    const above = world.getBlock(at);
    if (above === undefined) return true;
    if (!(world.isSolid?.(above) ?? isSolidSupport(world, at))) return true;
    return bareName(block.identifier) === 'farmland'
        ? maintainsFarmland(world, block)
        : bareName(above.identifier).endsWith('fence_gate');
};

/**
 * Soil: dirt and its variants, sand and gravel, farmland and the spreading
 * ground covers.
 */
export const soilFamily = defineFamily(
    'jsprismarine:soil',
    'Falls when it is sand, gravel or a suspicious block, keeps farmland moisture from nearby water, turns farmland back to dirt when something lands on it, and spreads grass and mycelium onto dirt as Java does, four tries at a block up to one across and three below or one above.',
    {
        onPlace: (event, world) => {
            if (isFallingBlock(event.block.identifier)) scheduleFall(world, event.block);
            // Java's `FarmBlock` and `DirtPathBlock.getStateForPlacement` give dirt under a block
            // that would crush them.
            const name = bareName(event.block.identifier);
            if ((name === 'farmland' || name === 'grass_path') && event.placedBy !== undefined) {
                if (isSolidSupport(world, offset(event.block.position, 'up'))) {
                    world.setBlock(event.block.position, sibling(event.block.identifier, 'dirt'), {});
                }
            }
        },
        onNeighborChanged: (event, world) => {
            if (isFallingBlock(event.block.identifier)) {
                scheduleFall(world, event.block);
                return;
            }
            if (bareName(event.block.identifier) === 'pale_hanging_moss') {
                // Java's HangingMossBlock gives moss that lost its hold a tick to break on, and is a
                // tip unless more moss hangs below it, whichever neighbor changed.
                if (!hangingMossHolds(world, event.block)) world.scheduleTick(event.block.position, 1);
                const below = world.getBlock(offset(event.block.position, 'down'));
                setStates(world, event.block, { tip: below?.identifier !== event.block.identifier });
                return;
            }
            // Java's farmland and path only look up: a solid block landing on them gives them a
            // tick to turn to dirt on.
            const name = bareName(event.block.identifier);
            if (name !== 'grass_path' && name !== 'farmland') return;
            if (event.face === 'up' && !tilledSoilSurvives(world, event.block)) {
                world.scheduleTick(event.block.position, 1);
            }
        },
        /**
         * A falling block falls, a path turns to dirt, and farmland still under a solid block does.
         *
         * @javaSource PathBlock.tick
         * @javaSource FarmlandBlock.tick
         * @javaSource FarmlandBlock.updateShape
         * @javaSource PathBlock.updateShape
         */
        onTick: (event, world) => {
            const name = bareName(event.block.identifier);
            if (name === 'pale_hanging_moss') {
                if (!hangingMossHolds(world, event.block)) popBlock(world, event.block);
                return;
            }
            if (name === 'grass_path' || (name === 'farmland' && !tilledSoilSurvives(world, event.block))) {
                world.setBlock(event.block.position, sibling(event.block.identifier, 'dirt'));
                world.notifyNeighbors(event.block.position);
                return;
            }
            if (!isFallingBlock(event.block.identifier)) return;
            fallOneStep(world, event.block);
        },
        onRandomTick: (event, world) => {
            const name = bareName(event.block.identifier);

            if (name === 'farmland') {
                const moisture = stateNumber(event.block, 'moisturized_amount');
                if (isHydrated(world, event.block)) {
                    if (moisture < 7) setStates(world, event.block, { moisturized_amount: 7 });
                    return;
                }
                if (moisture > 0) {
                    setStates(world, event.block, { moisturized_amount: moisture - 1 });
                    return;
                }
                if (maintainsFarmland(world, event.block)) return;
                world.setBlock(event.block.position, sibling(event.block.identifier, 'dirt'));
                return;
            }

            if (name !== 'grass_block' && name !== 'mycelium') return;
            const { x, y, z } = event.block.position;
            if (!grassFits(world, x, y, z, false)) {
                world.setBlock(event.block.position, sibling(event.block.identifier, 'dirt'));
                return;
            }
            if (world.lightLevel(offset(event.block.position, 'up')) < 9) return;
            // Java's four attempts, each at a block up to one across, three below and one above,
            // with the three `nextInt` draws in Java's order.
            for (let attempt = 0; attempt < GRASS_SPREAD_ATTEMPTS; attempt += 1) {
                const toX = x + nextInt(world, 3) - 1;
                const toY = y + nextInt(world, 5) - 3;
                const toZ = z + nextInt(world, 3) - 1;
                const target = blockStateAt(world, toX, toY, toZ);
                if (target === undefined || bareName(target.identifier) !== 'dirt') continue;
                if (!grassFits(world, toX, toY, toZ, true)) continue;
                world.setBlock({ x: toX, y: toY, z: toZ }, event.block.identifier);
            }
        },
        onEntityFallOn: (event, world) => {
            if (bareName(event.block.identifier) !== 'farmland') return;
            if (event.fallDistance < 0.5) return;
            world.setBlock(event.block.position, sibling(event.block.identifier, 'dirt'));
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Ice and frosted ice, Java's `IceBlock`s that melt to water in the light. */
export const iceFamily = defineFamily(
    'jsprismarine:ice',
    'Melts to water on a random tick above light 12, frosted ice ages through its four stages first, and a silk touch tool takes the block itself instead of leaving water.',
    {
        onRandomTick: (event, world) => {
            const name = bareName(event.block.identifier);
            if (world.lightLevel(offset(event.block.position, 'up')) < MELT_LIGHT) return;

            if (name === 'frosted_ice') {
                const age = stateNumber(event.block, 'age');
                if (age < 3) {
                    setStates(world, event.block, { age: age + 1 });
                    return;
                }
                world.setBlock(event.block.position, WATER, { liquid_depth: 0 });
                world.notifyNeighbors(event.block.position);
                return;
            }

            world.setBlock(event.block.position, WATER, { liquid_depth: 0 });
            world.notifyNeighbors(event.block.position);
        },
        onBreak: (event, world) => {
            if (hasSilkTouch(event.itemStack)) {
                dropSelf(world, event.brokenBlock);
                return;
            }
            world.setBlock(event.brokenBlock.position, WATER, { liquid_depth: 0 });
        }
    }
);

/** Java's `#minecraft:does_not_break_brittle_ice`, the living entities brittle ice holds up. */
export const DOES_NOT_BREAK_BRITTLE_ICE_TAG = 'minecraft:does_not_break_brittle_ice';

/** Brittle ice's last crack stage, the top of its `age`; one more crack breaks it. */
const BRITTLE_ICE_LAST_AGE = 3;

/**
 * Game ticks from one crack of a brittle ice block to when it can crack again.
 *
 * @javaSource BrittleIceBlock.getTickDelay
 */
export const BRITTLE_ICE_TICK_DELAY = 24;

/**
 * The sound brittle ice makes as it cracks a stage.
 *
 * @javaSource BrittleIceBlock.getCrackingIceSound
 */
export const BRITTLE_ICE_CRACK_SOUND = 'block.brittle_ice.crack';

/**
 * Whether an entity standing on brittle ice cracks it. A living entity in
 * {@link DOES_NOT_BREAK_BRITTLE_ICE_TAG} never does. A player always does: Java spares one
 * inside spawn protection, which this server does not have. Anything else cracks it only while
 * `mobGriefing` holds.
 *
 * @javaSource BrittleIceBlock.shouldEntityIncreaseCracking
 */
const cracksBrittleIce = (world: WorldActions, entity: HookActor): boolean => {
    const living = world.isLivingEntity?.(entity.identifier) ?? true;
    if (living && world.hasEntityTag?.(entity.identifier, DOES_NOT_BREAK_BRITTLE_ICE_TAG) === true) return false;
    if (bareName(entity.identifier) === 'player') return true;
    return world.mobGriefing?.() !== false;
};

/**
 * Breaks brittle ice into air with nothing dropped, as it melts into air.
 *
 * @javaSource BrittleIceBlock.melt
 */
const meltBrittleIce = (world: WorldActions, block: HookBlock): void => {
    world.destroyBlock?.(block.position, { drops: false });
    breakBlock(world, block);
};

/**
 * Cracks brittle ice one stage and plays the crack, or breaks it once it is at its last stage.
 * The new stage tells no neighbor, as Java writes it with `UPDATE_CLIENTS` alone.
 *
 * @returns Whether the block broke.
 * @javaSource CrackingIceBlock.slightlyMelt
 */
const crackBrittleIce = (world: WorldActions, block: HookBlock): boolean => {
    const age = stateNumber(block, 'age');
    if (age >= BRITTLE_ICE_LAST_AGE) {
        meltBrittleIce(world, block);
        return true;
    }
    world.setBlock(block.position, block.identifier, patchStates(block, { age: age + 1 }), false);
    world.playSound(block.position, BRITTLE_ICE_CRACK_SOUND);
    return false;
};

/**
 * Cracks the brittle ice on each of a broken block's six sides, and gives each one that held
 * its next tick.
 *
 * @javaSource CrackingIceBlock.propagateMelting
 */
const crackBrittleIceAround = (world: WorldActions, broken: HookBlock): void => {
    for (const face of BLOCK_FACES) {
        const neighbor = world.getBlock(offset(broken.position, face));
        if (neighbor === undefined || neighbor.identifier !== broken.identifier) continue;
        if (!crackBrittleIce(world, neighbor)) world.scheduleTick(neighbor.position, BRITTLE_ICE_TICK_DELAY);
    }
};

/** 26.4's brittle ice, which cracks under what stands on it and breaks after its last stage. */
export const brittleIceFamily = defineFamily(
    'jsprismarine:brittle_ice',
    'Cracks a stage under an entity standing on it at most once every 24 ticks, breaks into air after the third and cracks the brittle ice around it, and drops itself only to a silk touch tool.',
    {
        /**
         * A crack waits out the tick the last one scheduled, so a body standing still cracks the
         * block once every {@link BRITTLE_ICE_TICK_DELAY} ticks.
         *
         * @javaSource BrittleIceBlock.stepOn
         */
        onStandOn: (event, world) => {
            if (!cracksBrittleIce(world, event.entity)) return;
            if (world.hasScheduledTick?.(event.block.position) === true) return;
            if (crackBrittleIce(world, event.block)) crackBrittleIceAround(world, event.block);
            world.scheduleTick(event.block.position, BRITTLE_ICE_TICK_DELAY);
        },
        onBreak: (event, world) => {
            if (hasSilkTouch(event.itemStack)) dropSelf(world, event.brokenBlock);
        }
    }
);

/** Snow layers and the snow block. */
export const snowFamily = defineFamily(
    'jsprismarine:snow',
    'Melts on a random tick above light 12, drops one snowball per layer, and pops without support.',
    {
        onRandomTick: (event, world) => {
            if (world.lightLevel(offset(event.block.position, 'up')) < MELT_LIGHT) return;
            breakBlock(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            if (!hasState(event.block, 'height')) return;
            if (!snowLayerSurvives(world, event.block)) popBlock(world, event.block);
        },
        onBreak: (event, world) => {
            if (!hasState(event.brokenBlock, 'height')) {
                dropSelf(world, event.brokenBlock);
                return;
            }
            world.dropItem(event.brokenBlock.position, {
                identifier: sibling(event.brokenBlock.identifier, 'snowball'),
                count: stateNumber(event.brokenBlock, 'height') + 1
            });
        }
    }
);

/** The four amethyst bud stages, in the order a budding block grows them. */
export const AMETHYST_STAGES: readonly string[] = [
    'small_amethyst_bud',
    'medium_amethyst_bud',
    'large_amethyst_bud',
    'amethyst_cluster'
];

/**
 * Rewrites a segment's thickness from the column around it, or reacts to losing its support: a
 * change on the side it grows from that leaves it unsupported gives a stalactite a tick to fall
 * on and a stalagmite a tick to break on. Java's `SpeleothemBlock.updateShape` only looks along
 * the column, so a change beside the segment does nothing, and a change at its tip end only
 * rewrites its thickness, even when it has lost its support.
 *
 * Java also leaves a stalactite that already has a tick waiting alone; the world reports no
 * pending ticks, so the fall tick it gives again lands on the one already waiting.
 *
 * @javaSource SpeleothemBlock.updateShape
 */
const updateDripstone = (world: WorldActions, block: HookBlock, face: BlockFace): void => {
    if (face !== 'up' && face !== 'down') return;
    const tip = tipDirectionOf(block);
    if (face === opposite(tip) && !canDripstoneSurvive(world, block, tip)) {
        world.scheduleTick(block.position, tip === 'down' ? FALL_DELAY : 1);
        return;
    }
    const mergeOpposingTips = stateString(block, DRIPSTONE_THICKNESS) === 'merge';
    setStates(world, block, { [DRIPSTONE_THICKNESS]: dripstoneThickness(world, block, tip, mergeOpposingTips) });
};

/**
 * Points a placed segment away from where the placer looks, or the other way when only that
 * one has support, and gives it its thickness. An icicle also records whether it starts its
 * column, which it keeps however the column changes later. The placement guard has already
 * refused a segment with support neither way.
 *
 * @javaSource SpeleothemBlock.getStateForPlacement
 * @javaSource IcicleBlock.getStateForPlacement
 * @javaVerified vectors
 */
const placeDripstone = (world: WorldActions, event: BlockPlaceEvent): void => {
    // A placement the world made, such as `/setblock`, keeps the state it was given, as Java's
    // does; only its neighbors update.
    if (event.placedBy === undefined) return;
    // Without a pitch the placer looks down, which still lands on whichever way has support.
    const looking = placementLookingVertical(event.placedBy) ?? 'down';
    const block = event.block;
    const tip = placedTipDirection(world, block, looking) ?? tipDirectionOf(block);
    // A sneaking placer keeps a new tip from merging with the opposing tip it meets.
    setStates(world, block, {
        hanging: tip === 'down',
        [DRIPSTONE_THICKNESS]: dripstoneThickness(world, block, tip, event.sneaking !== true),
        ...(hasState(block, ATTACHED_BIT) ? { [ATTACHED_BIT]: startsColumn(world, block, tip) } : {})
    });
};

/** Dripstone, the sulfur spike, the icicle, amethyst, budding amethyst and the ice crystal. */
export const dripstoneFamily = defineFamily(
    'jsprismarine:dripstone',
    'Points placed dripstone, sulfur spikes and icicles away from where the placer looks, joins them into columns, drops a stalactite that lost its support and breaks a stalagmite or an amethyst bud without the block it grows from, grows a stalactite or the stalagmite under it on a random tick, melts an icicle by light, heat or the Nether, drips the water or lava above a stalactite into a cauldron below it and dries mud above it into clay, grows an amethyst bud on a free face of a budding block, advances a bud a stage, and drops shards from a cluster.',
    {
        /**
         * A thrown trident fast enough breaks pointed dripstone, a sulfur spike and an icicle,
         * and a projectile makes amethyst ring.
         *
         * @javaSource SpeleothemBlock.onProjectileHit
         * @javaSource AmethystBlock.onProjectileHit
         */
        onProjectileHit: (event, world) => {
            if (hasState(event.block, DRIPSTONE_THICKNESS)) {
                if (!event.mayInteract || !event.mayBreak) return;
                if (event.projectile !== 'minecraft:thrown_trident' || event.speed <= 0.6) return;
                popBlock(world, event.block);
                return;
            }
            if (!bareName(event.block.identifier).includes('amethyst')) return;
            world.playSound(event.block.position, 'block.amethyst_block.hit');
            world.playSound(event.block.position, 'block.amethyst_block.chime');
        },
        onRandomTick: (event, world) => {
            const name = bareName(event.block.identifier);

            if (name === 'pointed_dripstone' || name === 'sulfur_spike' || name === 'icicle') {
                if (name === 'icicle' && meltIcicle(world, event.block)) return;
                if (name === 'pointed_dripstone') {
                    transferDripstoneFluid(world, event.block, world.random(), cauldronTakesDrip);
                }
                growSpeleothem(world, event.block, world.random(), () => world.random() < 0.5);
                return;
            }
            if (name === 'budding_amethyst') {
                if (world.random() >= 1 / 5) return;
                const first = AMETHYST_STAGES[0];
                if (first === undefined) return;
                for (const face of BLOCK_FACES) {
                    const position = offset(event.block.position, face);
                    const neighbor = world.getBlock(position);
                    if (neighbor === undefined || neighbor.identifier !== AIR) continue;
                    world.setBlock(position, sibling(event.block.identifier, first), {
                        'minecraft:block_face': face
                    });
                    return;
                }
                return;
            }

            const stage = AMETHYST_STAGES.indexOf(name);
            if (stage === -1 || stage === AMETHYST_STAGES.length - 1) return;
            if (world.random() >= 1 / 5) return;
            const next = AMETHYST_STAGES[stage + 1];
            if (next === undefined) return;
            world.setBlock(event.block.position, sibling(event.block.identifier, next), event.block.states);
        },
        beforeOnPlayerPlace: (event, world) => {
            // Java's placement returns no state when neither direction has support. Which way the
            // placer looks only orders the two checks, so either order answers this.
            if (!isDripstone(event.block)) return undefined;
            return placedTipDirection(world, event.block, 'down') === undefined ? true : undefined;
        },
        onPlace: (event, world) => {
            if (isDripstone(event.block)) placeDripstone(world, event);
        },
        onTick: (event, world) => {
            if (!isDripstone(event.block)) return;
            if (tipDirectionOf(event.block) === 'down') {
                fallStalactite(world, event.block);
                return;
            }
            if (!canDripstoneSurvive(world, event.block, 'up')) popBlock(world, event.block);
        },
        onNeighborChanged: (event, world) => {
            if (!hasState(event.block, 'minecraft:block_face')) {
                if (isDripstone(event.block)) updateDripstone(world, event.block, event.face);
                return;
            }
            // `minecraft:block_face` names the face the cluster grows out
            // of, so the block holding it up is across from that face.
            const grown = stateString(event.block, 'minecraft:block_face', 'down');
            const face = BLOCK_FACES.find((candidate) => candidate === grown);
            // Java's `AmethystClusterBlock.canSurvive`: a sturdy face on the block it grows from.
            if (face !== undefined) popWithoutAttachment(world, event.block, opposite(face), 'full');
        },
        onBreak: (event, world) => {
            if (bareName(event.brokenBlock.identifier) !== 'amethyst_cluster') {
                dropSelf(world, event.brokenBlock);
                return;
            }
            world.dropItem(event.brokenBlock.position, {
                identifier: sibling(event.brokenBlock.identifier, 'amethyst_shard'),
                count: 4
            });
        }
    }
);
