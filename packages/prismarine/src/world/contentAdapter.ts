/**
 * The world subsystem's slice of `ServerWorldAdapter`, over one live {@link World}.
 *
 * `src/content/world/adapter.ts` is one interface with eleven groups split four ways. This
 * module owns the world's share: what a dimension is and what its clock says, the five block
 * reads that come out of chunks rather than out of the palette, the two scheduled tick lists,
 * and the random draws. Blocks and items own the other six block members; entities own three
 * groups of their own.
 *
 * Every member resolves the world at call time rather than holding one. The content is built
 * before the first world loads, so an adapter that captured a world could not be built at
 * all, and a world unloaded at runtime would leave the adapter pointing at a dead one. A
 * dimension's bounds and sky light come from the live world's type, which its `Level`
 * resolved and which is the only place a custom type's bounds and id exist; before a world
 * loads they fall back to the vanilla table by name, and to the Overworld after that. The
 * seed comes from the configuration, which is where the world would have got it.
 */
import { isLiquid } from '@jsprismarine/block-behaviors';
import { isLightningRod } from '@jsprismarine/block-behaviors/rules/lightning';
import { DIFFICULTIES, isSolid } from '@jsprismarine/engine-systems';
import { bedrockBiomeToJava } from '@jsprismarine/mapping';
import type { Definition } from '@jsprismarine/packs';
import type { JavaDataTarget } from '@jsprismarine/packs/javaDataTarget';
import type { RandomSource } from '@jsprismarine/predicates';

import { applyBlockEntityRecord, blockEntityCompound, blockEntityRecord } from '../blockentity/contentRecord';
import { writeBlockEntity } from '../blockentity/blockEntityWrite';
import { parseBiomeTags } from '../content/biomeTags';
import type { BiomeTagIndex } from '../content/biomeTags';
import type { ContentTags } from '../content/tags';
import { gameRuleValue } from '../content/world/gameRules';
import type {
    ContentBlockAccess,
    ContentLevelFacts,
    ContentPosition,
    ContentTickScheduler,
    Difficulty
} from '../content/world/adapter';
import type { BlockEntityStore, BlockStorageAccess } from '../block/contentAdapter';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type { BlockStateValue } from '../block/state/BlockState';
import { destroyBlock } from './blockDestroy';
import { takeBlockEntity } from './blockMove';
import { DEFAULT_FLUID_REPLACEMENT } from '../content/world/fluidReplacement';
import { timeOfDay } from './DayCycle';
import { Dimensions, dimensionByName } from './DimensionType';
import { maxY } from './Dimension';
import type { DimensionType } from './DimensionType';
import type Chunk from './chunk/Chunk';
import type { World } from './World';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

/** The six members of `ContentBlockAccess` the world subsystem implements. */
export type WorldBlockGroup = Pick<
    ContentBlockAccess,
    | 'blockRevision'
    | 'blockChunkAt'
    | 'blockChunkIdentityAt'
    | 'blockChunkRevisionAt'
    | 'runtimeIdAt'
    | 'light'
    | 'skyLight'
    | 'blockLight'
    | 'lightReady'
    | 'isLoaded'
    | 'surfaceY'
    | 'motionBlockingY'
    | 'lightningRodNear'
    | 'biome'
    | 'biomeTags'
>;

/** Whether any section of a chunk holds a lightning rod, by its palettes. */
const holdsLightningRod = (chunk: Chunk): boolean => {
    for (const subChunk of chunk.getSubChunks().values()) {
        const palette = subChunk.getBlockStorage(0)?.getPalette() ?? [];
        if (palette.some((runtimeId) => isLightningRod(BlockRuntimeIds.getState(runtimeId)?.name ?? ''))) return true;
    }
    return false;
};

/** The four groups of `ServerWorldAdapter` the world subsystem owns. */
export interface WorldContentGroups {
    readonly level: ContentLevelFacts;
    readonly blocks: WorldBlockGroup;
    readonly ticks: ContentTickScheduler;
    readonly random: RandomSource;
}

