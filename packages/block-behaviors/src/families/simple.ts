/**
 * The families whose blocks are a cube and little else: the plain block, the
 * engine blocks that do nothing, glass, pillars, ores and the Education
 * chemistry set.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { defineFamily } from '../family';
import { bottomCenterOf } from '../geometry';
import { dropBlockExperience } from '../rules/experience';
import type { ExperienceRange } from '../rules/experience';
import { hasSilkTouch } from '../rules/heldItem';
import { bareName, sibling } from '../state';
import type { ItemDrop, WorldActions } from '../world';
import { dropAll, dropSelf } from './shared';

/**
 * What an ore drops when it is mined, and the experience range the break gives.
 *
 * The item stands in for a block the server has no Java loot table for; the server rolls the
 * table where one exists.
 */
export interface OreDrop {
    readonly identifier: string;
    readonly count: number;
    /** The experience the break gives, which loot tables do not carry. */
    readonly experience: ExperienceRange;
}

const ore = (identifier: string, min: number, max: number, count = 1): OreDrop => ({
    identifier,
    count,
    experience: { min, max }
});

/**
 * The drop of each ore, keyed by the bare name of the ore block, with the experience range each
 * `DropExperienceBlock` registration gives in Java's `Blocks`: none for the metals, which smelt
 * instead, and a range for the rest. Redstone ore is a `DropExperienceBlock` from 26.4, where 26.3's
 * `RedStoneOreBlock.spawnAfterBreak` dropped the same range itself.
 *
 * @javaSee Blocks.REDSTONE_ORE
 */
export const ORE_DROPS: Readonly<Record<string, OreDrop>> = {
    coal_ore: ore('minecraft:coal', 0, 2),
    deepslate_coal_ore: ore('minecraft:coal', 0, 2),
    iron_ore: ore('minecraft:raw_iron', 0, 0),
    deepslate_iron_ore: ore('minecraft:raw_iron', 0, 0),
    copper_ore: ore('minecraft:raw_copper', 0, 0, 3),
    deepslate_copper_ore: ore('minecraft:raw_copper', 0, 0, 3),
    gold_ore: ore('minecraft:raw_gold', 0, 0),
    deepslate_gold_ore: ore('minecraft:raw_gold', 0, 0),
    nether_gold_ore: ore('minecraft:gold_nugget', 0, 1, 3),
    quartz_ore: ore('minecraft:quartz', 2, 5),
    redstone_ore: ore('minecraft:redstone', 1, 5, 4),
    deepslate_redstone_ore: ore('minecraft:redstone', 1, 5, 4),
    lit_redstone_ore: ore('minecraft:redstone', 1, 5, 4),
    lit_deepslate_redstone_ore: ore('minecraft:redstone', 1, 5, 4),
    lapis_ore: ore('minecraft:lapis_lazuli', 2, 5, 4),
    deepslate_lapis_ore: ore('minecraft:lapis_lazuli', 2, 5, 4),
    diamond_ore: ore('minecraft:diamond', 3, 7),
    deepslate_diamond_ore: ore('minecraft:diamond', 3, 7),
    emerald_ore: ore('minecraft:emerald', 3, 7),
    deepslate_emerald_ore: ore('minecraft:emerald', 3, 7)
};

/**
 * Turns a huge mushroom block's face inward against the same block beside it, the only change
 * Java's `updateShape` makes to one: a face never turns back out.
 *
 * @javaSource HugeMushroomBlock.updateShape
 */
const turnHugeMushroomFace = (world: WorldActions, block: HookBlock, face: BlockFace, neighbor: HookBlock): void => {
    if (neighbor.identifier !== block.identifier) return;
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    if (java.kind !== 'mapped') return;
    if (java.java.properties[face] !== 'true') return;
    const turned = javaBlockStateToBedrock(java.java.name, { ...java.java.properties, [face]: 'false' });
    if (turned.kind !== 'mapped' && turned.kind !== 'loss') return;
    world.setBlock(block.position, turned.bedrock.name, { ...turned.bedrock.states });
};

/**
 * A huge mushroom's cap and stem blocks. Their own family, so the plain blocks stay ones that
 * react to no neighbor and the server tells them of none.
 */
