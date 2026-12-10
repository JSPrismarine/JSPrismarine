import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Predicate;

import net.minecraft.SharedConstants;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.data.registries.VanillaRegistries;
import net.minecraft.server.Bootstrap;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;
import net.minecraft.util.RandomSource;
import net.minecraft.resources.Identifier;
import net.minecraft.world.Container;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Abilities;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.flag.FeatureFlagSet;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.flag.FeatureFlags;
import net.minecraft.world.level.BlockEventData;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.EntityBlock;
import net.minecraft.world.level.block.RedstoneWireBlock;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityTicker;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.entity.EntityTypeTest;
import net.minecraft.world.level.gameevent.GameEvent;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.material.FluidState;
import net.minecraft.world.level.redstone.CollectingNeighborUpdater;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.ticks.LevelChunkTicks;
import net.minecraft.world.ticks.LevelTicks;
import net.minecraft.world.ticks.ScheduledTick;
import net.minecraft.world.ticks.TickPriority;

/**
 * Dumps `vectors/<release>/circuit.json`: what Java's own redstone components do, game tick by
 * game tick, in a set of small circuits.
 *
 * Each circuit is a list of steps: blocks set the way `/setblock` sets them, a player using a
 * block with an empty hand, a block removed, and game ticks run. After every step the dump records
 * each block in the circuit that changed, as a Java block state, and each sound the step played, so
 * the port can replay the same steps and compare what it holds and plays after each one.
 *
 * The blocks run on {@link CircuitLevel}, a `ServerLevel` subclass allocated without its
 * constructor. The level plumbing a circuit reaches is transcribed from the jar: `Level.setBlock`,
 * the part of `LevelChunk.setBlockState` that runs block hooks, `ServerLevel.tick`'s order of
 * scheduled ticks, block events and block entity tickers, `ServerLevel.runBlockEvents` and
 * `Level.tickBlockEntities`. The scheduled tick list and the neighbor updater are Java's own
 * `LevelTicks` and `CollectingNeighborUpdater`. Everything the blocks decide is Java's code. There
 * are no entities, so a circuit holds nothing that senses one.
 *
 * Usage: `DumpCircuitVectors <output-file>`, run from inside `node_modules/.cache/jsprismarine/`.
 */
public final class DumpCircuitVectors {
    /** How far around the blocks a circuit names the dump looks for blocks that changed. */
    private static final int MARGIN = 3;

    /** The circuits, each a name, what Java behavior it shows, and its steps. */
    private record Circuit(String name, String about, List<String> steps) {}

    private static Circuit circuit(final String name, final String about, final String... steps) {
        return new Circuit(name, about, List.of(steps));
    }

