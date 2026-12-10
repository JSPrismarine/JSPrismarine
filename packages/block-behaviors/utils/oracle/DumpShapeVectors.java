import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import net.minecraft.SharedConstants;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.core.RegistryAccess;
import net.minecraft.core.component.DataComponentMap;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.Bootstrap;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.repository.ServerPacksSource;
import net.minecraft.server.packs.resources.MultiPackResourceManager;
import net.minecraft.tags.TagLoader;
import net.minecraft.util.RandomSource;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.ScheduledTickAccess;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.ticks.LevelTickAccess;
import net.minecraft.world.ticks.ScheduledTick;
import net.minecraft.world.ticks.TickPriority;

/**
 * Dumps `vectors/<release>/shape.json`: the state Java leaves a block in when one of its
 * neighbors changes, for each block whose class overrides `updateShape`. The block is told of the
 * neighbor through `neighborChanged` first, as `Level.setBlock` does, which is where a rail breaks
 * off, and then asked for its shape.
 *
 * Each block is tried in each of its states, up to {@link MAX_STATES} of them and in its default
 * state alone past that, with every one of the six neighbors as the one that changed. The other
 * five neighbors are all air or all stone, and the changed one becomes air, stone, the block in
 * its default state, or the block in the same state. An update where the block could not stand
 * before the change, because Java's `updateShape` from one of the five unchanged sides would
 * already change it, is spelled `~`: no world reaches it. So is one that schedules a tick on the
 * block itself, since the block decides in that tick, which the scheduled-tick rows compare. The world is {@link DumpPlacementVectors.MapLevel},
 * and the ticks `updateShape` schedules go nowhere: the dump records only the state it returns.
 *
 * A block whose update reads what that world does not hold, such as a liquid's tick delay, is
 * listed under `skipped` instead.
 *
 * Usage: `DumpShapeVectors <output-file>`. Blocks that answer every update alike apart from their
 * own name share one entry, as the placement vectors' groups do.
 */
public final class DumpShapeVectors {
    /** Where the block stands. */
    private static final BlockPos AT = new BlockPos(0, 64, 0);

    /** The most states a block is tried in each of; a block with more is tried in its default state. */
    private static final int MAX_STATES = 24;

    /** What stands on the five sides that did not change. */
    private static final String[] AROUND = { "air", "stone" };

    /** What the changed neighbor becomes. */
    private static final String[] NEIGHBORS = { "air", "stone", "self", "same" };

    private static String alphabet;

    public static void main(String[] args) throws Exception {
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();
        Field unsafeField = sun.misc.Unsafe.class.getDeclaredField("theUnsafe");
        unsafeField.setAccessible(true);
        sun.misc.Unsafe unsafe = (sun.misc.Unsafe) unsafeField.get(null);
        java.lang.reflect.Method bindComponents = Holder.Reference.class.getDeclaredMethod("bindComponents", DataComponentMap.class);
        bindComponents.setAccessible(true);
        for (Item item : BuiltInRegistries.ITEM) bindComponents.invoke(item.builtInRegistryHolder(), DataComponentMap.EMPTY);
        // `canSurvive` reads block tags, such as the ground a plant takes, and only a loaded server
        // binds them. The vanilla data pack inside the jar has them.
        TagLoader.loadTagsForExistingRegistries(
                new MultiPackResourceManager(PackType.SERVER_DATA, List.of(ServerPacksSource.createVanillaPackSource().fullResources())),
                RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY))
            .forEach(pending -> pending.apply());

        StringBuilder letters = new StringBuilder();
        for (char c = '!'; c <= '~'; c++) if (c != '"' && c != '\\') letters.append(c);
        alphabet = letters.toString();

        ShapeLevel level = (ShapeLevel) unsafe.allocateInstance(ShapeLevel.class);
        Map<String, Group> groups = new LinkedHashMap<>();
        List<String> skipped = new ArrayList<>();
        for (Block block : BuiltInRegistries.BLOCK) {
            String declaring = shapeClassOf(block);
            if (declaring == null) continue;
            Group run;
            try {
                run = run(level, block, declaring, MAX_STATES);
                if (run == null) run = run(level, block, declaring, 1);
            } catch (RuntimeException unreached) {
                // The update reads what the map level does not hold, such as a liquid's tick
                // delay from the dimension's attributes or an attached stem's registry lookup.
                skipped.add(BuiltInRegistries.BLOCK.getKey(block).toString());
                System.out.println("Skipping " + BuiltInRegistries.BLOCK.getKey(block) + ": " + unreached);
                continue;
            }
            if (run == null) throw new IllegalStateException(BuiltInRegistries.BLOCK.getKey(block) + " answers too many distinct states");
            String key = declaring + "\n" + run.key;
            Group existing = groups.get(key);
            if (existing == null) groups.put(key, run);
            else existing.members.addAll(run.members);
        }