/** The live world for one dimension, or undefined when none is loaded. */
export type LiveWorld = () => World | undefined;

/** As much of a `BlockType` as the spawn floor reads: the dense id one of its states carries. */
export interface SpawnFloorBlockType {
    state(values?: Readonly<Record<string, BlockStateValue>>): { readonly runtimeId: number };
}

/**
 * The little of the built content these groups read.
 *
 * `ServerContent` satisfies it; this names only what `blocks.biomeTags` and `blocks.surfaceY`
 * ask of it, so the world subsystem does not take a dependency on the whole content build to
 * answer two questions and a test does not have to build a pack stack to drive it.
 */
export interface WorldContentFacts {
    /** Bedrock's biome definitions by identifier, whose `minecraft:tags` are the biome's tags. */
    readonly biomes: Iterable<readonly [string, Definition]>;
    /** The resolved block types and their flattened columns, which `blocks.surfaceY` reads. */
    readonly blocks: {
        /** One resolved type per block identifier, read for the dense id of a placed state. */
        readonly types: ReadonlyMap<string, SpawnFloorBlockType>;
        /** The flattened columns; `solid` holds 1 for a block an entity may stand on. */
        readonly table: { readonly solid: ArrayLike<number> };
    };
    /** The merged tag stack, which `blocks.surfaceY` asks whether a block is leaves. */
    readonly tags: Pick<ContentTags, 'includes'>;
    /** The Java release the content was loaded for, whose data version `level.javaDataVersion` reports. */
    readonly javaTarget: Pick<JavaDataTarget, 'dataVersion'>;
}

/** What {@link worldContentGroups} is built over. */
export interface WorldContentGroupOptions {
    /** The namespaced dimension identifier these groups answer for. */
    readonly dimension: string;
    /** The live world, read at call time; see this module's header. */
    readonly world: LiveWorld;
    /** The world seed, which `level.seed` reports. */
    readonly seed: bigint;
    /** The configured difficulty, as the protocol numbers it. */
    difficulty(): number;
    /** Where every chance a content package rolls comes from, so a test can seed it. */
    readonly random: RandomSource;
    /** The built content, read at call time; see {@link WorldContentFacts} for what of it. */
    readonly content: () => WorldContentFacts;
}

/** The difficulty name for the protocol's number, which counts peaceful through hard. */
export const contentDifficulty = (difficulty: number): Difficulty => DIFFICULTIES[difficulty] ?? 'normal';

/** The block tag Java's spawn heightmap skips, so that nothing spawns on a treetop. */
const LEAVES_TAG = 'minecraft:leaves';

/**
 * Whether a block is the floor of its column for spawning: Java's
 * `Heightmap.Types.MOTION_BLOCKING_NO_LEAVES`, which is what `SpawnPlacements` reads for every
 * mob that spawns on the ground.
 *
 * Three kinds of block are not that floor. Air is the obvious one. The plants, carpets and
 * snow layers standing on the ground carry no collision box, and a mob spawned in one stands
 * on the ground underneath it, which is the block a `minecraft:spawns_on_block_filter` names.
 * Leaves do have a collision box, and Java leaves them out by name so that a forest spawns
 * animals on its floor rather than on its canopy.
 *
 * A liquid counts, because a column of water is a column a fish spawns in rather than one
 * whose bed it sinks to.
 */
const holdsUpASpawn = (
    content: WorldContentFacts,
    identifier: string,
    states: Readonly<Record<string, BlockStateValue>>
): boolean => {
    if (content.tags.includes('block', LEAVES_TAG, identifier)) return false;
    if (isLiquid(identifier)) return true;

    const type = content.blocks.types.get(identifier);
    if (type === undefined) return false;
    return content.blocks.table.solid[type.state(states).runtimeId] === 1;
};

/**
 * Builds the world's four groups for one dimension.
 *
 * @throws {Error} From any member, when no world of that dimension is loaded. A content
 *   package asking the world a question before there is one is a wiring mistake, and
 *   answering it with a plausible number would hide that.
 */