export const hugeMushroomFamily = defineFamily(
    'jsprismarine:huge_mushroom',
    'Turns a face of a huge mushroom block inward against the same block, and proposes the block as its drop for the loot table to decide.',
    {
        onNeighborChanged: (event, world) => {
            turnHugeMushroomFace(world, event.block, event.face, event.neighbor);
        },
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** A full cube with nothing to decide but what it drops. */
export const plainBlockFamily = defineFamily(
    'jsprismarine:plain_block',
    'A full cube that proposes itself as its drop; the content break host applies the correct-tool rule.',
    {
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/**
 * Releases a silverfish from an infested block where it stood, unless the tool's enchantments
 * keep it in, as silk touch does. A break gives one only where it would give the block's
 * experience, which no creative break does; a blast always does.
 *
 * @javaSource InfestedBlock.spawnInfestation
 */
const releaseSilverfish = (world: WorldActions, position: BlockPosition): void => {
    world.spawnEntity(bottomCenterOf(position), 'minecraft:silverfish');
};

/** The infested blocks, which hold a silverfish. */
export const infestedFamily = defineFamily(
    'jsprismarine:infested',
    'Releases a silverfish when broken without silk touch or caught in a blast, and proposes the block as its drop for the loot table to decide.',
    {
        /** @javaSource InfestedBlock.spawnAfterBreak */
        onBreak: (event, world) => {
            if (event.dropsExperience !== false && !hasSilkTouch(event.itemStack)) {
                releaseSilverfish(world, event.brokenBlock.position);
            }
            dropSelf(world, event.brokenBlock);
        },
        onExplosionHit: (event, world) => {
            releaseSilverfish(world, event.block.position);
        }
    }
);

/**
 * The blocks with no behavior at all: air, bedrock, the command blocks, the
 * deprecated palette entries and the engine markers.
 */
export const inertFamily = defineFamily(
    'jsprismarine:inert',
    'No hooks. The engine and editor blocks whose behavior is not a block behavior.',
    {}
);

/** Transparent cubes, which drop themselves only to silk touch. */
export const glassFamily = defineFamily(
    'jsprismarine:glass',
    'Drops itself to a silk touch tool and shatters into nothing otherwise.',
    {
        onBreak: (event, world) => {
            if (!hasSilkTouch(event.itemStack)) return;
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** Logs, stems and the other blocks placed along an axis. */
export const logFamily = defineFamily(
    'jsprismarine:log',
    'Drops itself; its pillar_axis comes from the face it was placed against, as every pillar block takes it.',
    {
        onBreak: (event, world) => {
            dropSelf(world, event.brokenBlock);
        }
    }
);

/** The unlit and lit forms of the redstone ores, Bedrock's own block for each. */
const REDSTONE_ORE_LIGHTS: Readonly<Record<string, string>> = {
    redstone_ore: 'lit_redstone_ore',
    deepslate_redstone_ore: 'lit_deepslate_redstone_ore'
};

/** The unlit form of a lit redstone ore. */
const REDSTONE_ORE_DARKS: Readonly<Record<string, string>> = Object.fromEntries(
    Object.entries(REDSTONE_ORE_LIGHTS).map(([dark, lit]) => [lit, dark])
);

/**
 * Lights a redstone ore, Java's `RedStoneOreBlock.interact`, which a use, a step and an attack
 * each run.
 *
 * @javaSource RedStoneOreBlock.interact
 */
const lightRedstoneOre = (world: WorldActions, block: HookBlock): void => {
    const lit = REDSTONE_ORE_LIGHTS[bareName(block.identifier)];
    if (lit !== undefined) world.setBlock(block.position, sibling(block.identifier, lit), {});
};

/** Ores, which drop an item and some experience rather than themselves. */
export const oreFamily = defineFamily(
    'jsprismarine:ore',
    'Drops the ore item and its experience, an unlisted ore drops itself, and a redstone ore lights when used or stood on by anything but a sneaking player and goes dark on a random tick.',
    {
        // The ore lights and the click goes on, so a block in hand still goes against it, as
        // Java's `useItemOn` answers `TRY_WITH_EMPTY_HAND` for a placeable block.
        onPlayerInteract: (event, world) => {
            lightRedstoneOre(world, event.block);
            return undefined;
        },
        /**
         * Something standing on a redstone ore lights it, unless it steps carefully. Java runs this
         * from `stepOn`, so an entity walking into the block's space hears nothing.
         *
         * @javaSource RedStoneOreBlock.stepOn
         */
        onStandOn: (event, world) => {
            if (event.entity.sneaking === true) return;
            lightRedstoneOre(world, event.block);
        },
        onRandomTick: (event, world) => {
            const dark = REDSTONE_ORE_DARKS[bareName(event.block.identifier)];
            if (dark !== undefined) world.setBlock(event.block.position, sibling(event.block.identifier, dark), {});
        },
        onBreak: (event, world) => {
            const drop = ORE_DROPS[bareName(event.brokenBlock.identifier)];
            if (drop === undefined) {
                dropSelf(world, event.brokenBlock);
                return;
            }

            const drops: ItemDrop[] = [{ identifier: drop.identifier, count: drop.count }];
            dropAll(world, event.brokenBlock, drops);
            dropBlockExperience(world, event, drop.experience);
        }
    }
);

/** The Education Edition chemistry blocks, which a vanilla server does not run. */
export const chemistryFamily = defineFamily(
    'jsprismarine:chemistry',
    'No hooks. The chemistry workbenches open Education Edition screens a vanilla server does not implement.',
    {}
);
