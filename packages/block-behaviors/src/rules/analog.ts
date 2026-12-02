/**
 * What a comparator reads from a block whose own state holds its analog output, Java's
 * `getAnalogOutputSignal` for each block that answers from its state: a cake's bites, a
 * cauldron's level, a composter's fill, a hive's honey, an anchor's charges, an end portal
 * frame's eye, a copper bulb's light and a copper golem statue's pose.
 *
 * Read through the block's Java state, since Bedrock counts several of these on another scale:
 * a cauldron's `fill_level` runs to 6 where Java's `level` runs to 3.
 */
import type { HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';
import { blocksTable } from '@jsprismarine/mapping/tables';

/** The most a comparator reads, `Redstone.SIGNAL_MAX`. */
const SIGNAL_MAX = 15;

/**
 * A cake's reading when whole, Java's `CakeBlock.FULL_CAKE_SIGNAL`.
 *
 * @javaSource CakeBlock.FULL_CAKE_SIGNAL
 */
const FULL_CAKE_SIGNAL = 14;

/** The most charges a respawn anchor holds, `RespawnAnchorBlock.MAX_CHARGES`. */
const MAX_ANCHOR_CHARGES = 4;

/**
 * The analog output a block's state gives a comparator, or undefined for a block whose state
 * holds none, such as a container, whose reading is its contents.
 *
 * @javaSource CakeBlock.getAnalogOutputSignal
 * @javaSee DetectorRailBlock.getAnalogOutputSignal
 */
export const analogOutputOf = (block: HookBlock): number | undefined => {
    const mapped = bedrockBlockStateToJava(block.identifier, block.states);
    if (mapped.kind !== 'mapped') return undefined;
    const name = mapped.java.name.replace(/^minecraft:/, '');
    const properties = mapped.java.properties;
    const number = (property: string): number => Number(properties[property] ?? 0);

    if (name === 'cake') return (7 - number('bites')) * 2;
    if (name.endsWith('candle_cake')) return FULL_CAKE_SIGNAL;
    if (name === 'water_cauldron' || name === 'powder_snow_cauldron') return number('level');
    if (name === 'lava_cauldron') return 3;
    if (name === 'composter') return number('level');
    if (name === 'beehive' || name === 'bee_nest') return number('honey_level');
    // `RespawnAnchorBlock.getScaledChargeLevel(state, 15)`.
    if (name === 'respawn_anchor') return Math.floor((number('charges') / MAX_ANCHOR_CHARGES) * SIGNAL_MAX);
    if (name === 'end_portal_frame') return properties['eye'] === 'true' ? SIGNAL_MAX : 0;
    if (name.endsWith('copper_bulb')) return properties['lit'] === 'true' ? SIGNAL_MAX : 0;
    // A detector rail reads what a container or command block minecart on it holds, and 0 for
    // any other minecart or none. The block world carries no minecart's contents, so every
    // minecart reads as holding nothing (issue #4113).
    if (name === 'detector_rail') return 0;
    // `CopperGolemStatueBlock.getAnalogOutputSignal`: its pose's place in Java's order, plus one.
    if (name.endsWith('copper_golem_statue')) {
        const poses = blocksTable.blocks[mapped.java.name]?.properties?.['copper_golem_pose'] ?? [];
        return poses.indexOf(properties['copper_golem_pose'] ?? '') + 1;
    }
    return undefined;
};