    /**
     * The circuits. Every circuit stands on a stone floor at y 0 from x 0 to 15 and z 0 to 15, one
     * chunk, so the scheduled tick list holds them all. A step is one of:
     *
     * - `set x y z state`: `level.setBlock(pos, state, 3)`, which is what `/setblock` does. A
     *   bare `minecraft:redstone_wire` takes the shape Java's item gives it, from
     *   `RedstoneWireBlock.getStateForPlacement`, and a tripwire hook runs `setPlacedBy` as a
     *   placing player's does. Nothing else reads the world as it is set: a lamp set beside power
     *   stays dark until a neighbor changes, so a circuit sets its lamps before their power.
     * - `fill x1 y1 z1 x2 y2 z2 state`: `set` for each position in the box, in x, then y, then z order.
     * - `use x y z`: a player in survival uses the block with an empty hand.
     * - `remove x y z`: `level.setBlock(pos, air, 3)`.
     * - `put x y z slot item count`: puts a stack of an item in one slot of the container block
     *   entity at a position, as `/item replace block` does, and marks it changed.
     * - `drop x y z item count`: an item entity holding a stack, lying still at a point. Entities
     *   do not tick, so it stays there until a hopper takes it.
     * - `tick n`: runs n game ticks, recording after each one.
     */
    private static List<Circuit> circuits() {
        List<Circuit> circuits = new ArrayList<>();
        circuits.add(circuit("wire-line",
            "A line of redstone dust loses one level of signal per block, and goes dark at once when its source goes.",
            "fill 2 1 8 14 1 8 minecraft:redstone_wire",
            "set 1 1 8 minecraft:redstone_block",
            "tick 2",
            "remove 1 1 8",
            "tick 2"));
        circuits.add(circuit("wire-step-removal",
            "Removing dust on top of a step turns off the dust a step below it and redraws it, through the dust's removal hook.",
            "fill 6 1 8 9 1 8 minecraft:stone",
            "set 8 2 8 minecraft:stone",
            "set 6 2 8 minecraft:redstone_torch",
            "set 7 2 8 minecraft:redstone_wire",
            "set 8 3 8 minecraft:redstone_wire",
            "set 9 2 8 minecraft:redstone_wire",
            "tick 2",
            "remove 8 3 8",
            "tick 2"));
        circuits.add(circuit("wire-feeds-blocks",
            "Dust powers the block it points into, which lights a lamp beside it, and leaves a lamp beside the line dark.",
            "set 4 1 4 minecraft:lever[face=floor,facing=north,powered=false]",
            "fill 5 1 4 7 1 4 minecraft:redstone_wire",
            "set 8 1 4 minecraft:stone",
            "set 9 1 4 minecraft:redstone_lamp",
            "set 6 1 5 minecraft:redstone_lamp",
            "use 4 1 4",
            "tick 6",
            "use 4 1 4",
            "tick 6"));
        circuits.add(circuit("torch-inverter",
            "A redstone torch turns off two game ticks after the block it stands on is powered, and back on two ticks after that power goes.",
            "set 5 1 5 minecraft:stone",
            "set 5 3 5 minecraft:redstone_lamp",
            "set 5 2 5 minecraft:redstone_torch",
            "set 4 1 5 minecraft:lever[face=wall,facing=west,powered=false]",
            "tick 2",
            "use 4 1 5",
            "tick 6",
            "use 4 1 5",
            "tick 6"));
        circuits.add(circuit("wall-torch-inverter",
            "A wall torch reads the block it hangs on.",
            "set 5 2 5 minecraft:stone",
            "set 5 2 7 minecraft:redstone_lamp",
            "set 5 2 6 minecraft:redstone_wall_torch[facing=south,lit=true]",
            "set 5 2 4 minecraft:lever[face=wall,facing=north,powered=false]",
            "tick 2",
            "use 5 2 4",
            "tick 6",
            "use 5 2 4",
            "tick 6"));
        circuits.add(circuit("torch-burnout",
            "A torch that switches off more than eight times in sixty game ticks burns out and stays out, since the restart it books finds a tick already booked, until a block beside it changes after its toggles have aged out.",
            "set 5 1 5 minecraft:stone",
            "set 6 2 5 minecraft:redstone_lamp",
            "fill 7 1 5 7 1 7 minecraft:redstone_wire",
            "fill 5 1 7 6 1 7 minecraft:redstone_wire",
            "set 5 1 6 minecraft:redstone_wire",
            "set 6 1 5 minecraft:redstone_wall_torch[facing=east,lit=true]",
            "tick 120",
            "set 6 1 4 minecraft:stone",
            "tick 40"));
        for (int delay = 1; delay <= 4; delay++) {
            circuits.add(circuit("repeater-delay-" + delay,
                "A repeater set to " + delay + " passes a signal on " + delay + " redstone ticks later, at full strength, and holds it as long.",
                "set 3 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
                "set 4 1 5 minecraft:redstone_wire",
                "set 5 1 5 minecraft:repeater[delay=" + delay + ",facing=west,locked=false,powered=false]",
                "set 6 1 5 minecraft:redstone_lamp",
                "use 3 1 5",
                "tick 12",
                "use 3 1 5",
                "tick 12"));
        }
        circuits.add(circuit("repeater-short-pulse",
            "A repeater stretches a pulse shorter than its delay to the delay.",
            "set 3 1 5 minecraft:redstone_wire",
            "set 4 1 5 minecraft:repeater[delay=4,facing=west,locked=false,powered=false]",
            "set 5 1 5 minecraft:redstone_lamp",
            "set 3 1 4 minecraft:observer[facing=north,powered=false]",
            "set 3 1 3 minecraft:stone",
            "set 3 1 3 minecraft:cobblestone",
            "tick 24"));
        circuits.add(circuit("repeater-lock",
            "A repeater powered from the side by another repeater locks and holds the output it had.",
            "set 3 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 4 1 5 minecraft:redstone_wire",
            "set 5 1 5 minecraft:repeater[delay=1,facing=west,locked=false,powered=false]",
            "set 6 1 5 minecraft:redstone_lamp",
            "set 5 1 3 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 4 minecraft:repeater[delay=1,facing=north,locked=false,powered=false]",
            "use 5 1 3",
            "tick 4",
            "use 3 1 5",
            "tick 4",
            "use 5 1 3",
            "tick 4",
            "use 3 1 5",
            "tick 4"));
        circuits.add(circuit("repeater-cycle-delay",
            "Using a repeater steps its delay from 1 to 4 and back to 1.",
            "set 5 1 5 minecraft:repeater[delay=1,facing=west,locked=false,powered=false]",
            "use 5 1 5",
            "use 5 1 5",
            "use 5 1 5",
            "use 5 1 5"));
        circuits.add(circuit("comparator-compare",
            "A comparator in compare mode passes its rear signal on while the side signal is no stronger.",
            "set 1 1 5 minecraft:redstone_block",
            "fill 2 1 5 4 1 5 minecraft:redstone_wire",
            "set 5 1 5 minecraft:comparator[facing=west,mode=compare,powered=false]",
            "fill 6 1 5 8 1 5 minecraft:redstone_wire",
            "set 5 1 3 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 4 minecraft:redstone_wire",
            "tick 4",
            "use 5 1 3",
            "tick 4",
            "use 5 1 5",
            "tick 4",
            "use 5 1 3",
            "tick 4"));
        circuits.add(circuit("comparator-reads-cauldron",
            "A comparator reads a cauldron's water level through the block behind it, and follows it as it changes.",
            "set 4 1 5 minecraft:water_cauldron[level=1]",
            "set 5 1 5 minecraft:comparator[facing=west,mode=compare,powered=false]",
            "fill 6 1 5 9 1 5 minecraft:redstone_wire",
            "tick 4",
            "set 4 1 5 minecraft:water_cauldron[level=3]",
            "tick 4",
            "set 4 1 5 minecraft:cauldron",
            "tick 4"));
        circuits.add(circuit("comparator-through-block",
            "A comparator reads a cake through a solid block behind it, and lets go when the cake is gone.",
            "set 3 1 5 minecraft:cake[bites=2]",
            "set 4 1 5 minecraft:stone",
            "set 5 1 5 minecraft:comparator[facing=west,mode=compare,powered=false]",
            "fill 6 1 5 15 1 5 minecraft:redstone_wire",
            "tick 4",
            "set 3 1 5 minecraft:cake[bites=5]",
            "tick 4",
            "remove 3 1 5",
            "tick 4"));
        circuits.add(circuit("observer-pulse",
            "An observer gives a two-tick pulse two ticks after the block it faces changes.",
            "set 5 1 4 minecraft:stone",
            "set 5 1 5 minecraft:observer[facing=north,powered=false]",
            "set 5 1 6 minecraft:redstone_lamp",
            "tick 4",
            "set 5 1 4 minecraft:cobblestone",
            "tick 8"));
        circuits.add(circuit("observer-clock",
            "Two observers facing each other pulse each other forever.",
            "set 4 1 5 minecraft:redstone_lamp",
            "set 7 1 5 minecraft:redstone_lamp",
            "set 5 1 5 minecraft:observer[facing=east,powered=false]",
            "set 6 1 5 minecraft:observer[facing=west,powered=false]",
            "tick 20"));
        circuits.add(circuit("lamp-off-delay",
            "A lamp lights at once and goes dark four game ticks after its power goes.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 5 minecraft:redstone_lamp",
            "use 4 1 5",
            "tick 2",
            "use 4 1 5",
            "tick 6"));
        circuits.add(circuit("stone-button",
            "A stone button stays pressed for 20 game ticks.",
            "set 5 1 5 minecraft:redstone_lamp",
            "set 5 1 4 minecraft:stone_button[face=wall,facing=north,powered=false]",
            "use 5 1 4",
            "tick 26"));
        circuits.add(circuit("wooden-button",
            "A wooden button stays pressed for 30 game ticks.",
            "set 5 1 5 minecraft:redstone_lamp",
            "set 5 1 4 minecraft:oak_button[face=wall,facing=north,powered=false]",
            "use 5 1 4",
            "tick 36"));
        circuits.add(circuit("button-powers-attached-block",
            "A button strongly powers the block it is on, which powers dust and lamps around that block.",
            "set 5 1 5 minecraft:stone",
            "set 5 1 4 minecraft:stone_button[face=wall,facing=north,powered=false]",
            "set 5 1 6 minecraft:redstone_lamp",
            "set 6 1 5 minecraft:redstone_wire",
            "set 5 2 5 minecraft:redstone_lamp",
            "use 5 1 4",
            "tick 24"));
        circuits.add(circuit("piston-push",
            "A piston pushes the block in front of it when powered and pulls nothing back when it retracts.",
            "set 3 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 4 1 5 minecraft:piston[extended=false,facing=east]",
            "set 5 1 5 minecraft:stone",
            "use 3 1 5",
            "tick 4",
            "use 3 1 5",
            "tick 4"));
        circuits.add(circuit("sticky-piston-pull",
            "A sticky piston pulls the block in front of it back when it retracts.",
            "set 3 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 4 1 5 minecraft:sticky_piston[extended=false,facing=east]",
            "set 5 1 5 minecraft:stone",
            "use 3 1 5",
            "tick 4",
            "use 3 1 5",
            "tick 4"));
        circuits.add(circuit("piston-push-limit",
            "A piston pushes twelve blocks and refuses thirteen.",
            "set 1 1 3 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 2 1 3 minecraft:piston[extended=false,facing=east]",
            "fill 3 1 3 14 1 3 minecraft:stone",
            "set 1 1 7 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 2 1 7 minecraft:piston[extended=false,facing=east]",
            "fill 3 1 7 15 1 7 minecraft:stone",
            "use 1 1 3",
            "use 1 1 7",
            "tick 4"));
        circuits.add(circuit("piston-quasi-connectivity",
            "A piston powered only from the space above it does not move until a block next to it changes.",
            "set 4 1 5 minecraft:piston[extended=false,facing=east]",
            "set 5 1 5 minecraft:stone",
            "set 4 3 5 minecraft:redstone_block",
            "tick 4",
            "set 3 1 5 minecraft:stone",
            "tick 4"));
        circuits.add(circuit("piston-breaks-dust",
            "A piston pushing onto dust breaks it, and the line it was part of goes dark.",
            "set 3 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 4 1 5 minecraft:piston[extended=false,facing=east]",
            "set 5 1 5 minecraft:stone",
            "set 6 1 5 minecraft:redstone_wire",
            "set 6 1 4 minecraft:redstone_block",
            "set 6 1 6 minecraft:redstone_wire",
            "use 3 1 5",
            "tick 4"));
        circuits.add(circuit("note-block",
            "A note block records whether it is powered.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 5 minecraft:note_block",
            "use 4 1 5",
            "tick 2",
            "use 4 1 5",
            "tick 2"));
        circuits.add(circuit("powered-openables",
            "An iron door, iron trapdoor and fence gate open while powered and close when the power goes. The door's upper half is set first: `/setblock` writes only the half it names.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 2 5 minecraft:iron_door[facing=east,half=upper,hinge=left,open=false,powered=false]",
            "set 5 1 5 minecraft:iron_door[facing=east,half=lower,hinge=left,open=false,powered=false]",
            "set 4 1 7 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 7 minecraft:iron_trapdoor[facing=east,half=bottom,open=false,powered=false,waterlogged=false]",
            "set 4 1 9 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 9 minecraft:oak_fence_gate[facing=north,in_wall=false,open=false,powered=false]",
            "use 4 1 5",
            "use 4 1 7",
            "use 4 1 9",
            "tick 2",
            "use 4 1 5",
            "use 4 1 7",
            "use 4 1 9",
            "tick 2"));
        circuits.add(circuit("used-openables",
            "A player opens and closes an oak door, trapdoor and fence gate by hand. The door's upper half is set first: `/setblock` writes only the half it names.",
            "set 5 2 5 minecraft:oak_door[facing=east,half=upper,hinge=left,open=false,powered=false]",
            "set 5 1 5 minecraft:oak_door[facing=east,half=lower,hinge=left,open=false,powered=false]",
            "set 5 1 7 minecraft:oak_trapdoor[facing=east,half=bottom,open=false,powered=false,waterlogged=false]",
            "set 5 1 9 minecraft:oak_fence_gate[facing=north,in_wall=false,open=false,powered=false]",
            "use 5 1 5",
            "use 5 1 7",
            "use 5 1 9",
            "use 5 1 5",
            "use 5 1 7",
            "use 5 1 9"));
        circuits.add(circuit("dispenser-trigger",
            "A dispenser and a dropper mark themselves triggered when powered and clear it when the power goes.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 5 minecraft:dispenser[facing=east,triggered=false]",
            "set 4 1 7 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 7 minecraft:dropper[facing=east,triggered=false]",
            "use 4 1 5",
            "use 4 1 7",
            "tick 6",
            "use 4 1 5",
            "use 4 1 7",
            "tick 2"));
        circuits.add(circuit("hopper-lock",
            "A hopper is disabled while powered.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 5 minecraft:hopper[enabled=true,facing=down]",
            "use 4 1 5",
            "tick 2",
            "use 4 1 5",
            "tick 2"));
        circuits.add(circuit("powered-rail-line",
            "Powered rails pass power along themselves for eight rails from the source.",
            "set 1 1 5 minecraft:redstone_block",
            "fill 2 1 5 12 1 5 minecraft:powered_rail[powered=false,shape=east_west,waterlogged=false]",
            "tick 2",
            "remove 1 1 5",
            "tick 2"));
        circuits.add(circuit("activator-rail-line",
            "Activator rails pass power along themselves for eight rails from the source.",
            "set 1 1 5 minecraft:redstone_block",
            "fill 2 1 5 12 1 5 minecraft:activator_rail[powered=false,shape=east_west,waterlogged=false]",
            "tick 2",
            "remove 1 1 5",
            "tick 2"));
        circuits.add(circuit("rail-curve",
            "A plain rail set beside two rails at a right angle bends into a curve joining them.",
            "set 5 1 5 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 6 1 5 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 5 1 6 minecraft:rail[shape=north_south,waterlogged=false]"));
        circuits.add(circuit("straight-rails-stay-straight",
            "Powered, detector and activator rails join their neighbors but never curve.",
            "set 3 1 3 minecraft:powered_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 4 1 3 minecraft:powered_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 3 1 4 minecraft:powered_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 8 1 3 minecraft:detector_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 9 1 3 minecraft:detector_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 8 1 4 minecraft:detector_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 3 1 9 minecraft:activator_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 4 1 9 minecraft:activator_rail[powered=false,shape=north_south,waterlogged=false]",
            "set 3 1 10 minecraft:activator_rail[powered=false,shape=north_south,waterlogged=false]"));
        circuits.add(circuit("rail-line",
            "Rails set one after another along a line all turn to run along it.",
            "fill 3 1 7 8 1 7 minecraft:rail[shape=north_south,waterlogged=false]"));
        circuits.add(circuit("rail-slope",
            "A rail beside a rail one block higher rises onto it, and both break when the block holding the upper one goes.",
            "set 7 1 8 minecraft:stone",
            "set 6 1 8 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 7 2 8 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 5 1 8 minecraft:rail[shape=north_south,waterlogged=false]",
            "remove 7 1 8"));
        circuits.add(circuit("rail-junction-switch",
            "A plain rail where three rails meet turns toward the south and the west while a lever beside it is on, and back toward the east once it is off.",
            "set 5 1 5 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 4 1 5 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 6 1 5 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 5 1 6 minecraft:rail[shape=north_south,waterlogged=false]",
            "set 5 1 4 minecraft:lever[face=floor,facing=north,powered=false]",
            "use 5 1 4",
            "tick 2",
            "use 5 1 4",
            "tick 2"));
        circuits.add(circuit("rail-loses-support",
            "A rail breaks when the block under it goes.",
            "set 5 1 5 minecraft:rail[shape=east_west,waterlogged=false]",
            "remove 5 0 5"));
        circuits.add(circuit("copper-bulb",
            "A copper bulb toggles its light on each rising edge of power.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 5 minecraft:copper_bulb[lit=false,powered=false]",
            "use 4 1 5",
            "tick 2",
            "use 4 1 5",
            "tick 2",
            "use 4 1 5",
            "tick 2"));
        circuits.add(circuit("redstone-block-lamps",
            "A redstone block lights the lamps on every side of it.",
            "set 5 2 5 minecraft:redstone_lamp",
            "set 4 1 5 minecraft:redstone_lamp",
            "set 6 1 5 minecraft:redstone_lamp",
            "set 5 1 4 minecraft:redstone_lamp",
            "set 5 1 6 minecraft:redstone_lamp",
            "set 5 1 5 minecraft:redstone_block",
            "tick 2",
            "remove 5 1 5",
            "tick 6"));
        circuits.add(circuit("tripwire-attach",
            "Two tripwire hooks facing each other across string attach to it, and let go when the string is cut.",
            "set 2 1 5 minecraft:stone",
            "set 8 1 5 minecraft:stone",
            "set 3 1 5 minecraft:tripwire_hook[attached=false,facing=east,powered=false]",
            "fill 4 1 5 6 1 5 minecraft:tripwire[attached=false,disarmed=false,east=true,north=false,powered=false,south=false,west=true]",
            "set 7 1 5 minecraft:tripwire_hook[attached=false,facing=west,powered=false]",
            "tick 2",
            "remove 5 1 5",
            "tick 12"));
        circuits.add(circuit("redstone-torch-tower",
            "A tower of torches on blocks alternates on and off up its height.",
            "set 5 1 5 minecraft:stone",
            "set 5 2 5 minecraft:redstone_torch",
            "set 5 3 5 minecraft:stone",
            "set 5 4 5 minecraft:redstone_torch",
            "set 5 5 5 minecraft:stone",
            "set 5 6 5 minecraft:redstone_torch",
            "tick 10"));
        circuits.add(circuit("hopper-chest-chain",
            "A hopper pulls one item every eight ticks from the chest above it and passes it to the chest below, and a comparator reads the lower chest filling.",
            "set 5 3 5 minecraft:chest[facing=north,type=single,waterlogged=false]",
            "set 5 2 5 minecraft:hopper[enabled=true,facing=down]",
            "set 5 1 5 minecraft:chest[facing=north,type=single,waterlogged=false]",
            "set 6 1 5 minecraft:comparator[facing=west,mode=compare,powered=false]",
            "set 7 1 5 minecraft:redstone_lamp[lit=false]",
            "put 5 3 5 1 minecraft:stone 3",
            "put 5 3 5 4 minecraft:dirt 1",
            "tick 45"));
        circuits.add(circuit("hopper-side-chain",
            "A hopper facing sideways passes items to the next hopper, which gives a hopper that took an item the same cooldown whichever of the two ticks first.",
            "set 4 2 5 minecraft:hopper[enabled=true,facing=east]",
            "set 5 2 5 minecraft:hopper[enabled=true,facing=down]",
            "set 5 1 5 minecraft:barrel[facing=up,open=false]",
            "put 4 2 5 0 minecraft:cobblestone 2",
            "put 4 2 5 3 minecraft:oak_planks 1",
            "tick 40"));
        circuits.add(circuit("hopper-furnace-faces",
            "A hopper above a furnace fills its input, a hopper at its side fills its fuel slot with fuel or an empty bucket only, and a hopper under it takes the result and then the bucket.",
            "set 5 2 5 minecraft:furnace[facing=north,lit=false]",
            "set 5 3 5 minecraft:hopper[enabled=true,facing=down]",
            "set 4 2 5 minecraft:hopper[enabled=true,facing=east]",
            "set 5 1 5 minecraft:hopper[enabled=true,facing=north]",
            "put 5 3 5 0 minecraft:raw_iron 2",
            "put 4 2 5 0 minecraft:cobblestone 1",
            "put 4 2 5 1 minecraft:bucket 1",
            "put 5 2 5 2 minecraft:iron_ingot 2",
            "tick 30"));
        circuits.add(circuit("hopper-shulker-box",
            "A hopper puts any item into a shulker box but another shulker box.",
            "set 5 2 5 minecraft:hopper[enabled=true,facing=down]",
            "set 5 1 5 minecraft:shulker_box[facing=up]",
            "put 5 2 5 0 minecraft:red_shulker_box 1",
            "put 5 2 5 1 minecraft:stone 1",
            "tick 20"));
        circuits.add(circuit("hopper-double-chest",
            "A hopper above the left half of a double chest fills the right half first, which is the half Java's compound container reads first.",
            "set 5 1 5 minecraft:chest[facing=north,type=right,waterlogged=false]",
            "set 4 1 5 minecraft:chest[facing=north,type=left,waterlogged=false]",
            "set 4 2 5 minecraft:hopper[enabled=true,facing=down]",
            "put 4 2 5 0 minecraft:stone 2",
            "tick 12"));
        circuits.add(circuit("hopper-pickup",
            "A hopper takes the dropped stacks lying on it, a whole stack a move, and takes what fits of one it has no room for.",
            "set 5 1 5 minecraft:hopper[enabled=true,facing=down]",
            "put 5 1 5 0 minecraft:dirt 64",
            "put 5 1 5 1 minecraft:dirt 64",
            "put 5 1 5 2 minecraft:dirt 64",
            "drop 5.5 2.0 5.5 minecraft:stone 10",
            "drop 5.5 2.0 5.5 minecraft:stone 60",
            "drop 5.5 2.0 5.5 minecraft:dirt 3",
            "drop 5.5 2.0 5.5 minecraft:cobblestone 1",
            "tick 20"));
        circuits.add(circuit("hopper-pickup-through-blocks",
            "A hopper takes a stack lying on soul sand, mud, a bottom slab, a carpet or a honey block above it, and one inside a beehive, but not one inside a full block.",
            "fill 1 1 5 13 1 5 minecraft:hopper[enabled=true,facing=down]",
            "set 1 2 5 minecraft:soul_sand",
            "set 3 2 5 minecraft:mud",
            "set 5 2 5 minecraft:stone_slab[type=bottom,waterlogged=false]",
            "set 7 2 5 minecraft:white_carpet",
            "set 9 2 5 minecraft:honey_block",
            "set 11 2 5 minecraft:beehive[facing=north,honey_level=0]",
            "set 13 2 5 minecraft:stone",
            "drop 1.5 2.875 5.5 minecraft:stone 1",
            "drop 3.5 2.875 5.5 minecraft:stone 2",
            "drop 5.5 2.5 5.5 minecraft:stone 3",
            "drop 7.5 2.0625 5.5 minecraft:stone 4",
            "drop 9.5 2.9375 5.5 minecraft:stone 5",
            "drop 11.5 2.5 5.5 minecraft:stone 6",
            "drop 13.5 2.5 5.5 minecraft:stone 7",
            "tick 3"));
        circuits.add(circuit("hopper-decorated-pot",
            "A hopper fills a decorated pot with one kind of item, up to a stack.",
            "set 5 1 5 minecraft:decorated_pot[cracked=false,facing=north,waterlogged=false]",
            "set 5 2 5 minecraft:hopper[enabled=true,facing=down]",
            "put 5 2 5 0 minecraft:stone 2",
            "put 5 2 5 1 minecraft:dirt 1",
            "tick 20"));
        circuits.add(circuit("hopper-lock-items",
            "A powered hopper holds its items, and passes them on again once the power is gone.",
            "set 4 1 5 minecraft:lever[face=floor,facing=north,powered=false]",
            "set 5 1 5 minecraft:hopper[enabled=true,facing=east]",
            "set 6 1 5 minecraft:chest[facing=north,type=single,waterlogged=false]",
            "use 4 1 5",
            "put 5 1 5 0 minecraft:stone 2",
            "tick 12",
            "use 4 1 5",
            "tick 12"));
        return circuits;
    }

