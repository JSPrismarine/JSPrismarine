/**
 * The step sounds a walking entity makes, after Java 26.4's `Entity.applyMovementEmissionAndPlaySound`.
 *
 * Java's `Entity.move` adds each move to `moveDist`, six tenths of the horizontal distance, or of
 * the whole distance on a ladder, and plays a step once `moveDist` passes `nextStep`, which then
 * moves on to the next whole block. The step plays the sound of the block under the feet, or the
 * class's own, as `Entity.playStepSound` and its overrides pick it.
 *
 * A Bedrock client works the steps of the entities it sees out itself, so only a Java client is
 * sent them. A player's own client plays its player's steps: `Player.playSound` leaves the player
 * out.
 *
 * Left out: the swim sound a player in water or a mob that steps in water makes
 * (`Entity.waterSwimSound`), the chime of amethyst (`Entity.playAmethystStepSound`), a ridden
 * horse's gallop (`AbstractHorse.playGallopSound`), and the sound variants a chicken, a cow, a pig,
 * a wolf and a copper golem pick their step from, which play their default variant's.
 *
 * @javaSee Entity.move
 */
import type { BlockPosition } from '@jsprismarine/blocks';
import type { EntityPosition } from '@jsprismarine/entities';
import { defineComponentState, stateField } from '@jsprismarine/entities/componentState';

import type { ContentBlock } from '../../content/world/adapter';
import type { StepSound } from '../../world/changelog/ChangeEntry';
import type { DataEntity } from './DataEntity';
import { isLavaIdentifier, isWaterIdentifier } from './navigationView';

/**
 * The share of a move `Entity.applyMovementEmissionAndPlaySound` adds to `moveDist`.
 * @javaSource Entity.applyMovementEmissionAndPlaySound
 */
const MOVE_DIST_SCALE = 0.6;

/**
 * How far under the feet `Entity.getOnPos` finds the block a body stands on.
 * @javaSource Entity.getOnPos()Lnet/minecraft/core/BlockPos;
 */
const ON_POS_DEPTH = 1e-5;

/**
 * How far under the feet `Entity.getOnPosLegacy` finds the block whose step sound plays.
 * @javaSource Entity.getOnPosLegacy
 */
const LEGACY_ON_POS_DEPTH = 0.2;

/**
 * How deep `Entity.getOnPos` still finds a fence, a wall or a fence gate under feet that stand on
 * its top, half a block over its cell.
 * @javaSource Entity.getOnPos(F)Lnet/minecraft/core/BlockPos;
 */
const TALL_SUPPORT_DEPTH = 0.5;

/** The tags of the blocks whose top stands half a block over their cell. */
const TALL_SUPPORT_TAGS = ['minecraft:fences', 'minecraft:walls', 'minecraft:fence_gates'] as const;

/**
 * The block a player stands in plays its step over the block under it, or with it, muffled.
 * @javaSource Entity.getPrimaryStepSoundBlockPos
 */
const INSIDE_STEP_SOUND_BLOCKS = 'minecraft:inside_step_sound_blocks';
const COMBINATION_STEP_SOUND_BLOCKS = 'minecraft:combination_step_sound_blocks';

/**
 * The blocks a body climbs, whose moves count in full rather than across the ground.
 * @javaSource Entity.isStateClimbable
 */
const CLIMBABLE = 'minecraft:climbable';
const POWDER_SNOW = 'minecraft:powder_snow';

/** The volume of the step sound most classes play of their own. */
const OWN_STEP_VOLUME = 0.15;

/**
 * The mob types whose `getMovementEmission` emits no sound, which never step aloud.
 * @javaSee Bat.getMovementEmission
 * @javaSee Breeze.getMovementEmission
 * @javaSee Endermite.getMovementEmission
 * @javaSee Silverfish.getMovementEmission
 * @javaSee Squid.getMovementEmission
 * @javaSee Guardian.getMovementEmission
 * @javaSee Shulker.getMovementEmission
 */
const SOUNDLESS_MOVERS: ReadonlySet<string> = new Set([
    'minecraft:bat',
    'minecraft:breeze',
    'minecraft:endermite',
    'minecraft:silverfish',
    'minecraft:squid',
    'minecraft:glow_squid',
    'minecraft:guardian',
    'minecraft:elder_guardian',
    'minecraft:shulker'
]);