        StringBuilder json = new StringBuilder();
        json.append("{\"version\":\"").append(SharedConstants.getCurrentVersion().name()).append('"');
        // The replay runs a world as this release, so gated copies of Java code take its path.
        json.append(",\"dataVersion\":").append(SharedConstants.getCurrentVersion().dataVersion().version());
        json.append(",\"position\":[").append(AT.getX()).append(',').append(AT.getY()).append(',').append(AT.getZ()).append(']');
        json.append(",\"directions\":[").append(java.util.Arrays.stream(Direction.values())
            .map(d -> '"' + d.getSerializedName() + '"').collect(Collectors.joining(","))).append(']');
        json.append(",\"around\":[").append(java.util.Arrays.stream(AROUND).map(n -> '"' + n + '"').collect(Collectors.joining(","))).append(']');
        json.append(",\"neighbors\":[").append(java.util.Arrays.stream(NEIGHBORS).map(n -> '"' + n + '"').collect(Collectors.joining(","))).append(']');
        json.append(",\"stone\":\"").append(spelled(Blocks.STONE.defaultBlockState())).append('"');
        json.append(",\"alphabet\":\"").append(alphabet).append('"');
        json.append(",\"skipped\":[").append(skipped.stream().map(m -> '"' + m + '"').collect(Collectors.joining(","))).append(']');
        json.append(",\"blocks\":[");
        boolean first = true;
        for (Group group : groups.values()) {
            if (!first) json.append(',');
            first = false;
            json.append("{\"class\":\"").append(group.declaring).append('"');
            json.append(",\"blocks\":[").append(group.members.stream().map(m -> '"' + m + '"').collect(Collectors.joining(","))).append(']');
            json.append(",\"default\":\"").append(group.defaultState).append('"');
            json.append(",\"states\":[").append(group.states.stream().map(s -> '"' + s + '"').collect(Collectors.joining(","))).append(']');
            json.append(",\"palette\":[").append(group.palette.stream().map(s -> '"' + s + '"').collect(Collectors.joining(","))).append(']');
            json.append(",\"updated\":\"").append(group.updated).append("\"}");
        }
        json.append("]}");
        Path out = Path.of(args[0]);
        Files.createDirectories(out.getParent());
        Files.writeString(out, json.toString(), StandardCharsets.UTF_8);
        System.out.println("Wrote " + groups.size() + " block groups to " + out);
    }

    /** One block's answers, before it joins the group of blocks that answer alike. */
    private static final class Group {
        final String declaring;
        final List<String> members = new ArrayList<>();
        final String defaultState;
        final List<String> states;
        final List<String> palette;
        final String updated;
        final String key;

        Group(String declaring, String member, String defaultState, List<String> states, List<String> palette, String updated) {
            this.declaring = declaring;
            this.members.add(member);
            this.defaultState = defaultState;
            this.states = states;
            this.palette = palette;
            this.updated = updated;
            this.key = String.join("\n", defaultState, String.join("|", states), String.join("|", palette), updated);
        }
    }

    /** The simple name of the class below `BlockBehaviour` that declares the `updateShape` a block runs. */
    private static String shapeClassOf(Block block) {
        for (Class<?> type = block.getClass(); type != null && type != Block.class && type != BlockBehaviour.class; type = type.getSuperclass()) {
            try {
                type.getDeclaredMethod("updateShape", BlockState.class, LevelReader.class, ScheduledTickAccess.class, BlockPos.class,
                    Direction.class, BlockPos.class, BlockState.class, RandomSource.class);
                return type.getSimpleName();
            } catch (NoSuchMethodException missing) {
                // Not declared here; the superclass may.
            }
        }
        return null;
    }

    /** One block's answers over its first `limit` states, or null when they need more letters than the alphabet has. */
    private static Group run(ShapeLevel level, Block block, String declaring, int limit) {
        String id = BuiltInRegistries.BLOCK.getKey(block).toString();
        List<BlockState> all = block.getStateDefinition().getPossibleStates();
        List<BlockState> tried = all.size() <= limit ? all : List.of(block.defaultBlockState());
        List<String> palette = new ArrayList<>();
        Map<String, Integer> indexOf = new HashMap<>();
        StringBuilder updated = new StringBuilder();
        for (BlockState state : tried) {
            for (Direction direction : Direction.values()) {
                for (String around : AROUND) {
                    for (String neighbor : NEIGHBORS) {
                        Map<BlockPos, BlockState> blocks = new HashMap<>();
                        BlockState aroundState = around.equals("stone") ? Blocks.STONE.defaultBlockState() : null;
                        for (Direction side : Direction.values()) if (aroundState != null) blocks.put(AT.relative(side), aroundState);
                        BlockState changed = switch (neighbor) {
                            case "stone" -> Blocks.STONE.defaultBlockState();
                            case "self" -> block.defaultBlockState();
                            case "same" -> state;
                            default -> Blocks.AIR.defaultBlockState();
                        };
                        BlockPos neighborPos = AT.relative(direction);
                        if (changed.isAir()) blocks.remove(neighborPos);
                        else blocks.put(neighborPos, changed);
                        blocks.put(AT, state);
                        level.blocks = blocks;
                        String spelled;
                        if (!stableAround(level, state, direction, aroundState)) {
                            // The block could not stand here before the change, such as a button
                            // with nothing to hang on or a lone half of a bed, so the update is not
                            // one a world reaches.
                            spelled = "~";
                        } else {
                            selfTicked = false;
                            // `Level.setBlock` tells the block of its neighbor first and then asks
                            // it for its shape, so a rail breaks off before its shape is asked.
                            BlockState result = state;
                            if (hearsNeighbors(block)) {
                                state.handleNeighborChanged(level, AT, changed.getBlock(), null, false);
                                result = level.getBlockState(AT);
                            }
                            if (result == state) {
                                result = state.updateShape(level, NO_TICKS, AT, direction, neighborPos, changed, RandomSource.create(0));
                            }
                            // A block that schedules its own tick decides in that tick, such as
                            // sugar cane breaking a tick later; the scheduled-tick rows cover it.
                            spelled = selfTicked ? "~" : placeholder(spelled(result), id);
                        }
                        Integer index = indexOf.get(spelled);
                        if (index == null) {
                            if (palette.size() >= alphabet.length()) return null;
                            palette.add(spelled);
                            index = palette.size() - 1;
                            indexOf.put(spelled, index);
                        }
                        updated.append(alphabet.charAt(index));
                    }
                }
            }
        }
        return new Group(declaring, id, placeholder(spelled(block.defaultBlockState()), id),
            tried.stream().map(state -> placeholder(spelled(state), id)).toList(), palette, updated.toString());
    }

    /**
     * Whether the block keeps its state against each of the five sides that did not change, as
     * Java's own `updateShape` from that side answers: the block could stand where it is before
     * the neighbor changed.
     */
    /** Whether the last `updateShape` scheduled a block tick at the block's own position. */
    private static boolean selfTicked;

    private static boolean stableAround(ShapeLevel level, BlockState state, Direction changed, BlockState around) {
        BlockState fill = around == null ? Blocks.AIR.defaultBlockState() : around;
        Map<BlockPos, BlockState> before = new HashMap<>();
        for (Direction side : Direction.values()) if (around != null) before.put(AT.relative(side), around);
        before.put(AT, state);
        Map<BlockPos, BlockState> after = level.blocks;
        try {
            level.blocks = new HashMap<>(before);
            for (Direction side : Direction.values()) {
                if (side == changed) continue;
                BlockState kept = state.updateShape(level, NO_TICKS, AT, side, AT.relative(side), fill, RandomSource.create(0));
                if (kept != state) return false;
            }
            // A block that checks its support when told of any neighbor, as a rail does, has to
            // keep its state when told of the unchanged ones too.
            if (hearsNeighbors(state.getBlock())) {
                state.handleNeighborChanged(level, AT, fill.getBlock(), null, false);
                if (level.getBlockState(AT) != state) return false;
            }
            return true;
        } finally {
            level.blocks = after;
        }
    }

    /** Whether a block's class overrides `neighborChanged`, below `BlockBehaviour`. */
    private static boolean hearsNeighbors(Block block) {
        for (Class<?> type = block.getClass(); type != null && type != Block.class && type != BlockBehaviour.class; type = type.getSuperclass()) {
            try {
                type.getDeclaredMethod("neighborChanged", BlockState.class, net.minecraft.world.level.Level.class, BlockPos.class,
                    Block.class, net.minecraft.world.level.redstone.Orientation.class, boolean.class);
                return true;
            } catch (NoSuchMethodException missing) {
                // Not declared here; the superclass may.
            }
        }
        return false;
    }

    /**
     * A {@link DumpPlacementVectors.MapLevel} that a block can write to, as `neighborChanged`
     * does when a rail breaks off: a block set or removed goes into the map, its drops go
     * nowhere, and the neighbor updates and ticks it causes are not run, beyond noting a tick
     * the block schedules on itself.
     */
    public static final class ShapeLevel extends DumpPlacementVectors.MapLevel {
        private ShapeLevel() {
            super();
        }

        @Override
        public boolean setBlock(BlockPos pos, BlockState state, int flags, int recursion) {
            Map<BlockPos, BlockState> next = new HashMap<>(blocks);
            if (state.isAir()) next.remove(pos);
            else next.put(pos, state);
            blocks = next;
            return true;
        }

        @Override
        public boolean destroyBlock(BlockPos pos, boolean drop, net.minecraft.world.entity.Entity breaker, int recursion) {
            return setBlock(pos, getFluidState(pos).createLegacyBlock(), 3, recursion);
        }

        @Override
        public void updateNeighborsAt(BlockPos pos, Block block, net.minecraft.world.level.redstone.Orientation orientation) {}

        @Override
        public void updateNeighborsAtExceptFromFacing(BlockPos pos, Block block, Direction except, net.minecraft.world.level.redstone.Orientation orientation) {}

        @Override
        public void neighborShapeChanged(Direction direction, BlockPos pos, BlockPos neighbor, BlockState state, int flags, int recursion) {}

        @Override
        public void updateNeighbourForOutputSignal(BlockPos pos, Block block) {}

        @Override
        public void scheduleTick(BlockPos pos, Block block, int delay, TickPriority priority) {
            if (pos.equals(AT)) selfTicked = true;
        }

        @Override
        public void scheduleTick(BlockPos pos, Block block, int delay) {
            if (pos.equals(AT)) selfTicked = true;
        }

        @Override
        public void scheduleTick(BlockPos pos, Fluid fluid, int delay, TickPriority priority) {}

        @Override
        public void scheduleTick(BlockPos pos, Fluid fluid, int delay) {}
    }

    /** A state with the block's own id spelled `$`, so blocks that answer alike compare equal. */
    private static String placeholder(String state, String id) {
        return state.equals(id) || state.startsWith(id + "[") ? "$" + state.substring(id.length()) : state;
    }

    private static final Map<BlockState, String> SPELLED = new java.util.IdentityHashMap<>();

    /** `Block{minecraft:ladder}[facing=north]` as `minecraft:ladder[facing=north]`. */
    private static String spelled(BlockState state) {
        return SPELLED.computeIfAbsent(state, s -> s.toString().replaceFirst("^Block\\{([^}]+)\\}", "$1"));
    }

    /**
     * A tick list that holds nothing: an observer or a dripstone asks whether a tick is already
     * scheduled before it schedules one, and the answer is no.
     */
    @SuppressWarnings("unchecked")
    private static <T> LevelTickAccess<T> emptyTicks() {
        return (LevelTickAccess<T>) java.lang.reflect.Proxy.newProxyInstance(LevelTickAccess.class.getClassLoader(),
            new Class<?>[] { LevelTickAccess.class }, (proxy, method, arguments) -> {
                Class<?> type = method.getReturnType();
                if (type == boolean.class) return false;
                if (type == int.class) return 0;
                return null;
            });
    }

    /**
     * Where the ticks `updateShape` schedules go: nowhere, since the dump records only the state it
     * returns, but a block tick at the block's own position marks the update as decided later.
     */
    private static final ScheduledTickAccess NO_TICKS = new ScheduledTickAccess() {
        @Override
        public <T> ScheduledTick<T> createTick(BlockPos pos, T type, int delay, TickPriority priority) {
            return null;
        }

        @Override
        public <T> ScheduledTick<T> createTick(BlockPos pos, T type, int delay) {
            return null;
        }

        @Override
        public LevelTickAccess<Block> getBlockTicks() {
            return emptyTicks();
        }

        @Override
        public LevelTickAccess<Fluid> getFluidTicks() {
            return emptyTicks();
        }

        @Override
        public void scheduleTick(BlockPos pos, Block block, int delay, TickPriority priority) {
            if (pos.equals(AT)) selfTicked = true;
        }

        @Override
        public void scheduleTick(BlockPos pos, Block block, int delay) {
            if (pos.equals(AT)) selfTicked = true;
        }

        @Override
        public void scheduleTick(BlockPos pos, Fluid fluid, int delay, TickPriority priority) {}

        @Override
        public void scheduleTick(BlockPos pos, Fluid fluid, int delay) {}
    };
}