export const worldContentGroups = (options: WorldContentGroupOptions): WorldContentGroups => {
    const { dimension, seed, random } = options;

    const live = (): World => {
        const world = options.world();
        if (world === undefined) throw new PrismarineWorldErrors.NoWorldInDimension({ dimension });
        return world;
    };

    /**
     * The dimension type behind the bounds and the sky light. The live world's, because the
     * level resolved it and a custom type is known nowhere else; the vanilla table answers a
     * vanilla name before that world loads, and the Overworld answers anything else.
     */
    const type = (): DimensionType =>
        options.world()?.getDimension() ?? dimensionByName(dimension) ?? Dimensions.Overworld;

    /**
     * The Bedrock biome at a position, or undefined when its chunk is not loaded.
     *
     * A chunk stores the number the client knows the biome by rather than a name, so the name
     * comes from `@jsprismarine/mapping`'s generated inverse. One of Bedrock's legacy biomes
     * is still a biome here: the inverse reports it as a loss because Java has no name for it,
     * and the Bedrock identifier - which is what this server deals in - comes back either way.
     * A number the pinned Bedrock data does not list is one nothing in this server wrote, and
     * there is no name to give it.
     */
    const biomeAt = (at: ContentPosition): string | undefined => {
        const chunk = live().getLoadedChunk(at.x >> 4, at.z >> 4);
        if (chunk === null) return undefined;

        const biome = bedrockBiomeToJava(chunk.getBiome(at.x, at.y, at.z));
        return biome.kind === 'unknown' ? undefined : biome.bedrock.identifier;
    };

    // Parsed once per content build rather than per lookup: a spawn pass asks for the tags of
    // every candidate position, and the pack stack's biome definitions do not change under it.
    let indexed: { content: WorldContentFacts; tags: BiomeTagIndex } | undefined;
    const biomeTags = (): BiomeTagIndex => {
        const content = options.content();
        if (indexed?.content !== content) indexed = { content, tags: parseBiomeTags(content.biomes) };
        return indexed.tags;
    };

    const level: ContentLevelFacts = {
        dimension,
        // Accessors, like `seaLevel` below: the interface spells them as properties, and the
        // type they read is the live world's.
        get minY() {
            return type().minY;
        },
        // One past the highest block y, which is how every content package bounds a column.
        get maxY() {
            return maxY(type()) + 1;
        },
        get hasSkyLight() {
            return type().java.hasSkylight;
        },
        get javaDataVersion() {
            return options.content().javaTarget.dataVersion;
        },
        get hasFixedTime() {
            return type().java.hasFixedTime;
        },
        get attributes() {
            return type().java.attributes;
        },
        get ambientLight() {
            return type().java.ambientLight;
        },
        get waterEvaporates() {
            return type().java.attributes.get('minecraft:gameplay/water_evaporates') === true;
        },
        get skyLightFactor() {
            const factor = type().java.attributes.get('minecraft:visual/sky_light_factor');
            return typeof factor === 'number' ? factor : type().java.hasSkylight ? 1 : 0;
        },
        // A property rather than a method, because the adapter interface spells it as one;
        // an accessor so it is read from the live world, whose stem says what the water line
        // is, rather than fixed before any world exists.
        get seaLevel() {
            return live().getSeaLevel();
        },
        seed,
        gameTime: () => live().getTicks(),
        dayTime: () => timeOfDay(live().getDayTime()),
        difficulty: () => contentDifficulty(options.difficulty()),
        inhabitedTime: (at) =>
            live()
                .getLoadedChunk(at.x >> 4, at.z >> 4)
                ?.getInhabitedTime() ?? 0,
        weather: () => live().getWeather(),
        isRainingAt: (at) => live().isRainingAt(at.x, at.y, at.z),
        spawnPosition: () => {
            const spawn = live().getKnownSpawnPosition();
            if (spawn === null) throw new PrismarineWorldErrors.SpawnNotFoundYet({ dimension });
            return { x: spawn.getX(), y: spawn.getY(), z: spawn.getZ() };
        },
        gameRule: (name) => gameRuleValue(live().getGameRuleManager(), name),
        fluidReplacement: () => live().getServer().getConfig().getFluidReplacement?.() ?? DEFAULT_FLUID_REPLACEMENT,
        runCommand: (at, command, name, entityId) =>
            live().getServer().getCommandManager().runCommandBlock(live(), at, command, name, entityId)
    };

    const blocks: WorldBlockGroup = {
        blockRevision: () => live().getBlockWriteVersion(),
        blockChunkAt: (at) => live().getLoadedChunk(at.x >> 4, at.z >> 4) ?? undefined,
        blockChunkIdentityAt: (at) => live().getLoadedChunk(at.x >> 4, at.z >> 4) ?? undefined,
        blockChunkRevisionAt: (at) =>
            live()
                .getLoadedChunk(at.x >> 4, at.z >> 4)
                ?.getBlockRevision(),
        runtimeIdAt: (at) => live().loadedBlockRuntimeIdAt(at.x, at.y, at.z),
        // Java's gameplay brightness: the brighter of block light and sky light. A dimension with no
        // sky (the Nether) has no sky light to read, and the End does have one, so its open ground
        // is 15. The dimension's `ambient_light` and `sky_light_factor` are lightmap values: they
        // brighten and tint what the client draws and no rule reads them.
        light: (at) => {
            const systems = live().getSystems();
            const lighting = systems.lighting;
            const skyLight = systems.getSkyLight?.(at.x, at.y, at.z) ?? lighting.getSkyLight(at.x, at.y, at.z);
            const blockLight = systems.getBlockLight?.(at.x, at.y, at.z) ?? lighting.getBlockLight(at.x, at.y, at.z);
            return Math.max(blockLight, skyLight);
        },
        skyLight: (at) => {
            const systems = live().getSystems();
            return systems.getSkyLight?.(at.x, at.y, at.z) ?? systems.lighting.getSkyLight(at.x, at.y, at.z);
        },
        blockLight: (at) => {
            const systems = live().getSystems();
            return systems.getBlockLight?.(at.x, at.y, at.z) ?? systems.lighting.getBlockLight(at.x, at.y, at.z);
        },
        // A chunk that is not in memory has no light to wait for and takes no spawn either.
        lightReady: (chunkX, chunkZ) => {
            const world = live();
            if (world.getLoadedChunk(chunkX, chunkZ) === null) return false;
            return world.getSystems().isLightReady?.(chunkX, chunkZ) ?? true;
        },
        isLoaded: (at) => live().getLoadedChunk(at.x >> 4, at.z >> 4) !== null,
        surfaceY: (x, z) => {
            const chunk = live().getLoadedChunk(x >> 4, z >> 4);
            if (chunk === null) return undefined;

            const highest = chunk.getHighestBlockAt(x & 0xf, z & 0xf);
            if (highest === null) return undefined;

            // Down from there rather than straight off it: the highest block that is not air
            // is the canopy over a forest and the grass standing on a plain, and an entity
            // stands on neither. An empty column has nothing to stand on.
            const built = options.content();
            for (let y = highest; y >= type().minY; y -= 1) {
                const block = chunk.getBlock(x & 0xf, y, z & 0xf);
                if (holdsUpASpawn(built, block.name, block.properties)) return y + 1;
            }

            return undefined;
        },
        // Java's `Heightmap.Types.MOTION_BLOCKING`: a block that blocks motion, which is the
        // legacy solid test Java's `blocksMotion` reads, or one holding a fluid.
        motionBlockingY: (x, z) => {
            const chunk = live().getLoadedChunk(x >> 4, z >> 4);
            if (chunk === null) return undefined;
            const highest = chunk.getHighestBlockAt(x & 0xf, z & 0xf);
            const floor = type().minY;
            if (highest === null) return floor;
            for (let y = highest; y >= floor; y -= 1) {
                const block = chunk.getBlock(x & 0xf, y, z & 0xf);
                if (isSolid({ name: block.name, states: block.properties }) || isLiquid(block.name)) return y + 1;
            }
            return floor;
        },
        // Java's `ServerLevel.findLightningRod`: the rod closest to the position within the radius
        // whose column has nothing above it. A chunk whose sections hold no rod in their palettes
        // costs one look at each palette.
        lightningRodNear: (at, radius) => {
            const world = live();
            let best: ContentPosition | undefined;
            let bestDistance = radius * radius;
            for (let chunkX = (at.x - radius) >> 4; chunkX <= (at.x + radius) >> 4; chunkX += 1) {
                for (let chunkZ = (at.z - radius) >> 4; chunkZ <= (at.z + radius) >> 4; chunkZ += 1) {
                    const chunk = world.getLoadedChunk(chunkX, chunkZ);
                    if (chunk === null || !holdsLightningRod(chunk)) continue;
                    for (let localX = 0; localX < 16; localX += 1) {
                        for (let localZ = 0; localZ < 16; localZ += 1) {
                            const y = chunk.getHighestBlockAt(localX, localZ);
                            if (y === null || !isLightningRod(chunk.getBlock(localX, y, localZ).name)) continue;
                            const x = chunkX * 16 + localX;
                            const z = chunkZ * 16 + localZ;
                            const distance = (x - at.x) ** 2 + (y - at.y) ** 2 + (z - at.z) ** 2;
                            if (distance > bestDistance) continue;
                            best = { x, y, z };
                            bestDistance = distance;
                        }
                    }
                }
            }
            return best;
        },
        biome: biomeAt,
        // Bedrock keeps a biome's tags in its own definition, so the answer is the tags of
        // whichever biome the chunk says the position is in. An unloaded chunk has no biome
        // and so no tags, which is what a spawn rule reads as every `has_biome_tag` failing.
        biomeTags: (at) => {
            const biome = biomeAt(at);
            return biome === undefined ? [] : (biomeTags().get(biome) ?? []);
        }
    };

    const ticks: ContentTickScheduler = {
        schedule: (kind, at, type, delay, priority) => {
            const world = live();
            // At least one tick out, which is what the interface promises and what keeps a
            // tick scheduled during a drain from landing in the batch being drained.
            world
                .getSystems()
                .ticks.list(kind)
                .schedule(at, type, world.getTicks() + Math.max(1, delay), priority);
        },
        isScheduled: (kind, at, type) => live().getSystems().ticks.list(kind).hasScheduledTick(at, type),
        runsThisTick: (kind, at, type) => live().getSystems().ticks.list(kind).willTickThisTick(at, type)
    };

    return { level, blocks, ticks, random };
};