/**
 * The classes that move `nextStep` on by less than to the next whole block.
 * @javaSource Turtle.nextStep()F
 * @javaSource Strider.nextStep()F
 * @javaSource Warden.nextStep()F
 */
const NEXT_STEP_GAPS: Readonly<Record<string, number>> = {
    'minecraft:turtle': 0.15,
    'minecraft:strider': 0.6,
    'minecraft:warden': 0.55
};

/**
 * The next `nextStep` after a step: the next whole block, or a class's own gap.
 * @javaSource Entity.nextStep()F
 */
const nextStepOf = (identifier: string, moveDist: number): number => {
    const gap = NEXT_STEP_GAPS[identifier];
    return gap === undefined ? Math.trunc(moveDist) + 1 : moveDist + gap;
};

/** What a step rule reads of the entity and the block it steps on. */
interface StepContext {
    /** The block whose step plays, `Entity.getOnPosLegacy`'s. */
    readonly block: ContentBlock;
    readonly runtimeId: number;
    /** Whether the body is a baby. */
    readonly baby: boolean;
    /** Whether the body is in lava. */
    readonly inLava: boolean;
    readonly host: SteppingHost;
    /** The block's position, for the block over it a horse steps in. */
    readonly at: BlockPosition;
}

/** A class's own step, from what it stands on and what it is. */
type OwnStep = (context: StepContext) => readonly StepSound[];

/** A class's own step sound, at the volume most classes play it at. */
const own =
    (event: string, volume = OWN_STEP_VOLUME): OwnStep =>
    () => [{ kind: 'own', event, volume, pitch: 1 }];

/** A class's own step sound, its baby's where the baby has one. */
const ownWithBaby =
    (event: string, babyEvent: string): OwnStep =>
    ({ baby }) => [{ kind: 'own', event: baby ? babyEvent : event, volume: OWN_STEP_VOLUME, pitch: 1 }];

/** A class that plays no step at all. */
const silent: OwnStep = () => [];

/**
 * A camel's step, its sand step on the blocks of `#minecraft:camel_sand_step_sound_blocks`.
 * @javaSource Camel.playStepSound
 * @javaSource CamelHusk.playStepSound
 */
const camelStep =
    (type: string, volume: number): OwnStep =>
    ({ block, host }) => [
        {
            kind: 'own',
            event: host.inTag(block, 'minecraft:camel_sand_step_sound_blocks')
                ? `minecraft:entity.${type}.step_sand`
                : `minecraft:entity.${type}.step`,
            volume,
            pitch: 1
        }
    ];

/**
 * A horse's step: none in a liquid, the snow layer it steps in over the block under it, and its
 * hooves on wood, at the block's step volume and pitch.
 * @javaSource AbstractHorse.playStepSound
 */
const horseStep: OwnStep = ({ block, runtimeId, at, baby, host }) => {
    if (isWaterIdentifier(block.identifier) || isLavaIdentifier(block.identifier)) return [];
    const over = host.blockAt({ ...at, y: at.y + 1 });
    const stepped = over?.identifier === 'minecraft:snow_layer' ? over : block;
    const steppedId = stepped === block ? runtimeId : host.runtimeIdOf(stepped);
    if (steppedId === undefined) return [];
    const event = host.soundSetIn(stepped, 'minecraft:sounds_wooden')
        ? 'minecraft:entity.horse.step_wood'
        : baby
          ? 'minecraft:entity.baby_horse.step'
          : 'minecraft:entity.horse.step';
    return [{ kind: 'block', block: steppedId, muffled: false, event }];
};

