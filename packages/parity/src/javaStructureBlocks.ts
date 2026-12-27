import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PARITY_JAVA_RELEASE } from './javaRelease.ts';
import { javaStructureBlocksPath } from './references.ts';

/** A box of blocks, both corners inclusive, as `[minX, minY, minZ, maxX, maxY, maxZ]`. */
export type BlockBox = readonly [number, number, number, number, number, number];

/** One structure start whose blocks Java placed, captured from Java's own saved chunks. */
export interface CapturedStructure {
    readonly structure: string;
    /** `minecraft:overworld` or `minecraft:the_nether`. */
    readonly dimension: string;
    readonly chunkX: number;
    readonly chunkZ: number;
    /** The piece boxes the capture read, from this server's layout of the same start. */
    readonly pieces: readonly BlockBox[];
    /** Java block states, as `name[key=value,...]` with the keys in alphabetical order. */
    readonly palette: readonly string[];
    /**
     * The blocks inside {@link pieces} that are not natural terrain, as pairs: the gap from the
     * previous block's position in the order {@link positionsOf} walks, then the palette index.
     */
    readonly blocks: readonly number[];
}

/**
 * The blocks Java's own generator placed for a handful of structure starts, for one seed.
 * `scripts/capture-java-structure-blocks.ts` writes it.
 */
export interface JavaStructureBlocks {
    readonly provenance: {
        readonly edition: 'java';
        readonly version: string;
        readonly seed: number;
        /** The command that wrote the file. */
        readonly source: string;
    };
    readonly structures: readonly CapturedStructure[];
}

/**
 * The structures the capture reads, each at the Java start nearest the origin.
 *
 * The surface structures a player walks into, the ones whose blocks follow the ground: the five
 * villages with their streets and farms, the outpost, two camps, the scattered temples, the
 * ruins and the wrecks. The large underground ones are left out for their size.
 */
export const CAPTURED_OVERWORLD_STRUCTURES = [
    'minecraft:village_plains',
    'minecraft:village_desert',
    'minecraft:village_savanna',
    'minecraft:village_snowy',
    'minecraft:village_taiga',
    'minecraft:pillager_outpost',
    'minecraft:abandoned_camp_forest',
    'minecraft:abandoned_camp_taiga',
    'minecraft:desert_pyramid',
    'minecraft:jungle_pyramid',
    'minecraft:swamp_hut',
    'minecraft:igloo',
    'minecraft:ruined_portal',
    'minecraft:ruined_portal_ocean',
    'minecraft:shipwreck',
    'minecraft:trail_ruins',
    'minecraft:ocean_ruin_cold',
    'minecraft:ocean_ruin_warm'
] as const;

/** How many Nether fossils nearest the origin the capture reads. */
export const CAPTURED_NETHER_FOSSILS = 3;

/**
 * Whether a block is terrain or growth rather than something a structure put there.
 *
 * The capture keeps only the other blocks, and the comparison sorts both sides by this, so it
 * reads Java identifiers. A structure that places one of these, such as the sand a desert
 * pyramid is built of, is still compared wherever the two sides disagree about the block being
 * one of these at all.
 */
const isNaturalJavaBlock = (name: string): boolean => NATURAL.has(name) || NATURAL_PATTERN.test(name);

/**
 * The natural blocks an Overworld ruined portal spreads and drips around itself, which are its
 * own blocks there rather than terrain.
 */
const PORTAL_SPREAD: ReadonlySet<string> = new Set(['minecraft:netherrack', 'minecraft:magma_block']);

/**
 * Whether a block is terrain for one captured structure: {@link isNaturalJavaBlock}, except for
 * the netherrack and magma an Overworld ruined portal places, which are compared like any block
 * a structure places. In the Nether they are the terrain itself.
 */
export const isTerrainFor =
    (structure: string, dimension: string) =>
    (name: string): boolean =>
        isNaturalJavaBlock(name) &&
        !(
            dimension === 'minecraft:overworld' &&
            structure.startsWith('minecraft:ruined_portal') &&
            PORTAL_SPREAD.has(name)
        );

