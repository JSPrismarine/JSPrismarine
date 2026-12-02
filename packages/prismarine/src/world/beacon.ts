/**
 * A beacon, for both editions: the pyramid that powers it, the effects a player may choose for
 * it, and what it gives the players near it.
 *
 * The block entity keeps the choice as Bedrock does, under `primary` and `secondary`, each the
 * Bedrock id of a status effect or 0 for none. The pyramid's levels are counted by
 * `@jsprismarine/block-behaviors`, through the content's block world, when the screen opens, when
 * a choice is paid for and on each pulse.
 */
import type { WorldActions } from '@jsprismarine/block-behaviors';
import { beaconLevels } from '@jsprismarine/block-behaviors/rules/beacon';
import { Types } from '@jsprismarine/nbt';
import type { NBTTagCompound } from '@jsprismarine/nbt';

import { bedrockBlockEntityIdOf } from '../blockentity/bedrockBlockEntityIds';
import { blockEntityCompound } from '../blockentity/contentRecord';
import { writeBlockEntity } from '../blockentity/blockEntityWrite';
import type { BlockEntityWorld } from '../blockentity/blockEntityWrite';
import { bedrockMobEffectId, bedrockMobEffectIdentifier } from '../entity/StatusEffect';
import type { StatusEffectInput } from '../entity/StatusEffect';
import { maxY } from './Dimension';
import type { DimensionBounds } from './Dimension';

/** The beacon block. */
export const BEACON = 'minecraft:beacon';

/** The id a beacon's block entity is filed under. */
export const BEACON_BLOCK_ENTITY = bedrockBlockEntityIdOf(BEACON);

/** The items a beacon takes as payment for a choice of effects. */
export const BEACON_PAYMENT_ITEMS = 'minecraft:beacon_payment_items';

/** A beacon applies its effects on every game tick that is a multiple of this. */
export const BEACON_INTERVAL = 80;

/** The most layers a pyramid counts, and the level the secondary effect needs. */
const MAX_LEVELS = 4;

/** The block entity's tags for the chosen effects. */
const PRIMARY_TAG = 'primary';
const SECONDARY_TAG = 'secondary';

/** The beacon menu's data slot for the pyramid's levels. */
export const BEACON_DATA_LEVELS = 0;
/** The beacon menu's data slot for the primary effect. */
export const BEACON_DATA_PRIMARY = 1;
/** The beacon menu's data slot for the secondary effect. */
export const BEACON_DATA_SECONDARY = 2;

/** The block a beacon's light ignores while it counts what stops its beam. */
const BEDROCK = 'minecraft:bedrock';

/** A light dampening of 15 or more stops a beacon's beam. */
const BEAM_STOPPING_DAMPENING = 15;

/**
 * The effects each layer of the pyramid offers, from one layer up.
 * @javaSource BeaconBlockEntity.BEACON_EFFECTS
 */
const BEACON_EFFECTS: readonly (readonly string[])[] = [
    ['minecraft:speed', 'minecraft:haste'],
    ['minecraft:resistance', 'minecraft:jump_boost'],
    ['minecraft:strength'],
    ['minecraft:regeneration']
];

/** The effects a beacon has chosen, by namespaced id, or null for none. */
export interface BeaconEffects {
    readonly primary: string | null;
    readonly secondary: string | null;
}