/**
 * The classes that override `playStepSound`, by type. Every other type plays the block's step.
 * An allay, a bee, a fish, a happy ghast and a nautilus play none, and a skeleton's and a
 * zombie's kinds play the event their class's `getStepSound` returns.
 * @javaSource Allay.playStepSound
 * @javaSource Bee.playStepSound
 * @javaSource AbstractFish.playStepSound
 * @javaSource HappyGhast.playStepSound
 * @javaSource AbstractNautilus.playStepSound
 * @javaSource Armadillo.playStepSound
 * @javaSource Chicken.playStepSound
 * @javaSource AbstractCow.playStepSound
 * @javaSource Llama.playStepSound
 * @javaSource Frog.playStepSound
 * @javaSource Goat.playStepSound
 * @javaSource CopperGolem.playStepSound
 * @javaSource IronGolem.playStepSound
 * @javaSource Panda.playStepSound
 * @javaSource Parrot.playStepSound
 * @javaSource Pig.playStepSound
 * @javaSource PolarBear.playStepSound
 * @javaSource Sheep.playStepSound
 * @javaSource Sniffer.playStepSound
 * @javaSource Turtle.playStepSound
 * @javaSource Wolf.playStepSound
 * @javaSource Ravager.playStepSound
 * @javaSource Strider.playStepSound
 * @javaSource Zoglin.playStepSound
 * @javaSource Creaking.playStepSound
 * @javaSource Hoglin.playStepSound
 * @javaSource Piglin.playStepSound
 * @javaSource PiglinBrute.playStepSound
 * @javaSource Spider.playStepSound
 * @javaSource AbstractSkeleton.playStepSound
 * @javaSource Warden.playStepSound
 * @javaSource Zombie.playStepSound
 */
const OWN_STEPS: Readonly<Record<string, OwnStep>> = {
    'minecraft:allay': silent,
    'minecraft:bee': silent,
    'minecraft:cod': silent,
    'minecraft:salmon': silent,
    'minecraft:pufferfish': silent,
    'minecraft:tropicalfish': silent,
    'minecraft:tropical_fish': silent,
    'minecraft:happy_ghast': silent,
    'minecraft:nautilus': silent,
    'minecraft:zombie_nautilus': silent,
    'minecraft:armadillo': own('minecraft:entity.armadillo.step'),
    'minecraft:camel': camelStep('camel', 1),
    'minecraft:camel_husk': camelStep('camel_husk', 0.4),
    'minecraft:chicken': ownWithBaby('minecraft:entity.chicken.step', 'minecraft:entity.baby_chicken.step'),
    'minecraft:cow': own('minecraft:entity.cow.step'),
    'minecraft:mooshroom': own('minecraft:entity.cow.step'),
    'minecraft:horse': horseStep,
    'minecraft:donkey': horseStep,
    'minecraft:mule': horseStep,
    'minecraft:skeleton_horse': horseStep,
    'minecraft:zombie_horse': horseStep,
    'minecraft:llama': own('minecraft:entity.llama.step'),
    'minecraft:trader_llama': own('minecraft:entity.llama.step'),
    'minecraft:frog': own('minecraft:entity.frog.step'),
    'minecraft:goat': own('minecraft:entity.goat.step'),
    'minecraft:copper_golem': own('minecraft:entity.copper_golem.step', 1),
    'minecraft:iron_golem': own('minecraft:entity.iron_golem.step', 1),
    'minecraft:panda': own('minecraft:entity.panda.step'),
    'minecraft:parrot': own('minecraft:entity.parrot.step'),
    'minecraft:pig': ownWithBaby('minecraft:entity.pig.step', 'minecraft:entity.baby_pig.step'),
    'minecraft:polar_bear': own('minecraft:entity.polar_bear.step'),
    'minecraft:sheep': own('minecraft:entity.sheep.step'),
    'minecraft:sniffer': own('minecraft:entity.sniffer.step'),
    'minecraft:turtle': ownWithBaby('minecraft:entity.turtle.shamble', 'minecraft:entity.turtle.shamble_baby'),
    'minecraft:wolf': ownWithBaby('minecraft:entity.wolf.step', 'minecraft:entity.baby_wolf.step'),
    'minecraft:ravager': own('minecraft:entity.ravager.step'),
    'minecraft:strider': ({ inLava }) => [
        {
            kind: 'own',
            event: inLava ? 'minecraft:entity.strider.step_lava' : 'minecraft:entity.strider.step',
            volume: 1,
            pitch: 1
        }
    ],
    'minecraft:zoglin': own('minecraft:entity.zoglin.step'),
    'minecraft:creaking': own('minecraft:entity.creaking.step'),
    'minecraft:hoglin': own('minecraft:entity.hoglin.step'),
    'minecraft:piglin': own('minecraft:entity.piglin.step'),
    'minecraft:piglin_brute': own('minecraft:entity.piglin_brute.step'),
    'minecraft:spider': own('minecraft:entity.spider.step'),
    'minecraft:cave_spider': own('minecraft:entity.spider.step'),
    'minecraft:skeleton': own('minecraft:entity.skeleton.step'),
    'minecraft:stray': own('minecraft:entity.stray.step'),
    'minecraft:wither_skeleton': own('minecraft:entity.wither_skeleton.step'),
    'minecraft:bogged': own('minecraft:entity.bogged.step'),
    'minecraft:parched': own('minecraft:entity.parched.step'),
    'minecraft:warden': own('minecraft:entity.warden.step', 10),
    'minecraft:zombie': own('minecraft:entity.zombie.step'),
    'minecraft:husk': own('minecraft:entity.husk.step'),
    'minecraft:drowned': own('minecraft:entity.drowned.step'),
    'minecraft:frostbite': own('minecraft:entity.frostbite.step'),
    'minecraft:zombie_villager': own('minecraft:entity.zombie_villager.step'),
    // `ZombifiedPiglin` keeps `Zombie.getStepSound`.
    'minecraft:zombie_pigman': own('minecraft:entity.zombie.step'),
    'minecraft:zombified_piglin': own('minecraft:entity.zombie.step')
};

