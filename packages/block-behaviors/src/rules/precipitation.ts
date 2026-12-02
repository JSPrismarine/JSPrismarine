/**
 * What rain and snow do to the block they land on, Java's `Block.handlePrecipitation`. Only the
 * cauldrons do anything: an empty one may start to fill, with water in the rain or powder snow in
 * the snow, and one already holding the weather's own gains a level.
 * @javaSee Block.handlePrecipitation
 */
import type { HookBlock } from '@jsprismarine/blocks';
import { javaBlockStateToBedrock } from '@jsprismarine/mapping';
import type { BlockStateValue } from '@jsprismarine/mapping';

import { offset } from '../geometry';
import { stateNumber } from '../state';
import type { WorldActions } from '../world';
import { javaCauldronOf } from './dripstone';
import { isFaceSturdyAt } from './support';

/** What falls from the sky where it is not dry: rain, or snow where it is cold. */
export type Precipitation = 'rain' | 'snow';

/** The highest level of a layered cauldron. */
const FULL = 3;

/** The cauldron each kind of weather fills, by the Java block. */
const FILLS: Readonly<Record<Precipitation, string>> = {
    rain: 'minecraft:water_cauldron',
    snow: 'minecraft:powder_snow_cauldron'
};

/**
 * The chance each kind of weather does anything to a cauldron it lands on, as Java's floats.
 * @javaSource CauldronBlock.shouldHandlePrecipitation
 */
const CHANCES: Readonly<Record<Precipitation, number>> = {
    rain: Math.fround(0.05),
    snow: Math.fround(0.1)
};

/**
 * The states a cauldron out in the weather takes, or undefined when it stays as it is. Each
 * cauldron that may change draws one float first, as Java's does, whether or not it then changes:
 * an empty one fills to a level of the weather's own, and one holding that weather gains a level
 * until it is full. A lava cauldron and a block that is no cauldron draw nothing.
 *
 * @param block - The block the weather lands on.
 * @param precipitation - What falls there.
 * @param nextFloat - The level's float draw.
 * @javaSource CauldronBlock.handlePrecipitation
 * @javaSource LayeredCauldronBlock.handlePrecipitation
 */
export const cauldronUnderPrecipitation = (
    block: Pick<HookBlock, 'identifier' | 'states'>,
    precipitation: Precipitation,
    nextFloat: () => number
): Record<string, BlockStateValue> | undefined => {
    const java = javaCauldronOf(block);
    const empty = java?.name === 'minecraft:cauldron';
    const layered = java?.name === FILLS.rain || java?.name === FILLS.snow;
    if (java === undefined || !(empty || layered)) return undefined;
    if (!(nextFloat() < CHANCES[precipitation])) return undefined;

    const level = Number(java.properties['level'] ?? 0);
    const next = empty
        ? javaBlockStateToBedrock(FILLS[precipitation], { level: '1' })
        : level !== FULL && java.name === FILLS[precipitation]
          ? javaBlockStateToBedrock(java.name, { level: String(level + 1) })
          : undefined;
    return next?.kind === 'mapped' ? { ...next.bedrock.states } : undefined;
};

/**
 * The most layers a snow layer holds, which Bedrock counts from 0.
 * @javaSource SnowLayerBlock.MAX_HEIGHT
 */
const FULL_SNOW_HEIGHT = 7;

/**
 * Whether a snow layer can stay, Java's `SnowLayerBlock.canSurvive`: never on a block in
 * `#minecraft:snow_layer_cannot_survive_on`, always on one in `#minecraft:snow_layer_can_survive_on`,
 * and otherwise on a full top face or on a full stack of snow.
 *
 * @javaSource SnowLayerBlock.canSurvive
 */
export const snowLayerSurvives = (world: WorldActions, block: HookBlock): boolean => {
    const below = world.getBlock(offset(block.position, 'down'));
    if (below === undefined) return false;
    if (world.hasBlockTag?.(below, 'minecraft:snow_layer_cannot_survive_on') === true) return false;
    if (world.hasBlockTag?.(below, 'minecraft:snow_layer_can_survive_on') === true) return true;
    if (below.identifier === block.identifier && stateNumber(below, 'height') === FULL_SNOW_HEIGHT) return true;
    return isFaceSturdyAt(world, below.position, 'up', 'full');
};
