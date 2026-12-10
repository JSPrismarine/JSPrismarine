/**
 * `StartGamePacket.Block Properties`: the block definitions a client cannot
 * draw without.
 *
 * Since 1.26.50 this is not only a plugin's blocks. Mojang moved 98 of its
 * own into the vanilla behavior pack, and a client at that version or later
 * expects every one of them here. The reference this module is written
 * against is the capture of those 98 that `@jsprismarine/bedrock-data`
 * publishes as `block_definitions`, taken from protocol 2225's pinned Bedrock Dedicated Server.
 *
 * The component names in the NBT are not the component names in the JSON,
 * and the differences are not a pattern: `seconds_to_destroy` becomes
 * `value`, `detection_rules` becomes `detectionRules` while
 * `use_liquid_clipping` keeps its underscores, `minecraft:tags` leaves
 * `components` entirely and becomes a top-level `blockTags` list, and half
 * the components in a vanilla block file never reach the client at all. The
 * table in the README lists every one; {@link BLOCK_NBT_TRANSLATIONS} is the
 * code behind it.
 */
import type { FormatVersion } from '@jsprismarine/packs';
import { compareVersions } from '@jsprismarine/packs';
import type { BlockDefinitionDocument, BlockStateDefinition, BlockTrait, BlockType } from '@jsprismarine/blocks';
import { cornersOfBox, TRAIT_STATES } from '@jsprismarine/blocks';
import type { ComponentEntry } from '@jsprismarine/content';
import type { NBTTagCompound } from '@jsprismarine/nbt';
import type { BlockProperty } from '../packet/StartGamePacket';

import type { NbtValue } from './nbt';
import { nbtByte, nbtCompound, nbtFloat, nbtInt, nbtList, nbtString, writeNetworkNbt } from './nbt';

/**
 * The first id handed to a block whose definition declares none.
 *
 * Mojang's own data-driven blocks carry `internal_vanilla_data.block_id`, so
 * only a pack's blocks need one allocated. Geyser and PowerNukkitX both
 * allocate from 10000 and the highest vanilla id in the capture is 1489, so
 * the two ranges cannot collide.
 */
export const FIRST_CUSTOM_BLOCK_ID = 10000;

/** The creative category a block with no `menu_category` is filed under. */
const DEFAULT_MENU_CATEGORY = 'none';

/**
 * Components a vanilla block file declares that never reach the client, with
 * the reason each stays on the server.
 *
 * Every name here was checked against the capture: a block whose JSON
 * declares one has no matching key in the NBT the server sent.
 */