    /**
     * A `ServerLevel` that keeps its blocks in a map. It is allocated with `Unsafe.allocateInstance`,
     * so neither its constructor nor `ServerLevel`'s ever runs, and only the methods below, and
     * Java's own code that reads through them, are reached.
     */
    static final class CircuitLevel extends ServerLevel {
        private static final net.minecraft.world.level.border.WorldBorder BORDER = new net.minecraft.world.level.border.WorldBorder();
        /** The built-in registries, which is all a moving piston's block lookup reads. */
        private static final net.minecraft.core.RegistryAccess REGISTRIES = net.minecraft.core.RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY);
        Map<BlockPos, BlockState> blocks;
        Map<BlockPos, BlockEntity> blockEntities;
        Map<BlockPos, BoundTicker> tickersByPos;
        List<BoundTicker> tickers;
        List<BoundTicker> pendingTickers;
        LevelTicks<Block> blockTicks;
        LevelTicks<Fluid> fluidTicks;
        LinkedHashSet<BlockEventData> blockEvents;
        GameRules gameRules;
        List<String> sounds;
        List<ItemEntity> items;
        int entityIds;
        LootlessServer server;
        net.minecraft.world.item.crafting.RecipeManager recipes;
        long gameTime;
        long subTicks;

        /** Never called; it exists because the compiler needs a constructor to chain to. */
        private CircuitLevel() {
            // run.mjs fills the arguments in from this release's constructor; see
            // packages/bedrock-data/utils/java/superArguments.ts.
            super(JSP_SUPER_ARGUMENTS_SERVER_LEVEL);
        }