/**
 * The chunk storage the block group reads and writes, for one live world.
 *
 * Both members are synchronous and touch only chunks in memory. A behavior runs inside the
 * tick and cannot wait for a chunk, and pulling terrain into existence because a block looked
 * at its neighbor would generate the world outwards one update at a time.
 *
 * @param world - The live world, read at call time.
 */
export const worldBlockStorage = (world: LiveWorld): BlockStorageAccess => ({
    at: (position) => {
        const block = world()?.loadedBlockAt(position.x, position.y, position.z);
        return block && { identifier: block.name, states: block.states };
    },
    liquidAt: (position) => {
        const liquid = world()?.loadedLiquidAt(position.x, position.y, position.z);
        return liquid && { identifier: liquid.name, states: liquid.states };
    },
    writeLiquid: (position, liquid) => {
        const runtimeId =
            liquid === undefined
                ? BlockRuntimeIds.getByName('minecraft:air')
                : BlockRuntimeIds.tryGetByState(liquid.identifier, liquid.states);
        if (runtimeId === null) {
            throw new PrismarineWorldErrors.UnknownCatalogBlock({
                identifier: liquid?.identifier ?? '',
                states: JSON.stringify(liquid?.states ?? {})
            });
        }
        world()?.setLoadedLiquidRuntimeId(position.x, position.y, position.z, runtimeId, false);
    },
    write: (position, block) => {
        const runtimeId = BlockRuntimeIds.tryGetByState(block.identifier, block.states);
        if (runtimeId === null) {
            throw new PrismarineWorldErrors.UnknownCatalogBlock({
                identifier: block.identifier,
                states: JSON.stringify(block.states)
            });
        }

        // Written bare: `createContentBlockGroup` raises `onPlace` and notifies the neighbors
        // itself, and a world that did either here would do it twice.
        world()?.setLoadedBlockRuntimeId(position.x, position.y, position.z, runtimeId, undefined, 1, false);
    },
    move: (from, to) => {
        const live = world();
        if (live === undefined || live.loadedBlockAt(to.x, to.y, to.z) === undefined) return;

        const moving = live.loadedBlockAt(from.x, from.y, from.z);
        if (moving === undefined) return;

        const movingRuntimeId = BlockRuntimeIds.tryGetByState(moving.name, moving.states);
        const airRuntimeId = BlockRuntimeIds.tryGetByState('minecraft:air', {});
        if (movingRuntimeId === null || airRuntimeId === null) {
            throw new PrismarineWorldErrors.UnmovableBlock({
                name: moving.name,
                x: from.x,
                y: from.y,
                z: from.z
            });
        }

        const placeBlockEntity = takeBlockEntity(live, from);
        if (!live.setLoadedBlockRuntimeId(from.x, from.y, from.z, airRuntimeId, undefined, 1, false)) return;
        if (!live.setLoadedBlockRuntimeId(to.x, to.y, to.z, movingRuntimeId, undefined, 1, false)) return;
        placeBlockEntity?.(to);
    },

    /**
     * The server's one destruction path, which a family reaches through
     * `WorldActions.destroyBlock`: `onBreak` runs and Java's table decides what falls.
     *
     * The write stays with the caller, so a piston popping a torch spills whatever the
     * torch's family was holding and then writes air over it. Nothing is awaited: every
     * caller is inside the world tick and the item entity is read by nobody this tick.
     */
    destroy: (position, options) => {
        const loaded = world();
        if (loaded === undefined) return false;

        destroyBlock({ world: loaded, position, dropsBlock: options?.drops ?? true });
        return true;
    }
});

