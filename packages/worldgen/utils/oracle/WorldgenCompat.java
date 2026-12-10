import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.BitSet;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.CompletableFuture;

import net.minecraft.core.Holder;
import net.minecraft.core.HolderGetter;
import net.minecraft.core.IdMapper;
import net.minecraft.util.RandomSource;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.LevelHeightAccessor;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.BiomeManager;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.CarvingMask;
import net.minecraft.world.level.chunk.ChunkGenerator;
import net.minecraft.world.level.chunk.PalettedContainerFactory;
import net.minecraft.world.level.chunk.ProtoChunk;
import net.minecraft.world.level.chunk.Strategy;
import net.minecraft.world.level.levelgen.Aquifer;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.levelgen.carver.WorldCarver;
import net.minecraft.world.level.levelgen.material.rule.MaterialRule;
import net.minecraft.world.level.levelgen.NoiseChunk;
import net.minecraft.world.level.levelgen.NoiseGeneratorSettings;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.world.level.levelgen.blending.Blender;
import net.minecraft.world.level.levelgen.densityfunction.DensityVolume;
import net.minecraft.world.level.levelgen.synth.NormalNoise;

/**
 * The calls the worldgen dumpers make whose shape differs between the pinned Java releases. Each
 * finds the release's own member by reflection, so one dumper source compiles and runs against
 * 26.3 and 26.4 alike, as `DumpBlendingVectors` does for the blender.
 */
public final class WorldgenCompat {
    private WorldgenCompat() {}

    /**
     * `RandomState.create(HolderGetter, long, NoiseGeneratorSettings)`, which 26.4 renamed
     * `createForTesting`. Both build the vertical anchor context from the settings' own minimum
     * y, height and sea level, as the generator does for a dimension of the settings' height.
     */
    public static RandomState randomState(
        final HolderGetter<NormalNoise> noises,
        final long seed,
        final NoiseGeneratorSettings settings
    ) throws ReflectiveOperationException {
        for (Method method : RandomState.class.getMethods()) {
            if (!Modifier.isStatic(method.getModifiers())) continue;
            if (!method.getName().equals("create") && !method.getName().equals("createForTesting")) continue;
            Class<?>[] parameters = method.getParameterTypes();
            if (parameters.length == 3 && parameters[2] == NoiseGeneratorSettings.class) {
                return (RandomState) method.invoke(null, noises, seed, settings);
            }
        }
        throw new NoSuchMethodException("RandomState has no factory taking NoiseGeneratorSettings");
    }

    /**
     * A `NoiseChunk` over one volume with no structures and no blending, as
     * `NoiseBasedChunkGenerator.getBaseColumn` builds it.
     *
     * 26.3 took the settings, a beardifier and a blender. 26.4 takes the final density and the
     * aquifer config itself, with a `ContextMap` carrying the beardifier and blender instead, and
     * `getBaseColumn` passes `ContextMap.EMPTY`.
     */
    public static NoiseChunk noiseChunk(
        final RandomState state,
        final NoiseGeneratorSettings settings,
        final Aquifer.FluidPicker fluidPicker,
        final DensityVolume volume
    ) throws ReflectiveOperationException {
        for (Constructor<?> constructor : NoiseChunk.class.getConstructors()) {
            Class<?>[] parameters = constructor.getParameterTypes();
            if (parameters.length != 6) continue;
            if (parameters[2] == NoiseGeneratorSettings.class) {
                return (NoiseChunk) constructor.newInstance(state, null, settings, fluidPicker, Blender.empty(), volume);
            }
            if (parameters[1] == DensityVolume.class) {
                Object empty = parameters[2].getField("EMPTY").get(null);
                return (NoiseChunk) constructor.newInstance(
                    state,
                    volume,
                    empty,
                    settings.noiseRouter().finalDensity(),
                    settings.aquifers().orElse(null),
                    fluidPicker
                );
            }
        }
        throw new NoSuchMethodException("NoiseChunk has no constructor this dumper knows");
    }

    /**
     * The block the noise pass leaves where density is solid and the aquifer places nothing:
     * `defaultBlock()` through 26.3. 26.4 dropped `default_block` and leaves every solid block to
     * the material rule, so the vectors write stone there, the placeholder
     * `@jsprismarine/worldgen` fills solid density with before its surface pass replaces it.
     */
    public static BlockState solidBlock(final NoiseGeneratorSettings settings) throws ReflectiveOperationException {
        for (Method method : NoiseGeneratorSettings.class.getMethods()) {
            if (method.getName().equals("defaultBlock") && method.getParameterCount() == 0) {
                return (BlockState) method.invoke(settings);
            }
        }
        return Blocks.STONE.defaultBlockState();
    }

    /** A biome lookup by absolute quart, which the reflection below hands Java as its resolver type. */
    @FunctionalInterface
    public interface QuartBiomes {
        Holder<Biome> at(int quartX, int quartY, int quartZ);
    }