        void reset() {
            blocks = new HashMap<>();
            blockEntities = new HashMap<>();
            tickersByPos = new HashMap<>();
            tickers = new ArrayList<>();
            pendingTickers = new ArrayList<>();
            blockTicks = new LevelTicks<>(chunk -> true);
            blockTicks.addContainer(new ChunkPos(0, 0), new LevelChunkTicks<>());
            fluidTicks = new LevelTicks<>(chunk -> true);
            fluidTicks.addContainer(new ChunkPos(0, 0), new LevelChunkTicks<>());
            blockEvents = new LinkedHashSet<>();
            sounds = new ArrayList<>();
            items = new ArrayList<>();
            gameRules = new GameRules(FeatureFlags.VANILLA_SET);
            gameTime = 0;
            subTicks = 0;
        }

        @Override public BlockState getBlockState(final BlockPos pos) {
            BlockState state = blocks.get(pos);
            return state == null ? Blocks.AIR.defaultBlockState() : state;
        }

        @Override public FluidState getFluidState(final BlockPos pos) {
            return getBlockState(pos).getFluidState();
        }

        /**
         * `Level.setBlock`, with the chunk write replaced by {@link #setChunkBlockState}.
         *
         * @javaSee Level.setBlock(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;II)Z
         */
        @Override public boolean setBlock(final BlockPos pos, final BlockState state, final int flags, final int recursion) {
            BlockPos at = pos.immutable();
            Block block = state.getBlock();
            BlockState old = setChunkBlockState(at, state, flags);
            if (old == null) return false;
            BlockState now = getBlockState(at);
            if (now != state) return true;
            if ((flags & 1) != 0) {
                updateNeighborsAt(at, old.getBlock());
                if (state.hasAnalogOutputSignal()) updateNeighbourForOutputSignal(at, block);
            }
            if ((flags & 16) == 0 && recursion > 0) {
                int shapeFlags = flags & -34;
                old.updateIndirectNeighbourShapes(this, at, shapeFlags, recursion - 1);
                state.updateNeighbourShapes(this, at, shapeFlags, recursion - 1);
                state.updateIndirectNeighbourShapes(this, at, shapeFlags, recursion - 1);
            }
            return true;
        }

