import java.io.IOException;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.IdentityHashMap;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import sun.misc.Unsafe;

import com.mojang.serialization.Lifecycle;
import net.minecraft.SharedConstants;
import net.minecraft.core.Holder;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.MappedRegistry;
import net.minecraft.core.RegistrationInfo;
import net.minecraft.core.Registry;
import net.minecraft.core.RegistryAccess;
import net.minecraft.core.component.DataComponentMap;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.Bootstrap;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.debug.ServerDebugSubscribers;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.entity.ai.control.MoveControl;
import net.minecraft.world.entity.ai.control.SmoothSwimmingMoveControl;
import net.minecraft.world.attribute.EnvironmentAttributeSystem;
import net.minecraft.world.entity.ai.navigation.PathNavigation;
import net.minecraft.world.level.pathfinder.NodeEvaluator;
import net.minecraft.world.level.pathfinder.PathType;
import net.minecraft.world.entity.ai.attributes.AttributeInstance;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.DefaultAttributes;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.SupportType;
import net.minecraft.world.level.EmptyBlockGetter;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.material.MapColor;
import net.minecraft.world.level.storage.LevelData;
import net.minecraft.world.level.storage.PrimaryLevelData;
import net.minecraft.world.level.storage.WorldData;
import net.minecraft.server.ServerScoreboard;

/**
 * Dumps the block properties, block support facts, entity attributes, navigation, tracking and
 * sounds Java Edition keeps in code and publishes in no report. Run against the unobfuscated server
 * jar on the classpath; writes six JSON files into the output directory given as the only argument. The runner script beside this
 * file compiles and invokes it; docs/research/java-code-only-behavior.md section 1 describes the
 * approach.
 */
public final class DumpJavaData {
    public static void main(String[] args) throws Exception {
        if (args.length != 1) {
            System.err.println("usage: DumpJavaData <output-directory>");
            System.exit(2);
        }
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();
        initializeProbeItems();

        Path out = Path.of(args[0]);
        Files.createDirectories(out);
        write(out.resolve("block_properties.json"), dumpBlocks());
        write(out.resolve("block_support.json"), dumpBlockSupport());
        write(out.resolve("entity_attributes.json"), dumpEntities());
        write(out.resolve("entity_navigation.json"), dumpEntityNavigation());
        write(out.resolve("entity_tracking.json"), dumpEntityTracking());
        write(out.resolve("sounds.json"), dumpSounds());
    }

    private static void write(Path file, String json) throws IOException {
        Files.writeString(file, json, StandardCharsets.UTF_8);
        System.out.println("wrote " + file);
    }

    /** Lets constructor-only item stacks work without loading the server's dynamic registry tags. */
    private static void initializeProbeItems() throws Exception {
        Method bindComponents = Holder.Reference.class.getDeclaredMethod("bindComponents", DataComponentMap.class);
        bindComponents.setAccessible(true);
        for (Item item : List.of(Items.POTION, Items.MILK_BUCKET)) {
            bindComponents.invoke(item.builtInRegistryHolder(), DataComponentMap.EMPTY);
        }
    }

    /** Names each canonical instance of a class holding public static constants, like SoundType. */
    private static Map<Object, String> constantNames(Class<?> holder, Class<?> type) throws Exception {
        Map<Object, String> names = new IdentityHashMap<>();
        for (Field field : holder.getFields()) {
            if (Modifier.isStatic(field.getModifiers()) && type.isAssignableFrom(field.getType())) {
                names.putIfAbsent(field.get(null), field.getName().toLowerCase());
            }
        }
        return names;
    }

    /**
     * 26.3's `SoundType` constants by instance, named the way {@link #constantNames} names them.
     * 26.4 replaced the class with the data-driven `block_sound_set` registry, so the map is empty
     * there and {@link #soundName} reads the state's registry key instead.
     */
    private static Map<Object, String> soundTypeNames() throws Exception {
        try {
            Class<?> soundType = Class.forName("net.minecraft.world.level.block.SoundType");
            return constantNames(soundType, soundType);
        } catch (ClassNotFoundException absent) {
            return Map.of();
        }
    }

    /**
     * A state's sound: the `SoundType` constant's name through 26.3, and the `block_sound_set`
     * id, such as `minecraft:stone`, from 26.4 on, or `none` for a state without one. Reflection keeps one source compiling
     * against both.
     */
    private static String soundName(BlockState state, Map<Object, String> soundNames) {
        try {
            Method getSoundType = state.getClass().getMethod("getSoundType");
            return soundNames.get(getSoundType.invoke(state));
        } catch (NoSuchMethodException absent) {
            try {
                Optional<?> key = (Optional<?>) state.getClass().getMethod("getSounds").invoke(state);
                // Water, lava and the bubble column carry no sound set in 26.4.
                return key.map(DumpJavaData::resourceKeyId).orElse("none");
            } catch (ReflectiveOperationException error) {
                throw new IllegalStateException("Could not read a block state's sound set", error);
            }
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("Could not read a block state's sound type", error);
        }
    }

