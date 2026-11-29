import type { BedrockBlockProperties } from '@jsprismarine/mapping';

import { behaviorFor } from './families';
import { bedrockBlockDisplayNameOf } from './displayNames';
import containerOpenSounds from './tables/containerOpenSounds.json';
import vanillaRedstoneConductivity from './tables/vanillaRedstoneConductivity.json';
import vanillaBlockTags from './tables/vanillaBlockTags.json';
import {
    bedrockCollisionDefaultBoxesOf,
    bedrockCollisionPermutationsOf,
    bedrockHasCollisionOf,
    BLOCKS_WITHOUT_CAPTURED_GEOMETRY,
    bedrockStaticCollisionBoxesOf
} from './geometry';
import { BlocksErrors } from '@jsprismarine/errors/blocks';

const BEDROCK_BLOCK_TAGS = new Map(Object.entries(vanillaBlockTags));
const VANILLA_REDSTONE_CONDUCTIVITY = new Map(Object.entries(vanillaRedstoneConductivity));

/**
 * Where the generator reads a block's properties from.
 *
 * The generator takes this rather than importing `@jsprismarine/mapping`
 * directly so the package script can run under plain `node`, which cannot
 * load that package's JSON table without an import attribute. The
 * mapping-backed source is {@link JAVA_BLOCK_PROPERTIES}, and the overlay
 * test checks that the two agree file for file.
 */
export interface BlockPropertySource {
    /** Identifiers no Java block state maps onto, which take the fallback. */
    readonly bedrockOnly: ReadonlySet<string>;
    /** The Java-sourced row for one block, or undefined for a Bedrock-only one. */
    propertiesOf(identifier: string): BedrockBlockProperties | undefined;
    /**
     * The per-state overrides of that row, keyed by the Bedrock state values each applies to, such
     * as a lit candle's light. Undefined when every state takes the row.
     */
    stateOverridesOf?(identifier: string): Readonly<Record<string, Partial<BedrockBlockProperties>>> | undefined;
}

/**
 * A `query.block_state` condition matching a state key such as `candles=1,lit=1`: a number as a
 * number, which is how the palette holds booleans too, and anything else as a string.
 */
const stateKeyCondition = (stateKey: string): string =>
    stateKey
        .split(',')
        .map((pair) => {
            const separator = pair.indexOf('=');
            const value = pair.slice(separator + 1);
            const literal = /^-?\d+$/.test(value) ? value : `'${value}'`;
            return `(query.block_state('${pair.slice(0, separator)}') == ${literal})`;
        })
        .join(' && ');

/** The pack identifier the overlay declares, which is also its folder name. */
export const OVERLAY_PACK_NAME = 'jsprismarine_vanilla';

/** The `format_version` every overlay block file declares. */
export const OVERLAY_FORMAT_VERSION = '1.26.20';

/** Mojang's `minecraft:friction` caps here, so the component is clamped to it. */
export const BEDROCK_FRICTION_CAP = 0.9;

/**
 * The properties a Bedrock-only block takes, since no Java block state maps
 * onto it and `@jsprismarine/mapping` publishes no row for it.
 *
 * The values are the engine's defaults for a plain full cube that breaks
 * instantly. Every block that takes them is listed in the generated
 * `exceptions.json` with a reason, so the fallback is reviewed rather than
 * silent.
 */
export const BEDROCK_ONLY_FALLBACK: BedrockBlockProperties = {
    hardness: 0,
    blastResistance: 0,
    friction: 0.6,
    speedFactor: 1,
    jumpFactor: 1,
    bounceRestitution: 0,
    fallDistanceReduction: 0,
    lightEmission: 0,
    lightDampening: 15,
    requiresCorrectTool: false,
    randomTick: false,
    pushReaction: 'push_pull',
    igniteOdds: 0,
    burnOdds: 0,
    mapColor: 'none'
};