        /**
         * The part of `LevelChunk.setBlockState` a circuit reaches: the write, the old block's
         * removal hooks, the new block's `onPlace` and its block entity. Heightmaps and light are
         * left out; no circuit reads them.
         *
         * @javaSee LevelChunk.setBlockState
         */
        private BlockState setChunkBlockState(final BlockPos pos, final BlockState state, final int flags) {
            BlockState old = getBlockState(pos);
            if (old == state) return null;
            if (state.isAir()) blocks.remove(pos);
            else blocks.put(pos, state);
            Block block = state.getBlock();
            boolean blockChanged = !old.is(block);
            boolean movedByPiston = (flags & 64) != 0;
            boolean sideEffects = (flags & 256) == 0;
            if (blockChanged && old.hasBlockEntity() && !state.shouldChangedStateKeepBlockEntity(old)) {
                if (sideEffects) {
                    BlockEntity entity = blockEntities.get(pos);
                    if (entity != null) entity.preRemoveSideEffects(pos, old);
                }
                removeBlockEntity(pos);
            }
            if ((blockChanged || block instanceof net.minecraft.world.level.block.BaseRailBlock) && ((flags & 1) != 0 || movedByPiston)) {
                old.affectNeighborsAfterRemoval(this, pos, movedByPiston);
            }
            if (!getBlockState(pos).is(block)) return null;
            if ((flags & 512) == 0) state.onPlace(this, pos, old, movedByPiston);
            if (state.hasBlockEntity()) {
                BlockEntity entity = blockEntities.get(pos);
                if (entity != null && !entity.isValidBlockState(state)) {
                    removeBlockEntity(pos);
                    entity = null;
                }
                if (entity == null) {
                    entity = ((EntityBlock) block).newBlockEntity(pos, state);
                    if (entity != null) addAndRegisterBlockEntity(entity);
                } else {
                    entity.setBlockState(state);
                    updateBlockEntityTicker(entity);
                }
            }
            return old;
        }

        private void addAndRegisterBlockEntity(final BlockEntity entity) {
            BlockPos pos = entity.getBlockPos();
            if (!getBlockState(pos).hasBlockEntity()) return;
            entity.setLevel(this);
            entity.clearRemoved();
            BlockEntity old = blockEntities.put(pos.immutable(), entity);
            if (old != null && old != entity) old.setRemoved();
            updateBlockEntityTicker(entity);
        }

        @SuppressWarnings("unchecked")
        private <T extends BlockEntity> void updateBlockEntityTicker(final T entity) {
            BlockState state = entity.getBlockState();
            BlockEntityTicker<T> ticker = state.getTicker(this, (net.minecraft.world.level.block.entity.BlockEntityType<T>) entity.getType());
            BlockPos pos = entity.getBlockPos();
            if (ticker == null) {
                BoundTicker bound = tickersByPos.remove(pos);
                if (bound != null) bound.entity = null;
                return;
            }
            BoundTicker bound = tickersByPos.get(pos);
            if (bound != null) {
                bound.entity = entity;
                bound.ticker = (BlockEntityTicker<BlockEntity>) ticker;
                return;
            }
            bound = new BoundTicker(entity, (BlockEntityTicker<BlockEntity>) ticker);
            tickersByPos.put(pos.immutable(), bound);
            pendingTickers.add(bound);
        }

        @Override public BlockEntity getBlockEntity(final BlockPos pos) {
            BlockEntity entity = blockEntities.get(pos);
            if (entity != null) return entity;
            BlockState state = getBlockState(pos);
            if (!state.hasBlockEntity()) return null;
            entity = ((EntityBlock) state.getBlock()).newBlockEntity(pos.immutable(), state);
            if (entity != null) addAndRegisterBlockEntity(entity);
            return entity;
        }

        @Override public void setBlockEntity(final BlockEntity entity) {
            addAndRegisterBlockEntity(entity);
        }

        @Override public void removeBlockEntity(final BlockPos pos) {
            BlockEntity entity = blockEntities.remove(pos);
            if (entity != null) entity.setRemoved();
            BoundTicker bound = tickersByPos.remove(pos);
            if (bound != null) bound.entity = null;
        }

        /** `Level.destroyBlock` without the drops, which need the server's loot tables. */
        @Override public boolean destroyBlock(final BlockPos pos, final boolean drop, final Entity breaker, final int recursion) {
            BlockState state = getBlockState(pos);
            if (state.isAir()) return false;
            return setBlock(pos, getFluidState(pos).createLegacyBlock(), 3, recursion);
        }

        @Override public <T> ScheduledTick<T> createTick(final BlockPos pos, final T type, final int delay, final TickPriority priority) {
            return new ScheduledTick<>(type, pos, gameTime + delay, priority, subTicks++);
        }

        @Override public <T> ScheduledTick<T> createTick(final BlockPos pos, final T type, final int delay) {
            return new ScheduledTick<>(type, pos, gameTime + delay, subTicks++);
        }