/** How far one body has walked toward its next step. Java does not save either. */
const steppingState = defineComponentState(
    'jsprismarine:stepping',
    { moveDist: stateField.number, nextStep: stateField.number },
    { saved: false }
);

/** What the step rule reads of the world and where it sends a step. */
export interface SteppingHost {
    /** The block at a position, or undefined where no chunk is loaded. */
    blockAt(at: BlockPosition): ContentBlock | undefined;
    /** Whether a block is in a Java block tag. */
    inTag(block: ContentBlock, tag: string): boolean;
    /** Whether a block's Java sound set is in a `block_sound_set` tag, such as `minecraft:sounds_wooden`. */
    soundSetIn(block: ContentBlock, tag: string): boolean;
    /** A block's Bedrock runtime id, or undefined for one the palette lacks. */
    runtimeIdOf(block: ContentBlock): number | undefined;
    /** Whether a body is in water and in lava where it stands, which only a step that is due asks. */
    mediumOf(entity: DataEntity): { readonly water: boolean; readonly lava: boolean };
    /** Plays a step's sounds from the entity. */
    step(entity: DataEntity, sounds: readonly StepSound[]): void;
}

/** What one move of a body was, and what moved it. */
export interface SteppingMove {
    readonly entity: DataEntity;
    /** Where it was before the move. */
    readonly from: EntityPosition;
    /** Whether it stands on the ground after the move. */
    readonly onGround: boolean;
    /** A player's own state, which it steps by; undefined for a mob. */
    readonly player?: { readonly sneaking: boolean; readonly sprinting: boolean };
}

/** A move whose walk has passed the next step, with what the body is in. */
interface DueStep extends SteppingMove {
    readonly inWater: boolean;
    readonly inLava: boolean;
    /**
     * Whether a player is swimming, which steps on nothing: a sprint with the body in water.
     * @javaSee Player.updateSwimming
     */
    readonly swimming: boolean;
}

const isAir = (block: ContentBlock | undefined): boolean => block === undefined || block.identifier === 'minecraft:air';

/**
 * The block a body stands on, this far under its feet, as `Entity.getOnPos` finds it: the cell
 * under the feet, or the fence, wall or fence gate whose top the feet stand on.
 * @javaSource Entity.getOnPos(F)Lnet/minecraft/core/BlockPos;
 */
const onPosOf = (at: EntityPosition, depth: number, host: SteppingHost): BlockPosition => {
    const cell = { x: Math.floor(at.x), y: Math.floor(at.y - depth), z: Math.floor(at.z) };
    if (depth > TALL_SUPPORT_DEPTH || !isAir(host.blockAt(cell))) return cell;
    const under = { ...cell, y: cell.y - 1 };
    const support = host.blockAt(under);
    return support !== undefined && TALL_SUPPORT_TAGS.some((tag) => host.inTag(support, tag)) ? under : cell;
};