/**
 * Where the content block entity records of one world live: in the chunks, as block entities.
 *
 * A chunk already holds Bedrock's block entities, saves them with itself and sends them to every
 * client that loads it, so a record written here is on disk at the next save and back in the
 * record at the next start. {@link import('../blockentity/contentRecord')} states the mapping
 * between the two shapes.
 *
 * Both members are synchronous and touch only chunks in memory, for the reason
 * {@link worldBlockStorage} is: a behavior runs inside the tick. A write into an unloaded chunk
 * is dropped rather than awaited, which is the same answer `blocks.get` gives there.
 *
 * @param world - The live world, read at call time.
 */
export const worldBlockEntities = (world: LiveWorld): BlockEntityStore => {
    const chunkAt = (at: ContentPosition) => world()?.getLoadedChunk(at.x >> 4, at.z >> 4) ?? null;

    return {
        at: (at) => {
            const existing = chunkAt(at)?.getBlockEntity(at.x, at.y, at.z);
            return existing ? blockEntityRecord(existing.toNBT()) : undefined;
        },
        put: (at, data) => {
            const live = world();
            const chunk = chunkAt(at);
            if (live === undefined || chunk === null) return;

            const nbt = blockEntityCompound(
                chunk.getBlockEntity(at.x, at.y, at.z),
                at,
                chunk.getBlock(at.x, at.y, at.z).name
            );
            applyBlockEntityRecord(nbt, data);

            // Not `chunk.setBlockEntity`: a write that reaches the chunk and nobody else is
            // invisible to every client already holding it. `writeBlockEntity` also drops the
            // write when it changes nothing, which is what keeps a comparator restating the
            // same signal every tick from costing a packet and a chunk re-serialization.
            writeBlockEntity(live, nbt);
        }
    };
};