        @Override public LevelTicks<Block> getBlockTicks() { return blockTicks; }
        @Override public LevelTicks<Fluid> getFluidTicks() { return fluidTicks; }
        @Override public long getGameTime() { return gameTime; }
        @Override public RandomSource getRandom() { return random; }
        @Override public GameRules getGameRules() { return gameRules; }
        @Override public FeatureFlagSet enabledFeatures() { return FeatureFlags.VANILLA_SET; }
        @Override public boolean isInValidBounds(final BlockPos pos) { return pos.getY() >= -64 && pos.getY() < 320; }
        @Override public int getMinY() { return -64; }
        @Override public int getHeight() { return 384; }
        @Override public boolean isLoaded(final BlockPos pos) { return true; }
        @Override public boolean shouldTickBlocksAt(final long chunk) { return true; }
        @Override public boolean hasChunk(final int x, final int z) { return true; }
        @Override public net.minecraft.world.level.border.WorldBorder getWorldBorder() { return BORDER; }
        @Override public net.minecraft.core.RegistryAccess registryAccess() { return REGISTRIES; }
        @Override public net.minecraft.server.MinecraftServer getServer() { return server; }

        @Override public void blockEvent(final BlockPos pos, final Block block, final int a, final int b) {
            blockEvents.add(new BlockEventData(pos.immutable(), block, a, b));
        }

        @Override public void gameEvent(final Holder<GameEvent> event, final Vec3 position, final GameEvent.Context context) {}
        @Override public void playSeededSound(final Entity except, final double x, final double y, final double z, final Holder<SoundEvent> sound, final SoundSource category, final float volume, final float pitch, final long seed) {
            heard(BlockPos.containing(x, y, z), sound.value().location().toString(), volume, except != null);
        }
        @Override public void playSeededSound(final Entity except, final Entity source, final Holder<SoundEvent> sound, final SoundSource category, final float volume, final float pitch, final long seed) {}

        /**
         * A level event the client plays a sound for. Of the events a circuit raises, two play one,
         * at the volume the client's `LevelEventHandler` gives it: an empty dispenser's click,
         * `DISPENSER_FAIL`, and a torch burning out, `REDSTONE_TORCH_BURNOUT`.
         */
        @Override public void levelEvent(final Entity source, final int type, final BlockPos pos, final int data) {
            if (type == 1001) heard(pos, "minecraft:block.dispenser.fail", 1.0f, false);
            if (type == 1502) heard(pos, "minecraft:block.redstone_torch.burnout", 0.5f, false);
        }

        /**
         * Records a sound: the block it plays in, its event, its volume, and whether the player whose
         * use made it is left out because a Java client plays its own use itself. Pitch is not kept:
         * several classes roll it.
         */
        private void heard(final BlockPos at, final String sound, final float volume, final boolean predicted) {
            sounds.add(at.getX() + " " + at.getY() + " " + at.getZ() + " " + sound + " " + volume + (predicted ? " predicted" : ""));
        }
        @Override public void sendBlockUpdated(final BlockPos pos, final BlockState from, final BlockState to, final int flags) {}
        /** There is no chunk to mark unsaved; `BlockEntity.setChanged` still tells the comparators. */
        @Override public void blockEntityChanged(final BlockPos pos) {}

        /**
         * A recipe manager with no recipes, which a furnace given an item reads for its cook time. A
         * circuit never gives a furnace both something to cook and fuel, so nothing it records turns
         * on a recipe.
         */
        @Override public net.minecraft.world.item.crafting.RecipeManager recipeAccess() {
            return recipes;
        }
        @Override public void setBlocksDirty(final BlockPos pos, final BlockState from, final BlockState to) {}
        @Override public void updatePOIOnBlockStateChange(final BlockPos pos, final BlockState from, final BlockState to) {}
        @Override public boolean addFreshEntity(final Entity entity) { return false; }
        @Override public List<Entity> getEntities(final Entity except, final AABB box, final Predicate<? super Entity> predicate) { return List.of(); }
        @Override public <T extends Entity> void getEntities(final EntityTypeTest<Entity, T> type, final AABB box, final Predicate<? super T> predicate, final List<? super T> into, final int limit) {}
        @Override public <T extends Entity> List<T> getEntities(final EntityTypeTest<Entity, T> type, final AABB box, final Predicate<? super T> predicate) { return List.of(); }
        /** An id for a new entity; there is no chunk source to check one against. */
        @Override public int getNextEntityId() {
            return ++entityIds;
        }

        /** The item entities a circuit dropped, in the order it dropped them, as Java's entity sections list them. */
        @Override public <T extends Entity> List<T> getEntitiesOfClass(final Class<T> type, final AABB box, final Predicate<? super T> predicate) {
            List<T> found = new ArrayList<>();
            for (ItemEntity item : items) {
                if (!type.isInstance(item) || !item.getBoundingBox().intersects(box)) continue;
                T entity = type.cast(item);
                if (predicate.test(entity)) found.add(entity);
            }
            return found;
        }
        @Override public List<ServerPlayer> players() { return List.of(); }

        /**
         * One game tick, in `ServerLevel.tick`'s order: the clock, the scheduled block and fluid
         * ticks, block events, then block entities.
         *
         * @javaSee ServerLevel.tick
         */
        void runTick() {
            gameTime++;
            blockTicks.tick(gameTime, 65536, (pos, block) -> {
                BlockState state = getBlockState(pos);
                if (state.is(block)) state.tick(this, pos, random);
            });
            fluidTicks.tick(gameTime, 65536, (pos, fluid) -> {
                FluidState state = getFluidState(pos);
                if (state.is(fluid)) state.tick(this, pos, getBlockState(pos));
            });
            runBlockEvents();
            tickBlockEntities();
        }

        /** @javaSee ServerLevel.runBlockEvents */
        private void runBlockEvents() {
            while (!blockEvents.isEmpty()) {
                Iterator<BlockEventData> first = blockEvents.iterator();
                BlockEventData event = first.next();
                first.remove();
                BlockState state = getBlockState(event.pos());
                if (state.is(event.block())) state.triggerEvent(this, event.pos(), event.paramA(), event.paramB());
            }
        }