    private static String resourceKeyId(Object key) {
        try {
            return key.getClass().getMethod("identifier").invoke(key).toString();
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("Could not read a resource key's id", error);
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<Block, Integer> fireOdds(String fieldName) throws Exception {
        Field field = Blocks.FIRE.getClass().getDeclaredField(fieldName);
        field.setAccessible(true);
        return (Map<Block, Integer>) field.get(Blocks.FIRE);
    }

    private static String stateKey(BlockState state) {
        return state.getValues()
                .map(value -> value.property().getName() + "=" + value.valueName())
                .sorted()
                .collect(Collectors.joining(","));
    }

    private static String dumpBlocks() throws Exception {
        Map<Object, String> soundNames = soundTypeNames();
        Map<Object, String> mapColorNames = constantNames(MapColor.class, MapColor.class);
        Map<Block, Integer> igniteOdds = fireOdds("igniteOdds");
        Map<Block, Integer> burnOdds = fireOdds("burnOdds");

        Json root = new Json();
        for (Block block : BuiltInRegistries.BLOCK) {
            String id = BuiltInRegistries.BLOCK.getKey(block).toString();
            BlockState defaultState = block.defaultBlockState();

            Map<String, String> base = stateProperties(defaultState, soundNames, mapColorNames);
            base.put("blastResistance", Json.number(block.getExplosionResistance()));
            base.put("friction", Json.number(block.getFriction()));
            base.put("speedFactor", Json.number(block.getSpeedFactor()));
            base.put("jumpFactor", Json.number(block.getJumpFactor()));
            base.put("bounceRestitution", Json.number(block.getBounceRestitution()));
            base.put("fallDistanceReduction", Json.number(block.getFallDistanceReduction()));
            base.put("igniteOdds", Integer.toString(igniteOdds.getOrDefault(block, 0)));
            base.put("burnOdds", Integer.toString(burnOdds.getOrDefault(block, 0)));

            Json entry = new Json();
            var states = block.getStateDefinition().getPossibleStates();
            entry.raw("stateCount", Integer.toString(states.size()));
            entry.object("base", base);

            Json overrides = new Json();
            for (BlockState state : states) {
                Map<String, String> values = stateProperties(state, soundNames, mapColorNames);
                Map<String, String> diff = new LinkedHashMap<>();
                for (Map.Entry<String, String> value : values.entrySet()) {
                    if (!value.getValue().equals(base.get(value.getKey()))) {
                        diff.put(value.getKey(), value.getValue());
                    }
                }
                if (!diff.isEmpty()) {
                    overrides.object(stateKey(state), diff);
                }
            }
            if (!overrides.isEmpty()) {
                entry.raw("stateOverrides", overrides.toString());
            }
            root.raw(id, entry.toString());
        }
        return root.toString() + "\n";
    }

    /** The support types {@link #supportBits} packs, in bit order. */
    private static final SupportType[] SUPPORT_TYPES = {SupportType.FULL, SupportType.CENTER, SupportType.RIGID};

    /**
     * The legacy solid flag and face sturdiness of every block state, one packed integer per state
     * in {@code getPossibleStates()} order: the solid flag in bit 0, then one bit per face for each
     * support type, faces in {@code Direction} order within a type, then whether the collision shape
     * is the full cube. The faces and the support types are written beside the states, so a reader
     * takes the bit layout from the file.
     */
    private static String dumpBlockSupport() {
        Json blocks = new Json();
        for (Block block : BuiltInRegistries.BLOCK) {
            String states = block.getStateDefinition().getPossibleStates().stream()
                    .map(state -> Integer.toString(supportBits(state)))
                    .collect(Collectors.joining(",", "[", "]"));
            blocks.raw(BuiltInRegistries.BLOCK.getKey(block).toString(), states);
        }
        Json root = new Json();
        root.raw("faces", Stream.of(Direction.values())
                .map(direction -> Json.string(direction.getSerializedName()))
                .collect(Collectors.joining(",", "[", "]")));
        root.raw("supportTypes", Stream.of(SUPPORT_TYPES)
                .map(type -> Json.string(type.name().toLowerCase()))
                .collect(Collectors.joining(",", "[", "]")));
        root.raw("blocks", blocks.toString());
        return root.toString() + "\n";
    }

    /**
     * One state's {@code isSolid()}, {@code isFaceSturdy} and {@code isCollisionShapeFullBlock}
     * answers, packed as {@link #dumpBlockSupport} describes. Each reads the state's shapes in an
     * empty world, which is the cached answer every state without a dynamic shape gives anywhere.
     */
    private static int supportBits(BlockState state) {
        int bits = state.isSolid() ? 1 : 0;
        int bit = 1;
        for (SupportType type : SUPPORT_TYPES) {
            for (Direction direction : Direction.values()) {
                bit <<= 1;
                if (state.isFaceSturdy(EmptyBlockGetter.INSTANCE, BlockPos.ZERO, direction, type)) bits |= bit;
            }
        }
        bit <<= 1;
        if (state.isCollisionShapeFullBlock(EmptyBlockGetter.INSTANCE, BlockPos.ZERO)) bits |= bit;
        return bits;
    }

    /** The per-state slice of the property table; state-invariant fields are added by the caller. */
    private static Map<String, String> stateProperties(
            BlockState state, Map<Object, String> soundNames, Map<Object, String> mapColorNames) {
        Map<String, String> row = new LinkedHashMap<>();
        row.put("hardness", Json.number(state.getDestroySpeed(null, null)));
        row.put("lightEmission", Integer.toString(state.getLightEmission()));
        row.put("lightDampening", Integer.toString(state.getLightDampening()));
        row.put("mapColor", Json.string(mapColorNames.get(state.getMapColor(null, null))));
        row.put("soundType", Json.string(soundName(state, soundNames)));
        row.put("pushReaction", Json.string(state.getPistonPushReaction().name().toLowerCase()));
        row.put("instrument", Json.string(state.instrument().getSerializedName()));
        row.put("requiresCorrectTool", Boolean.toString(state.requiresCorrectToolForDrops()));
        row.put("randomTick", Boolean.toString(state.isRandomlyTicking()));
        return row;
    }

    @SuppressWarnings("unchecked")
    private static String dumpEntities() throws Exception {
        Field suppliersField = DefaultAttributes.class.getDeclaredField("SUPPLIERS");
        suppliersField.setAccessible(true);
        Map<EntityType<?>, AttributeSupplier> suppliers =
                (Map<EntityType<?>, AttributeSupplier>) suppliersField.get(null);
        Field instancesField = AttributeSupplier.class.getDeclaredField("instances");
        instancesField.setAccessible(true);

        Json root = new Json();
        for (EntityType<?> type : BuiltInRegistries.ENTITY_TYPE) {
            AttributeSupplier supplier = suppliers.get(type);
            if (supplier == null) {
                continue;
            }
            Map<Holder<?>, AttributeInstance> instances =
                    (Map<Holder<?>, AttributeInstance>) instancesField.get(supplier);
            Map<String, String> attributes = new TreeMap<>();
            for (Map.Entry<Holder<?>, AttributeInstance> instance : instances.entrySet()) {
                String attributeId = instance.getKey().unwrapKey().orElseThrow().identifier().toString();
                attributes.put(attributeId, Json.number(instance.getValue().getBaseValue()));
            }

            Json entry = new Json();
            entry.raw("category", Json.string(type.getCategory().getName()));
            entry.raw("width", Json.number(type.getDimensions().width()));
            entry.raw("height", Json.number(type.getDimensions().height()));
            entry.object("attributes", attributes);
            // What Mob.checkDespawn reads on peaceful, before any persistence rule: a type built
            // with notInPeaceful() is discarded.
            entry.raw("allowedInPeaceful", Boolean.toString(type.isAllowedInPeaceful()));
            root.raw(BuiltInRegistries.ENTITY_TYPE.getKey(type).toString(), entry.toString());
        }
        return root.toString() + "\n";
    }

    /**
     * Dumps how far and how often every entity type is synced to the players that track it, as
     * `ChunkMap.addEntity` reads them: its `clientTrackingRange` in chunks, the period of its
     * `updateInterval` in ticks or null for a type `hasUpdateInterval` denies (`UpdateInterval.NEVER`),
     * and whether it sends its velocity (`trackDeltas`).
     */
    private static String dumpEntityTracking() {
        Json root = new Json();
        for (EntityType<?> type : BuiltInRegistries.ENTITY_TYPE) {
            Json entry = new Json();
            entry.raw("clientTrackingRange", Integer.toString(type.clientTrackingRange()));
            entry.raw("updateInterval", type.hasUpdateInterval() ? Integer.toString(type.updateInterval()) : "null");
            entry.raw("trackDeltas", Boolean.toString(type.trackDeltas()));
            root.raw(BuiltInRegistries.ENTITY_TYPE.getKey(type).toString(), entry.toString());
        }
        return root.toString() + "\n";
    }

    /**
     * Dumps every non-misc mob's navigator, path costs and entity-push behavior.
     * These are code rather than a generated report, and are the source of truth for the runtime's
     * water and air navigation. Bedrock's similarly named flags describe different species.
     */
    private static String dumpEntityNavigation() throws Exception {
        Field factoryField = EntityType.class.getDeclaredField("factory");
        factoryField.setAccessible(true);
        ProbeLevel level = (ProbeLevel) allocate(ProbeLevel.class);
        Json root = new Json();
        List<String> unavailable = new ArrayList<>();

        for (EntityType<?> type : BuiltInRegistries.ENTITY_TYPE) {
            // The MISC category holds the golems and the villager among projectiles, vehicles and
            // markers, so only its living types are tried, and only the mobs the probe level can
            // build are kept.
            boolean misc = type.getCategory() == MobCategory.MISC;
            if (misc && !DefaultAttributes.hasSupplier(type)) continue;
            String identifier = BuiltInRegistries.ENTITY_TYPE.getKey(type).toString();
            try {
                @SuppressWarnings("unchecked")
                EntityType.EntityFactory<Entity> factory =
                        (EntityType.EntityFactory<Entity>) factoryField.get(type);
                Entity entity = factory.create((EntityType<Entity>) type, level);
                if (!(entity instanceof Mob mob)) {
                    if (misc) continue;
                    throw new IllegalStateException(identifier + " is not a mob");
                }

                PathNavigation navigation = mob.getNavigation();
                Map<String, String> values = new LinkedHashMap<>();
                values.put("navigationClass", Json.string(navigation.getClass().getName()));
                values.put("canFloat", Boolean.toString(navigation.canFloat()));
                values.put("canNavigateGround", Boolean.toString(navigation.canNavigateGround()));
                NodeEvaluator nodes = navigation.getNodeEvaluator();
                values.put("canOpenDoors", Boolean.toString(nodes.canOpenDoors()));
                values.put("canPassDoors", Boolean.toString(nodes.canPassDoors()));
                values.put("canWalkOverFences", Boolean.toString(nodes.canWalkOverFences()));
                MoveControl moveControl = mob.getMoveControl();
                values.put("moveControlClass", Json.string(moveControl.getClass().getName()));
                // SmoothSwimmingMoveControl turns the body by its own maxTurnY a tick, where every
                // other move control turns it by MoveControl's 90 degrees or sets it outright.
                if (moveControl instanceof SmoothSwimmingMoveControl<?> swimming) {
                    Field maxTurnY = SmoothSwimmingMoveControl.class.getDeclaredField("maxTurnY");
                    maxTurnY.setAccessible(true);
                    values.put("maxTurnY", Integer.toString(maxTurnY.getInt(swimming)));
                }
                values.put("pushable", Boolean.toString(mob.isPushable()));
                Json pathfindingMalus = new Json();
                for (PathType pathType : PathType.values()) {
                    pathfindingMalus.raw(
                            pathType.name().toLowerCase(),
                            Json.number(mob.getPathfindingMalus(pathType)));
                }
                values.put("pathfindingMalus", pathfindingMalus.toString());
                root.object(identifier, values);
            } catch (Throwable error) {
                if (misc) continue;
                unavailable.add(identifier + " (" + error.getClass().getSimpleName() + ")");
            }
        }

        if (!unavailable.isEmpty()) {
            throw new IllegalStateException(
                    "Could not extract Java entity navigation for: " + String.join(", ", unavailable));
        }
        return root.toString() + "\n";
    }

    /**
     * Dumps the sounds Java's code picks: each block `SoundType`'s events, each block's type, and
     * each living entity's sound source, volume and the ambient, hurt and death sounds its class
     * returns.
     */
    private static String dumpSounds() throws Exception {
        Json root = new Json();
        root.raw("soundTypes", dumpSoundTypes());
        Map<Object, String> soundNames = soundTypeNames();
        Map<String, String> blocks = new TreeMap<>();
        for (Block block : BuiltInRegistries.BLOCK) {
            blocks.put(
                    BuiltInRegistries.BLOCK.getKey(block).toString(),
                    Json.string(soundName(block.defaultBlockState(), soundNames)));
        }
        root.object("blocks", blocks);
        root.raw("toggles", dumpToggleSounds());
        root.raw("entities", dumpEntitySounds());
        return root.toString() + "\n";
    }

    /**
     * 26.3's `SoundType` constants and the events each plays. 26.4 moved them into the data-driven
     * `block_sound_set` registry, which the data generator writes, so the object is empty there and
     * `run.mjs` fills it from those files.
     */
    private static String dumpSoundTypes() throws Exception {
        Json types = new Json();
        Class<?> soundType;
        try {
            soundType = Class.forName("net.minecraft.world.level.block.SoundType");
        } catch (ClassNotFoundException absent) {
            return types.toString();
        }
        for (Map.Entry<String, Object> constant : invert(soundTypeNames()).entrySet()) {
            Object type = constant.getValue();
            Map<String, String> events = new LinkedHashMap<>();
            events.put("volume", Json.number((float) soundType.getMethod("getVolume").invoke(type)));
            events.put("pitch", Json.number((float) soundType.getMethod("getPitch").invoke(type)));
            for (String event : List.of("Break", "Step", "Place", "Hit", "Fall")) {
                SoundEvent sound = (SoundEvent) soundType.getMethod("get" + event + "Sound").invoke(type);
                events.put(event.toLowerCase(), Json.string(sound.location().toString()));
            }
            types.object(constant.getKey(), events);
        }
        return types.toString();
    }

    /**
     * The block classes whose blocks switch with a sound of their own set: the class, the field type
     * that holds the set, and the set's methods for the sound on and the sound off.
     */
    private static final List<String[]> TOGGLES = List.of(
            new String[] {"DoorBlock", "BlockSetType", "doorOpen", "doorClose"},
            new String[] {"TrapDoorBlock", "BlockSetType", "trapdoorOpen", "trapdoorClose"},
            new String[] {"FenceGateBlock", "WoodType", "fenceGateOpen", "fenceGateClose"},
            new String[] {"ButtonBlock", "BlockSetType", "buttonClickOn", "buttonClickOff"},
            new String[] {"BasePressurePlateBlock", "BlockSetType", "pressurePlateClickOn", "pressurePlateClickOff"});

    /**
     * Each door, trapdoor, fence gate, button and pressure plate's sounds as it opens or is pressed
     * (`on`) and as it closes or is released (`off`), read off the `BlockSetType` or `WoodType` the
     * block holds. Reflection keeps one source compiling against a release that moved them.
     */
    private static String dumpToggleSounds() throws Exception {
        Map<String, String> toggles = new TreeMap<>();
        for (String[] toggle : TOGGLES) {
            Class<?> blockClass;
            try {
                blockClass = Class.forName("net.minecraft.world.level.block." + toggle[0]);
            } catch (ClassNotFoundException absent) {
                continue;
            }
            for (Block block : BuiltInRegistries.BLOCK) {
                if (!blockClass.isInstance(block)) continue;
                Object set = fieldOfType(block, toggle[1]);
                if (set == null) continue;
                Map<String, String> sounds = new LinkedHashMap<>();
                sounds.put("on", Json.string(soundOf(set, toggle[2])));
                sounds.put("off", Json.string(soundOf(set, toggle[3])));
                toggles.put(BuiltInRegistries.BLOCK.getKey(block).toString(), Json.object(sounds));
            }
        }
        return Json.object(toggles);
    }

    /** The value of the first field of an object's class or a superclass whose type has a name. */
    private static Object fieldOfType(Object owner, String typeName) throws IllegalAccessException {
        for (Class<?> type = owner.getClass(); type != null; type = type.getSuperclass()) {
            for (Field field : type.getDeclaredFields()) {
                if (Modifier.isStatic(field.getModifiers()) || !field.getType().getSimpleName().equals(typeName))
                    continue;
                field.setAccessible(true);
                return field.get(owner);
            }
        }
        return null;
    }

    /** The id of the sound event a set's method returns. */
    private static String soundOf(Object set, String method) throws ReflectiveOperationException {
        SoundEvent sound = (SoundEvent) set.getClass().getMethod(method).invoke(set);
        return sound.location().toString();
    }

    /** Each constant by its name, in name order. */
    private static Map<String, Object> invert(Map<Object, String> names) {
        Map<String, Object> inverted = new TreeMap<>();
        for (Map.Entry<Object, String> entry : names.entrySet()) inverted.put(entry.getValue(), entry.getKey());
        return inverted;
    }

    /**
     * Each living entity type's sounds, read from an instance the probe level builds. A sound its
     * class returns null for, or reads state the probe never set, such as a variant's, is left out.
     * The player is left out too: the probe cannot build one.
     */
    private static String dumpEntitySounds() throws Exception {
        Field factoryField = EntityType.class.getDeclaredField("factory");
        factoryField.setAccessible(true);
        Method ambient = Mob.class.getDeclaredMethod("getAmbientSound");
        ambient.setAccessible(true);
        Method hurt = LivingEntity.class.getDeclaredMethod("getHurtSound", DamageSource.class);
        hurt.setAccessible(true);
        Method death = LivingEntity.class.getDeclaredMethod("getDeathSound");
        death.setAccessible(true);
        Method volume = LivingEntity.class.getDeclaredMethod("getSoundVolume");
        volume.setAccessible(true);
        ProbeLevel level = (ProbeLevel) allocate(ProbeLevel.class);

        Json root = new Json();
        for (EntityType<?> type : BuiltInRegistries.ENTITY_TYPE) {
            if (!DefaultAttributes.hasSupplier(type)) continue;
            Entity entity;
            try {
                @SuppressWarnings("unchecked")
                EntityType.EntityFactory<Entity> factory =
                        (EntityType.EntityFactory<Entity>) factoryField.get(type);
                entity = factory.create((EntityType<Entity>) type, level);
            } catch (Throwable unavailable) {
                continue;
            }
            if (!(entity instanceof LivingEntity living)) continue;
            Map<String, String> values = new LinkedHashMap<>();
            values.put("source", Json.string(entity.getSoundSource().getName()));
            values.put("volume", Json.number((float) volume.invoke(living)));
            if (living instanceof Mob) putSound(values, "ambient", ambient, living);
            // No damage source the probe could build: the classes whose hurt sound reads it are left out.
            putSound(values, "hurt", hurt, living, (Object) null);
            putSound(values, "death", death, living);
            root.object(BuiltInRegistries.ENTITY_TYPE.getKey(type).toString(), values);
        }
        return root.toString();
    }

    /** How many draws a sound that a class returns only some of the time gets to show itself. */
    private static final int SOUND_DRAWS = 16;

    /**
     * Puts the sound a method returns under `key`, or nothing when it returns null or throws.
     *
     * Some classes return a sound only on a random draw, as a resting bat's ambient sound does three
     * times in four. The entity's random is reseeded first and the method asked up to
     * {@link #SOUND_DRAWS} times, so every run of the dump writes the same sound.
     */
    private static void putSound(Map<String, String> values, String key, Method method, Entity target, Object... arguments) {
        target.getRandom().setSeed(0L);
        try {
            for (int draw = 0; draw < SOUND_DRAWS; draw++) {
                Object sound = method.invoke(target, arguments);
                if (sound instanceof SoundEvent event) {
                    values.put(key, Json.string(event.location().toString()));
                    return;
                }
            }
        } catch (ReflectiveOperationException | RuntimeException unavailable) {
            // A sound that reads state the probe never set, such as a variant's.
        }
    }

    private static Object allocate(Class<?> type) throws Exception {
        Field field = Unsafe.class.getDeclaredField("theUnsafe");
        field.setAccessible(true);
        return ((Unsafe) field.get(null)).allocateInstance(type);
    }

    private static final class ProbeServer extends MinecraftServer {
        private static final ServerDebugSubscribers DEBUG = new ServerDebugSubscribers(null);
        private static final ServerScoreboard SCOREBOARD = new ServerScoreboard(null);
        private static final PrimaryLevelData WORLD_DATA = (PrimaryLevelData) allocateUnchecked(PrimaryLevelData.class);

        private ProbeServer() {
            // run.mjs fills the arguments in from this release's constructor; see utils/java/superArguments.ts.
            super(JSP_SUPER_ARGUMENTS_MINECRAFT_SERVER);
        }

        @Override
        public ServerDebugSubscribers debugSubscribers() {
            return DEBUG;
        }

        @Override
        protected boolean initServer() {
            return true;
        }

        @Override
        public net.minecraft.server.permissions.LevelBasedPermissionSet operatorUserPermissions() {
            return null;
        }

        @Override
        public net.minecraft.server.permissions.PermissionSet getFunctionCompilationPermissions() {
            return null;
        }

        @Override
        public boolean shouldRconBroadcast() {
            return false;
        }

        @Override
        protected net.minecraft.util.debugchart.SampleLogger getTickTimeLogger() {
            return null;
        }

        @Override
        public boolean isTickTimeLoggingEnabled() {
            return false;
        }

        @Override
        public net.minecraft.SystemReport fillServerSystemReport(net.minecraft.SystemReport report) {
            return report;
        }

        @Override
        public boolean isDedicatedServer() {
            return false;
        }

        @Override
        public int getRateLimitPacketsPerSecond() {
            return 0;
        }

        @Override
        public int getCommandSpamThresholdSeconds() {
            return 0;
        }

        @Override
        public int getChatSpamThresholdSeconds() {
            return 0;
        }

        @Override
        public boolean useNativeTransport() {
            return false;
        }

        @Override
        public boolean isPublished() {
            return false;
        }

        @Override
        public boolean shouldInformAdmins() {
            return false;
        }

        @Override
        public boolean isSingleplayerOwner(net.minecraft.server.players.NameAndId id) {
            return false;
        }

        @Override
        public String getMotd() {
            return "";
        }

        @Override
        public String getServerVersion() {
            return "probe";
        }

        @Override
        public int getPlayerCount() {
            return 0;
        }

        @Override
        public int getMaxPlayers() {
            return 0;
        }

        @Override
        public ServerScoreboard getScoreboard() {
            return SCOREBOARD;
        }

        @Override
        public WorldData getWorldData() {
            return WORLD_DATA;
        }
    }

    private static final class ProbeLevel extends ServerLevel {
        private static final ProbeServer SERVER = (ProbeServer) allocateUnchecked(ProbeServer.class);
        private static final RegistryAccess.Frozen REGISTRY_ACCESS = DumpJavaData.registryAccess();

        private ProbeLevel() {
            // run.mjs fills the arguments in from this release's constructor; see utils/java/superArguments.ts.
            super(JSP_SUPER_ARGUMENTS_SERVER_LEVEL);
        }

        /**
         * An empty attribute system, which answers every attribute with its default. The
         * villager's constructor reads it to pick the activity its schedule starts in.
         */
        private static final EnvironmentAttributeSystem ENVIRONMENT = EnvironmentAttributeSystem.builder().build();

        @Override
        public int getNextEntityId() {
            return 1;
        }

        @Override
        public EnvironmentAttributeSystem environmentAttributes() {
            return ENVIRONMENT;
        }

        @Override
        public MinecraftServer getServer() {
            return SERVER;
        }

        @Override
        public RegistryAccess registryAccess() {
            return REGISTRY_ACCESS;
        }

        @Override
        public ServerScoreboard getScoreboard() {
            return ProbeServer.SCOREBOARD;
        }

        @Override
        public LevelData getLevelData() {
            return ProbeServer.WORLD_DATA;
        }

        @Override
        public int getSeaLevel() {
            return 63;
        }

        @Override
        public int getMinY() {
            return -64;
        }

        @Override
        public int getHeight() {
            return 384;
        }

        @Override
        public BlockState getBlockState(BlockPos position) {
            return Blocks.AIR.defaultBlockState();
        }

        @Override
        public boolean isPositionEntityTicking(BlockPos position) {
            return true;
        }
    }

    /** Builds just the dynamic holders constructors look up; their values are not read by this dump. */
    private static RegistryAccess.Frozen registryAccess() {
        RegistryAccess.Frozen builtIn = RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY);
        Map<ResourceKey<? extends Registry<?>>, Registry<?>> extra = new HashMap<>();
        try {
            addDynamicRegistry(extra, "PIG_SOUND_VARIANT", "net.minecraft.world.entity.animal.pig.PigSoundVariants", "CLASSIC",
                    "net.minecraft.world.entity.animal.pig.PigSoundVariant");
            addDynamicRegistry(extra, "PIG_VARIANT", "net.minecraft.world.entity.animal.pig.PigVariants", "DEFAULT",
                    "net.minecraft.world.entity.animal.pig.PigVariant");
            addDynamicRegistry(extra, "CAT_SOUND_VARIANT", "net.minecraft.world.entity.animal.feline.CatSoundVariants", "CLASSIC",
                    "net.minecraft.world.entity.animal.feline.CatSoundVariant");
            addDynamicRegistry(extra, "CAT_VARIANT", "net.minecraft.world.entity.animal.feline.CatVariants", "TABBY",
                    "net.minecraft.world.entity.animal.feline.CatVariant");
            addDynamicRegistry(extra, "CHICKEN_SOUND_VARIANT", "net.minecraft.world.entity.animal.chicken.ChickenSoundVariants", "CLASSIC",
                    "net.minecraft.world.entity.animal.chicken.ChickenSoundVariant");
            addDynamicRegistry(extra, "CHICKEN_VARIANT", "net.minecraft.world.entity.animal.chicken.ChickenVariants", "DEFAULT",
                    "net.minecraft.world.entity.animal.chicken.ChickenVariant");
            addDynamicRegistry(extra, "COW_SOUND_VARIANT", "net.minecraft.world.entity.animal.cow.CowSoundVariants", "CLASSIC",
                    "net.minecraft.world.entity.animal.cow.CowSoundVariant");
            addDynamicRegistry(extra, "COW_VARIANT", "net.minecraft.world.entity.animal.cow.CowVariants", "DEFAULT",
                    "net.minecraft.world.entity.animal.cow.CowVariant");
            addDynamicRegistry(extra, "FROG_VARIANT", "net.minecraft.world.entity.animal.frog.FrogVariants", "TEMPERATE",
                    "net.minecraft.world.entity.animal.frog.FrogVariant");
            addDynamicRegistry(extra, "WOLF_SOUND_VARIANT", "net.minecraft.world.entity.animal.wolf.WolfSoundVariants", "CLASSIC",
                    "net.minecraft.world.entity.animal.wolf.WolfSoundVariant");
            addDynamicRegistry(extra, "WOLF_VARIANT", "net.minecraft.world.entity.animal.wolf.WolfVariants", "DEFAULT",
                    "net.minecraft.world.entity.animal.wolf.WolfVariant");
            addDynamicRegistry(extra, "ZOMBIE_NAUTILUS_VARIANT", "net.minecraft.world.entity.animal.nautilus.ZombieNautilusVariants", "DEFAULT",
                    "net.minecraft.world.entity.animal.nautilus.ZombieNautilusVariant");
        } catch (Exception error) {
            throw new RuntimeException("Could not construct the Java entity probe registries", error);
        }

        return new RegistryAccess.Frozen() {
            @Override
            @SuppressWarnings("unchecked")
            public <E> Optional<Registry<E>> lookup(ResourceKey<? extends Registry<? extends E>> key) {
                Registry<?> found = extra.get(key);
                return found == null ? builtIn.lookup(key) : Optional.of((Registry<E>) found);
            }

            @Override
            @SuppressWarnings({"unchecked", "rawtypes"})
            public Stream<RegistryAccess.RegistryEntry<?>> registries() {
                return Stream.concat(
                        builtIn.registries(),
                        extra.entrySet().stream().map(entry -> (RegistryAccess.RegistryEntry<?>)
                                new RegistryAccess.RegistryEntry(entry.getKey(), entry.getValue())));
            }
        };
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private static void addDynamicRegistry(
            Map<ResourceKey<? extends Registry<?>>, Registry<?>> extra,
            String registryField,
            String holderClass,
            String entryField,
            String valueClass) throws Exception {
        ResourceKey registryKey = (ResourceKey) Registries.class.getField(registryField).get(null);
        ResourceKey entryKey = (ResourceKey) Class.forName(holderClass).getField(entryField).get(null);
        Class<?> type = Class.forName(valueClass);
        MappedRegistry registry = new MappedRegistry(registryKey, Lifecycle.stable());
        registry.register(entryKey, allocate(type), RegistrationInfo.BUILT_IN);
        registry.freeze();
        extra.put(registryKey, registry);
    }

    private static Object allocateUnchecked(Class<?> type) {
        try {
            return allocate(type);
        } catch (Exception error) {
            throw new RuntimeException(error);
        }
    }

    /** A minimal insertion-ordered JSON object writer; values arrive already encoded. */
    private static final class Json {
        private final Map<String, String> members = new LinkedHashMap<>();

        void raw(String key, String encodedValue) {
            members.put(key, encodedValue);
        }

        void object(String key, Map<String, String> encodedMembers) {
            members.put(key, object(encodedMembers));
        }

        /** Encodes members already encoded as one object. */
        static String object(Map<String, String> encodedMembers) {
            Json nested = new Json();
            nested.members.putAll(encodedMembers);
            return nested.toString();
        }

        boolean isEmpty() {
            return members.isEmpty();
        }

        @Override
        public String toString() {
            return members.entrySet().stream()
                    .map(member -> string(member.getKey()) + ":" + member.getValue())
                    .collect(Collectors.joining(",", "{", "}"));
        }

        static String string(String value) {
            StringBuilder sb = new StringBuilder("\"");
            for (char c : value.toCharArray()) {
                if (c == '"' || c == '\\') sb.append('\\');
                if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                else sb.append(c);
            }
            return sb.append('"').toString();
        }

        /** Encodes a float or double compactly; both editions' values survive a JSON round trip. */
        static String number(double value) {
            if (value == Math.rint(value) && Math.abs(value) < 1e15) {
                return Long.toString((long) value);
            }
            return Double.toString(value);
        }

        static String number(float value) {
            if (value == Math.rint(value) && Math.abs(value) < 1e15) {
                return Long.toString((long) value);
            }
            return Float.toString(value);
        }
    }
}