/**
 * The supporting block under the body's box nearest its middle, as Java's
 * `Entity.checkSupportingBlock` keeps in `mainSupportingBlockPos` and the step
 * sound reads through `getPrimaryStepSoundBlockPos`. The column under the
 * middle is returned when it supports the body (directly or, for fences, walls
 * and fence gates, via the block one cell under it); otherwise the nearest
 * supporting column under the box's footprint. A body in the air falls back to
 * the cell under its middle.
 */
const supportingBlockPosOf = (move: SteppingMove, depth: number, host: SteppingHost): BlockPosition => {
    const { entity } = move;
    const { x, y, z } = entity.position;
    const row = Math.floor(y - depth);
    const box = entity.facts.box;
    const half = box.width / 2;
    const middleX = Math.floor(x);
    const middleZ = Math.floor(z);

    // Resolves, for one column, the block a step sounds on: the cell at `row`,
    // or, when that cell is air and shallow enough, a fence/wall/gate top one
    // cell under it, as `Entity.getOnPos` does.
    const resolve = (
        cx: number,
        cz: number
    ): { readonly at: BlockPosition; readonly block: ContentBlock } | undefined => {
        const cell = host.blockAt({ x: cx, y: row, z: cz });
        let at: BlockPosition = { x: cx, y: row, z: cz };
        let block = cell;
        if (isAir(block) && depth <= TALL_SUPPORT_DEPTH) {
            const under = host.blockAt({ x: cx, y: row - 1, z: cz });
            if (under !== undefined && TALL_SUPPORT_TAGS.some((tag) => host.inTag(under, tag))) {
                at = { x: cx, y: row - 1, z: cz };
                block = under;
            }
        }
        return block === undefined || block.identifier === 'minecraft:air' ? undefined : { at, block };
    };

    // Common case: the column under the middle supports the body and, being
    // nearest the middle (distance zero), is the supporting block.
    const middle = resolve(middleX, middleZ);
    if (middle !== undefined) return middle.at;

    let best: BlockPosition | undefined;
    let bestDistance = Infinity;
    for (let cx = Math.floor(x - half); cx <= Math.ceil(x + half) - 1; cx += 1) {
        for (let cz = Math.floor(z - half); cz <= Math.ceil(z + half) - 1; cz += 1) {
            if (cx === middleX && cz === middleZ) continue;
            const resolved = resolve(cx, cz);
            if (resolved === undefined) continue;
            const distance = (cx + 0.5 - x) ** 2 + (cz + 0.5 - z) ** 2;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = resolved.at;
            }
        }
    }
    return best ?? { x: middleX, y: row, z: middleZ };
};

/** @javaSource Entity.isStateClimbable */
const isClimbable = (block: ContentBlock | undefined, host: SteppingHost): boolean =>
    block !== undefined && (block.identifier === POWDER_SNOW || host.inTag(block, CLIMBABLE));

/**
 * A player's step: muffled in water or lava, and the block it stands in over the one under it,
 * the two together for a carpet or a thin snow layer.
 * @javaSource Player.playStepSound
 * @javaSource Entity.playCombinationStepSounds
 */
const playerStep = (move: DueStep, at: BlockPosition, runtimeId: number, host: SteppingHost): StepSound[] => {
    if (move.inWater || move.inLava) return [{ kind: 'block', block: runtimeId, muffled: true }];
    const inside = host.blockAt({ ...at, y: at.y + 1 });
    const insideId = inside === undefined ? undefined : host.runtimeIdOf(inside);
    if (inside === undefined || insideId === undefined) return [{ kind: 'block', block: runtimeId, muffled: false }];
    if (host.inTag(inside, COMBINATION_STEP_SOUND_BLOCKS))
        return [
            { kind: 'block', block: insideId, muffled: false },
            { kind: 'block', block: runtimeId, muffled: true }
        ];
    if (host.inTag(inside, INSIDE_STEP_SOUND_BLOCKS)) return [{ kind: 'block', block: insideId, muffled: false }];
    return [{ kind: 'block', block: runtimeId, muffled: false }];
};

