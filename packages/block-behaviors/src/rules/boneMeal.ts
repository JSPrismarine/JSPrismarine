/**
 * Bone meal on the blocks that grow by a step, as each Java `BonemealableBlock` runs it.
 *
 * The step is counted in Java's own state and read and written through `@jsprismarine/mapping`,
 * because Bedrock counts several of these on another scale: a beetroot's Java `age` runs 0 to 3
 * where Bedrock's `growth` runs 0 to 7, and a cave vine's berries are a separate Bedrock block.
 */
import type { HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';

import type { WorldActions } from '../world';

/**
 * Java's `Mth.nextInt(random, min, max)`, inclusive at both ends.
 *
 * @javaSource Mth.nextInt
 */
const nextInt = (world: WorldActions, min: number, max: number): number =>
    min + Math.floor(world.random() * (max - min + 1));

/** How one Java block's `age` grows under bone meal: the age it stops at and the step it takes. */
interface AgeGrowth {
    readonly maxAge: number;
    readonly step: (world: WorldActions) => number;
    /** The block the last stage is instead of an age, which the state has no value for. */
    readonly grownInto?: string;
}

/** `CropBlock.getBonemealAgeIncrease` and `StemBlock.performBonemeal`: two to five stages. */
const CROP_STEP = (world: WorldActions): number => nextInt(world, 2, 5);

/** The Java blocks whose bone meal adds to `age`, by Java id. */
const AGE_GROWTH: Readonly<Record<string, AgeGrowth>> = {
    'minecraft:wheat': { maxAge: 7, step: CROP_STEP },
    'minecraft:carrots': { maxAge: 7, step: CROP_STEP },
    'minecraft:potatoes': { maxAge: 7, step: CROP_STEP },
    // `BeetrootBlock.getBonemealAgeIncrease`: a third of the crop's step, so none or one.
    'minecraft:beetroots': { maxAge: 3, step: (world) => Math.floor(CROP_STEP(world) / 3) },
    // `TorchflowerCropBlock.getBonemealAgeIncrease`: one stage. Its `age` stops at 1, and
    // `getStateForAge(2)` is the torchflower itself.
    'minecraft:torchflower_crop': { maxAge: 2, step: () => 1, grownInto: 'minecraft:torchflower' },
    // Java's stem also runs a random tick once it is grown, to set its fruit; this step does not,
    // since the stem's random tick sets no fruit here yet.
    'minecraft:melon_stem': { maxAge: 7, step: CROP_STEP },
    'minecraft:pumpkin_stem': { maxAge: 7, step: CROP_STEP },
    // `CocoaBlock.performBonemeal` and `SweetBerryBushBlock.performBonemeal`: one stage.
    'minecraft:cocoa': { maxAge: 2, step: () => 1 },
    'minecraft:sweet_berry_bush': { maxAge: 3, step: () => 1 }
};

/** Java's cave vines, whose bone meal grows berries, `CaveVines.performBonemeal`. */
const CAVE_VINES: ReadonlySet<string> = new Set(['minecraft:cave_vines', 'minecraft:cave_vines_plant']);

/**
 * Writes one Java state over a block, as the Bedrock state it maps to.
 *
 * @param notifyNeighbors - Whether the write tells the block's neighbors, Java's flag 1. A
 *   redstone component that writes its own state with flag 2 passes false; the block's own hooks
 *   still run.
 */
export const setJavaState = (
    world: WorldActions,
    block: HookBlock,
    name: string,
    properties: Readonly<Record<string, string>>,
    notifyNeighbors = true
): boolean => {
    const mapped = javaBlockStateToBedrock(name, properties);
    if (mapped.kind !== 'mapped') return false;
    world.setBlock(block.position, mapped.bedrock.name, mapped.bedrock.states, notifyNeighbors);
    return true;
};

/**
 * Bone meal on a crop, a stem, cocoa, a sweet berry bush or a cave vine.
 *
 * @returns True when the block is a target, which is Java's `isValidBonemealTarget`: not yet at
 *   its last stage, or a cave vine without berries. Undefined for any other block, and for one
 *   already grown, which leaves the bone meal unspent.
 */
export const boneMealGrowth = (world: WorldActions, block: HookBlock): boolean | undefined => {
    const mapped = bedrockBlockStateToJava(block.identifier, block.states);
    if (mapped.kind !== 'mapped') return undefined;
    const { name, properties } = mapped.java;

    const growth = AGE_GROWTH[name];
    if (growth !== undefined) {
        const age = Number(properties['age'] ?? 0);
        if (age >= growth.maxAge) return undefined;
        const next = Math.min(growth.maxAge, age + growth.step(world));
        if (next === growth.maxAge && growth.grownInto !== undefined) setJavaState(world, block, growth.grownInto, {});
        else if (next > age) setJavaState(world, block, name, { ...properties, age: String(next) });
        return true;
    }

    if (CAVE_VINES.has(name)) {
        if (properties['berries'] === 'true') return undefined;
        setJavaState(world, block, name, { ...properties, berries: 'true' });
        return true;
    }
    return undefined;
};