/** Why one Bedrock-only block has no Java row, by the group it belongs to. */
const EXCEPTION_REASONS: readonly { readonly reason: string; readonly matches: (name: string) => boolean }[] = [
    {
        reason: 'Education Edition chemistry, which Java Edition has no equivalent of',
        matches: (name) =>
            name.startsWith('element_') ||
            name.startsWith('hard_') ||
            name.startsWith('colored_torch_') ||
            [
                'element_constructor',
                'compound_creator',
                'lab_table',
                'material_reducer',
                'chemical_heat',
                'underwater_torch',
                'underwater_tnt'
            ].includes(name)
    },
    {
        reason: 'a Bedrock world-editing block with no Java counterpart',
        matches: (name) => ['allow', 'deny', 'border_block', 'camera', 'chalkboard'].includes(name)
    },
    {
        reason: 'a deprecated palette entry the game keeps for old worlds',
        matches: (name) =>
            name.startsWith('deprecated_') ||
            ['glowingobsidian', 'netherreactor', 'reserved6', 'info_update', 'info_update2', 'stonecutter'].includes(
                name
            )
    },
    {
        reason: 'an entity in Java Edition rather than a block',
        matches: (name) => ['frame', 'glow_frame'].includes(name)
    },
    {
        reason: 'an engine-internal block the player never places',
        matches: (name) => ['client_request_placeholder_block', 'invisible_bedrock'].includes(name)
    },
    {
        reason: 'added by Bedrock 1.26.60, after the pinned Java release',
        matches: (name) => ['disc_press', 'ice_crystal', 'icicle'].includes(name)
    }
];

/** How Java's push reaction is written in Bedrock's `Movement Type` enum. */
const MOVEMENT_TYPES: Readonly<Record<string, string>> = {
    push_pull: 'push_pull',
    push: 'push',
    popped: 'popped',
    immoveable: 'immovable'
};

/** One file of the generated overlay pack. */
export interface OverlayFile {
    /** The pack-relative path, with `/` separators. */
    readonly path: string;
    /** The file's text, newline terminated. */
    readonly content: string;
}

/** One block that took {@link BEDROCK_ONLY_FALLBACK} instead of a Java row. */
export interface OverlayException {
    readonly identifier: string;
    readonly behavior: string;
    readonly reason: string;
}

/** One block whose Java friction does not fit Mojang's `minecraft:friction` range. */
export interface FrictionClamp {
    readonly identifier: string;
    /** The Java value, which `jsprismarine:block_properties` keeps. */
    readonly javaFriction: number;
    /** What `minecraft:friction` was written as. */
    readonly clampedTo: number;
}

/** What {@link generateVanillaOverlay} produced. */
export interface OverlayPack {
    /** Every file, `manifest.json` first, then one per block, then the reports. */
    readonly files: readonly OverlayFile[];
    /** The Bedrock-only blocks, in palette order. */
    readonly exceptions: readonly OverlayException[];
    /** The blocks whose Java friction Mojang's component cannot hold. */
    readonly frictionClamps: readonly FrictionClamp[];
    /** Blocks whose captured Bedrock states never have collision geometry. */
    readonly nonCollidingBlocks: readonly string[];
    /** Blocks whose collision shape changes across their vanilla states. */
    readonly collisionPermutationBlockCount: number;
    /** Collision shape overrides emitted across all state-varying blocks. */
    readonly collisionPermutationCount: number;
    /** How many blocks received their captured Bedrock display name. */
    readonly displayNameCount: number;
    /** Blocks whose fixed partial collision shape was written as a component. */
    readonly collisionShapeCount: number;
    /** How many blocks each behavior family claimed, highest first. */
    readonly behaviorCounts: Readonly<Record<string, number>>;
}

const reasonFor = (identifier: string): string => {
    const name = identifier.replace(/^[^:]*:/, '');
    return (
        EXCEPTION_REASONS.find((group) => group.matches(name))?.reason ??
        'no Java block state maps onto it and no group explains why'
    );
};