const NATURAL = new Set(
    [
        'air',
        'cave_air',
        'void_air',
        'bedrock',
        'stone',
        'deepslate',
        'tuff',
        'granite',
        'diorite',
        'andesite',
        'calcite',
        'dirt',
        'coarse_dirt',
        'rooted_dirt',
        'podzol',
        'mycelium',
        'grass_block',
        'mud',
        'clay',
        'gravel',
        'sand',
        'red_sand',
        'sandstone',
        'red_sandstone',
        'terracotta',
        'water',
        'lava',
        'ice',
        'packed_ice',
        'blue_ice',
        'snow',
        'snow_block',
        'powder_snow',
        'short_grass',
        'tall_grass',
        'fern',
        'large_fern',
        'dead_bush',
        'bush',
        'firefly_bush',
        'short_dry_grass',
        'tall_dry_grass',
        'leaf_litter',
        'seagrass',
        'tall_seagrass',
        'kelp',
        'kelp_plant',
        'sugar_cane',
        'cactus',
        'lily_pad',
        'vine',
        'glow_lichen',
        'moss_block',
        'moss_carpet',
        'sweet_berry_bush',
        'brown_mushroom',
        'red_mushroom',
        'pumpkin',
        'melon',
        'bamboo',
        'cocoa',
        'pointed_dripstone',
        'dripstone_block',
        'magma_block',
        'sulfur',
        'potent_sulfur',
        'sulfur_spike',
        'cinnabar',
        'bubble_column',
        'netherrack',
        'soul_sand',
        'soul_soil',
        'basalt',
        'blackstone',
        'gravel',
        'glowstone',
        'crimson_nylium',
        'warped_nylium',
        'crimson_roots',
        'warped_roots',
        'nether_sprouts',
        'crimson_fungus',
        'warped_fungus',
        'weeping_vines',
        'weeping_vines_plant',
        'twisting_vines',
        'twisting_vines_plant',
        'nether_wart_block',
        'warped_wart_block',
        'shroomlight',
        'crimson_stem',
        'warped_stem',
        'fire',
        'soul_fire',
        'pale_moss_block',
        'pale_moss_carpet',
        'pale_hanging_moss',
        'cactus_flower',
        'wildflowers',
        'pink_petals',
        'spore_blossom',
        'hanging_roots',
        'azalea',
        'flowering_azalea',
        'big_dripleaf',
        'big_dripleaf_stem',
        'small_dripleaf',
        'sea_pickle',
        'brain_coral_block',
        'bubble_coral_block',
        'fire_coral_block',
        'horn_coral_block',
        'tube_coral_block'
    ].map((name) => `minecraft:${name}`)
);

/** Families of natural blocks: ores, leaves, flowers, coral, terracotta colors and the rest. */
const NATURAL_PATTERN =
    /^minecraft:(.+_ore|.+_leaves|.+_terracotta|.+_coral(_fan|_wall_fan)?|dandelion|poppy|blue_orchid|allium|azure_bluet|.+_tulip|oxeye_daisy|cornflower|lily_of_the_valley|sunflower|lilac|rose_bush|peony|torchflower|pitcher_plant|open_eyeblossom|closed_eyeblossom|.+_mushroom_block|mushroom_stem|amethyst_block|budding_amethyst|.+_amethyst_bud|amethyst_cluster|raw_.+_block)$/;

/** The key a Java state is stored under: its name, and its properties in alphabetical order. */
export const javaStateKey = (name: string, properties: Readonly<Record<string, string>> = {}): string => {
    const keys = Object.keys(properties).sort();
    return keys.length === 0 ? name : `${name}[${keys.map((key) => `${key}=${properties[key]}`).join(',')}]`;
};

/** Reads a {@link javaStateKey} back into a name and properties. */
export const parseJavaStateKey = (key: string): { name: string; properties: Record<string, string> } => {
    const open = key.indexOf('[');
    if (open < 0) return { name: key, properties: {} };
    const properties: Record<string, string> = {};
    for (const pair of key.slice(open + 1, -1).split(',')) {
        const equals = pair.indexOf('=');
        properties[pair.slice(0, equals)] = pair.slice(equals + 1);
    }
    return { name: key.slice(0, open), properties };
};

/**
 * Whether a chunk the Java server saved is fully generated, which is what the capture reads.
 * 26.4 writes the status as `status`, where 26.3 wrote `Status`.
 * @param chunk - The chunk's root compound, as the region file holds it.
 */
export const isFullChunk = (chunk: Readonly<Record<string, unknown>>): boolean =>
    (chunk.status ?? chunk.Status) === 'minecraft:full';

/**
 * Every position inside a structure's piece boxes, each once, in one fixed order: by y, then z,
 * then x, the order the capture's gaps count in.
 */
export const positionsOf = (pieces: readonly BlockBox[]): Array<readonly [number, number, number]> => {
    const seen = new Set<string>();
    const positions: Array<readonly [number, number, number]> = [];
    for (const [minX, minY, minZ, maxX, maxY, maxZ] of pieces) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                for (let x = minX; x <= maxX; x++) {
                    const key = `${x},${y},${z}`;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    positions.push([x, y, z]);
                }
            }
        }
    }
    return positions.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
};

/** A captured structure's blocks by position, as `x,y,z` to a Java state key. */
export const capturedBlocksOf = (structure: CapturedStructure): Map<string, string> => {
    const positions = positionsOf(structure.pieces);
    const blocks = new Map<string, string>();
    let at = -1;
    for (let index = 0; index < structure.blocks.length; index += 2) {
        at += structure.blocks[index]!;
        const position = positions[at]!;
        blocks.set(position.join(','), structure.palette[structure.blocks[index + 1]!]!);
    }
    return blocks;
};

/** Reads the committed capture for the release the run plays. */
export const loadJavaStructureBlocks = (release: string = PARITY_JAVA_RELEASE): JavaStructureBlocks =>
    // Parsed JSON boundary; the capture script is the file's only writer.
    JSON.parse(
        readFileSync(join(import.meta.dirname, '..', '..', '..', javaStructureBlocksPath(release)), 'utf-8')
    ) as JavaStructureBlocks;
