/**
 * The columns of a world as a map reads them: the inner loop of Java 26.3's `MapItem.update`.
 *
 * A column is read from the top of its highest block down to the first block with a map color.
 * When that block holds a fluid, the fluid blocks under it are counted as the water's depth, and
 * the column is drawn as the fluid unless the block's top face is sturdy, as Java's
 * `getCorrectStateForFluidBlock` decides: seagrass and a waterlogged stair are drawn as water, a
 * waterlogged full block as itself. Bedrock keeps a waterlogged block's water in the second
 * storage layer, which is read for the fluid.
 *
 * Bedrock has one bed where Java has sixteen and keeps its color in the bed's block entity, so a
 * bed's foot, which Java draws in its dye's color, is colored from the block entity.
 */
import { hasSturdyTopFace } from '@jsprismarine/engine-systems';
import {
    BLOCK_PROPERTY_VERSIONS,
    bedrockBlockPropertiesOf,
    bedrockBlockEntityDyeIndexOf,
    bedrockBlockStateToJava,
    blockPropertiesOfRelease,
    javaBlockFluidKindOf,
    javaBlockOfBedrockDyeIndex,
    javaBlockStateToBedrock,
    javaDyeColorAt
} from '@jsprismarine/mapping';
import type { BedrockBlockProperties, JavaBlockFluidKind, ReleaseBlockProperties } from '@jsprismarine/mapping';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../block/state/BlockStateSchema';
import { Bed } from '../blockentity/BlockEntities';
import type Chunk from './chunk/Chunk';
import { MapColors, mapColorIdOf } from './mapColors';
import type { MapColumn, MapTerrain } from './mapRender';

/** What a map needs to know of one block state. */
interface MapBlockFacts {
    readonly colorId: number;
    /** The color of the block holding water, which Java changes for the barrier and the light block. */
    readonly waterloggedColorId: number;
    readonly fluid: JavaBlockFluidKind;
    readonly sturdyTop: boolean;
    /**
     * The color for each index a bed's block entity can hold, when the state is drawn in its
     * dye's color: a bed's foot. Bedrock's one bed stands for Java's sixteen.
     */
    readonly dyeColorIds?: readonly number[];
}

/** The color a fluid is drawn with, its legacy block's: water's, and lava's, which is fire. */
const FLUID_COLORS: Readonly<Record<Exclude<JavaBlockFluidKind, 'empty'>, number>> = {
    water: MapColors.water.id,
    lava: MapColors.fire.id
};

/** Java draws a column with nothing in it down to the floor as bedrock. */
const FLOOR_COLOR = mapColorIdOf(bedrockBlockPropertiesOf('minecraft:bedrock')?.mapColor ?? 'none');

const NOTHING: MapBlockFacts = {
    colorId: MapColors.none.id,
    waterloggedColorId: MapColors.none.id,
    fluid: 'empty',
    sturdyTop: false
};

/** The dye words longest first, so `light_blue_bed` reads as light blue rather than blue. */
const DYE_WORDS = Array.from({ length: 16 }, (_, index) => javaDyeColorAt(index))
    .filter((dye) => dye !== undefined)
    .sort((a, b) => b.length - a.length);

/** The dye a Java block is named for, such as `red` for `minecraft:red_bed`. */
const dyeOf = (javaBlock: string): string | undefined =>
    DYE_WORDS.find((dye) => javaBlock.startsWith(`minecraft:${dye}_`));

/** The map color of a dye in a release: its concrete's, which Java registers with the dye's own map color. */
const dyeColorOf = (table: ReleaseBlockProperties, dye: string): string | undefined => {
    const mapped = javaBlockStateToBedrock(`minecraft:${dye}_concrete`);
    if (mapped.kind !== 'mapped') return undefined;
    const { name, states } = mapped.bedrock;
    return (table.propertiesOf(name, states) ?? bedrockBlockPropertiesOf(name, states))?.mapColor;
};

/**
 * The colors a block state takes by the dye index its block entity holds, or undefined when the
 * state's color does not come from its dye.
 *
 * Bedrock's `bed` stands for Java's sixteen beds, and the table holds the color of the one the
 * state maps onto. A state whose color is that bed's dye color, its foot, is drawn in the dye the
 * block entity names; its head is wool whatever the dye.
 */
const dyeColorIdsOf = (
    table: ReleaseBlockProperties,
    name: string,
    javaBlock: string,
    properties: BedrockBlockProperties | undefined
): readonly number[] | undefined => {
    if (properties === undefined || bedrockBlockEntityDyeIndexOf(javaBlock, name) === undefined) return undefined;
    const dye = dyeOf(javaBlock);
    if (dye === undefined || dyeColorOf(table, dye) !== properties.mapColor) return undefined;

    return Array.from({ length: 16 }, (_, index) => {
        const indexDye = dyeOf(javaBlockOfBedrockDyeIndex(name, index) ?? '');
        return mapColorIdOf((indexDye === undefined ? undefined : dyeColorOf(table, indexDye)) ?? properties.mapColor);
    });
};

let factsRevision = -1;
/** Each Java release's map facts by runtime id, since a release can color a block state another way. */
const factsByRelease = new Map<string, Map<number, MapBlockFacts>>();