const fileNameFor = (identifier: string): string => `${identifier.replace(/^[^:]*:/, '')}.block.json`;

/**
 * Serializes one file the way Prettier would, so the committed pack passes
 * `prettier --check` without a second pass: four-space indent, every object
 * expanded, and an array inlined when the whole line fits the 120-column
 * width the repository's Prettier configuration sets.
 */
const render = (value: unknown, column: number, indent: string): string => {
    if (Array.isArray(value)) {
        if (value.length === 0) return '[]';
        const inline = `[${value.map((item) => render(item, 0, '')).join(', ')}]`;
        if (!inline.includes('\n') && column + inline.length <= PRINT_WIDTH) return inline;
        const inner = `${indent}    `;
        return `[\n${value.map((item) => `${inner}${render(item, inner.length, inner)}`).join(',\n')}\n${indent}]`;
    }

    if (typeof value === 'object' && value !== null) {
        const entries = Object.entries(value).filter(([, member]) => member !== undefined);
        if (entries.length === 0) return '{}';
        const inner = `${indent}    `;
        const lines = entries.map(([key, member]) => {
            const prefix = `${inner}${JSON.stringify(key)}: `;
            return `${prefix}${render(member, prefix.length, inner)}`;
        });
        return `{\n${lines.join(',\n')}\n${indent}}`;
    }

    return JSON.stringify(value);
};

/** The `printWidth` the repository's Prettier configuration sets. */
const PRINT_WIDTH = 120;

const json = (value: unknown): string => `${render(value, 0, '')}\n`;

/** The collision-box component for captured normalized cell boxes. */
const collisionComponentFor = (boxes: readonly (readonly [number, number, number, number, number, number])[]) => {
    if (boxes.length === 0) return false;
    if (boxes.length > 16) throw new BlocksErrors.TooManyCollisionBoxes({ boxesCount: boxes.length });

    const components = boxes.map(([minX, minY, minZ, maxX, maxY, maxZ]) => ({
        origin: [minX * 16 - 8, minY * 16, minZ * 16 - 8],
        size: [(maxX - minX) * 16, (maxY - minY) * 16, (maxZ - minZ) * 16]
    }));
    return components.length === 1 ? components[0] : components;
};

/** Whether the captured shape is the component's implicit full cube. */
const isFullCube = (boxes: readonly (readonly [number, number, number, number, number, number])[]): boolean =>
    boxes.length === 1 && boxes[0]!.every((coordinate, index) => coordinate === [0, 0, 0, 1, 1, 1][index]);

/**
 * Builds the `jsprismarine_vanilla` overlay: a Bedrock behavior pack that
 * declares one block definition for every block in the palette.
 *
 * The Bedrock-expressible properties become real Bedrock components with the
 * values `bedrockBlockPropertiesOf` publishes. The rest go in
 * `jsprismarine:block_properties`, this project's own component, because
 * Bedrock's grammar has no field for them: friction above 0.9, random
 * ticking, the correct-tool requirement, and the piston reaction at Java's
 * precision. The behavior family comes from the identifier, which is the same
 * mechanism as Mojang's `block_archetype` and produces the same names for the
 * families Mojang already named.
 *
 * @param properties - Where each block's Java-sourced row comes from.
 * @param identifiers - Every block to declare, such as the identifiers of
 *   `vanillaBlockPalette().entries`. The output order follows this list.
 * @returns Every file to write, plus the reviewed exception list and the
 *   friction clamps.
 */