    /**
     * The resolver type `Blender.getBiomeResolver` takes: 26.3's `BiomeResolver`, or 26.4's
     * `NoiseBiomeResolver`, which kept the quart lookup when `BiomeResolver` became the
     * block-resolution one. Both have `getNoiseBiome(int, int, int)`, so one dumper builds against
     * either release.
     */
    public static Class<?> noiseBiomeResolverType() {
        for (Method method : Blender.class.getMethods()) {
            if (method.getName().equals("getBiomeResolver")) return method.getParameterTypes()[0];
        }
        throw new IllegalStateException("Blender has no getBiomeResolver");
    }

    /** A {@link #noiseBiomeResolverType} whose `getNoiseBiome` answers from a {@link QuartBiomes}. */
    public static Object noiseBiomeResolver(final QuartBiomes biomes) {
        Class<?> type = noiseBiomeResolverType();
        return Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] { type }, (proxy, method, methodArgs) -> {
            if (method.getName().equals("getNoiseBiome")) {
                return biomes.at((Integer) methodArgs[0], (Integer) methodArgs[1], (Integer) methodArgs[2]);
            }
            throw new UnsupportedOperationException(method.getName());
        });
    }

    /**
     * Fills a chunk's quart biomes: 26.3's `fillBiomesFromNoise(resolver)`, or 26.4's
     * `fillNoiseBiomesFromNoise(containers, resolver)`, which keeps them in the chunk's
     * `NoiseBiomeChunk` that `BlendingData` reads a proto chunk's biome columns from.
     */
    public static void fillNoiseBiomes(
        final ProtoChunk chunk,
        final PalettedContainerFactory containers,
        final QuartBiomes biomes
    ) throws Exception {
        Object resolver = noiseBiomeResolver(biomes);
        for (Method method : ProtoChunk.class.getMethods()) {
            if (method.getName().equals("fillNoiseBiomesFromNoise")) {
                method.invoke(chunk, containers, resolver);
                return;
            }
            if (method.getName().equals("fillBiomesFromNoise")) {
                method.invoke(chunk, resolver);
                return;
            }
        }
        throw new IllegalStateException("ProtoChunk has no way to fill its noise biomes");
    }

    /**
     * The chunk containers, with no codecs since nothing is saved. 26.3's record takes the block
     * strategy, the default block, a codec, the biome strategy, the default biome and a codec;
     * 26.4's the block strategy, the default block, a codec, the default biome, then a strategy
     * and a codec each for the quart noise biomes and the block biomes.
     */
    public static PalettedContainerFactory containerFactory(
        final IdMapper<Holder<Biome>> biomeIds,
        final Holder<Biome> defaultBiome
    ) throws Exception {
        Object blocks = Strategy.createForBlockStates(Block.BLOCK_STATE_REGISTRY);
        BlockState air = Blocks.AIR.defaultBlockState();
        for (Constructor<?> constructor : PalettedContainerFactory.class.getConstructors()) {
            if (constructor.getParameterCount() == 6) {
                return (PalettedContainerFactory) constructor.newInstance(
                    blocks, air, null, Strategy.createForBiomes(biomeIds), defaultBiome, null
                );
            }
            if (constructor.getParameterCount() == 8) {
                Object noiseBiomes = Strategy.class.getMethod("createForNoiseBiomes", net.minecraft.core.IdMap.class)
                    .invoke(null, biomeIds);
                return (PalettedContainerFactory) constructor.newInstance(
                    blocks, air, null, defaultBiome, noiseBiomes, null, Strategy.createForBiomes(biomeIds), null
                );
            }
        }
        throw new IllegalStateException("no PalettedContainerFactory constructor this dumper knows");
    }

    /** `WorldCarver.carve`, whose first parameter is the vertical anchor context of the release. */
    private static Method carveMethod() {
        for (Method method : WorldCarver.class.getMethods()) {
            if (method.getName().equals("carve") && method.getParameterCount() == 5) return method;
        }
        throw new IllegalStateException("WorldCarver has no carve method this dumper knows");
    }

    /**
     * The context a carver reads its vertical anchors from: 26.3's
     * `new WorldGenerationContext(generator, height)`, or 26.4's
     * `VerticalAnchor.Context.from(generator, height)`, which replaced it.
     */
    public static Object carverContext(final ChunkGenerator generator, final LevelHeightAccessor height)
        throws ReflectiveOperationException {
        Class<?> type = carveMethod().getParameterTypes()[0];
        for (Method method : type.getMethods()) {
            Class<?>[] parameters = method.getParameterTypes();
            if (Modifier.isStatic(method.getModifiers()) && method.getName().equals("from") && parameters.length == 2
                && parameters[0] == ChunkGenerator.class) {
                return method.invoke(null, generator, height);
            }
        }
        return type.getConstructor(ChunkGenerator.class, LevelHeightAccessor.class).newInstance(generator, height);
    }

    /** `carver.carve(context, random, chunk, source, mask)` with a {@link #carverContext}. */
    public static void carve(
        final WorldCarver carver,
        final Object context,
        final RandomSource random,
        final ChunkPos chunk,
        final ChunkPos source,
        final CarvingMask mask
    ) throws ReflectiveOperationException {
        carveMethod().invoke(carver, context, random, chunk, source, mask);
    }

    /**
     * The carved column segments of a mask as `{x, z, bottomY, topY}`, in the order 26.3's
     * `CarvingMask.visit` reports them: by column, x outer and z inner, then each run of carved
     * blocks bottom up. 26.4 removed `visit`, so this reads the bit set both releases keep, laid out
     * as `((x << 4) + z) * height + (y - minY)`.
     */
    public static List<int[]> carvedSegments(final CarvingMask mask) throws ReflectiveOperationException {
        BitSet bits = (BitSet) declaredField("mask").get(mask);
        int height = declaredField("height").getInt(mask);
        int minY = declaredField("minY").getInt(mask);
        List<int[]> segments = new ArrayList<>();
        for (int column = 0; column < 256; column++) {
            int base = column * height;
            int y = 0;
            while (y < height) {
                if (!bits.get(base + y)) {
                    y++;
                    continue;
                }
                int bottom = y;
                while (y < height && bits.get(base + y)) y++;
                segments.add(new int[] { (column >> 4) & 15, column & 15, minY + bottom, minY + y - 1 });
            }
        }
        return segments;
    }

    private static Field declaredField(final String name) throws NoSuchFieldException {
        Field field = CarvingMask.class.getDeclaredField(name);
        field.setAccessible(true);
        return field;
    }

    /** Whether the release still runs a separate surface pass, `RandomState.surfaceSystem()`, as 26.3 does. */
    public static boolean hasSurfaceSystem() {
        for (Method method : RandomState.class.getMethods()) {
            if (method.getName().equals("surfaceSystem")) return true;
        }
        return false;
    }

    /**
     * 26.3's surface pass over a chunk the noise pass already filled:
     * `state.surfaceSystem().buildSurface(state, biomeManager, context, chunk, noiseChunk, rule, null)`.
     */
    public static void buildSurface(
        final RandomState state,
        final BiomeManager biomeManager,
        final ChunkGenerator generator,
        final LevelHeightAccessor height,
        final ProtoChunk chunk,
        final NoiseChunk noiseChunk,
        final MaterialRule rule
    ) throws ReflectiveOperationException {
        Object surfaceSystem = RandomState.class.getMethod("surfaceSystem").invoke(state);
        for (Method method : surfaceSystem.getClass().getMethods()) {
            if (method.getName().equals("buildSurface") && method.getParameterCount() == 7) {
                method.invoke(surfaceSystem, state, biomeManager, carverContext(generator, height), chunk, noiseChunk, rule, null);
                return;
            }
        }
        throw new IllegalStateException("SurfaceSystem has no buildSurface this dumper knows");
    }

    /**
     * 26.4's terrain pass, which fills the noise, the aquifer and the material rule in one sweep, as
     * `NoiseBasedChunkGenerator.buildTerrain` runs it with no carvers: the chunk's biomes come from
     * `ChunkGenerator.createBiomes` over the biome source's own quart biomes, as with no blending,
     * then `ChunkTerrainBuilder.fillChunk` runs over an empty carving mask. The terrain builder
     * leaves the heightmaps alone, so they are primed afterwards for the column's surface biome.
     */
    public static void buildTerrain(
        final RandomState state,
        final ChunkGenerator generator,
        final Object noiseBiomeResolver,
        final ProtoChunk chunk,
        final NoiseChunk noiseChunk,
        final MaterialRule rule
    ) throws ReflectiveOperationException {
        Method createBiomes = null;
        for (Method method : ChunkGenerator.class.getMethods()) {
            if (method.getName().equals("createBiomes") && method.getParameterCount() == 3) createBiomes = method;
        }
        if (createBiomes == null) throw new IllegalStateException("ChunkGenerator has no createBiomes this dumper knows");
        ((CompletableFuture<?>) createBiomes.invoke(generator, noiseBiomeResolver, state, chunk)).join();
        // A proto chunk answers biome lookups only once its status says the biome step ran.
        chunk.setPersistedStatus(net.minecraft.world.level.chunk.status.ChunkStatus.BIOMES);

        Object biomes = ProtoChunk.class.getMethod("collectBiomesInPalette", java.util.Set.class).invoke(chunk, new HashSet<>());
        Class<?> builderType = Class.forName("net.minecraft.world.level.levelgen.ChunkTerrainBuilder");
        Constructor<?> constructor = builderType.getConstructors()[0];
        Object samplers = NoiseChunk.class.getMethod("cachingSamplers").invoke(noiseChunk);
        Object volume = NoiseChunk.class.getMethod("volumeWithBlocks").invoke(noiseChunk);
        Object builder = constructor.newInstance(state, samplers, volume, rule, chunk, biomes);
        int minY = chunk.getMinY();
        CarvingMask mask = new CarvingMask(minY, minY + chunk.getHeight() - 1);
        builderType.getMethod("fillChunk", net.minecraft.world.level.chunk.ChunkAccess.class, NoiseChunk.class, CarvingMask.class)
            .invoke(builder, chunk, noiseChunk, mask);
        Heightmap.primeHeightmaps(chunk, EnumSet.of(Heightmap.Types.WORLD_SURFACE_WG, Heightmap.Types.OCEAN_FLOOR_WG));
    }
}