/**
 * Whether a block under the feet takes a step: a body on the ground, on a ladder or creeping
 * level does, and a swimming player does not.
 * @javaSource Entity.vibrationAndSoundEffectsFromBlock
 */
const takesStep = (move: DueStep, block: ContentBlock | undefined, host: SteppingHost): boolean => {
    if (isAir(block)) return false;
    const creeping = move.player?.sneaking === true && move.entity.position.y === move.from.y;
    return (move.onGround || isClimbable(block, host) || creeping) && !move.swimming;
};

/** Whether a mob's moves make step sounds: not when its class's movement emits no sound. */
export const mobStepsAloud = (identifier: string): boolean => !SOUNDLESS_MOVERS.has(identifier);

/**
 * Whether a player's moves make step sounds: not while it flies or sneaks on the ground.
 * @javaSource Player.getMovementEmission
 */
export const playerStepsAloud = ({
    flying,
    sneaking,
    onGround
}: {
    readonly flying: boolean;
    readonly sneaking: boolean;
    readonly onGround: boolean;
}): boolean => !flying && !(onGround && sneaking);

/**
 * Adds one move of a body to its walk and plays a step when the walk passes the next one. The
 * caller has already left out a passenger and a body {@link mobStepsAloud} or
 * {@link playerStepsAloud} rules out. A body that did not move adds nothing, and reads no block.
 * @javaSource Entity.applyMovementEmissionAndPlaySound
 */
export const updateStepping = (move: SteppingMove, host: SteppingHost): void => {
    const { entity, from } = move;
    const to = entity.position;
    if (to.x === from.x && to.y === from.y && to.z === from.z) return;
    const state = entity.instance.componentState.get(steppingState) ?? { moveDist: 0, nextStep: 1 };
    const onPos = onPosOf(to, ON_POS_DEPTH, host);
    const on = host.blockAt(onPos);
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const distance = isClimbable(on, host) ? Math.hypot(dx, to.y - from.y, dz) : Math.hypot(dx, dz);
    const moveDist = state.moveDist + distance * MOVE_DIST_SCALE;
    let { nextStep } = state;

    if (moveDist > nextStep && !isAir(on)) {
        const { water, lava } = host.mediumOf(entity);
        const swimming = water && move.player?.sprinting === true;
        const due: DueStep = { ...move, inWater: water, inLava: lava, swimming };
        // The step plays the supporting block under the box nearest the middle,
        // as Java's step sound reads `mainSupportingBlockPos`, not just the cell
        // under the middle.
        const at = supportingBlockPosOf(move, LEGACY_ON_POS_DEPTH, host);
        const block = host.blockAt(at);
        let stepped = false;
        if (block !== undefined && takesStep(due, block, host)) {
            stepped = true;
            const runtimeId = host.runtimeIdOf(block);
            if (runtimeId !== undefined && !entity.body.silent)
                host.step(entity, stepSoundsOf(due, block, runtimeId, at, host));
        }
        // The block `getOnPos` finds, when it is another, takes the step's vibration but no sound.
        const samePos = at.x === onPos.x && at.y === onPos.y && at.z === onPos.z;
        if (!samePos && takesStep(due, on, host)) stepped = true;
        if (stepped || water) nextStep = nextStepOf(entity.identifier, moveDist);
    }
    entity.instance.componentState.set(steppingState, { moveDist, nextStep });
};

/** The sounds one step plays, as the class's `playStepSound` picks them. */
const stepSoundsOf = (
    move: DueStep,
    block: ContentBlock,
    runtimeId: number,
    at: BlockPosition,
    host: SteppingHost
): readonly StepSound[] => {
    if (move.player !== undefined) return playerStep(move, at, runtimeId, host);
    const rule = OWN_STEPS[move.entity.identifier];
    if (rule === undefined) return [{ kind: 'block', block: runtimeId, muffled: false }];
    return rule({
        block,
        runtimeId,
        at,
        host,
        inLava: move.inLava,
        baby: move.entity.instance.hasComponent('minecraft:is_baby')
    });
};