/** A block position. */
interface BlockXYZ {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** What a beacon's beam reads of the blocks above it. */
export interface BeaconBlocks {
    /** Whether the block at a position stops the beam. False when it is not loaded. */
    stopsBeam(x: number, y: number, z: number): boolean;
    /** The dimension's highest block y. */
    readonly maxY: number;
}

/** A block as {@link beaconBlocksOf} reads it: its name and the light it swallows. */
interface BeaconBlock {
    getName(): string;
    getLightFilter(): number;
}

/**
 * The blocks above a beacon, as a world's loaded blocks give them.
 * @param blockAt - The loaded block at a position, or undefined when its chunk is not loaded.
 * @param maxY - The dimension's highest block y.
 */
export const beaconBlocksOf = (
    blockAt: (x: number, y: number, z: number) => BeaconBlock | undefined,
    maxY: number
): BeaconBlocks => ({
    stopsBeam: (x, y, z) => {
        const block = blockAt(x, y, z);
        return block !== undefined && block.getLightFilter() >= BEAM_STOPPING_DAMPENING && block.getName() !== BEDROCK;
    },
    maxY
});

/** The content's view of a world's blocks, which counts a beacon's pyramid. */
interface PyramidWorld {
    at(dimension: string, level: string): WorldActions;
}

/** A world as the content's block world names it: by its dimension and its level. */
interface NamedWorld {
    getDimension(): { readonly name: string };
    getLevel(): { readonly name: string };
}

/**
 * How many full layers of base blocks stand under the beacon at a position, up to four.
 * @param blocks - The content's block world.
 * @param world - The world the beacon stands in.
 * @param at - The beacon.
 */
export const beaconLevelsIn = (blocks: PyramidWorld, world: NamedWorld, at: BlockXYZ): number =>
    beaconLevels(blocks.at(world.getDimension().name, world.getLevel().name), at);

/**
 * The levels an effect needs: the layer that offers it, 0 for no effect, and more than any
 * pyramid has for an effect no layer offers.
 * @javaSource BeaconBlockEntity.getRequiredLevelsFor
 */
const requiredLevelsFor = (effect: string | null): number => {
    if (effect === null) return 0;
    const layer = BEACON_EFFECTS.findIndex((offered) => offered.includes(effect));
    return layer === -1 ? Number.MAX_SAFE_INTEGER : layer + 1;
};

/**
 * Whether a pyramid of `levels` layers offers this choice: each effect from a layer the pyramid
 * has, a primary from below the top layer, and a secondary only on a full pyramid, where it is
 * regeneration or the primary again.
 * @javaSource BeaconBlockEntity.validateEffects
 */
export const validBeaconEffects = ({ primary, secondary }: BeaconEffects, levels: number): boolean => {
    if (secondary !== null && levels < MAX_LEVELS) return false;
    const primaryLevels = requiredLevelsFor(primary);
    const secondaryLevels = requiredLevelsFor(secondary);
    if (primaryLevels > levels || secondaryLevels > levels) return false;
    if (primaryLevels >= MAX_LEVELS) return false;
    return secondaryLevels === 0 || secondaryLevels >= MAX_LEVELS || primary === secondary;
};

/**
 * Whether a beacon's beam reaches the sky: no block above it stops light, bedrock aside. A tinted
 * block such as stained glass lets it through, as it does every block that does not stop light.
 * @javaSee BeaconBlockEntity.tick
 */
export const beaconBeamClear = (blocks: BeaconBlocks, at: BlockXYZ): boolean => {
    for (let y = at.y + 1; y <= blocks.maxY; y++) {
        if (blocks.stopsBeam(at.x, y, at.z)) return false;
    }
    return true;
};

/** One effect a beacon gives, and its amplifier. */
export interface BeaconPower {
    readonly effect: string;
    readonly amplifier: number;
}

/** What a beacon gives on each application: how far it reaches, for how long, and which effects. */
export interface BeaconPowers {
    readonly range: number;
    readonly durationTicks: number;
    readonly effects: readonly BeaconPower[];
}

/**
 * What a beacon with this pyramid and choice gives, or undefined when it has no primary effect.
 * The primary is amplified on a full pyramid whose secondary is the primary again; any other
 * secondary is given beside it on a full pyramid.
 * @javaSource BeaconBlockEntity.applyEffects
 */
export const beaconPowers = (levels: number, { primary, secondary }: BeaconEffects): BeaconPowers | undefined => {
    if (primary === null) return undefined;
    const full = levels >= MAX_LEVELS;
    const effects: BeaconPower[] = [{ effect: primary, amplifier: full && primary === secondary ? 1 : 0 }];
    if (full && secondary !== null && secondary !== primary) effects.push({ effect: secondary, amplifier: 0 });
    return { range: levels * 10 + 10, durationTicks: (9 + levels * 2) * 20, effects };
};

/** A standing player's half width and height, which is the box a beacon's reach has to meet. */
const PLAYER_HALF_WIDTH = 0.3;
const PLAYER_HEIGHT = 1.8;

/**
 * Whether a player standing at a position is in a beacon's reach: the beacon's block grown by the
 * range on every side, then up by the dimension's height.
 * @javaSee BeaconBlockEntity.applyEffects
 * @param at - The beacon.
 * @param range - Its range.
 * @param height - The dimension's height in blocks.
 * @param feet - Where the player's feet are.
 */
export const beaconReaches = (at: BlockXYZ, range: number, height: number, feet: BlockXYZ): boolean =>
    feet.x - PLAYER_HALF_WIDTH < at.x + 1 + range &&
    feet.x + PLAYER_HALF_WIDTH > at.x - range &&
    feet.y < at.y + 1 + range + height &&
    feet.y + PLAYER_HEIGHT > at.y - range &&
    feet.z - PLAYER_HALF_WIDTH < at.z + 1 + range &&
    feet.z + PLAYER_HALF_WIDTH > at.z - range;

/** An effect's Bedrock id as a beacon keeps it, as the effect, or null for none or one no layer offers. */
const keptEffectOf = (id: number): string | null => {
    const effect = id === 0 ? undefined : bedrockMobEffectIdentifier(id);
    return effect === undefined || requiredLevelsFor(effect) > MAX_LEVELS ? null : effect;
};

/**
 * The effects a beacon's block entity keeps. An effect no layer offers reads as none, as vanilla
 * filters one it loads.
 * @javaSee BeaconBlockEntity.filterEffect
 * @param tags - The block entity, or undefined for a beacon that has none yet.
 */
export const beaconEffectsOf = (tags: NBTTagCompound | undefined): BeaconEffects => ({
    primary: keptEffectOf(tags?.getNumber(PRIMARY_TAG, 0) ?? 0),
    secondary: keptEffectOf(tags?.getNumber(SECONDARY_TAG, 0) ?? 0)
});

/**
 * A beacon's chosen effect as a Bedrock effect id, the way the block entity keeps it and the menu's
 * data slots carry it: 0 for none.
 */
export const beaconEffectId = (effect: string | null): number =>
    effect === null ? 0 : (bedrockMobEffectId(effect) ?? 0);

/**
 * The effect a Bedrock effect id names, for a choice off the wire.
 * @returns Null for 0, or undefined for an id no effect has.
 */
export const beaconEffectOfId = (id: number): string | null | undefined =>
    id === 0 ? null : bedrockMobEffectIdentifier(id);

/**
 * Writes a choice of effects into a beacon's block entity.
 * @returns The same compound.
 */
export const withBeaconEffects = (tags: NBTTagCompound, { primary, secondary }: BeaconEffects): NBTTagCompound => {
    tags.addValue(PRIMARY_TAG, new Types.NumberVal(beaconEffectId(primary)));
    tags.addValue(SECONDARY_TAG, new Types.NumberVal(beaconEffectId(secondary)));
    return tags;
};

/**
 * The beacon menu's data slots: the pyramid's levels, then each effect as a Bedrock effect id or 0.
 * @javaSee BeaconBlockEntity$1.get
 */
export const beaconScreenData = (levels: number, { primary, secondary }: BeaconEffects): ReadonlyMap<number, number> =>
    new Map([
        [BEACON_DATA_LEVELS, levels],
        [BEACON_DATA_PRIMARY, beaconEffectId(primary)],
        [BEACON_DATA_SECONDARY, beaconEffectId(secondary)]
    ]);

/** A stack offered as payment, as {@link beaconChoiceRefusal} reads it. */
interface BeaconPayment {
    getName(): string;
    hasJavaTag(tag: string): boolean;
}

/**
 * Why a beacon refuses a choice of effects paid for with a stack, or undefined when it takes it:
 * the payment slot holds a payment item and the pyramid offers the choice.
 * @javaSee BeaconMenu.updateEffects
 * @javaSee BeaconMenu$PaymentSlot.mayPlace
 * @param payment - What the payment slot holds.
 * @param choice - The effects chosen.
 * @param levels - The pyramid's levels.
 */
export const beaconChoiceRefusal = (
    payment: BeaconPayment | null,
    choice: BeaconEffects,
    levels: number
): string | undefined => {
    if (payment === null) return 'the payment slot is empty';
    if (!payment.hasJavaTag(BEACON_PAYMENT_ITEMS)) return `${payment.getName()} is no beacon payment`;
    if (!validBeaconEffects(choice, levels)) {
        return `a pyramid of ${levels} levels does not offer ${choice.primary ?? 'none'} and ${choice.secondary ?? 'none'}`;
    }
    return undefined;
};

/** The little of a world a beacon reads and writes. */
export interface BeaconWorld extends BlockEntityWorld {
    /** The block at a position, or undefined when its chunk is not loaded. */
    loadedBlock(x: number, y: number, z: number): BeaconBlock | undefined;
    getDimension(): DimensionBounds;
    playNamedSound(x: number, y: number, z: number, sound: string): void;
}

/** The blocks above a beacon in a world. */
export const beaconBlocksIn = (world: BeaconWorld): BeaconBlocks =>
    beaconBlocksOf((x, y, z) => world.loadedBlock(x, y, z), maxY(world.getDimension()));

/** The block entity of the beacon at a position, or undefined when it has none or is not loaded. */
export const beaconTagsAt = (world: BlockEntityWorld, at: BlockXYZ): NBTTagCompound | undefined =>
    world
        .getLoadedChunk(at.x >> 4, at.z >> 4)
        ?.getBlockEntity(at.x, at.y, at.z)
        ?.toNBT();

/**
 * What the screen of the beacon at a position shows: the pyramid's levels and its effects.
 * @param world - The world it stands in.
 * @param levels - The pyramid's levels.
 * @param at - The beacon.
 */
export const beaconScreenDataAt = (
    world: BlockEntityWorld,
    levels: number,
    at: BlockXYZ
): ReadonlyMap<number, number> => beaconScreenData(levels, beaconEffectsOf(beaconTagsAt(world, at)));

/**
 * Keeps a paid-for choice of effects on the beacon at a position, which tells the players who see
 * the block, and plays the beacon's sound for it while its beam reaches the sky.
 * @javaSee BeaconBlockEntity$1.set
 * @param world - The world it stands in.
 * @param at - The beacon.
 * @param choice - The effects chosen.
 */
export const storeBeaconEffects = (world: BeaconWorld, at: BlockXYZ, choice: BeaconEffects): void => {
    const tags = beaconTagsAt(world, at) ?? blockEntityCompound(null, at, BEACON);
    writeBlockEntity(world, withBeaconEffects(tags, choice));
    if (beaconBeamClear(beaconBlocksIn(world), at)) world.playNamedSound(at.x, at.y, at.z, 'beacon.power');
};

/** A player a beacon's pulse may reach. */
export interface BeaconPlayer {
    /** Where its feet are. */
    readonly feet: BlockXYZ;
    /** Gives it one effect. */
    addStatusEffect(effect: StatusEffectInput): unknown;
}

/** What one pulse of a beacon did. */
export interface BeaconPulse {
    /** What the beacon's screen shows now. */
    readonly screen: ReadonlyMap<number, number>;
    /** Whether the beacon is active: on a pyramid, with its beam reaching the sky. */
    readonly active: boolean;
}

/**
 * One beacon's pulse, which comes every {@link BEACON_INTERVAL} ticks: an active beacon gives its
 * effects to each player in its reach, as ambient effects that show their particles and their
 * icon.
 * @javaSee BeaconBlockEntity.tick
 * @javaSee BeaconBlockEntity.applyEffects
 * @param blocks - The blocks above it.
 * @param levels - Its pyramid's levels.
 * @param at - The beacon.
 * @param tags - Its block entity.
 * @param height - The dimension's height in blocks.
 * @param players - The players in its world.
 */
export const pulseBeacon = (
    blocks: BeaconBlocks,
    levels: number,
    at: BlockXYZ,
    tags: NBTTagCompound | undefined,
    height: number,
    players: readonly BeaconPlayer[]
): BeaconPulse => {
    const effects = beaconEffectsOf(tags);
    const screen = beaconScreenData(levels, effects);
    const active = levels > 0 && beaconBeamClear(blocks, at);
    const powers = active ? beaconPowers(levels, effects) : undefined;
    if (powers === undefined) return { screen, active };

    for (const player of players) {
        if (!beaconReaches(at, powers.range, height, player.feet)) continue;
        for (const { effect, amplifier } of powers.effects) {
            player.addStatusEffect({
                id: effect,
                amplifier,
                durationTicks: powers.durationTicks,
                ambient: true,
                showParticles: true,
                showIcon: true
            });
        }
    }
    return { screen, active };
};
