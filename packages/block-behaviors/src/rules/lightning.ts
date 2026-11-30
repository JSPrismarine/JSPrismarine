/**
 * What a lightning bolt does to the blocks where it strikes: it sets fire around itself on normal
 * and hard, powers the lightning rod it hit, and strips the copper it hit.
 *
 * The bolt is an entity, so the entity runtime decides when it strikes and whether fire may
 * spread there; this is the half of the strike that is the blocks'.
 */
import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';

import { faceOfFacingDirection, offset, opposite } from '../geometry';
import { AIR } from '../identifiers';
import { bareName, setStates, stateNumber } from '../state';
import type { WorldActions } from '../world';
import { canFireSurvive, FIRE } from './fire';
import { copperIdentifier, parseCopperName, scrapedIdentifier } from './weathering';

/** How long a struck rod stays powered, `LightningRodBlock.onLightningStrike`'s scheduled 8 ticks. */
export const ROD_POWER_TICKS = 8;

/** The fires a bolt lights besides its own on normal and hard, `LightningBolt.tick`'s 4. */
const EXTRA_FIRES = 4;

/** Whether a block is a lightning rod, at any stage of oxidation, waxed or not. */
export const isLightningRod = (identifier: string): boolean => bareName(identifier).endsWith('lightning_rod');

/** The face a rod is mounted on, opposite the way it points. */
const rodBase = (rod: HookBlock): BlockPosition =>
    offset(rod.position, opposite(faceOfFacingDirection(stateNumber(rod, 'facing_direction')) ?? 'up'));

/**
 * Powers or unpowers a rod and tells the blocks around it and around the block it is mounted on,
 * as `RodBlock`'s `updateNeighbours` does.
 */
export const setRodPowered = (world: WorldActions, rod: HookBlock, powered: boolean): void => {
    setStates(world, rod, { powered_bit: powered });
    world.notifyNeighbors(rod.position);
    world.notifyNeighbors(rodBase(rod));
};

/**
 * A rod a bolt hit powers for 8 ticks.
 *
 * @javaSource LightningRodBlock.onLightningStrike
 */
const strikeRod = (world: WorldActions, rod: HookBlock): void => {
    setRodPowered(world, rod, true);
    world.scheduleTick(rod.position, ROD_POWER_TICKS);
};

/**
 * Lights a fire in an empty block a fire could stand in: soul fire over the blocks soul fire
 * burns on, and fire anywhere else it survives.
 *
 * @javaSee BaseFireBlock.getState
 */
const lightFire = (world: WorldActions, at: BlockPosition): void => {
    if (world.getBlock(at)?.identifier !== AIR) return;
    const below = world.getBlock(offset(at, 'down'));
    if (below !== undefined && world.hasBlockTag?.(below, 'minecraft:soul_fire_base_blocks') === true) {
        world.setBlock(at, 'minecraft:soul_fire');
        return;
    }
    if (canFireSurvive(world, at)) world.setBlock(at, FIRE);
};

/** Whether a block is copper that weathers, which is unwaxed weathering copper. */
const weathers = (identifier: string): boolean => {
    const copper = parseCopperName(identifier);
    return copper !== undefined && !copper.waxed;
};

/** A random step to a neighbor within a block on each axis, `BlockPos.randomInCube`'s offsets. */
const randomNeighbor = (world: WorldActions, from: BlockPosition): BlockPosition => ({
    x: from.x + Math.floor(world.random() * 3) - 1,
    y: from.y + Math.floor(world.random() * 3) - 1,
    z: from.z + Math.floor(world.random() * 3) - 1
});

/**
 * One step of a strike's walk through copper: the first of ten random neighbors that weathers is
 * scraped a stage, and the walk goes on from it.
 *
 * @javaSource LightningBolt.randomStepCleaningCopper
 */
const scrapeStep = (world: WorldActions, from: BlockPosition): BlockPosition | undefined => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const at = randomNeighbor(world, from);
        const block = world.getBlock(at);
        if (block === undefined || !weathers(block.identifier)) continue;
        const scraped = scrapedIdentifier(block.identifier);
        if (scraped !== undefined) world.setBlock(at, scraped, block.states);
        return at;
    }
    return undefined;
};

/**
 * Lightning strips weathering copper it strikes back to bare copper, and three to five walks of one
 * to eight steps each scrape a stage off the copper round it. Waxed copper keeps its stage, though
 * the walks still go out from it.
 *
 * @javaSource LightningBolt.clearCopperOnLightningStrike
 */
const clearCopper = (world: WorldActions, at: BlockPosition): void => {
    const struck = world.getBlock(at);
    const copper = struck === undefined ? undefined : parseCopperName(struck.identifier);
    if (struck === undefined || copper === undefined) return;
    if (!copper.waxed) {
        const bare = copperIdentifier(struck.identifier, { ...copper, stage: 0 });
        if (bare !== struck.identifier) world.setBlock(at, bare, struck.states);
    }
    const walks = 3 + Math.floor(world.random() * 3);
    for (let walk = 0; walk < walks; walk += 1) {
        const steps = 1 + Math.floor(world.random() * 8);
        let from: BlockPosition | undefined = at;
        for (let step = 0; step < steps && from !== undefined; step += 1) from = scrapeStep(world, from);
    }
};

/**
 * The strike of a bolt standing at a block: a fire there and four more within a block of it when
 * `fire` holds, which the runtime decides from the difficulty and the fire rule, the rod under it
 * powered, and the copper under it stripped.
 *
 * @javaSource LightningBolt.spawnFire
 * @javaSource LightningBolt.powerLightningRod
 */
export const strikeLightning = (world: WorldActions, bolt: BlockPosition, fire: boolean): void => {
    if (fire) {
        lightFire(world, bolt);
        for (let extra = 0; extra < EXTRA_FIRES; extra += 1) {
            const dx = Math.floor(world.random() * 3) - 1;
            const dy = Math.floor(world.random() * 3) - 1;
            const dz = Math.floor(world.random() * 3) - 1;
            lightFire(world, { x: bolt.x + dx, y: bolt.y + dy, z: bolt.z + dz });
        }
    }
    const struck = world.getBlock(offset(bolt, 'down'));
    if (struck !== undefined && isLightningRod(struck.identifier)) strikeRod(world, struck);
    clearCopper(world, offset(bolt, 'down'));
};