/**
 * The map facts of one Java release, by runtime id, kept until a plugin registers a block schema.
 *
 * A block the release's table has no row for is read from the default release's table. The
 * server speaks one Bedrock palette whatever release it runs, so an older release's table lacks
 * the blocks newer Bedrock versions added, such as snow bricks in a 26.3 world, and they would
 * otherwise draw as see-through.
 *
 * @throws {MappingErrors.NoBlockPropertyTable} When the release has no block property table.
 */
const factsOfRelease = (release: string): ((runtimeId: number) => MapBlockFacts) => {
    const revision = BlockStateSchemas.getRevision();
    if (revision !== factsRevision) {
        factsByRelease.clear();
        factsRevision = revision;
    }
    const table = blockPropertiesOfRelease(release);
    let factsByRuntimeId = factsByRelease.get(release);
    if (factsByRuntimeId === undefined) {
        factsByRuntimeId = new Map();
        factsByRelease.set(release, factsByRuntimeId);
    }
    const facts = factsByRuntimeId;

    return (runtimeId) => {
        const cached = facts.get(runtimeId);
        if (cached !== undefined) return cached;

        const state = BlockRuntimeIds.getState(runtimeId);
        let found = NOTHING;
        if (state !== null) {
            const mapped = bedrockBlockStateToJava(state.name, state.properties);
            const properties =
                table.propertiesOf(state.name, state.properties) ??
                bedrockBlockPropertiesOf(state.name, state.properties);
            const colorId = mapColorIdOf(properties?.mapColor ?? 'none');
            const dyeColorIds =
                mapped.kind === 'mapped' ? dyeColorIdsOf(table, state.name, mapped.java.name, properties) : undefined;
            found = {
                colorId,
                waterloggedColorId:
                    properties?.waterloggedMapColor === undefined
                        ? colorId
                        : mapColorIdOf(properties.waterloggedMapColor),
                fluid: mapped.kind === 'mapped' ? javaBlockFluidKindOf(mapped.java) : 'empty',
                sturdyTop: hasSturdyTopFace({ name: state.name, states: state.properties }),
                ...(dyeColorIds === undefined ? {} : { dyeColorIds })
            };
        }
        facts.set(runtimeId, found);
        return found;
    };
};

/** The world a map is drawn from. */
export interface MapWorld {
    getLoadedChunk(chunkX: number, chunkZ: number): Chunk | null;
    getDimension(): { readonly minY: number; readonly java: { readonly hasCeiling: boolean } };
}

/**
 * A world's loaded chunks as a map reads them.
 *
 * @param world - The world the map is drawn from.
 * @param release - The Java release the world runs, whose map colors the map draws, such as the
 *   level's `getJavaTarget().release`. Left out, the default release's. The terrain reads the block
 *   schemas registered when it is made.
 * @throws {MappingErrors.NoBlockPropertyTable} When the release has no block property table.
 */
export const mapTerrainOf = (world: MapWorld, release: string = BLOCK_PROPERTY_VERSIONS.javaVersion): MapTerrain => {
    const factsOf = factsOfRelease(release);
    const dimension = world.getDimension();
    const minY = dimension.minY;
    const chunkOf = (x: number, z: number): Chunk | null => world.getLoadedChunk(x >> 4, z >> 4);

    /** The block at a position with the fluid its second layer holds folded in. */
    const blockAt = (chunk: Chunk, x: number, y: number, z: number): MapBlockFacts => {
        const block = factsOf(chunk.getBlockRuntimeId(x & 0xf, y, z & 0xf));
        if (block.fluid !== 'empty') return block;
        const liquid = factsOf(chunk.getBlockRuntimeId(x & 0xf, y, z & 0xf, 1));
        return liquid.fluid === 'empty' ? block : { ...block, colorId: block.waterloggedColorId, fluid: liquid.fluid };
    };

    const column = (x: number, z: number): MapColumn => {
        const chunk = chunkOf(x, z);
        // `MapItem.update` reads only the loaded chunks it asked `isLoaded` about.
        if (chunk === null) return { colorId: MapColors.none.id, y: minY, waterDepth: 0 };

        // The `WORLD_SURFACE` heightmap: one above the highest block that is not air.
        let columnY = (chunk.getHighestBlockAt(x, z) ?? minY - 1) + 1;
        if (columnY <= minY) return { colorId: FLOOR_COLOR, y: columnY, waterDepth: 0 };

        let block: MapBlockFacts;
        do {
            columnY--;
            block = blockAt(chunk, x, columnY, z);
        } while (block.colorId === MapColors.none.id && columnY > minY);

        let waterDepth = 0;
        let colorId = block.colorId;
        if (block.dyeColorIds !== undefined) {
            const entity = chunk.getBlockEntity(x, columnY, z);
            if (entity instanceof Bed) colorId = block.dyeColorIds[entity.getColor()] ?? colorId;
        }
        if (columnY > minY && block.fluid !== 'empty') {
            let solidY = columnY - 1;
            let below: MapBlockFacts;
            do {
                below = blockAt(chunk, x, solidY--, z);
                waterDepth++;
            } while (solidY > minY && below.fluid !== 'empty');

            if (!block.sturdyTop) colorId = FLUID_COLORS[block.fluid];
        }
        return { colorId, y: columnY, waterDepth };
    };

    return {
        hasCeiling: dimension.java.hasCeiling,
        isLoaded: (x, z) => chunkOf(x, z) !== null,
        column
    };
};