export const generateVanillaOverlay = (
    properties: BlockPropertySource,
    identifiers: readonly string[]
): OverlayPack => {
    const files: OverlayFile[] = [];
    const exceptions: OverlayException[] = [];
    const frictionClamps: FrictionClamp[] = [];
    const nonCollidingBlocks: string[] = [];
    const collisionShapeBlocks: string[] = [];
    let collisionPermutationBlockCount = 0;
    let collisionPermutationCount = 0;
    const behaviorCounts = new Map<string, number>();

    files.push({
        path: 'manifest.json',
        content: json({
            format_version: 2,
            header: {
                name: 'JSPrismarine vanilla overlay',
                description:
                    'Generated by @jsprismarine/blocks. One block definition per palette block, with the Java-sourced property table behind it.',
                uuid: '2b0f8f2e-9a4c-4c1a-9f0b-4f2d1c6a7e10',
                version: [0, 1, 0],
                min_engine_version: [1, 26, 50]
            },
            modules: [{ type: 'data', uuid: 'a6b1f0c3-5d47-4f93-8a21-0c6e9d3b5172', version: [0, 1, 0] }]
        })
    });

    for (const identifier of identifiers) {
        const bedrockOnly = properties.bedrockOnly.has(identifier);
        const row = properties.propertiesOf(identifier) ?? BEDROCK_ONLY_FALLBACK;
        // Java's `PistonBaseBlock.isPushable` refuses a block that never breaks (bedrock, an end
        // portal frame, a light block) whatever its push reaction says.
        const movement = row.hardness < 0 ? 'immovable' : (MOVEMENT_TYPES[row.pushReaction] ?? 'push_pull');
        const behavior = behaviorFor(identifier);
        behaviorCounts.set(behavior, (behaviorCounts.get(behavior) ?? 0) + 1);

        if (bedrockOnly) exceptions.push({ identifier, behavior, reason: reasonFor(identifier) });

        const friction = Math.min(row.friction, BEDROCK_FRICTION_CAP);
        if (friction !== row.friction) {
            frictionClamps.push({ identifier, javaFriction: row.friction, clampedTo: friction });
        }

        const components: Record<string, unknown> = {
            'minecraft:destructible_by_mining': row.hardness < 0 ? false : { seconds_to_destroy: row.hardness },
            'minecraft:destructible_by_explosion': { explosion_resistance: row.blastResistance },
            'minecraft:friction': friction,
            'minecraft:light_emission': row.lightEmission,
            'minecraft:light_dampening': row.lightDampening,
            'minecraft:movable': { movement_type: movement }
        };
        const permutations: { condition: string; components: Record<string, unknown> }[] = [];

        const displayName = bedrockBlockDisplayNameOf(identifier);
        if (displayName === undefined) throw new BlocksErrors.MissingDisplayName({ identifier });
        components['minecraft:display_name'] = displayName;

        const tags = BEDROCK_BLOCK_TAGS.get(identifier);
        if (tags !== undefined) components['minecraft:tags'] = tags;

        const redstoneConductor = VANILLA_REDSTONE_CONDUCTIVITY.get(identifier);
        if (redstoneConductor !== undefined) {
            components['minecraft:redstone_conductivity'] = { redstone_conductor: redstoneConductor };
        }

        if (row.igniteOdds > 0 || row.burnOdds > 0) {
            components['minecraft:flammable'] = {
                catch_chance_modifier: row.igniteOdds,
                destroy_chance_modifier: row.burnOdds
            };
        }

        const hasCollision = bedrockHasCollisionOf(identifier);
        if (hasCollision === undefined && !BLOCKS_WITHOUT_CAPTURED_GEOMETRY.has(identifier))
            throw new BlocksErrors.MissingCollisionGeometry({ identifier });
        // A block without a row keeps the default component, which is a full cube.
        if (hasCollision === false) {
            components['minecraft:collision_box'] = false;
            nonCollidingBlocks.push(identifier);
        } else if (hasCollision === true) {
            const boxes = bedrockStaticCollisionBoxesOf(identifier);
            if (boxes !== undefined) {
                components['minecraft:collision_box'] = collisionComponentFor(boxes);
                collisionShapeBlocks.push(identifier);
            }

            const defaultBoxes = bedrockCollisionDefaultBoxesOf(identifier);
            if (defaultBoxes !== undefined && !isFullCube(defaultBoxes)) {
                components['minecraft:collision_box'] = collisionComponentFor(defaultBoxes);
            }

            for (const permutation of bedrockCollisionPermutationsOf(identifier)) {
                permutations.push({
                    condition: permutation.condition,
                    components: { 'minecraft:collision_box': collisionComponentFor(permutation.boxes) }
                });
            }
            if (permutations.length > 0) {
                collisionPermutationBlockCount += 1;
                collisionPermutationCount += permutations.length;
            }
        }

        // A state that lights differently from its block, such as a lit candle or an unlit
        // campfire, carries its own level, and one that lets light through differently, such as a
        // full snow layer or a live sea pickle, its own dampening. The light engine reads both
        // per state.
        for (const [stateKey, override] of Object.entries(properties.stateOverridesOf?.(identifier) ?? {})) {
            const light: Record<string, number> = {};
            if (override.lightEmission !== undefined) light['minecraft:light_emission'] = override.lightEmission;
            if (override.lightDampening !== undefined) light['minecraft:light_dampening'] = override.lightDampening;
            if (Object.keys(light).length === 0) continue;
            permutations.push({ condition: stateKeyCondition(stateKey), components: light });
        }

        components['jsprismarine:behavior'] = behavior;
        components['jsprismarine:block_properties'] = {
            friction: row.friction,
            // Only honey, soul sand, slime, the beds and the shelf mushroom move a body
            // differently, so the component's defaults stand for everything else.
            ...(row.speedFactor === 1 ? {} : { speed_factor: row.speedFactor }),
            ...(row.jumpFactor === 1 ? {} : { jump_factor: row.jumpFactor }),
            ...(row.bounceRestitution === 0 ? {} : { bounce_restitution: row.bounceRestitution }),
            ...(row.fallDistanceReduction === 0 ? {} : { fall_distance_reduction: row.fallDistanceReduction }),
            random_tick: row.randomTick,
            requires_correct_tool: row.requiresCorrectTool,
            push_reaction: movement,
            source: bedrockOnly ? 'fallback' : 'java'
        };

        const openSound =
            containerOpenSounds.blocks.find((entry) => entry.identifier === identifier)?.sound ??
            containerOpenSounds.behaviors.find((entry) => entry.behavior === behavior)?.sound;
        if (openSound !== undefined) components['jsprismarine:container_open_sound'] = openSound;

        files.push({
            path: `blocks/${fileNameFor(identifier)}`,
            content: json({
                format_version: OVERLAY_FORMAT_VERSION,
                'minecraft:block': {
                    description: { identifier },
                    components,
                    permutations: permutations.length > 0 ? permutations : undefined
                }
            })
        });
    }

    const counts = Object.fromEntries([...behaviorCounts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));

    files.push({
        path: 'exceptions.json',
        content: json({
            $comment:
                'Palette blocks no Java block state maps onto. Each takes BEDROCK_ONLY_FALLBACK from @jsprismarine/blocks and is reviewed here rather than defaulted silently.',
            count: exceptions.length,
            blocks: exceptions
        })
    });

    files.push({
        path: 'report.json',
        content: json({
            $comment:
                'Generated beside the pack by `pnpm --filter @jsprismarine/blocks run generate:overlay`. Not read at runtime.',
            blockCount: identifiers.length,
            displayNameCount: identifiers.length,
            collisionShapeCount: collisionShapeBlocks.length,
            collisionPermutationBlockCount,
            collisionPermutationCount,
            exceptionCount: exceptions.length,
            frictionClamps,
            nonCollidingBlocks,
            behaviorCounts: counts
        })
    });

    return {
        files,
        exceptions,
        frictionClamps,
        nonCollidingBlocks,
        displayNameCount: identifiers.length,
        collisionShapeCount: collisionShapeBlocks.length,
        collisionPermutationBlockCount,
        collisionPermutationCount,
        behaviorCounts: counts
    };
};
