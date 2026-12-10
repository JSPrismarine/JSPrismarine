/**
 * Two blocks rules Java's mobs run in `aiStep`, which Bedrock writes as components the server
 * otherwise keeps as data.
 *
 * - `minecraft:trail`, the snow golem's: `SnowGolem.aiStep` checks the four blocks under the
 *   corners of a 0.5-block square around its feet, and with `mobGriefing` on fills each one that
 *   is air and that snow can survive in. Java reads no biome for the snow it places, only for the
 *   melting that hurts the golem, so the pack's `spawn_filter` temperature test does not apply.
 *   A trail that lists `placement_conditions`, such as the cold sulfur cube's frosted ice, is
 *   instead a Java location effect: Java's cold archetype freezes water with a `replace_disk`,
 *   the frost walker's effect, and the pack writes the same disk as the trail's offset, extent,
 *   filter and conditions. A trail whose `placement_checks` is `standard` also spares a block an
 *   entity is in, as Java's predicate ends with `minecraft:unobstructed`.
 * - `minecraft:break_blocks`, the ravager's: `Ravager.aiStep` destroys every `LeavesBlock` in its
 *   box inflated by 0.2 when it collides horizontally with `mobGriefing` on, and jumps when it
 *   broke none and stands on the ground. Java breaks leaves only, where the pack also lists crops
 *   and plants.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import { evaluateFilter, isRecord } from '@jsprismarine/entities';
import type { Filter } from '@jsprismarine/packs';
import { parseFilter } from '@jsprismarine/packs';

import type { DataEntity } from './DataEntity';

/** The component that gives a mob a trail. */
export const TRAIL_COMPONENT = 'minecraft:trail';

/** The component that lets a mob break blocks it walks into. */
export const BREAK_BLOCKS_COMPONENT = 'minecraft:break_blocks';

/** `SnowGolem.aiStep` offsets each corner this far from its feet along x and z. */
const TRAIL_CORNER = 0.25;

/** `Ravager.aiStep` inflates its box by this much before it looks for leaves. */
const LEAF_REACH = 0.2;

/** What the two rules read of the world and do to it. */
export interface MobBlockHost {
    /** Whether `mobGriefing` is on. */
    mobGriefing(): boolean;
    isAir(at: EntityPosition): boolean;
    /** The block at a position, or undefined where the world holds none. */
    blockAt(
        at: EntityPosition
    ): { readonly identifier: string; readonly states: Readonly<Record<string, unknown>> } | undefined;
    /**
     * Whether a block placed at a position survives there, as Java's `BlockState.canSurvive`.
     *
     * @javaSee BlockBehaviour$BlockStateBase.canSurvive
     */
    canSurvive(identifier: string, at: EntityPosition): boolean;
    /**
     * Whether no entity that blocks building has its box in the block at a position, as Java's
     * `minecraft:unobstructed` block predicate tests it.
     *
     * @javaSee UnobstructedPredicate.test
     */
    isUnobstructed(at: EntityPosition): boolean;
    place(entity: DataEntity, identifier: string, at: EntityPosition): void;
    /** Whether a block is one of Java's `LeavesBlock`s. */
    isLeaves(at: EntityPosition): boolean;
    /** Destroys a block as a mob does, with its drops. */
    destroy(at: EntityPosition): void;
    jump(entity: DataEntity): void;
}

/** The block a trail leaves, or undefined for an entity without one. */
const trailBlockOf = (entity: DataEntity): string | undefined => {
    const params = entity.instance.componentParams(TRAIL_COMPONENT);
    if (!isRecord(params)) return undefined;
    const block = params['block_type'];
    return typeof block === 'string' ? block : undefined;
};

/** One block a trail's placement condition accepts, with the states it must carry. */
interface TrailBlockType {
    readonly name: string;
    readonly states: Readonly<Record<string, unknown>>;
}

/** A block a disk trail reads, `y_offset` above the block it would replace. */
interface TrailCondition {
    readonly yOffset: number;
    readonly blockTypes: readonly TrailBlockType[];
}

/** A trail the pack writes as a disk of blocks to replace, Java's `ReplaceDisk`. */
interface DiskTrail {
    readonly block: string;
    readonly radius: number;
    readonly offset: EntityPosition;
    readonly filter: Filter | undefined;
    readonly conditions: readonly TrailCondition[];
    readonly onBlockChangeOnly: boolean;
    /** Whether `placement_checks` is `standard`, which keeps the trail out of blocks an entity is in. */
    readonly clearance: boolean;
}

const numberOr = (value: unknown, fallback: number): number => (typeof value === 'number' ? value : fallback);

const trailBlockTypeOf = (value: unknown): TrailBlockType | undefined => {
    if (typeof value === 'string') return { name: value, states: {} };
    if (!isRecord(value) || typeof value.name !== 'string') return undefined;
    return { name: value.name, states: isRecord(value.states) ? value.states : {} };
};

const trailConditionOf = (value: unknown): TrailCondition | undefined => {
    if (!isRecord(value) || !Array.isArray(value.block_types)) return undefined;
    return {
        yOffset: numberOr(value.y_offset, 0),
        blockTypes: value.block_types.flatMap((type) => trailBlockTypeOf(type) ?? [])
    };
};

/** Each trail body's reading, as `breeding.ts` keeps its rules: the pack's bodies never change. */
const diskTrails = new WeakMap<object, DiskTrail | null>();