export const BLOCK_SERVER_ONLY_COMPONENTS: Readonly<Record<string, string>> = {
    'minecraft:block_entity': 'The client has no block entity model; contents travel as a block actor.',
    'minecraft:chest_obstruction': 'The server decides whether a chest may open.',
    'minecraft:custom_components': 'Script hooks, which only the engine that runs the script can honor.',
    'minecraft:destructible_by_explosion': 'Blast resistance is resolved server side; the client never asks.',
    'minecraft:entity_fall_on': 'A server event.',
    'minecraft:explosion_resistance': 'The pre-1.19.40 name for destructible_by_explosion.',
    'minecraft:flammable': 'Fire spread is a server simulation.',
    'minecraft:instrument_sound': 'The note block instrument is chosen server side.',
    'minecraft:leashable': 'A server rule.',
    'minecraft:loot': 'Drops are rolled on the server.',
    'minecraft:map_color': 'Map colors come from the client’s own block table.',
    'minecraft:movable': 'Piston movement is resolved server side.',
    'minecraft:queued_ticking': 'A server scheduler.',
    'minecraft:random_ticking': 'A server scheduler.',
    'minecraft:redstone_consumer': 'Redstone is simulated on the server.',
    'minecraft:redstone_producer': 'Redstone is simulated on the server.',
    'minecraft:sound': 'The block sound group comes from the resource pack’s blocks.json.',
    'minecraft:tags': 'Promoted out of components into the definition’s top-level blockTags list.',
    'minecraft:tick': 'A server scheduler.',
    'minecraft:vibration_properties': 'Sculk vibrations are simulated on the server.'
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** A JSON scalar as the NBT tag the capture shows for it: a whole number is an int, the rest are floats. */
const scalar = (value: unknown): NbtValue | undefined => {
    if (typeof value === 'boolean') return nbtByte(value);
    if (typeof value === 'string') return nbtString(value);
    if (typeof value === 'number') return Number.isInteger(value) ? nbtInt(value) : nbtFloat(value);
    return undefined;
};

/** Three numbers out of a JSON `[x, y, z]`, or the fallback when it is not one. */
const triple = (value: unknown, fallback: readonly [number, number, number]): readonly [number, number, number] => {
    if (!Array.isArray(value) || value.length !== 3) return fallback;
    const [x, y, z] = value;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return fallback;
    return [x, y, z];
};

/** A `[x, y, z]` JSON vector as the list of three floats the NBT carries. */
const vector = (value: unknown, fallback: readonly [number, number, number]): Set<NbtValue> =>
    nbtList(triple(value, fallback).map(nbtFloat));

const numberAt = (source: Record<string, unknown>, key: string, fallback: number): number => {
    const value = source[key];
    return typeof value === 'number' ? value : fallback;
};

const stringAt = (source: Record<string, unknown>, key: string, fallback: string): string => {
    const value = source[key];
    return typeof value === 'string' ? value : fallback;
};

const booleanAt = (source: Record<string, unknown>, key: string, fallback: boolean): boolean => {
    const value = source[key];
    return typeof value === 'boolean' ? value : fallback;
};

/**
 * One bounding box as the client reads it: the two corners in sixteenths,
 * with the horizontal axes shifted so that an origin of -8 is 0, and the x axis
 * mirrored, since a block file's x runs the other way from the engine's.
 *
 * Verified against both captured boxes of `minecraft:shelf_mushroom`:
 * `origin [-5, 4, 1]` with `size [10, 7, 7]` is `min (3, 4, 9)` to
 * `max (13, 11, 16)`, and against The Sift's stairs, where protocol 2225's pinned BDS writes
 * `origin [0, 8, -8]` with `size [8, 8, 8]` as x 0 to 8, not 8 to 16.
 */
const boundingBox = (box: Record<string, unknown>): NBTTagCompound => {
    const [minX, minY, minZ, maxX, maxY, maxZ] = cornersOfBox(
        triple(box.origin, [-8, 0, -8]),
        triple(box.size, [16, 16, 16])
    );

    return nbtCompound({
        minX: nbtFloat(minX),
        minY: nbtFloat(minY),
        minZ: nbtFloat(minZ),
        maxX: nbtFloat(maxX),
        maxY: nbtFloat(maxY),
        maxZ: nbtFloat(maxZ)
    });
};

/**
 * The two fields protocol 2259's pinned server added to every collision box it sends: an empty
 * voxel shape name and the flag that leaves voxel shapes off. Older pins sent neither, and a
 * client ignores a key it does not read.
 */
const VOXEL_SHAPE_FIELDS = { shape: nbtString(''), useVoxelShapes: nbtByte(false) };

/** `minecraft:collision_box`, which is a boolean, one box or a list of boxes. */
const collisionBox = (value: unknown): NBTTagCompound => {
    if (value === false) return nbtCompound({ enabled: nbtByte(false), boxes: nbtList([]), ...VOXEL_SHAPE_FIELDS });
    const boxes = Array.isArray(value) ? value : isRecord(value) ? [value] : [];

    return nbtCompound({
        enabled: nbtByte(true),
        boxes: nbtList(boxes.filter(isRecord).map(boundingBox)),
        ...VOXEL_SHAPE_FIELDS
    });
};

/**
 * `minecraft:selection_box`, which keeps its origin and size rather than becoming two corners.
 * A disabled box still carries the full block's, as protocol 2225's pinned Bedrock Dedicated Server
 * writes it for `false`.
 */
const selectionBox = (value: unknown): NBTTagCompound => {
    const box = isRecord(value) ? value : {};

    return nbtCompound({
        enabled: nbtByte(value !== false),
        origin: vector(box.origin, [-8, 0, -8]),
        size: vector(box.size, [16, 16, 16])
    });
};

/**
 * The three bits of a material instance's `packed_bools`.
 *
 * Bit 0 is face dimming and bit 1 is the isotropic flag, which Allay calls
 * random UV rotation. Bit 2, which Allay names texture variation, follows the
 * file's `format_version`: protocol 2225's pinned Bedrock Dedicated Server set it on every
 * pack block at 1.21.110 or later and on none below, whatever the instance
 * declared; see {@link TEXTURE_VARIATION_FROM}.
 */
export interface MaterialInstanceBits {
    faceDimming: boolean;
    isotropic: boolean;
    textureVariation: boolean;
}

const packedBools = ({ faceDimming, isotropic, textureVariation }: MaterialInstanceBits): number =>
    (faceDimming ? 1 : 0) | (isotropic ? 2 : 0) | (textureVariation ? 4 : 0);

/** The `format_version` from which a material instance's `packed_bools` has bit 2 set. */
export const TEXTURE_VARIATION_FROM: FormatVersion = [1, 21, 110];

/** The `format_version` from which a geometry no longer sets `ignoreGeometryForIsSolid`. */
export const GEOMETRY_SOLIDITY_FROM: FormatVersion = [1, 21, 90];

/**
 * The `format_version` from which `minecraft:geometry.full_block` stays itself. Below it the
 * server sends `minecraft:geometry.full_block_v1` with `isV1Fullblock` set.
 */
export const FULL_BLOCK_V2_FROM: FormatVersion = [1, 26, 0];

/** Whether a file's `format_version` is at or above another. */
const from = (context: BlockTranslationContext, version: FormatVersion): boolean =>
    compareVersions(context.formatVersion, version) >= 0;

/**
 * `minecraft:material_instances`, which splits into the face-to-instance
 * `mappings` and the instance definitions in `materials`.
 *
 * A face key whose value is a string names another instance, which is what
 * `mappings` holds; everything else is an instance of its own.
 */
const materialInstances = (value: unknown, context: BlockTranslationContext): NBTTagCompound => {
    const source = isRecord(value) ? value : {};
    const mappings: Record<string, NbtValue> = {};
    const materials: Record<string, NbtValue> = {};

    for (const [face, instance] of Object.entries(source)) {
        if (typeof instance === 'string') {
            mappings[face] = nbtString(instance);
            continue;
        }
        if (!isRecord(instance)) continue;

        materials[face] = nbtCompound({
            // A byte here was accepted until 1.26.20 and is now rejected; the
            // capture writes a float and the schema's default is 1. The older
            // boolean form travels as 1 or 0, as protocol 2225's pinned BDS writes `false`.
            ambient_occlusion: nbtFloat(
                typeof instance.ambient_occlusion === 'boolean'
                    ? Number(instance.ambient_occlusion)
                    : numberAt(instance, 'ambient_occlusion', 1)
            ),
            packed_bools: nbtByte(
                packedBools({
                    faceDimming: booleanAt(instance, 'face_dimming', true),
                    isotropic: booleanAt(instance, 'isotropic', false),
                    textureVariation: from(context, TEXTURE_VARIATION_FROM)
                })
            ),
            render_method: nbtString(stringAt(instance, 'render_method', 'opaque')),
            texture: nbtString(stringAt(instance, 'texture', '')),
            tint_method: nbtString(stringAt(instance, 'tint_method', 'none'))
        });
    }

    return nbtCompound({ mappings: nbtCompound(mappings), materials: nbtCompound(materials) });
};

/**
 * One `bone_visibility` value as the server writes it: a string, the expression as written or a
 * boolean as the float the engine reads it as, `"1.000000"` or `"0.000000"`.
 */
const boneVisibilityValue = (value: unknown): string => {
    // A file may write a flag as the string "true" or "false", which BDS sends as a float too.
    if (value === 'true' || value === 'false') return (value === 'true' ? 1 : 0).toFixed(6);
    if (typeof value === 'boolean') return (value ? 1 : 0).toFixed(6);
    if (typeof value === 'number') return value.toFixed(6);
    return String(value);
};

/**
 * `minecraft:geometry`, which is either the identifier on its own or the detailed form.
 *
 * Two of its engine-internal flags follow the file's `format_version`, as protocol 2225's pinned
 * Bedrock Dedicated Server writes them for a pack block: `ignoreGeometryForIsSolid` below
 * {@link GEOMETRY_SOLIDITY_FROM}, and the full block's older `full_block_v1` form below
 * {@link FULL_BLOCK_V2_FROM}.
 */
const geometry = (value: unknown, context: BlockTranslationContext): NBTTagCompound => {
    const source = typeof value === 'string' ? { identifier: value } : isRecord(value) ? value : {};
    const boneVisibility: Record<string, NbtValue> = {};
    const declared = source.bone_visibility;
    if (isRecord(declared)) {
        for (const [bone, expression] of Object.entries(declared)) {
            boneVisibility[bone] = nbtString(boneVisibilityValue(expression));
        }
    }

    const declaredIdentifier = stringAt(source, 'identifier', 'minecraft:geometry.full_block');
    const v1FullBlock = declaredIdentifier === 'minecraft:geometry.full_block' && !from(context, FULL_BLOCK_V2_FROM);

    return nbtCompound({
        bone_visibility: nbtCompound(boneVisibility),
        culling: nbtString(stringAt(source, 'culling', '')),
        culling_layer: nbtString(stringAt(source, 'culling_layer', 'minecraft:culling_layer.undefined')),
        culling_shape: nbtString(stringAt(source, 'culling_shape', '')),
        identifier: nbtString(v1FullBlock ? 'minecraft:geometry.full_block_v1' : declaredIdentifier),
        // Engine-internal flags with no JSON spelling.
        ignoreGeometryForIsSolid: nbtByte(!from(context, GEOMETRY_SOLIDITY_FROM)),
        isV1Fullblock: nbtByte(v1FullBlock),
        needsLegacyTopRotation: nbtByte(false),
        useBlockTypeLightAbsorption: nbtByte(false),
        uv_lock: nbtByte(booleanAt(source, 'uv_lock', false))
    });
};

/** The six faces, in the bit order the client reads an `allowed_faces` mask in. */
const FACES = ['down', 'up', 'north', 'south', 'west', 'east'] as const;

const faceMask = (faces: unknown): number => {
    if (!Array.isArray(faces)) return 0b111111;
    if (faces.includes('all')) return 0b111111;
    if (faces.includes('none')) return 0;

    let mask = 0;
    for (const [bit, face] of FACES.entries()) if (faces.includes(face)) mask |= 1 << bit;
    if (faces.includes('side')) mask |= 0b111100;
    return mask;
};

/** `minecraft:placement_filter`, whose allowed faces pack into one byte. */
const placementFilter = (value: unknown): NBTTagCompound => {
    const source = isRecord(value) ? value : {};
    const conditions = Array.isArray(source.conditions) ? source.conditions : [];

    return nbtCompound({
        conditions: nbtList(
            conditions.filter(isRecord).map((condition) =>
                nbtCompound({
                    allowed_faces: nbtByte(faceMask(condition.allowed_faces)),
                    block_filter: nbtList(
                        (Array.isArray(condition.block_filter) ? condition.block_filter : []).map((filter) =>
                            typeof filter === 'string'
                                ? nbtCompound({ name: nbtString(filter) })
                                : nbtCompound({
                                      name: nbtString(isRecord(filter) ? stringAt(filter, 'name', '') : '')
                                  })
                        )
                    )
                })
            )
        )
    });
};

/** `minecraft:liquid_detection`: the rules are renamed, and two fields the JSON never writes are filled in. */
const liquidDetection = (value: unknown): NBTTagCompound => {
    const source = isRecord(value) ? value : {};
    const rules = Array.isArray(source.detection_rules) ? source.detection_rules : [];

    return nbtCompound({
        detectionRules: nbtList(
            rules.filter(isRecord).map((rule) =>
                nbtCompound({
                    canContainLiquid: nbtByte(booleanAt(rule, 'can_contain_liquid', false)),
                    liquidType: nbtString(stringAt(rule, 'liquid_type', 'water')),
                    onLiquidTouches: nbtString(stringAt(rule, 'on_liquid_touches', 'blocking')),
                    stopsLiquidFromDirection: nbtByte(faceMask(rule.stops_liquid_flowing_from_direction ?? ['none'])),
                    use_liquid_clipping: nbtByte(booleanAt(rule, 'use_liquid_clipping', false))
                })
            )
        )
    });
};

/** `minecraft:transformation`: degrees become quarter turns, and every pivot and scale is written out. */
const transformation = (value: unknown): NBTTagCompound => {
    const source = isRecord(value) ? value : {};
    const [rx, ry, rz] = triple(source.rotation, [0, 0, 0]);
    const [rpx, rpy, rpz] = triple(source.rotation_pivot, [0, 0, 0]);
    const [sx, sy, sz] = triple(source.scale, [1, 1, 1]);
    const [spx, spy, spz] = triple(source.scale_pivot, [0, 0, 0]);
    const [tx, ty, tz] = triple(source.translation, [0, 0, 0]);
    const turns = (degrees: number): number => ((Math.round(degrees / 90) % 4) + 4) % 4;

    return nbtCompound({
        RX: nbtInt(turns(rx)),
        RY: nbtInt(turns(ry)),
        RZ: nbtInt(turns(rz)),
        RXP: nbtFloat(rpx),
        RYP: nbtFloat(rpy),
        RZP: nbtFloat(rpz),
        SX: nbtFloat(sx),
        SY: nbtFloat(sy),
        SZ: nbtFloat(sz),
        SXP: nbtFloat(spx),
        SYP: nbtFloat(spy),
        SZP: nbtFloat(spz),
        TX: nbtFloat(tx),
        TY: nbtFloat(ty),
        TZ: nbtFloat(tz),
        hasJsonVersionBeforeValidation: nbtByte(false)
    });
};

/** Turns one component's JSON value into the compound the client reads, or undefined to leave it out. */
/** What a component's translation knows of the file it came from. */
export interface BlockTranslationContext {
    /** The file's own `format_version`, which several wire flags follow. */
    readonly formatVersion: FormatVersion;
}

/** Turns one component's JSON value into the NBT the client reads, or nothing when it sends none. */
export type BlockComponentTranslation = (
    value: unknown,
    context: BlockTranslationContext
) => NBTTagCompound | undefined;

/**
 * Every block component the client is told about, keyed by its JSON name.
 *
 * The eleven marked `capture` below appear in the 98 captured definitions and
 * their shapes are read off it. The rest appear in no vanilla data-driven
 * block, so their shapes come from the research note's reading of Allay's and
 * Geyser's encoders; the README says which is which.
 */
export const BLOCK_NBT_TRANSLATIONS: Readonly<Record<string, BlockComponentTranslation>> = {
    // Verified against the capture.
    'minecraft:collision_box': collisionBox,
    'minecraft:connection_rule': (value) => {
        const source = isRecord(value) ? value : {};
        const directions = Array.isArray(source.enabled_directions)
            ? source.enabled_directions
            : ['south', 'north', 'east', 'west'];

        return nbtCompound({
            accepts_connections_from: nbtString(stringAt(source, 'accepts_connections_from', 'all')),
            enabled_directions: nbtList(directions.map((direction) => nbtString(String(direction))))
        });
    },
    'minecraft:destructible_by_mining': (value) => {
        if (value === false) return nbtCompound({ value: nbtFloat(-1) });
        // 1.26.70's vanilla blocks name the time `base_time_to_destroy`; older files say `seconds_to_destroy`.
        const seconds = isRecord(value)
            ? numberAt(value, 'base_time_to_destroy', numberAt(value, 'seconds_to_destroy', 0))
            : 0;
        return nbtCompound({ value: nbtFloat(seconds) });
    },
    'minecraft:destruction_particles': (value) => {
        const source = isRecord(value) ? value : {};
        return nbtCompound({
            particle_count: nbtInt(numberAt(source, 'particle_count', 0)),
            texture: nbtString(stringAt(source, 'texture', '')),
            tint_method: nbtString(stringAt(source, 'tint_method', 'none'))
        });
    },
    'minecraft:geometry': geometry,
    // Protocol 2225's pinned BDS writes the inventory model as its own geometry and material
    // instances.
    'minecraft:item_visual': (value, context) => {
        const source = isRecord(value) ? value : {};
        return nbtCompound({
            geometryDescription: geometry(source.geometry, context),
            materialInstancesDescription: materialInstances(source.material_instances, context)
        });
    },
    'minecraft:liquid_detection': liquidDetection,
    'minecraft:material_instances': materialInstances,
    'minecraft:precipitation_interactions': (value) =>
        nbtCompound({
            precipitation_behavior: nbtString(stringAt(isRecord(value) ? value : {}, 'precipitation_behavior', 'none'))
        }),
    'minecraft:redstone_conductivity': (value) => {
        const source = isRecord(value) ? value : {};
        return nbtCompound({
            allowsWireToStepDown: nbtByte(booleanAt(source, 'allows_wire_to_step_down', true)),
            redstoneConductor: nbtByte(booleanAt(source, 'redstone_conductor', false))
        });
    },
    'minecraft:replaceable': () => nbtCompound({}),
    'minecraft:selection_box': selectionBox,
    'minecraft:support': (value) =>
        nbtCompound({ shape: nbtString(stringAt(isRecord(value) ? value : {}, 'shape', 'block')) }),
    'minecraft:transformation': transformation,

    // No vanilla data-driven block declares these, so the shapes are inferred.
    'minecraft:display_name': (value) => nbtCompound({ value: nbtString(String(value)) }),
    'minecraft:friction': (value) => nbtCompound({ value: nbtFloat(typeof value === 'number' ? value : 0.6) }),
    'minecraft:light_emission': (value) => nbtCompound({ emission: nbtByte(typeof value === 'number' ? value : 0) }),
    'minecraft:light_dampening': (value) =>
        nbtCompound({ lightLevel: nbtByte(typeof value === 'number' ? value : 15) }),
    'minecraft:placement_filter': placementFilter,

    // The four names Mojang replaced at 1.19.40, mapped onto their successors
    // so a 1.16.100 pack reaches the client the same way a current one does.
    'minecraft:destroy_time': (value) => nbtCompound({ value: nbtFloat(typeof value === 'number' ? value : 0) }),
    'minecraft:block_light_emission': (value) =>
        // The old component is a 0..1 fraction of the light scale, not a level.
        nbtCompound({ emission: nbtByte(Math.round((typeof value === 'number' ? value : 0) * 15)) }),
    'minecraft:block_light_absorption': (value) =>
        nbtCompound({ lightLevel: nbtByte(typeof value === 'number' ? value : 0) })
};

/** One component a block declared that this package neither sends nor knowingly drops. */
export interface UntranslatedComponent {
    readonly block: string;
    readonly component: string;
    /** Whether it sat inside a permutation rather than in the base component list. */
    readonly inPermutation: boolean;
}

/** Options for {@link buildBlockProperties}. */
export interface BlockPropertiesOptions {
    /**
     * The Molang version declared on every definition. By default each block declares its own,
     * the version its pack's `min_engine_version` gets, as protocol 2225's pinned Bedrock Dedicated
     * Server does: it wrote 12 for a pack at 1.21.0 and 13 for one at 1.21.100.
     */
    molangVersion?: number;
    /** Where allocation starts for a block with no `block_id`; {@link FIRST_CUSTOM_BLOCK_ID} by default. */
    firstCustomBlockId?: number;
    /**
     * Also write each tag as an empty `tag:<name>` compound inside
     * `components`, which is the form Geyser, Allay and PowerNukkitX use and
     * the form Geyser says Molang tag queries need. The captured server
     * writes only the top-level `blockTags` list, so that is the default.
     */
    tagComponents?: boolean;
    /**
     * The blocks come from packs, not from Mojang's vanilla behavior pack.
     *
     * Protocol 2225's pinned Bedrock Dedicated Server reads `internal_vanilla_data` only from its
     * own pack. Given a pack block that declared `block_id` 40000, it allocated 10001 and wrote
     * `vanilla_block_data` as `{ block_id, material: "dirt" }`, as it does for every pack
     * block. With this set, every block is numbered from
     * {@link BlockPropertiesOptions.firstCustomBlockId} and gets that compound, so a pack
     * cannot push its blocks onto a vanilla block's number or past the ones the item registry
     * can carry. Off by default, which reads each block's `internal_vanilla_data`.
     */
    fromPacks?: boolean;
}

/** The `vanilla_block_data.material` that server writes for every pack block. */
const PACK_BLOCK_MATERIAL = 'dirt';

/** What {@link buildBlockProperties} produced, and what it could not. */
export interface BlockPropertiesResult {
    /** One entry per block, ready for `StartGamePacket.blockProperties`, in input order. */
    readonly properties: readonly BlockProperty[];
    /** Components no translation covered, reported rather than dropped in silence. */
    readonly untranslated: readonly UntranslatedComponent[];
    /**
     * The `block_id` each block was declared with, by identifier: its own, or the one allocated
     * from {@link BlockPropertiesOptions.firstCustomBlockId}. Its item's number derives from it.
     */
    readonly blockIds: ReadonlyMap<string, number>;
}

/** A resolved type or a parsed document; both carry the same definition. */
export type BlockPropertySource = BlockType | BlockDefinitionDocument;

const documentOf = (source: BlockPropertySource): BlockDefinitionDocument =>
    'definition' in source ? source.definition : source;

/**
 * The `properties` list: one entry per state the block declares itself.
 *
 * A state in the `minecraft:` namespace comes from a trait rather than from
 * the block, and `traits` already describes it, so it is left out. The list's
 * element type is the state's domain: byte for a flag, int for a number and
 * string for a name.
 */
const propertyEntry = (state: BlockStateDefinition): NBTTagCompound => {
    const values = state.values.map((value) => {
        if (typeof value === 'boolean') return nbtByte(value);
        if (typeof value === 'number') return nbtInt(value);
        return nbtString(String(value));
    });

    return nbtCompound({ enum: nbtList(values), name: nbtString(state.name) });
};

/**
 * The `traits` list, each trait in the shape protocol 2225's pinned BDS sent for The Sift's slabs,
 * stairs, fences and portal:
 *
 * - `minecraft:placement_position` and `minecraft:placement_direction` name every state the trait
 *   has in `enabled_states`, as a byte that says whether the file enabled it.
 * - `minecraft:placement_direction` also carries `y_rotation_offset` as a float and
 *   `blocks_to_corner_with` as `{ name, states, tags }` compounds, both written when the file
 *   leaves them out.
 * - `minecraft:connection` writes `enabled_states` as the int 1, with `type` 0 and
 *   `update_flags` 3.
 *
 * A trait no capture shows keeps the enabled states and the file's own parameters.
 */
const traitEntry = (trait: BlockTrait): NBTTagCompound => {
    const name = nbtString(trait.name);
    const enabledFlags = (): NBTTagCompound => {
        const states = Object.keys(TRAIT_STATES[trait.name] ?? {}).sort();
        const enabled: Record<string, NbtValue> = {};
        for (const state of states)
            enabled[state.replace(/^minecraft:/, '')] = nbtByte(trait.enabledStates.includes(state));
        return nbtCompound(enabled);
    };

    if (trait.name === 'minecraft:connection') {
        return nbtCompound({ enabled_states: nbtInt(1), name, type: nbtInt(0), update_flags: nbtInt(3) });
    }
    if (trait.name === 'minecraft:placement_position') return nbtCompound({ enabled_states: enabledFlags(), name });
    if (trait.name === 'minecraft:placement_direction') {
        const corners = trait.parameters.blocks_to_corner_with;
        const offset = trait.parameters.y_rotation_offset;
        return nbtCompound({
            blocks_to_corner_with: nbtList(
                (Array.isArray(corners) ? corners : []).filter(isRecord).map((corner) =>
                    nbtCompound({
                        name: nbtString(typeof corner.name === 'string' ? corner.name : ''),
                        states: nbtCompound({}),
                        tags: nbtString(typeof corner.tags === 'string' ? corner.tags : '')
                    })
                )
            ),
            enabled_states: enabledFlags(),
            name,
            y_rotation_offset: nbtFloat(typeof offset === 'number' ? offset : 0)
        });
    }

    const enabled: Record<string, NbtValue> = {};
    for (const state of trait.enabledStates) enabled[state.replace(/^minecraft:/, '')] = nbtByte(true);
    const parameters: Record<string, NbtValue | undefined> = {};
    for (const [key, value] of Object.entries(trait.parameters)) parameters[key] = scalar(value);
    return nbtCompound({ ...parameters, enabled_states: nbtCompound(enabled), name });
};

/** `vanilla_block_data`, which is `internal_vanilla_data` with its archetype flattened. */
const vanillaBlockData = (document: BlockDefinitionDocument, blockId: number): NBTTagCompound => {
    const internal = document.description.internalVanillaData;
    const entries: Record<string, NbtValue | undefined> = { block_id: nbtInt(blockId) };

    for (const [key, value] of Object.entries(internal?.raw ?? {})) {
        if (key === 'block_id') continue;
        if (key === 'block_archetype') continue;
        entries[key] = scalar(value);
    }

    if (internal?.blockArchetype !== undefined) {
        const archetype: Record<string, NbtValue | undefined> = { type: nbtString(internal.blockArchetype) };
        for (const [key, value] of Object.entries(internal.archetypeParameters)) archetype[key] = scalar(value);
        entries.block_archetype = nbtCompound(archetype);
    }

    return nbtCompound(entries);
};

interface TranslatedComponents {
    readonly compound: NBTTagCompound;
    readonly count: number;
}

const translateComponents = (
    entries: readonly ComponentEntry[],
    tags: string[],
    report: (component: string) => void,
    tagComponents: boolean,
    context: BlockTranslationContext
): TranslatedComponents => {
    const translated: Record<string, NbtValue> = {};

    for (const entry of entries) {
        if (entry.name === 'minecraft:tags') {
            const declared = Array.isArray(entry.value) ? entry.value : [];
            for (const tag of declared) if (typeof tag === 'string') tags.push(tag);
            if (tagComponents) for (const tag of tags) translated[`tag:${tag}`] = nbtCompound({});
            continue;
        }

        const translate = BLOCK_NBT_TRANSLATIONS[entry.name];
        if (translate !== undefined) {
            const compound = translate(entry.value, context);
            if (compound !== undefined) translated[entry.name] = compound;
            continue;
        }

        if (BLOCK_SERVER_ONLY_COMPONENTS[entry.name] === undefined) report(entry.name);
    }

    return { compound: nbtCompound(translated), count: Object.keys(translated).length };
};

/**
 * Builds the `Block Properties` entries for the blocks a client has to be
 * told about.
 *
 * The caller decides which blocks those are. Every block Mojang defines in
 * the vanilla behavior pack belongs here from 1.26.50 on, and so does every
 * block a pack adds; a block the client already has built in does not.
 *
 * @param blocks - Resolved types or parsed documents, in the order they
 *   should travel.
 * @returns The entries plus the components no translation covered.
 */
export const buildBlockProperties = (
    blocks: Iterable<BlockPropertySource>,
    options: BlockPropertiesOptions = {}
): BlockPropertiesResult => {
    const tagComponents = options.tagComponents ?? false;
    let nextBlockId = options.firstCustomBlockId ?? FIRST_CUSTOM_BLOCK_ID;
    const fromPacks = options.fromPacks ?? false;

    const properties: BlockProperty[] = [];
    const untranslated: UntranslatedComponent[] = [];
    const blockIds = new Map<string, number>();

    for (const source of blocks) {
        const document = documentOf(source);
        const name = document.description.identifier;
        const context: BlockTranslationContext = { formatVersion: document.formatVersion };
        const tags: string[] = [];

        const base = translateComponents(
            document.components,
            tags,
            (component) => untranslated.push({ block: name, component, inPermutation: false }),
            tagComponents,
            context
        );

        const permutations = document.permutations.flatMap((permutation) => {
            const components = translateComponents(
                permutation.components,
                [],
                (component) => untranslated.push({ block: name, component, inPermutation: true }),
                tagComponents,
                context
            );
            // A permutation that only changed a server-side component, such as
            // the two that pick a loot table, has nothing to say to the client.
            if (components.count === 0) return [];
            return [nbtCompound({ components: components.compound, condition: nbtString(permutation.condition) })];
        });

        const menu = document.description.menuCategory;
        const states = document.description.states.filter((state) => !state.name.startsWith('minecraft:'));
        const traits = document.description.traits;
        const internal = fromPacks ? undefined : document.description.internalVanillaData;
        const blockId = internal?.blockId ?? nextBlockId++;
        blockIds.set(name, blockId);

        const definition = nbtCompound({
            // In name order, as protocol 2225's pinned BDS sent The Sift's stairs' and fences'
            // tags.
            blockTags: tags.length > 0 ? nbtList(tags.toSorted().map(nbtString)) : undefined,
            // A block with no client-side component has no compound at all, as protocol 2225's
            // pinned BDS sends it.
            components: base.count > 0 ? base.compound : undefined,
            menu_category: nbtCompound({
                category: nbtString(menu?.category ?? DEFAULT_MENU_CATEGORY),
                group: nbtString(menu?.group ?? ''),
                is_hidden_in_commands: nbtByte(menu?.hiddenInCommands ?? false)
            }),
            molangVersion: nbtInt(options.molangVersion ?? document.molangVersion),
            permutations: permutations.length > 0 ? nbtList(permutations) : undefined,
            properties: states.length > 0 ? nbtList(states.map(propertyEntry)) : undefined,
            traits: traits.length > 0 ? nbtList(traits.map(traitEntry)) : undefined,
            vanilla_block_data: fromPacks
                ? nbtCompound({ block_id: nbtInt(blockId), material: nbtString(PACK_BLOCK_MATERIAL) })
                : vanillaBlockData(document, blockId)
        });

        properties.push({ name, definition: writeNetworkNbt(definition) });
    }

    return { properties, untranslated, blockIds };
};
