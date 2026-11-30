import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import net.minecraft.SharedConstants;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.Bootstrap;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Dumps `vectors/<release>/signal.json`: the redstone signal Java's own `getSignal` and
 * `getDirectSignal` give from each block whose class overrides either, or `isSignalSource`, toward
 * each of the six directions, in each of its states with nothing else around it, and whether
 * `isSignalSource` calls it a source.
 *
 * Each state's answers are one string: `1` or `0` for `isSignalSource`, then the six weak signals
 * and the six strong ones as hexadecimal digits, in Java's direction order. The direction is
 * Java's: the signal a neighbor at `pos.relative(direction.getOpposite())` reads.
 *
 * Usage: `DumpSignalVectors <output-file>`. Blocks that answer alike apart from their own name
 * share one entry.
 */
public final class DumpSignalVectors {
    private static final BlockPos AT = new BlockPos(0, 64, 0);

    /** The most states a block is tried in each of; a block with more is tried in its default state. */
    private static final int MAX_STATES = 96;

    public static void main(String[] args) throws Exception {
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();
        Field unsafeField = sun.misc.Unsafe.class.getDeclaredField("theUnsafe");
        unsafeField.setAccessible(true);
        sun.misc.Unsafe unsafe = (sun.misc.Unsafe) unsafeField.get(null);
        DumpPlacementVectors.MapLevel level = (DumpPlacementVectors.MapLevel) unsafe.allocateInstance(DumpPlacementVectors.MapLevel.class);

        Map<String, List<String>> groups = new LinkedHashMap<>();
        Map<String, String[]> shapes = new LinkedHashMap<>();
        List<String> skipped = new ArrayList<>();
        for (Block block : BuiltInRegistries.BLOCK) {
            if (!emitsSignal(block)) continue;
            String id = BuiltInRegistries.BLOCK.getKey(block).toString();
            List<BlockState> all = block.getStateDefinition().getPossibleStates();
            List<BlockState> tried = all.size() <= MAX_STATES ? all : List.of(block.defaultBlockState());
            List<String> states = new ArrayList<>();
            List<String> answers = new ArrayList<>();
            try {
                for (BlockState state : tried) {
                    level.blocks = Map.of(AT, state);
                    StringBuilder answer = new StringBuilder(state.isSignalSource() ? "1" : "0");
                    for (Direction direction : Direction.values()) answer.append(Integer.toHexString(state.getSignal(level, AT, direction)));
                    for (Direction direction : Direction.values()) answer.append(Integer.toHexString(state.getDirectSignal(level, AT, direction)));
                    states.add(placeholder(spelled(state), id));
                    answers.add(answer.toString());
                }
            } catch (RuntimeException unreached) {
                skipped.add(id);
                System.out.println("Skipping " + id + ": " + unreached);
                continue;
            }
            String key = String.join("|", states) + "\n" + String.join("|", answers);
            groups.computeIfAbsent(key, k -> new ArrayList<>()).add(id);
            shapes.putIfAbsent(key, new String[] { String.join("\u0001", states), String.join("\u0001", answers) });
        }

        StringBuilder json = new StringBuilder();
        json.append("{\"version\":\"").append(SharedConstants.getCurrentVersion().name()).append('"');
        json.append(",\"directions\":[").append(java.util.Arrays.stream(Direction.values())
            .map(d -> '"' + d.getSerializedName() + '"').collect(Collectors.joining(","))).append(']');
        json.append(",\"skipped\":[").append(skipped.stream().map(m -> '"' + m + '"').collect(Collectors.joining(","))).append(']');
        json.append(",\"blocks\":[");
        boolean first = true;
        for (Map.Entry<String, List<String>> group : groups.entrySet()) {
            if (!first) json.append(',');
            first = false;
            String[] shape = shapes.get(group.getKey());
            json.append("{\"blocks\":[").append(group.getValue().stream().map(m -> '"' + m + '"').collect(Collectors.joining(","))).append(']');
            json.append(",\"states\":[").append(java.util.Arrays.stream(shape[0].split("\u0001")).map(s -> '"' + s + '"').collect(Collectors.joining(","))).append(']');
            json.append(",\"signals\":[").append(java.util.Arrays.stream(shape[1].split("\u0001")).map(s -> '"' + s + '"').collect(Collectors.joining(","))).append("]}");
        }
        json.append("]}");
        Path out = Path.of(args[0]);
        Files.createDirectories(out.getParent());
        Files.writeString(out, json.toString(), StandardCharsets.UTF_8);
        System.out.println("Wrote " + groups.size() + " block groups to " + out);
    }

    /** Whether a block's class, below `BlockBehaviour`, overrides one of the signal methods. */
    private static boolean emitsSignal(Block block) {
        for (Class<?> type = block.getClass(); type != null && type != Block.class && type != BlockBehaviour.class; type = type.getSuperclass()) {
            for (java.lang.reflect.Method method : type.getDeclaredMethods()) {
                String name = method.getName();
                if (name.equals("isSignalSource") && method.getParameterCount() == 1) return true;
                if ((name.equals("getSignal") || name.equals("getDirectSignal")) && method.getParameterCount() == 4
                        && method.getParameterTypes()[1] == BlockGetter.class) {
                    return true;
                }
            }
        }
        return false;
    }

    /** A state with the block's own id spelled `$`, so blocks that answer alike compare equal. */
    private static String placeholder(String state, String id) {
        return state.equals(id) || state.startsWith(id + "[") ? "$" + state.substring(id.length()) : state;
    }

    private static String spelled(BlockState state) {
        return state.toString().replaceFirst("^Block\\{([^}]+)\\}", "$1");
    }
}