/** The disk a trail with `placement_conditions` describes, or undefined for a snow golem's trail. */
const diskTrailOf = (params: unknown): DiskTrail | undefined => {
    if (!isRecord(params)) return undefined;
    const known = diskTrails.get(params);
    if (known !== undefined) return known ?? undefined;
    const block = params.block_type;
    const conditions = params.placement_conditions;
    const offset = Array.isArray(params.offset) ? params.offset : [];
    const trail =
        typeof block === 'string' && Array.isArray(conditions)
            ? {
                  block,
                  radius: numberOr(params.extent, 0),
                  offset: { x: numberOr(offset[0], 0), y: numberOr(offset[1], 0), z: numberOr(offset[2], 0) },
                  filter: params.placement_filter === undefined ? undefined : parseFilter(params.placement_filter),
                  conditions: conditions.flatMap((condition) => trailConditionOf(condition) ?? []),
                  onBlockChangeOnly: params.place_only_on_block_position_change === true,
                  clearance: params.placement_checks === 'standard'
              }
            : undefined;
    diskTrails.set(params, trail ?? null);
    return trail;
};

/**
 * The block position each disk-trail entity last stood in, as Java's `LivingEntity.lastPos`.
 *
 * @javaSee LivingEntity.lastPos
 */
const lastTrailBlocks = new WeakMap<DataEntity, string>();

const statesMatch = (wanted: Readonly<Record<string, unknown>>, states: Readonly<Record<string, unknown>>) =>
    Object.entries(wanted).every(([name, value]) => states[name] === value);

/** Whether every placement condition holds for a block the disk would replace. */
const conditionsHold = (trail: DiskTrail, at: EntityPosition, host: MobBlockHost): boolean =>
    trail.conditions.every((condition) => {
        const block = host.blockAt({ x: at.x, y: at.y + condition.yOffset, z: at.z });
        return (
            block !== undefined &&
            condition.blockTypes.some(
                (type) => type.name === block.identifier && statesMatch(type.states, block.states)
            )
        );
    });

/**
 * Replaces the disk of blocks a trail with `placement_conditions` describes, as Java's
 * `ReplaceDisk` does for the frost walker and the cold sulfur cube: the blocks `extent` around
 * the block under the trail's offset, in one layer, whose centers lie within `extent` of the
 * entity across x and z.
 *
 * @javaSource ReplaceDisk.apply
 */
const replaceDisk = (entity: DataEntity, trail: DiskTrail, host: MobBlockHost): void => {
    const { x, y, z } = entity.position;
    const center = {
        x: Math.floor(x) + trail.offset.x,
        y: Math.floor(y) + trail.offset.y,
        z: Math.floor(z) + trail.offset.z
    };
    if (trail.onBlockChangeOnly) {
        const key = `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
        if (lastTrailBlocks.get(entity) === key) return;
        lastTrailBlocks.set(entity, key);
    }
    if (trail.filter !== undefined && !evaluateFilter(trail.filter, entity.instance.filterContext())) return;
    const radius = Math.trunc(trail.radius);
    for (let dx = -radius; dx <= radius; dx += 1)
        for (let dz = -radius; dz <= radius; dz += 1) {
            const at = { x: center.x + dx, y: center.y, z: center.z + dz };
            if ((at.x + 0.5 - x) ** 2 + (at.z + 0.5 - z) ** 2 >= radius * radius) continue;
            if (!conditionsHold(trail, at, host)) continue;
            if (trail.clearance && !host.isUnobstructed(at)) continue;
            host.place(entity, trail.block, at);
        }
};

/**
 * Runs one entity's `minecraft:trail`: a disk the pack describes with `placement_conditions`,
 * or else `SnowGolem.aiStep`'s trail.
 */
export const leaveTrail = (entity: DataEntity, host: MobBlockHost): void => {
    const block = trailBlockOf(entity);
    if (block === undefined || !host.mobGriefing()) return;
    const disk = diskTrailOf(entity.instance.componentParams(TRAIL_COMPONENT));
    if (disk !== undefined) {
        replaceDisk(entity, disk, host);
        return;
    }
    const { x, y, z } = entity.position;
    for (let corner = 0; corner < 4; corner += 1) {
        const at = {
            x: Math.floor(x + ((corner % 2) * 2 - 1) * TRAIL_CORNER),
            y: Math.floor(y),
            z: Math.floor(z + ((Math.floor(corner / 2) % 2) * 2 - 1) * TRAIL_CORNER)
        };
        if (host.isAir(at) && host.canSurvive(block, at)) host.place(entity, block, at);
    }
};

/**
 * Runs `Ravager.aiStep`'s leaf breaking for one entity that declares `minecraft:break_blocks` and
 * collided horizontally this tick: it breaks the leaves it touches, and a grounded mob that broke
 * none jumps.
 */
export const breakLeaves = (entity: DataEntity, host: MobBlockHost): void => {
    if (!entity.instance.hasComponent(BREAK_BLOCKS_COMPONENT) || !host.mobGriefing()) return;
    const { position } = entity;
    const { width, height } = entity.facts.box;
    const half = width / 2 + LEAF_REACH;
    let broke = false;
    for (let x = Math.floor(position.x - half); x <= Math.floor(position.x + half); x += 1)
        for (let y = Math.floor(position.y - LEAF_REACH); y <= Math.floor(position.y + height + LEAF_REACH); y += 1)
            for (let z = Math.floor(position.z - half); z <= Math.floor(position.z + half); z += 1) {
                const at = { x, y, z };
                if (!host.isLeaves(at)) continue;
                host.destroy(at);
                broke = true;
            }
    if (!broke && entity.body.conditions.has('on_ground')) host.jump(entity);
};