        /** @javaSee Level.tickBlockEntities */
        @Override public void tickBlockEntities() {
            if (!pendingTickers.isEmpty()) {
                tickers.addAll(pendingTickers);
                pendingTickers.clear();
            }
            Iterator<BoundTicker> iterator = tickers.iterator();
            while (iterator.hasNext()) {
                BoundTicker bound = iterator.next();
                if (bound.entity == null || bound.entity.isRemoved()) {
                    iterator.remove();
                    continue;
                }
                BlockPos pos = bound.entity.getBlockPos();
                BlockState state = getBlockState(pos);
                if (bound.entity.getType().isValid(state)) bound.ticker.tick(this, pos, state, bound.entity);
            }
        }
    }

    /**
     * A server whose only member a circuit reaches is its loot tables, which are empty: a piston
     * that breaks dust drops it through `Block.dropResources`, and the dump records blocks, not
     * drops. Allocated without its constructor, like the level.
     */
    static final class LootlessServer extends net.minecraft.server.dedicated.DedicatedServer {
        /** Never called; it exists because the compiler needs a constructor to chain to. */
        private LootlessServer() {
            super(null, null, null, null, null, null, null, null, null, null);
        }

        @Override public net.minecraft.server.ReloadableServerRegistries.Holder reloadableRegistries() {
            return new net.minecraft.server.ReloadableServerRegistries.Holder(CircuitLevel.REGISTRIES);
        }
    }

    /** A block entity and its ticker, rebound when the block's state gives it another. */
    static final class BoundTicker {
        BlockEntity entity;
        BlockEntityTicker<BlockEntity> ticker;

        BoundTicker(final BlockEntity entity, final BlockEntityTicker<BlockEntity> ticker) {
            this.entity = entity;
            this.ticker = ticker;
        }
    }


    public static void main(final String[] args) throws Exception {
        if (args.length != 1) {
            System.err.println("usage: DumpCircuitVectors <output-file>");
            System.exit(2);
        }
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();
        bindVanillaTags();
        // An item stack reads its item's components, which only a loaded server binds. A hopper
        // reads the stack size and a furnace the fuel component, so the vanilla ones are bound.
        BuiltInRegistries.DATA_COMPONENT_INITIALIZERS.build(VanillaRegistries.createWorldLookup())
            .forEach(net.minecraft.core.component.DataComponentInitializers.PendingComponents::apply);

        Field unsafeField = sun.misc.Unsafe.class.getDeclaredField("theUnsafe");
        unsafeField.setAccessible(true);
        sun.misc.Unsafe unsafe = (sun.misc.Unsafe) unsafeField.get(null);

        CircuitLevel level = (CircuitLevel) unsafe.allocateInstance(CircuitLevel.class);
        setField(unsafe, net.minecraft.world.level.Level.class, level, "neighborUpdater", new CollectingNeighborUpdater(level, 1_000_000));
        setField(unsafe, net.minecraft.world.level.Level.class, level, "random", RandomSource.create(0L));
        setField(unsafe, net.minecraft.world.level.Level.class, level, "soundSeedGenerator", RandomSource.create(0L));

        level.server = (LootlessServer) unsafe.allocateInstance(LootlessServer.class);
        // Allocated like the level: its constructor reads a recipe registry this level has none of.
        level.recipes = (net.minecraft.world.item.crafting.RecipeManager) unsafe.allocateInstance(net.minecraft.world.item.crafting.RecipeManager.class);
        setField(unsafe, net.minecraft.world.item.crafting.RecipeManager.class, level.recipes, "recipes", net.minecraft.world.item.crafting.RecipeMap.EMPTY);

        ServerPlayer player = (ServerPlayer) unsafe.allocateInstance(ServerPlayer.class);
        setField(unsafe, Player.class, player, "abilities", new Abilities());

        Method connectionState = RedstoneWireBlock.class.getDeclaredMethod("getConnectionState", BlockGetter.class, BlockState.class, BlockPos.class);
        connectionState.setAccessible(true);
        Field crossField = RedstoneWireBlock.class.getDeclaredField("crossState");
        crossField.setAccessible(true);
        BlockState cross = (BlockState) crossField.get(Blocks.REDSTONE_WIRE);

        List<String> entries = new ArrayList<>();
        // Java keeps a torch's recent toggles per level in a static map. Every circuit starts its
        // clock again on the same level, so the toggles of an earlier circuit would never age out.
        Field recentToggles = net.minecraft.world.level.block.RedstoneTorchBlock.class.getDeclaredField("RECENT_TOGGLES");
        recentToggles.setAccessible(true);
        for (Circuit circuit : circuits()) {
            level.reset();
            ((Map<?, ?>) recentToggles.get(null)).clear();
            for (int x = 0; x < 16; x++) {
                for (int z = 0; z < 16; z++) level.blocks.put(new BlockPos(x, 0, z), Blocks.STONE.defaultBlockState());
            }
            int[] box = boxOf(circuit);
            Map<BlockPos, BlockState> seen = snapshot(level, box);
            Map<BlockPos, String> seenItems = new HashMap<>();
            List<String> frames = new ArrayList<>();
            for (String step : circuit.steps()) {
                String[] parts = step.split(" ");
                switch (parts[0]) {
                    case "set" -> {
                        BlockPos at = new BlockPos(Integer.parseInt(parts[1]), Integer.parseInt(parts[2]), Integer.parseInt(parts[3]));
                        BlockState state = placed(level, at, parts[4], connectionState, cross);
                        level.setBlock(at, state, 3);
                        placedBy(level, at, state, player);
                        frames.add(frame(step, level, box, seen, seenItems));
                    }
                    case "fill" -> {
                        int[] from = { Integer.parseInt(parts[1]), Integer.parseInt(parts[2]), Integer.parseInt(parts[3]) };
                        int[] to = { Integer.parseInt(parts[4]), Integer.parseInt(parts[5]), Integer.parseInt(parts[6]) };
                        for (int x = from[0]; x <= to[0]; x++) {
                            for (int y = from[1]; y <= to[1]; y++) {
                                for (int z = from[2]; z <= to[2]; z++) {
                                    BlockPos at = new BlockPos(x, y, z);
                                    BlockState state = placed(level, at, parts[7], connectionState, cross);
                                    level.setBlock(at, state, 3);
                                    placedBy(level, at, state, player);
                                }
                            }
                        }
                        frames.add(frame(step, level, box, seen, seenItems));
                    }
                    case "use" -> {
                        BlockPos at = new BlockPos(Integer.parseInt(parts[1]), Integer.parseInt(parts[2]), Integer.parseInt(parts[3]));
                        BlockState state = level.getBlockState(at);
                        state.useWithoutItem(level, player, new BlockHitResult(Vec3.atCenterOf(at), Direction.UP, at, false));
                        frames.add(frame(step, level, box, seen, seenItems));
                    }
                    case "put" -> {
                        BlockPos at = new BlockPos(Integer.parseInt(parts[1]), Integer.parseInt(parts[2]), Integer.parseInt(parts[3]));
                        Container container = (Container) level.getBlockEntity(at);
                        Item item = BuiltInRegistries.ITEM.getValue(Identifier.parse(parts[5]));
                        container.setItem(Integer.parseInt(parts[4]), new ItemStack(item, Integer.parseInt(parts[6])));
                        container.setChanged();
                        frames.add(frame(step, level, box, seen, seenItems));
                    }
                    case "drop" -> {
                        Item item = BuiltInRegistries.ITEM.getValue(Identifier.parse(parts[4]));
                        ItemEntity entity = new ItemEntity(level, Double.parseDouble(parts[1]), Double.parseDouble(parts[2]), Double.parseDouble(parts[3]), new ItemStack(item, Integer.parseInt(parts[5])));
                        entity.setDeltaMovement(Vec3.ZERO);
                        level.items.add(entity);
                        frames.add(frame(step, level, box, seen, seenItems));
                    }
                    case "remove" -> {
                        BlockPos at = new BlockPos(Integer.parseInt(parts[1]), Integer.parseInt(parts[2]), Integer.parseInt(parts[3]));
                        level.setBlock(at, Blocks.AIR.defaultBlockState(), 3);
                        frames.add(frame(step, level, box, seen, seenItems));
                    }
                    case "tick" -> {
                        int count = Integer.parseInt(parts[1]);
                        for (int i = 0; i < count; i++) {
                            level.runTick();
                            frames.add(frame("tick", level, box, seen, seenItems));
                        }
                    }
                    default -> throw new IllegalArgumentException(circuit.name() + ": unknown step " + step);
                }
            }
            entries.add("{\"name\":" + quote(circuit.name()) + ",\"about\":" + quote(circuit.about())
                + ",\"box\":[" + box[0] + "," + box[1] + "," + box[2] + "," + box[3] + "," + box[4] + "," + box[5] + "]"
                + ",\"steps\":[" + String.join(",", circuit.steps().stream().map(DumpCircuitVectors::quote).toList()) + "]"
                + ",\"frames\":[" + String.join(",", frames) + "]}");
        }
        Files.writeString(Path.of(args[0]), "{\"circuits\":[" + String.join(",", entries) + "]}", StandardCharsets.UTF_8);
    }

    /**
     * Binds the vanilla data pack's tags to the built-in registries, as a server does on start, so
     * a block or an item asked about a tag answers as it would in a world: a furnace gives up an
     * empty bucket through its bottom by `#minecraft:furnace_fuel_bottom_takeable`.
     */
    private static void bindVanillaTags() {
        net.minecraft.server.packs.repository.PackRepository packs = net.minecraft.server.packs.repository.ServerPacksSource.createVanillaTrustedRepository();
        packs.reload();
        packs.setSelected(List.of("vanilla"));
        try (net.minecraft.server.packs.resources.MultiPackResourceManager resources = new net.minecraft.server.packs.resources.MultiPackResourceManager(net.minecraft.server.packs.PackType.SERVER_DATA, packs.openAllSelected())) {
            net.minecraft.core.RegistryAccess.Frozen builtIn = net.minecraft.core.RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY);
            net.minecraft.tags.TagLoader.loadTagsForExistingRegistries(resources, builtIn).forEach(net.minecraft.core.Registry.PendingTags::apply);
        }
    }

    /**
     * Java attaches a tripwire hook in `setPlacedBy`, which only a placing player runs, so a hook
     * set without it would never find its string. Every `set` and `fill` position runs it.
     */
    private static void placedBy(final CircuitLevel level, final BlockPos at, final BlockState state, final ServerPlayer player) {
        if (state.getBlock() instanceof net.minecraft.world.level.block.TripWireHookBlock) {
            state.getBlock().setPlacedBy(level, at, level.getBlockState(at), player, net.minecraft.world.item.ItemStack.EMPTY);
        }
    }

    /** The state a `set` writes: a bare wire takes the shape Java's item gives it there. */
    private static BlockState placed(final CircuitLevel level, final BlockPos at, final String spelling, final Method connectionState, final BlockState cross) throws Exception {
        BlockState state = parse(spelling);
        if (spelling.equals("minecraft:redstone_wire")) return (BlockState) connectionState.invoke(Blocks.REDSTONE_WIRE, level, cross, at);
        return state;
    }

    /** The box the dump watches: every position a step names, widened by {@link #MARGIN}, above the floor. */
    private static int[] boxOf(final Circuit circuit) {
        int[] box = { Integer.MAX_VALUE, Integer.MAX_VALUE, Integer.MAX_VALUE, Integer.MIN_VALUE, Integer.MIN_VALUE, Integer.MIN_VALUE };
        for (String step : circuit.steps()) {
            String[] parts = step.split(" ");
            if (parts[0].equals("tick")) continue;
            int corners = parts[0].equals("fill") ? 2 : 1;
            for (int corner = 0; corner < corners; corner++) {
                for (int axis = 0; axis < 3; axis++) {
                    int value = (int) Math.floor(Double.parseDouble(parts[1 + corner * 3 + axis]));
                    box[axis] = Math.min(box[axis], value);
                    box[axis + 3] = Math.max(box[axis + 3], value);
                }
            }
        }
        for (int axis = 0; axis < 3; axis++) {
            box[axis] -= MARGIN;
            box[axis + 3] += MARGIN;
        }
        box[1] = Math.max(box[1], 1);
        return box;
    }

    private static Map<BlockPos, BlockState> snapshot(final CircuitLevel level, final int[] box) {
        Map<BlockPos, BlockState> states = new HashMap<>();
        for (int x = box[0]; x <= box[3]; x++) {
            for (int y = box[1]; y <= box[4]; y++) {
                for (int z = box[2]; z <= box[5]; z++) {
                    BlockPos at = new BlockPos(x, y, z);
                    states.put(at, level.getBlockState(at));
                }
            }
        }
        return states;
    }

    /**
     * The slots of each container block entity in the box, by position: one entry per slot,
     * `item count` or empty, joined by commas.
     */
    private static Map<BlockPos, String> containers(final CircuitLevel level, final int[] box) {
        Map<BlockPos, String> contents = new HashMap<>();
        for (Map.Entry<BlockPos, BlockEntity> entry : level.blockEntities.entrySet()) {
            BlockPos at = entry.getKey();
            if (at.getX() < box[0] || at.getY() < box[1] || at.getZ() < box[2] || at.getX() > box[3] || at.getY() > box[4] || at.getZ() > box[5]) continue;
            if (!(entry.getValue() instanceof Container container)) continue;
            List<String> slots = new ArrayList<>();
            for (int slot = 0; slot < container.getContainerSize(); slot++) {
                ItemStack stack = container.getItem(slot);
                slots.add(stack.isEmpty() ? "" : BuiltInRegistries.ITEM.getKey(stack.getItem()) + " " + stack.getCount());
            }
            contents.put(at, String.join(",", slots));
        }
        return contents;
    }

    /**
     * One step's record: what it was, each watched block whose state it changed, each container
     * whose slots it changed, and the sounds it played.
     */
    private static String frame(final String step, final CircuitLevel level, final int[] box, final Map<BlockPos, BlockState> seen, final Map<BlockPos, String> seenItems) {
        Map<String, String> changes = new TreeMap<>();
        for (Map.Entry<BlockPos, BlockState> entry : snapshot(level, box).entrySet()) {
            BlockState before = seen.get(entry.getKey());
            if (before == entry.getValue()) continue;
            seen.put(entry.getKey(), entry.getValue());
            BlockPos at = entry.getKey();
            changes.put(at.getX() + " " + at.getY() + " " + at.getZ(), BlockStateParser.serialize(entry.getValue()));
        }
        List<String> fields = new ArrayList<>();
        for (Map.Entry<String, String> entry : changes.entrySet()) fields.add(quote(entry.getKey()) + ":" + quote(entry.getValue()));
        Map<String, String> items = new TreeMap<>();
        for (Map.Entry<BlockPos, String> entry : containers(level, box).entrySet()) {
            if (entry.getValue().equals(seenItems.get(entry.getKey()))) continue;
            seenItems.put(entry.getKey(), entry.getValue());
            BlockPos at = entry.getKey();
            items.put(at.getX() + " " + at.getY() + " " + at.getZ(), entry.getValue());
        }
        List<String> itemFields = new ArrayList<>();
        for (Map.Entry<String, String> entry : items.entrySet()) itemFields.add(quote(entry.getKey()) + ":" + quote(entry.getValue()));
        List<String> drops = new ArrayList<>();
        for (int index = 0; index < level.items.size(); index++) {
            ItemEntity item = level.items.get(index);
            if (item.isAlive()) drops.add(quote(index + " " + BuiltInRegistries.ITEM.getKey(item.getItem().getItem()) + " " + item.getItem().getCount()));
        }
        List<String> sounds = level.sounds.stream().map(DumpCircuitVectors::quote).toList();
        level.sounds.clear();
        return "{\"step\":" + quote(step) + ",\"changes\":{" + String.join(",", fields) + "},\"items\":{" + String.join(",", itemFields) + "},\"drops\":[" + String.join(",", drops) + "],\"sounds\":[" + String.join(",", sounds) + "]}";
    }

    private static BlockState parse(final String spelling) throws Exception {
        return BlockStateParser.parseForBlock(BuiltInRegistries.BLOCK, spelling, false).blockState();
    }

    private static void setField(final sun.misc.Unsafe unsafe, final Class<?> owner, final Object target, final String name, final Object value) throws Exception {
        Field field = owner.getDeclaredField(name);
        unsafe.putObject(target, unsafe.objectFieldOffset(field), value);
    }

    private static String quote(final String text) {
        return "\"" + text.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }
}
