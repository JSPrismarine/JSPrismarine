import { describe, expect, it } from 'vitest';

import { NBTTagCompound, Types } from '@jsprismarine/nbt';

import { ChunksBiomes, LevelChunkWithLight, JavaHeightmapType, LightUpdate } from '../chunk/levelChunk';
import { JAVA_PREVIEW_RELEASE, JAVA_RELEASES, NEWEST_JAVA_RELEASE } from '../versions/javaReleases';
import { SINCE_26_4, UNTIL_26_4 } from '../wire/javaGates';
import type { JavaProtocol } from '../versions/javaRelease';
import {
    AcknowledgeFinishConfiguration,
    ClientboundKnownPacks,
    ClientboundPluginMessage,
    ConfigurationClientboundKeepAlive,
    ConfigurationClientInformation,
    ConfigurationDisconnect,
    ConfigurationResourcePackPop,
    ConfigurationResourcePackPush,
    ConfigurationResourcePackResponse,
    ConfigurationServerboundKeepAlive,
    ConfigurationPing,
    ConfigurationPong,
    FeatureFlags,
    FinishConfiguration,
    JavaChatVisibility,
    JavaMainHand,
    JavaParticleStatus,
    JavaResourcePackAction,
    RegistryData,
    ServerboundKnownPacks,
    ServerboundPluginMessage,
    UpdateTags,
    brandOf,
    brandPayload
} from './configuration';
import { ClientIntent, Intention } from './handshake';
import type { JavaPacketDefinition, JavaPayload } from './JavaPacket';
import { decodeJavaPacket, encodeJavaPacket, javaPacketId, javaPacketIdIn, readJavaPacketId } from './JavaPacket';
import { JAVA_PACKETS, javaPacketsById } from './javaPackets';
import {
    ApplyOptions,
    EncryptionRequest,
    EncryptionResponse,
    INTEGRITY_DIGEST_BYTES,
    JavaConnectionOption,
    LoginAcknowledged,
    LoginDisconnect,
    LoginKey,
    LoginStart,
    LoginSuccess,
    OptionsApplied,
    SetCompression,
    SetupCompression
} from './login';
import {
    AddEntity,
    AwardStats,
    BlockChangedAck,
    BlockDestruction,
    BlockUpdate,
    BossEvent,
    ChangeDifficulty,
    ChangeDifficultyServerbound,
    Sound,
    SoundEntity,
    ChatCommand,
    ChatMessage,
    ChatAck,
    ChatCommandSigned,
    ChatSessionUpdate,
    DeleteChat,
    DisguisedChat,
    INITIALIZE_CHAT,
    JavaFilterMaskType,
    PlayerChat,
    PlayerInfoInitializeChat,
    ChunkBatchFinished,
    ChunkBatchReceived,
    ClientTickEnd,
    ChunkBatchStart,
    ClearTitles,
    ClientCommand,
    ClientCommandAction,
    ClientboundKeepAlive,
    CommandSuggestion,
    CommandSuggestions,
    AddEntityMotion,
    Commands,
    ConfigurationCommands,
    CustomChatCompletions,
    GameRuleValues,
    SetGameRule,
    JavaChatCompletionsAction,
    JavaAdvancementFrame,
    JavaSeenAdvancementsAction,
    SelectAdvancementsTab,
    SeenAdvancements,
    UpdateAdvancements,
    UpdateAttributes,
    UpdateMobEffect,
    MapItemData,
    AddTransientBlock,
    StopSound,
    HurtAnimation,
    DamageEvent,
    SwingAnimation,
    SetEntityMotion,
    ProjectilePower,
    PlayerCombatEnter,
    PlayerCombatEnd,
    BlockEvent,
    LevelEvent,
    LevelParticles,
    LockDifficulty,
    BlockEntityData,
    Explode,
    RemoveMobEffect,
    JavaMobEffectFlag,
    ConfirmTeleportation,
    ContainerSetContent,
    ContainerSetSlot,
    ForgetLevelChunk,
    GameEvent,
    JavaDifficulty,
    JavaAnimation,
    JavaBossBarColor,
    JavaBossBarOverlay,
    JavaBossEventOperation,
    JavaDisplaySlot,
    JavaEntityDataSerializer,
    JavaEquipmentSlot,
    JavaHand,
    JavaNumberFormatType,
    JavaObjectiveMethod,
    JavaObjectiveRenderType,
    MOVE_ON_GROUND,
    MovePlayerPos,
    MovePlayerPosRot,
    MovePlayerRot,
    MovePlayerStatusOnly,
    PlayDisconnect,
    PlayLogin,
    PlayerAction,
    PlayerActionStatus,
    PlayerCombatKill,
    PlayerCommand,
    PlayerCommandAction,
    PlayerInfoAction,
    PlayerInfoAdd,
    PlayerInfoRemove,
    PlayerInfoUpdateDisplayName,
    PlayerInfoUpdateGameMode,
    PlayerInput,
    PlayerAbilities,
    PlayerAbilitiesServerbound,
    JavaAbilityFlag,
    Attack,
    Punch,
    Interact,
    UseItem,
    SetStructureBlock,
    JavaStructureUpdateType,
    EditBook,
    SetCommandBlock,
    SetCommandMinecart,
    SignUpdate,
    JavaSignTextSlot,
    JavaCommandBlockMode,
    JavaCommandBlockFlag,
    RecipeBookChangeSettings,
    JavaRecipeBookType,
    RecipeBookAdd,
    RecipeBookRemove,
    RecipeBookSettings,
    PlaceGhostRecipe,
    PlaceRecipe,
    RecipeBookSeenRecipe,
    UpdateRecipes,
    RECIPE_BOOK_NOTIFICATION,
    RECIPE_BOOK_HIGHLIGHT,
    PickItemFromBlock,
    PickItemFromEntity,
    PlayerInputFlag,
    PlayerLoaded,
    RemoveEntities,
    SetPassengers,
    MoveVehicleClientbound,
    MoveVehicleServerbound,
    PaddleBoat,
    MountScreenOpen,
    ResetScore,
    Respawn,
    RotateHead,
    SetEntityLink,
    PlayerLookAt,
    JavaEntityAnchor,
    EntityEvent,
    JavaEntityEvent,
    START_WAITING_FOR_LEVEL_CHUNKS,
    SectionBlocksUpdate,
    ServerboundKeepAlive,
    SetActionBarText,
    SetChunkCacheRadius,
    SetDefaultSpawnPosition,
    SetSimulationDistance,
    SetTime,
    TickingState,
    TickingStep,
    InitializeBorder,
    SetBorderCenter,
    SetBorderLerpSize,
    SetBorderSize,
    SetBorderWarningDelay,
    SetBorderWarningDistance,
    TakeItemEntity,
    SetExperience,
    PlayClientInformation,
    PlayPingRequest,
    PlayPongResponse,
    PlayServerboundPluginMessage,
    PlayTransfer,
    ServerData,
    SetCarriedItem,
    ChangeGameMode,
    SetCenterChunk,
    SetCreativeModeSlot,
    SetDisplayObjective,
    SetEntityData,
    Animate,
    SetEquipment,
    SetHealth,
    SetHeldSlot,
    OpenScreen,
    ContainerClose,
    ContainerButtonClick,
    MerchantOffers,
    SelectTrade,
    RenameItem,
    SelectBundleItem,
    SetBeacon,
    ContainerCloseServerbound,
    ContainerClick,
    SetCursorItem,
    ContainerSetData,
    Cooldown,
    SetObjective,
    SetScore,
    SetSubtitleText,
    SetTitleText,
    SetTitlesAnimation,
    SystemChat,
    SynchronizePlayerPosition,
    TeleportEntity,
    PlayResourcePackPop,
    PlayResourcePackPush,
    PlayResourcePackResponse,
    UseItemOn,
    SetPlayerInventory,
    ContainerSlotStateChanged,
    ShowDialog,
    ClearDialog,
    CustomClickAction
} from './play';
import { PingRequest, PongResponse, StatusRequest, StatusResponse } from './status';

/** One packet and payloads it has to carry unchanged, as either end of a connection writes them. */
interface Sample {
    readonly definition: JavaPacketDefinition;
    /** The releases the payloads round-trip at. */
    readonly releases: readonly JavaProtocol[];
    /** Each payload's round trip: written, read back as the same value, and written to the same bytes. */
    readonly roundTrips: readonly ((release: JavaProtocol) => void)[];
}

const roundTrip = <D extends JavaPacketDefinition>(
    release: JavaProtocol,
    definition: D,
    value: JavaPayload<D>
): void => {
    const frame = encodeJavaPacket(release, definition, value);
    const { id, body } = readJavaPacketId(frame);

    expect(id).toBe(javaPacketId(release, definition));
    const read = decodeJavaPacket(release, definition, body);
    expect(read).toEqual(value);
    expect(encodeJavaPacket(release, definition, read)).toEqual(frame);
};

/** The releases the samples run at: every pinned release, and the preview when one is dumped. */
const RELEASES: readonly JavaProtocol[] = [
    ...JAVA_RELEASES,
    ...(JAVA_PREVIEW_RELEASE === undefined || JAVA_RELEASES.includes(JAVA_PREVIEW_RELEASE)
        ? []
        : [JAVA_PREVIEW_RELEASE])
];

/** The newest release in 26.3's layouts, whose samples below are 26.3's, if one is pinned. */
const BEFORE_26_4 = RELEASES.find((release) => UNTIL_26_4.includedAt(release.protocolVersion));

/** The newest release in 26.4's layouts, whose samples below are 26.4's, if one is pinned. */
const FROM_26_4 = RELEASES.find((release) => SINCE_26_4.includedAt(release.protocolVersion));

/** Payloads that read back the same at every release that has the packet. */
const sample = <D extends JavaPacketDefinition>(definition: D, ...values: JavaPayload<D>[]): Sample => ({
    definition,
    releases: RELEASES.filter((release) => javaPacketIdIn(release, definition) !== undefined),
    roundTrips: values.map((value) => (release) => roundTrip(release, definition, value))
});

/** Payloads of a layout one release's gates pick, which read back the same at that release only. */
const sampleAt = <D extends JavaPacketDefinition>(
    release: JavaProtocol | undefined,
    definition: D,
    ...values: JavaPayload<D>[]
): Sample => ({
    definition,
    releases: release === undefined ? [] : [release],
    roundTrips: values.map((value) => (at) => roundTrip(at, definition, value))
});

/**
 * Packets a release has whose layout there this package does not write yet, with why. The test
 * that wants a sample for every definition at every release skips these.
 */
const UNSAMPLED: ReadonlyMap<JavaPacketDefinition, string> = new Map([]);

/** A command tree in 26.4's words: its argument types, their fields and its suggestion providers. */
const TREE_26_4: JavaPayload<typeof Commands> = {
    nodes: [
        {
            kind: 'root',
            name: '',
            children: [1, 5],
            redirect: null,
            executable: false,
            restricted: false,
            argument: null,
            suggestions: null
        },
        {
            kind: 'literal',
            name: 'give',
            children: [2],
            redirect: null,
            executable: false,
            restricted: false,
            argument: null,
            suggestions: null
        },
        {
            kind: 'argument',
            name: 'targets',
            children: [3, 4],
            redirect: null,
            executable: false,
            restricted: false,
            argument: { parser: 'minecraft:entity', properties: { single_result: false, players_only: true } },
            suggestions: null
        },
        {
            kind: 'argument',
            name: 'count',
            children: [],
            redirect: null,
            executable: true,
            restricted: true,
            argument: { parser: 'minecraft:integer', properties: { min: 1, max: 64 } },
            suggestions: null
        },
        {
            kind: 'argument',
            name: 'name',
            children: [6],
            redirect: null,
            executable: true,
            restricted: false,
            argument: { parser: 'minecraft:greedy_string', properties: {} },
            suggestions: { type: 'minecraft:ask_server' }
        },
        {
            kind: 'literal',
            name: 'g',
            children: [],
            redirect: 1,
            executable: false,
            restricted: false,
            argument: null,
            suggestions: null
        },
        {
            kind: 'argument',
            name: 'delay',
            children: [7, 8],
            redirect: null,
            executable: true,
            restricted: false,
            argument: { parser: 'minecraft:time', properties: { min: 0 } },
            suggestions: { type: 'minecraft:literal', values: ['1t', '1s'] }
        },
        {
            kind: 'argument',
            name: 'at',
            children: [9],
            redirect: null,
            executable: false,
            restricted: false,
            argument: { parser: 'minecraft:vec3', properties: { auto_center: true } },
            suggestions: null
        },
        {
            kind: 'argument',
            name: 'loot',
            children: [],
            redirect: null,
            executable: true,
            restricted: false,
            argument: { parser: 'minecraft:loot_table', properties: { context: 'minecraft:fishing' } },
            suggestions: null
        },
        {
            kind: 'argument',
            name: 'holders',
            children: [],
            redirect: null,
            executable: true,
            restricted: false,
            argument: { parser: 'minecraft:score_holder', properties: { multiple: true } },
            suggestions: { type: 'minecraft:summonable_entities' }
        }
    ],
    rootIndex: 0
};

const STEVE = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const SPAWN_INFO = {
    dimensionType: 0,
    dimension: 'minecraft:overworld',
    hashedSeed: -42n,
    gameMode: 0,
    previousGameMode: null,
    isDebug: false,
    isFlat: true,
    deathLocation: { dimension: 'minecraft:the_nether', position: 12_345n },
    portalCooldown: 0,
    seaLevel: -63
};
/** From 26.4 the seed and debug flag are not on the wire and read back as their fallbacks. */
const SPAWN_INFO_FROM_26_4 = { ...SPAWN_INFO, hashedSeed: 0n };

/**
 * A payload for every packet. A packet the server only reads still has to write, since the client
 * package sends it, and one it only writes still has to read, since the client package reads it.
 * Each value uses only what the wire keeps exactly: an angle in 256ths of a turn, a float a
 * float holds.
 */
/** A client's settings, as the configuration and play packets both carry them. */
const SETTINGS = {
    language: 'sv_se',
    viewDistance: 12,
    chatVisibility: JavaChatVisibility.System,
    chatColors: false,
    modelCustomisation: 0x7f,
    mainHand: JavaMainHand.Left,
    textFilteringEnabled: true,
    allowsListing: false,
    particleStatus: JavaParticleStatus.Decreased
};
/** A sign's front face as Java's network NBT holds it, read back with the empty root name it carries. */
const SIGN_DATA = (() => {
    const front = new NBTTagCompound('front_text');
    front.addValue('color', new Types.StringVal('black'));
    front.addValue('has_glowing_text', new Types.ByteVal(0));
    const root = new NBTTagCompound('');
    root.addValue('front_text', front);
    root.addValue('is_waxed', new Types.ByteVal(1));
    return root;
})();

/** A notice dialog, as a server writes one out in full. */
const NOTICE_DIALOG = (() => {
    const root = new NBTTagCompound('');
    root.addValue('type', new Types.StringVal('minecraft:notice'));
    root.addValue('title', new Types.StringVal('Hello'));
    return root;
})();

/** The payload a dialog's `minecraft:dynamic/custom` action sends: its additions and each input. */
const CLICK_PAYLOAD = (() => {
    const root = new NBTTagCompound('');
    root.addValue('form', new Types.NumberVal(3));
    root.addValue('v0', new Types.StringVal('typed'));
    root.addValue('v1', new Types.ByteVal(1));
    root.addValue('v2', new Types.FloatVal(2.5));
    return root;
})();

const SAMPLES: readonly Sample[] = [
    sample(Intention, {
        protocolVersion: NEWEST_JAVA_RELEASE.protocolVersion,
        serverAddress: 'localhost',
        serverPort: 25_565,
        intent: ClientIntent.Login
    }),
    sample(StatusRequest, {}),
    sample(StatusResponse, { json: '{"version":{"name":"26.3"}}' }),
    sample(PingRequest, { timestamp: 1_700_000_000_000n }),
    sample(PongResponse, { timestamp: -1n }),
    sample(LoginDisconnect, { reason: '{"text":"Bye"}' }),
    sample(LoginStart, { name: 'Steve', profileId: STEVE }),
    sample(EncryptionRequest, {
        serverId: '',
        publicKey: Buffer.from([1, 2, 3]),
        verifyToken: Buffer.from([4, 5, 6, 7]),
        shouldAuthenticate: true
    }),
    sampleAt(BEFORE_26_4, EncryptionResponse, {
        sharedSecret: Buffer.alloc(128, 1),
        verifyToken: Buffer.alloc(128, 2),
        publicKey: Buffer.alloc(0),
        signature: Buffer.alloc(INTEGRITY_DIGEST_BYTES)
    }),
    sampleAt(FROM_26_4, EncryptionResponse, {
        sharedSecret: Buffer.alloc(0),
        verifyToken: Buffer.alloc(0),
        publicKey: Buffer.alloc(44, 3),
        signature: Buffer.alloc(INTEGRITY_DIGEST_BYTES, 4)
    }),
    sample(LoginKey, {
        salt: -1_234_567_890_123_456_789n,
        serverId: 'server',
        publicKey: Buffer.alloc(44, 5),
        shouldAuthenticate: true
    }),
    sample(ApplyOptions, { options: JavaConnectionOption.Encryption }),
    sample(OptionsApplied, {}),
    sample(SetCompression, { threshold: 256 }),
    sample(SetupCompression, { threshold: 256 }),
    sampleAt(BEFORE_26_4, LoginSuccess, {
        uuid: STEVE,
        username: 'Steve',
        properties: [
            { name: 'textures', value: 'e30=', signature: null },
            { name: 'textures', value: 'e30=', signature: 'c2ln' }
        ],
        sessionId: '83b77f6c-6c4b-4976-b32e-1c63c8d95583',
        options: 0
    }),
    sampleAt(FROM_26_4, LoginSuccess, {
        uuid: STEVE,
        username: 'Steve',
        properties: [{ name: 'textures', value: 'e30=', signature: 'c2ln' }],
        sessionId: '83b77f6c-6c4b-4976-b32e-1c63c8d95583',
        options: JavaConnectionOption.Compression
    }),
    sample(LoginAcknowledged, {}),
    sample(ConfigurationDisconnect, { reason: 'Bye' }, { reason: { translate: 'disconnect.timeout' } }),
    sample(ClientboundKnownPacks, { packs: [{ namespace: 'minecraft', id: 'core', version: '26.3' }] }),
    sample(ServerboundKnownPacks, { packs: [{ namespace: 'minecraft', id: 'core', version: '26.3' }] }, { packs: [] }),
    sample(RegistryData, {
        registry: 'minecraft:dimension_type',
        entries: [
            { id: 'minecraft:overworld', data: null },
            { id: 'minecraft:the_end', data: null }
        ]
    }),
    sample(UpdateTags, {
        registries: [{ registry: 'minecraft:block', tags: [{ name: 'minecraft:logs', entries: [1, 2, 300] }] }]
    }),
    sample(FeatureFlags, { features: ['minecraft:vanilla'] }),
    sample(ClientboundPluginMessage, { channel: 'minecraft:brand', data: brandPayload('JSPrismarine') }),
    sample(FinishConfiguration, {}),
    sample(
        ConfigurationResourcePackPush,
        {
            id: STEVE,
            url: 'http://127.0.0.1:25565/resource-packs/0123456789abcdef0123456789abcdef01234567.zip',
            hash: '0123456789abcdef0123456789abcdef01234567',
            required: true,
            prompt: 'Take the pack'
        },
        { id: STEVE, url: 'https://example.com/pack.zip', hash: '', required: false, prompt: null }
    ),
    sample(ConfigurationResourcePackPop, { id: STEVE }, { id: null }),
    sample(ConfigurationResourcePackResponse, { id: STEVE, action: JavaResourcePackAction.Declined }),
    sample(PlayResourcePackPush, {
        id: STEVE,
        url: 'https://example.com/pack.zip',
        hash: '0123456789abcdef0123456789abcdef01234567',
        required: false,
        prompt: { translate: 'addServer.resourcePack' }
    }),
    sample(PlayResourcePackPop, { id: null }),
    sample(PlayResourcePackResponse, { id: STEVE, action: JavaResourcePackAction.SuccessfullyLoaded }),
    sample(AcknowledgeFinishConfiguration, {}),
    sample(
        PlayDisconnect,
        { reason: 'Kicked' },
        { reason: { translate: 'multiplayer.disconnect.kicked', with: ['Steve', { translate: 'gameMode.creative' }] } }
    ),
    sampleAt(BEFORE_26_4, PlayLogin, {
        entityId: 7,
        hardcore: false,
        dimensions: ['minecraft:overworld', 'minecraft:the_nether'],
        maxPlayers: 20,
        viewDistance: 10,
        simulationDistance: 8,
        reducedDebugInfo: false,
        showDeathScreen: true,
        doLimitedCrafting: false,
        ...SPAWN_INFO,
        onlineMode: true,
        enforcesSecureChat: false
    }),
    sampleAt(FROM_26_4, PlayLogin, {
        entityId: 7,
        hardcore: false,
        dimensions: ['minecraft:overworld', 'minecraft:the_nether'],
        maxPlayers: 20,
        viewDistance: 10,
        simulationDistance: 8,
        reducedDebugInfo: false,
        showDeathScreen: true,
        doLimitedCrafting: false,
        ...SPAWN_INFO_FROM_26_4,
        onlineMode: true,
        enforcesSecureChat: false
    }),
    sample(SynchronizePlayerPosition, {
        teleportId: 1,
        x: 0.5,
        y: -60,
        z: -0.5,
        velocityX: 0,
        velocityY: -0.25,
        velocityZ: 0,
        yaw: 90,
        pitch: -45,
        flags: 0
    }),
    sample(ConfirmTeleportation, { teleportId: 1, x: 0.5, y: -60, z: -0.5, yaw: 90, pitch: -45 }),
    sample(GameEvent, { event: START_WAITING_FOR_LEVEL_CHUNKS, value: 0 }),
    sample(SetCenterChunk, { x: -1, z: 2 }),
    sample(ChunkBatchStart, {}),
    sample(ChunkBatchFinished, { batchSize: 25 }),
    sample(ChunkBatchReceived, { chunksPerTick: 9.5 }),
    sample(ClientTickEnd, {}),
    sample(ClientboundKeepAlive, { id: 123_456_789n }),
    sample(ServerboundKeepAlive, { id: -1n }),
    sample(MovePlayerPos, { x: 1.5, y: -59, z: 2.25, flags: MOVE_ON_GROUND }),
    sample(MovePlayerPosRot, { x: 1.5, y: -59, z: 2.25, yaw: 180, pitch: 0.5, flags: 0 }),
    sample(MovePlayerRot, { yaw: -90, pitch: 30, flags: MOVE_ON_GROUND }),
    sample(MovePlayerStatusOnly, { flags: MOVE_ON_GROUND }),
    sample(PlayerCommand, { entityId: 7, action: PlayerCommandAction.StartSprinting, data: 0 }),
    sample(PlayerInput, { flags: PlayerInputFlag.Forward | PlayerInputFlag.Jump }),
    sample(PlayerAbilities, {
        flags: JavaAbilityFlag.Invulnerable | JavaAbilityFlag.MayFly | JavaAbilityFlag.Instabuild,
        flyingSpeed: 0.5,
        walkingSpeed: 0.25
    }),
    sample(PlayerAbilitiesServerbound, { flags: JavaAbilityFlag.Flying }),
    sample(PickItemFromBlock, { position: { x: -3, y: 70, z: 12 }, includeData: true }),
    sample(PickItemFromEntity, { entityId: 42, includeData: false }),
    sample(
        SystemChat,
        { content: 'Hello', overlay: false },
        { content: { translate: 'chat.type.text' }, overlay: true }
    ),
    sample(
        ChatMessage,
        {
            message: 'Hello',
            timestamp: 1_700_000_000_000n,
            salt: 0n,
            signature: null,
            lastSeenOffset: 0,
            acknowledged: Buffer.alloc(3),
            checksum: 0
        },
        {
            message: 'Signed',
            timestamp: 1n,
            salt: -5n,
            signature: Buffer.alloc(256, 7),
            lastSeenOffset: 2,
            acknowledged: Buffer.from([1, 0, 0]),
            checksum: 9
        }
    ),
    sample(ChatCommand, { command: 'gamemode creative' }),
    sample(PlayerLoaded, {}),
    sample(AddEntity, {
        entityId: 8,
        uuid: STEVE,
        type: 151,
        x: 0.5,
        y: -60,
        z: 0.5,
        velocity: null,
        pitch: 45,
        yaw: 90,
        headYaw: 180,
        data: 0
    }),
    sample(RemoveEntities, { entityIds: [8, 9] }),
    sample(SetPassengers, { vehicle: 7, passengers: [8, 9] }),
    sample(MoveVehicleClientbound, { x: 1.5, y: 64, z: -2.25, yaw: 90, pitch: 0 }),
    sample(MoveVehicleServerbound, { x: 1.5, y: 64, z: -2.25, yaw: 90, pitch: 0, onGround: true }),
    sample(PaddleBoat, { left: true, right: false }),
    sample(MountScreenOpen, { window: 3, inventoryColumns: 5, entityId: 42 }),
    sample(TeleportEntity, {
        entityId: 8,
        x: 1,
        y: 2,
        z: 3,
        velocityX: 0,
        velocityY: 0,
        velocityZ: 0,
        yaw: 90,
        pitch: 0,
        flags: 0,
        onGround: true
    }),
    sample(RotateHead, { entityId: 8, headYaw: 270 }),
    sample(SetEntityLink, { sourceId: 8, destId: 9 }, { sourceId: 8, destId: 0 }),
    sample(
        PlayerLookAt,
        { fromAnchor: JavaEntityAnchor.Eyes, x: 1.5, y: 64, z: -2.25, entity: null },
        {
            fromAnchor: JavaEntityAnchor.Feet,
            x: 1.5,
            y: 65.62,
            z: -2.25,
            entity: { entityId: 8, toAnchor: JavaEntityAnchor.Eyes }
        }
    ),
    sample(EntityEvent, { entityId: 8, event: JavaEntityEvent.Poof }),
    sample(PlayerInfoAdd, {
        actions: PlayerInfoAction.AddPlayer | PlayerInfoAction.UpdateListed,
        players: [{ uuid: STEVE, name: 'Steve', properties: [], listed: true }]
    }),
    sample(PlayerInfoUpdateGameMode, {
        actions: PlayerInfoAction.UpdateGameMode,
        players: [{ uuid: STEVE, gameMode: 3 }]
    }),
    sample(PlayerInfoUpdateDisplayName, {
        actions: PlayerInfoAction.UpdateDisplayName,
        players: [{ uuid: STEVE, displayName: 'Renamed' }]
    }),
    sample(PlayerInfoRemove, { uuids: [STEVE] }),
    sample(BlockUpdate, { position: { x: -1, y: -64, z: 33_554_431 }, state: 1 }),
    sample(SectionBlocksUpdate, {
        section: { x: -2, y: -4, z: 3 },
        blocks: [
            { state: 1, x: 0, y: 0, z: 0 },
            { state: 30_000, x: 15, y: 15, z: 15 }
        ]
    }),
    sample(PlayerAction, {
        status: PlayerActionStatus.StartDestroyBlock,
        position: { x: 1, y: -61, z: 2 },
        face: 1,
        sequence: 4
    }),
    sample(BlockChangedAck, { sequence: 4 }),
    sample(BlockDestruction, { breaker: -7, position: { x: 3, y: -60, z: -2 }, stage: 255 }),
    sample(Sound, {
        sound: { id: 'minecraft:entity.zombie.hurt' },
        source: 'hostile',
        x: -100,
        y: 12,
        z: 7,
        volume: 0.5,
        pitch: 1.25,
        seed: -3n
    }),
    sample(SoundEntity, {
        sound: { id: 'loopback:gulp', range: 8 },
        source: 'player',
        entityId: 9,
        volume: 1,
        pitch: 0.5,
        seed: 1_234_567_890_123n
    }),
    sample(UpdateMobEffect, {
        entityId: 7,
        effect: 'minecraft:speed',
        amplifier: 1,
        duration: -1,
        flags: JavaMobEffectFlag.Visible | JavaMobEffectFlag.ShowIcon | JavaMobEffectFlag.Blend
    }),
    sample(RemoveMobEffect, { entityId: 7, effect: 'minecraft:slowness' }),
    sample(UpdateAttributes, {
        entityId: 1,
        attributes: [
            { attribute: 'minecraft:block_break_speed', base: 1, modifiers: [] },
            {
                attribute: 'minecraft:movement_speed',
                base: 0.1,
                modifiers: [{ id: 'minecraft:sprinting', amount: 0.3, operation: 'add_multiplied_total' }]
            }
        ]
    }),
    sample(ContainerSetContent, {
        window: 0,
        stateId: 1,
        items: [null, { item: 1, count: 64 }],
        carried: null
    }),
    sample(
        ContainerSetSlot,
        { window: 0, stateId: 2, slot: 36, item: { item: 5, count: 1 } },
        {
            window: 0,
            stateId: 3,
            slot: 36,
            item: {
                item: 5,
                count: 1,
                components: { 'minecraft:damage': 12, 'minecraft:custom_name': 'Pick' },
                removed: ['minecraft:food']
            }
        }
    ),
    sample(SetHeldSlot, { slot: 8 }),
    sample(OpenScreen, { window: 2, menu: 'minecraft:generic_9x3', title: { translate: 'container.chest' } }),
    sample(ContainerClose, { window: 2 }),
    sample(ContainerCloseServerbound, { window: 2 }),
    sample(ContainerButtonClick, { window: 2, button: 1 }),
    sample(SelectTrade, { item: 3 }),
    sample(MerchantOffers, {
        window: 2,
        offers: [
            {
                costA: { item: 1, count: 6 },
                result: { item: 2, count: 1 },
                costB: null,
                outOfStock: false,
                uses: 1,
                maxUses: 12,
                xp: 2,
                specialPrice: -1,
                priceMultiplier: 0.05000000074505806,
                demand: 3
            },
            {
                costA: { item: 1, count: 1 },
                result: { item: 3, count: 4 },
                costB: { item: 4, count: 2 },
                outOfStock: true,
                uses: 12,
                maxUses: 12,
                xp: 10,
                specialPrice: 0,
                priceMultiplier: 0.20000000298023224,
                demand: 0
            }
        ],
        villagerLevel: 2,
        villagerXp: 15,
        showProgress: true,
        canRestock: true
    }),
    sample(RenameItem, { name: 'Pick' }),
    sample(SelectBundleItem, { slot: 36, index: 2 }),
    sample(SelectBundleItem, { slot: 36, index: -1 }),
    sample(
        SetBeacon,
        { primary: 'minecraft:haste', secondary: null },
        { primary: 'minecraft:speed', secondary: 'minecraft:regeneration' }
    ),
    sample(ContainerClick, {
        window: 2,
        stateId: 4,
        slot: 30,
        button: 0,
        input: 'pickup',
        changed: [
            { slot: 30, stack: null },
            {
                slot: 0,
                stack: {
                    item: 'minecraft:stick',
                    count: 3,
                    added: [{ component: 'minecraft:damage', hash: -17 }],
                    removed: ['minecraft:lore']
                }
            }
        ],
        carried: { item: 'minecraft:stick', count: 1, added: [], removed: [] }
    }),
    sample(SetCursorItem, { item: null }),
    sample(ContainerSetData, { window: 3, property: 2, value: 140 }),
    sample(Cooldown, { cooldownGroup: 'minecraft:shield', duration: 100 }),
    sample(SetCarriedItem, { slot: 3 }),
    sample(ChangeGameMode, { mode: 3 }),
    sample(
        SetCreativeModeSlot,
        { slot: 36, item: { item: 5, count: 1 } },
        { slot: 37, item: null },
        {
            slot: 38,
            item: { item: 5, count: 1, components: { 'minecraft:enchantments': { 'minecraft:efficiency': 3 } } }
        }
    ),
    sample(UseItemOn, {
        hand: JavaHand.Main,
        position: { x: 1, y: -61, z: 2 },
        face: 1,
        cursorX: 0.5,
        cursorY: 1,
        cursorZ: 0.25,
        inside: false,
        worldBorderHit: false,
        sequence: 5
    }),
    sample(UseItem, { hand: JavaHand.Main, sequence: 6, yaw: 90, pitch: -45 }),
    sample(Attack, { entityId: 12 }),
    sample(Punch, {}),
    sample(SetStructureBlock, {
        position: { x: 4, y: 64, z: -3 },
        updateType: JavaStructureUpdateType.SaveArea,
        mode: 0,
        name: 'minecraft:house',
        offsetX: 0,
        offsetY: 1,
        offsetZ: -2,
        sizeX: 5,
        sizeY: 4,
        sizeZ: 6,
        mirror: 0,
        rotation: 1,
        data: '',
        integrity: 1,
        seed: 42n,
        flags: 0x05
    }),
    sample(EditBook, { slot: 3, pages: ['first', 'second'], title: null }),
    sample(EditBook, { slot: 40, pages: ['only'], title: 'Diary' }),
    sample(SetCommandBlock, {
        position: { x: 1, y: 64, z: -2 },
        command: 'say hi',
        mode: JavaCommandBlockMode.Auto,
        flags: JavaCommandBlockFlag.TrackOutput | JavaCommandBlockFlag.Automatic
    }),
    sample(SetCommandMinecart, { entityId: 9, command: 'say hi', trackOutput: false }),
    sample(SignUpdate, {
        position: { x: 1, y: 64, z: -2 },
        lines: ['one', '', 'three', ''],
        slot: JavaSignTextSlot.Back
    }),
    sample(RecipeBookChangeSettings, { bookType: JavaRecipeBookType.Smoker, isOpen: true, isFiltering: false }),
    sample(
        RecipeBookAdd,
        {
            entries: [
                {
                    contents: {
                        id: 0,
                        display: {
                            type: 'minecraft:crafting_shaped',
                            width: 2,
                            height: 1,
                            ingredients: [
                                { type: 'minecraft:tag', items: ['minecraft:oak_planks', 'minecraft:spruce_planks'] },
                                { type: 'minecraft:empty' }
                            ],
                            result: { type: 'minecraft:item_stack', stack: { item: 5, count: 4 } },
                            craftingStation: { type: 'minecraft:item', item: 'minecraft:crafting_table' }
                        },
                        group: 3,
                        category: 'minecraft:crafting_building_blocks',
                        craftingRequirements: [['minecraft:oak_planks', 'minecraft:spruce_planks']]
                    },
                    flags: RECIPE_BOOK_NOTIFICATION | RECIPE_BOOK_HIGHLIGHT
                },
                {
                    contents: {
                        id: 1,
                        display: {
                            type: 'minecraft:furnace',
                            ingredient: { type: 'minecraft:tag', items: { tag: 'minecraft:logs' } },
                            fuel: { type: 'minecraft:any_fuel' },
                            result: { type: 'minecraft:item_stack', stack: { item: 7, count: 1 } },
                            craftingStation: { type: 'minecraft:item', item: 'minecraft:furnace' },
                            duration: 200,
                            experience: 0.25
                        },
                        group: null,
                        category: 'minecraft:furnace_misc',
                        craftingRequirements: null
                    },
                    flags: 0
                }
            ],
            replace: true
        },
        {
            entries: [
                {
                    contents: {
                        id: 9,
                        display: {
                            type: 'minecraft:crafting_shapeless',
                            ingredients: [
                                { type: 'minecraft:tag', items: ['minecraft:leather_helmet'] },
                                {
                                    type: 'minecraft:only_with_component',
                                    display: { type: 'minecraft:tag', items: ['minecraft:red_dye'] },
                                    component: 'minecraft:dye'
                                }
                            ],
                            result: {
                                type: 'minecraft:dyed',
                                dye: { type: 'minecraft:item', item: 'minecraft:red_dye' },
                                target: { type: 'minecraft:with_any_potion', display: { type: 'minecraft:empty' } }
                            },
                            craftingStation: {
                                type: 'minecraft:composite',
                                contents: [
                                    {
                                        type: 'minecraft:with_remainder',
                                        input: { type: 'minecraft:item', item: 'minecraft:milk_bucket' },
                                        remainder: { type: 'minecraft:item', item: 'minecraft:bucket' }
                                    }
                                ]
                            }
                        },
                        group: 0,
                        category: 'minecraft:crafting_misc',
                        craftingRequirements: []
                    },
                    flags: RECIPE_BOOK_NOTIFICATION
                }
            ],
            replace: false
        }
    ),
    sample(RecipeBookRemove, { recipes: [0, 7, 300] }),
    sample(RecipeBookSettings, {
        crafting: { open: true, filtering: false },
        furnace: { open: false, filtering: true },
        blastFurnace: { open: false, filtering: false },
        smoker: { open: true, filtering: true }
    }),
    sample(
        PlaceGhostRecipe,
        {
            window: 3,
            recipe: {
                type: 'minecraft:smithing',
                template: { type: 'minecraft:tag', items: ['minecraft:coast_armor_trim_smithing_template'] },
                base: { type: 'minecraft:tag', items: { tag: 'minecraft:trimmable_armor' } },
                addition: { type: 'minecraft:tag', items: { tag: 'minecraft:trim_materials' } },
                result: {
                    type: 'minecraft:smithing_trim',
                    base: { type: 'minecraft:tag', items: { tag: 'minecraft:trimmable_armor' } },
                    material: { type: 'minecraft:tag', items: { tag: 'minecraft:trim_materials' } },
                    pattern: 'minecraft:coast'
                },
                craftingStation: { type: 'minecraft:item', item: 'minecraft:smithing_table' }
            }
        },
        {
            window: 0,
            recipe: {
                type: 'minecraft:stonecutter',
                input: { type: 'minecraft:tag', items: ['minecraft:stone'] },
                result: { type: 'minecraft:item_stack', stack: { item: 1, count: 2 } },
                craftingStation: { type: 'minecraft:item', item: 'minecraft:stonecutter' }
            }
        }
    ),
    sample(PlaceRecipe, { window: 2, recipe: 117, useMaxItems: true }),
    sample(RecipeBookSeenRecipe, { recipe: 42 }),
    sample(UpdateRecipes, {
        propertySets: [
            { id: 'minecraft:furnace_input', items: ['minecraft:iron_ore', 'minecraft:cobblestone'] },
            { id: 'minecraft:smithing_template', items: [] }
        ],
        stonecutterRecipes: [
            {
                input: ['minecraft:stone'],
                display: { type: 'minecraft:item_stack', stack: { item: 1, count: 2 } }
            }
        ]
    }),
    // A location whose coordinates quantize exactly: one in each of the scale's units.
    sample(Interact, { entityId: 12, hand: JavaHand.Off, location: { x: 1, y: 0, z: -1 }, sneaking: true }),
    sample(SetHealth, { health: 20, food: 20, saturation: 5 }),
    sample(PlayerCombatKill, { playerId: 7, message: { translate: 'death.attack.fall', with: ['Steve'] } }),
    sample(ClientCommand, { action: ClientCommandAction.PerformRespawn }),
    sampleAt(BEFORE_26_4, Commands, {
        nodes: [
            {
                kind: 'root',
                name: '',
                children: [1, 4],
                redirect: null,
                executable: false,
                restricted: false,
                argument: null,
                suggestions: null
            },
            {
                kind: 'literal',
                name: 'give',
                children: [2],
                redirect: null,
                executable: false,
                restricted: false,
                argument: null,
                suggestions: null
            },
            {
                kind: 'argument',
                name: 'targets',
                children: [3],
                redirect: null,
                executable: false,
                restricted: false,
                argument: { parser: 'minecraft:entity', properties: { amount: 'multiple', type: 'players' } },
                suggestions: null
            },
            {
                kind: 'argument',
                name: 'count',
                children: [],
                redirect: null,
                executable: true,
                restricted: true,
                argument: { parser: 'brigadier:integer', properties: { min: 1, max: 64 } },
                suggestions: null
            },
            {
                kind: 'literal',
                name: 'g',
                children: [],
                redirect: 1,
                executable: false,
                restricted: false,
                argument: null,
                suggestions: null
            },
            {
                kind: 'argument',
                name: 'name',
                children: [6],
                redirect: null,
                executable: true,
                restricted: false,
                argument: { parser: 'brigadier:string', properties: { type: 'greedy' } },
                suggestions: { type: 'minecraft:ask_server' }
            },
            {
                kind: 'argument',
                name: 'biome',
                children: [7],
                redirect: null,
                executable: false,
                restricted: false,
                argument: { parser: 'minecraft:resource_or_tag', properties: { registry: 'minecraft:worldgen/biome' } },
                suggestions: null
            },
            {
                kind: 'argument',
                name: 'delay',
                children: [],
                redirect: null,
                executable: true,
                restricted: false,
                argument: { parser: 'minecraft:time', properties: { min: 0 } },
                suggestions: null
            }
        ],
        rootIndex: 0
    }),
    sampleAt(FROM_26_4, Commands, TREE_26_4),
    sampleAt(FROM_26_4, ConfigurationCommands, TREE_26_4),
    sample(CommandSuggestion, { id: 3, command: '/give @p ' }),
    sample(GameRuleValues, {
        values: [
            { rule: 'minecraft:keep_inventory', value: 'true' },
            { rule: 'minecraft:random_tick_speed', value: '3' }
        ]
    }),
    sample(SetGameRule, { entries: [{ rule: 'minecraft:advance_time', value: 'false' }] }),
    sample(ChatSessionUpdate, {
        session: {
            sessionId: STEVE,
            expiresAt: 1_764_000_000_000n,
            publicKey: Buffer.alloc(294, 7),
            keySignature: Buffer.alloc(512, 9)
        }
    }),
    sample(ChatAck, { offset: 3 }),
    sample(ChatCommandSigned, {
        command: 'msg Alex hello',
        timestamp: 1_764_000_000_000n,
        salt: -5n,
        argumentSignatures: [{ name: 'message', signature: Buffer.alloc(256, 1) }],
        lastSeenOffset: 0,
        acknowledged: Buffer.from([0b101, 0, 0]),
        checksum: 0
    }),
    sample(
        PlayerInfoInitializeChat,
        {
            actions: INITIALIZE_CHAT,
            players: [
                {
                    uuid: STEVE,
                    session: {
                        sessionId: STEVE,
                        expiresAt: 1n,
                        publicKey: Buffer.alloc(3, 1),
                        keySignature: Buffer.alloc(4, 2)
                    }
                }
            ]
        },
        { actions: INITIALIZE_CHAT, players: [{ uuid: STEVE, session: null }] }
    ),
    sample(
        PlayerChat,
        {
            globalIndex: 4,
            sender: STEVE,
            index: 2,
            signature: Buffer.alloc(256, 3),
            content: 'hello',
            timestamp: 1_764_000_000_000n,
            salt: 99n,
            lastSeen: [{ id: 0 }, { signature: Buffer.alloc(256, 4) }],
            unsignedContent: null,
            filterMask: { type: JavaFilterMaskType.PassThrough },
            chatType: { type: 0, name: 'Steve', target: null }
        },
        {
            globalIndex: 0,
            sender: STEVE,
            index: 0,
            signature: null,
            content: 'hi',
            timestamp: 0n,
            salt: 0n,
            lastSeen: [],
            unsignedContent: 'hi!',
            filterMask: { type: JavaFilterMaskType.PartiallyFiltered, mask: Buffer.from([1]) },
            chatType: { type: 1, name: 'Steve', target: 'Alex' }
        }
    ),
    sample(DisguisedChat, { message: 'hello', chatType: { type: 0, name: 'Alex', target: null } }),
    sample(DeleteChat, { signature: { id: 5 } }, { signature: { signature: Buffer.alloc(256, 6) } }),
    sample(UpdateAdvancements, {
        reset: true,
        added: [
            {
                id: 'minecraft:story/root',
                parent: null,
                display: {
                    title: { translate: 'advancements.story.root.title' },
                    description: 'The heart and story of the game',
                    icon: { item: 27, count: 1 },
                    frame: JavaAdvancementFrame.Task,
                    background: 'minecraft:gui/advancements/backgrounds/stone',
                    showToast: false,
                    hidden: false
                },
                requirements: [['crafting_table']],
                sendsTelemetryEvent: true,
                x: 0,
                y: 1.5
            },
            {
                id: 'minecraft:recipes/root',
                parent: null,
                display: null,
                requirements: [['a', 'b'], ['c']],
                sendsTelemetryEvent: false,
                x: 0,
                y: 0
            }
        ],
        removed: ['minecraft:story/mine_stone'],
        progress: [
            {
                id: 'minecraft:story/root',
                criteria: [
                    { name: 'crafting_table', obtained: 1_764_000_000_000n },
                    { name: 'other', obtained: null }
                ]
            }
        ],
        showAdvancements: true
    }),
    sample(SelectAdvancementsTab, { tab: 'minecraft:story/root' }, { tab: null }),
    sample(
        SeenAdvancements,
        { seen: { action: JavaSeenAdvancementsAction.OpenedTab, tab: 'minecraft:nether/root' } },
        { seen: { action: JavaSeenAdvancementsAction.ClosedScreen } }
    ),
    sample(AwardStats, {
        stats: [
            { type: 8, stat: 0, value: 1 },
            { type: 6, stat: 42, value: 3 }
        ]
    }),
    sample(CommandSuggestions, {
        id: 3,
        start: 9,
        length: 0,
        suggestions: [
            { text: 'minecraft:stone', tooltip: null },
            { text: 'diamond', tooltip: { translate: 'item.minecraft.diamond' } }
        ]
    }),
    sample(CustomChatCompletions, { action: JavaChatCompletionsAction.Set, entries: ['#general', 'Alex'] }),
    sampleAt(BEFORE_26_4, Respawn, { ...SPAWN_INFO, previousGameMode: 1, deathLocation: null, dataToKeep: 3 }),
    sampleAt(FROM_26_4, Respawn, { ...SPAWN_INFO_FROM_26_4, previousGameMode: 1, deathLocation: null, dataToKeep: 3 }),
    sample(SetEquipment, {
        entityId: 8,
        equipment: [
            { slot: JavaEquipmentSlot.MainHand, item: { item: 5, count: 1 } },
            { slot: JavaEquipmentSlot.Head, item: null }
        ]
    }),
    sample(Animate, { entityId: 8, action: JavaAnimation.WakeUp }),
    sample(SetEntityData, {
        entityId: 8,
        entries: [
            { index: 0, serializer: JavaEntityDataSerializer.Byte, value: 0x02 },
            { index: 6, serializer: JavaEntityDataSerializer.Pose, value: 5 },
            { index: 17, serializer: JavaEntityDataSerializer.Int, value: 300 },
            { index: 9, serializer: JavaEntityDataSerializer.Float, value: 0.5 },
            { index: 8, serializer: JavaEntityDataSerializer.ItemStack, value: { item: 1, count: 64 } },
            { index: 8, serializer: JavaEntityDataSerializer.ItemStack, value: null },
            {
                index: 19,
                serializer: JavaEntityDataSerializer.VillagerData,
                value: { type: 2, profession: 9, level: 3 }
            },
            {
                index: 14,
                serializer: JavaEntityDataSerializer.OptionalBlockPos,
                value: { x: -3, y: 64, z: 12 }
            },
            { index: 14, serializer: JavaEntityDataSerializer.OptionalBlockPos, value: null },
            { index: 10, serializer: JavaEntityDataSerializer.Boolean, value: true },
            { index: 9, serializer: JavaEntityDataSerializer.OptionalUnsignedInt, value: 7 },
            { index: 9, serializer: JavaEntityDataSerializer.OptionalUnsignedInt, value: 0 },
            { index: 9, serializer: JavaEntityDataSerializer.OptionalUnsignedInt, value: 2_147_483_647 },
            { index: 9, serializer: JavaEntityDataSerializer.OptionalUnsignedInt, value: null },
            {
                index: 9,
                serializer: JavaEntityDataSerializer.PaintingVariant,
                value: { id: 'minecraft:kebab' }
            },
            {
                index: 9,
                serializer: JavaEntityDataSerializer.PaintingVariant,
                value: {
                    inline: {
                        width: 4,
                        height: 4,
                        assetId: 'minecraft:pointer',
                        title: null,
                        author: 'Kristoffer Zetterstrand'
                    }
                }
            }
        ]
    }),
    sample(
        BossEvent,
        {
            uuid: STEVE,
            operation: {
                type: JavaBossEventOperation.Add,
                title: 'Wither',
                progress: 0.5,
                color: JavaBossBarColor.Purple,
                overlay: JavaBossBarOverlay.Notched10,
                flags: 1
            }
        },
        { uuid: STEVE, operation: { type: JavaBossEventOperation.Remove } },
        { uuid: STEVE, operation: { type: JavaBossEventOperation.UpdateProgress, progress: 0.25 } },
        { uuid: STEVE, operation: { type: JavaBossEventOperation.UpdateName, title: { translate: 'entity.wither' } } },
        {
            uuid: STEVE,
            operation: {
                type: JavaBossEventOperation.UpdateStyle,
                color: JavaBossBarColor.Red,
                overlay: JavaBossBarOverlay.Progress
            }
        },
        { uuid: STEVE, operation: { type: JavaBossEventOperation.UpdateProperties, flags: 6 } }
    ),
    sample(SetTitleText, { text: 'Title' }),
    sample(SetSubtitleText, { text: { translate: 'subtitle' } }),
    sample(SetActionBarText, { text: 'Action bar' }),
    sample(SetTitlesAnimation, { fadeIn: 10, stay: 70, fadeOut: 20 }),
    sample(ClearTitles, { resetTimes: true }),
    sample(
        SetObjective,
        {
            objective: 'kills',
            change: {
                method: JavaObjectiveMethod.Add,
                displayName: 'Kills',
                renderType: JavaObjectiveRenderType.Integer,
                numberFormat: null
            }
        },
        {
            objective: 'kills',
            change: {
                method: JavaObjectiveMethod.Change,
                displayName: 'Hearts',
                renderType: JavaObjectiveRenderType.Hearts,
                numberFormat: { type: JavaNumberFormatType.Fixed, text: '-' }
            }
        },
        { objective: 'kills', change: { method: JavaObjectiveMethod.Remove } }
    ),
    sample(SetDisplayObjective, { slot: JavaDisplaySlot.Sidebar, objective: 'kills' }),
    sample(
        SetScore,
        { owner: 'Steve', objective: 'kills', score: 3, displayName: null, numberFormat: null },
        {
            owner: 'Steve',
            objective: 'kills',
            score: -1,
            displayName: 'Steve!',
            numberFormat: { type: JavaNumberFormatType.Blank }
        }
    ),
    sample(ResetScore, { owner: 'Steve', objective: null }, { owner: 'Steve', objective: 'kills' }),
    sample(SetTime, {
        gameTime: 24_000n,
        clocks: [{ clock: 0, totalTicks: 6_000n, partialTick: 0.5, rate: 1 }]
    }),
    sample(SetDefaultSpawnPosition, {
        dimension: 'minecraft:overworld',
        position: { x: 0, y: -60, z: 0 },
        yaw: 90,
        pitch: 0
    }),
    sample(ChangeDifficulty, { difficulty: JavaDifficulty.Hard, locked: true }),
    sample(ChangeDifficultyServerbound, { difficulty: JavaDifficulty.Hard }),
    sample(LockDifficulty, { locked: true }),
    sample(ForgetLevelChunk, { z: -3, x: 4 }),
    sample(SetChunkCacheRadius, { radius: 10 }),
    sample(SetSimulationDistance, { distance: 8 }),
    sample(TickingState, { tickRate: 20, frozen: true }),
    sample(TickingStep, { steps: 5 }),
    sample(InitializeBorder, {
        newCenterX: 12.5,
        newCenterZ: -40,
        oldSize: 200,
        newSize: 50,
        lerpTime: 1_200n,
        newAbsoluteMaxSize: 29_999_984,
        warningBlocks: 5,
        warningTime: 300
    }),
    sample(SetBorderCenter, { newCenterX: -8.25, newCenterZ: 100 }),
    sample(SetBorderLerpSize, { oldSize: 59_999_968, newSize: 16, lerpTime: 400n }),
    sample(SetBorderSize, { size: 128 }),
    sample(SetBorderWarningDelay, { warningDelay: 200 }),
    sample(SetBorderWarningDistance, { warningBlocks: 12 }),
    sample(TakeItemEntity, { itemId: 12, collectorId: 7, amount: 3 }),
    sample(SetExperience, { progress: 0.5, level: 30, total: 1_395 }),
    sample(ServerboundPluginMessage, { channel: 'minecraft:brand', data: brandPayload('vanilla') }),
    sample(ConfigurationClientInformation, SETTINGS),
    sample(ConfigurationClientboundKeepAlive, { id: 123_456_789n }),
    sample(ConfigurationServerboundKeepAlive, { id: -1n }),
    sample(ConfigurationPing, { id: 42 }),
    sample(ConfigurationPong, { id: 42 }),
    sample(PlayPingRequest, { timestamp: 42n }),
    sample(PlayPongResponse, { timestamp: 42n }),
    sample(PlayClientInformation, SETTINGS),
    sample(PlayServerboundPluginMessage, { channel: 'example:empty', data: Buffer.alloc(0) }),
    sample(
        ServerData,
        { motd: 'A server', icon: null },
        { motd: { translate: 'menu.server' }, icon: Buffer.from([0x89, 0x50]) }
    ),
    sampleAt(BEFORE_26_4, PlayTransfer, { host: 'play.example.org', port: 25_565, properties: [] }),
    sampleAt(FROM_26_4, PlayTransfer, {
        host: 'play.example.org',
        port: 25_565,
        properties: [{ key: 'party', value: 'blue' }]
    }),
    sample(ShowDialog, { dialog: { inline: NOTICE_DIALOG } }, { dialog: { id: 'minecraft:server_links' } }),
    sample(ClearDialog, {}),
    sample(
        CustomClickAction,
        { id: 'jsprismarine:form', payload: CLICK_PAYLOAD },
        { id: 'example:no_payload', payload: null }
    ),
    sample(
        LevelChunkWithLight,
        {
            x: -1,
            z: 0,
            heightmaps: [{ type: JavaHeightmapType.MotionBlocking, data: [0n, -1n] }],
            data: Buffer.from([0, 0, 0, 0]),
            blockEntities: [],
            skyMask: [0, 3, 25],
            blockMask: [],
            emptySkyMask: [1],
            emptyBlockMask: [0, 1, 2],
            skyLight: [Buffer.alloc(2048, 0xff)],
            blockLight: []
        },
        {
            x: 0,
            z: 0,
            heightmaps: [],
            data: Buffer.alloc(0),
            blockEntities: [
                { packedXZ: 0x3f, y: -12, type: 'minecraft:sign', data: SIGN_DATA },
                { packedXZ: 0, y: 64, type: 'minecraft:chest', data: null }
            ],
            skyMask: [],
            blockMask: [],
            emptySkyMask: [],
            emptyBlockMask: [],
            skyLight: [],
            blockLight: []
        }
    ),
    sample(SetPlayerInventory, { slot: 3, item: { item: 5, count: 2 } }, { slot: 40, item: null }),
    sample(ContainerSlotStateChanged, { slot: 4, window: 2, enabled: false }),
    sample(HurtAnimation, { entityId: 7, yaw: 90 }),
    sample(
        MapItemData,
        { mapId: 3, scale: 0, locked: false, decorations: null, patch: null },
        {
            mapId: 3,
            scale: 2,
            locked: true,
            decorations: [
                { type: 'minecraft:player', x: -4, y: 10, rotation: 8, name: null },
                { type: 'minecraft:red_x', x: 100, y: -100, rotation: 0, name: 'Treasure' }
            ],
            patch: { startX: 2, startY: 4, width: 2, height: 1, colors: Buffer.from([30, 31]) }
        }
    ),
    sample(AddTransientBlock, { position: { x: 4, y: -60, z: -9 }, state: 118 }),
    sample(
        StopSound,
        { stop: {} },
        { stop: { sound: 'minecraft:music_disc.cat' } },
        { stop: { source: 'record', sound: 'minecraft:music_disc.cat' } },
        { stop: { source: 'weather' } }
    ),
    sample(
        DamageEvent,
        {
            entityId: 8,
            sourceType: 'minecraft:player_attack',
            sourceCause: 7,
            sourceDirect: 7,
            sourcePosition: null
        },
        {
            entityId: 8,
            sourceType: 'minecraft:explosion',
            sourceCause: null,
            sourceDirect: null,
            sourcePosition: { x: 1.5, y: 64, z: -2.5 }
        }
    ),
    sample(SwingAnimation, { entityId: 8, hand: JavaHand.Off, animation: 'whack', duration: 6 }),
    // An impulse whose coordinates quantize exactly: one in each of the scale's units.
    sampleAt(FROM_26_4, AddEntityMotion, { entityId: 12, impulse: { x: 1, y: 0, z: -1 } }),
    sample(SetEntityMotion, { entityId: 7, velocity: { x: 0, y: 0, z: 0 } }),
    sample(ProjectilePower, { entityId: 9, power: 0.1 }),
    sample(PlayerCombatEnter, {}),
    sample(PlayerCombatEnd, { duration: 120 }),
    sample(BlockEvent, { position: { x: 1, y: 64, z: -3 }, action: 1, parameter: 2, block: 'minecraft:chest' }),
    sample(LevelEvent, { event: 2001, position: { x: 1, y: 64, z: -3 }, data: 1, global: false }),
    sample(LevelParticles, {
        particle: 'minecraft:happy_villager',
        overrideLimiter: false,
        alwaysShow: false,
        x: 1.5,
        y: 65,
        z: -2.5,
        xDist: 0.5,
        yDist: 0.5,
        zDist: 0.5,
        xMaxSpeed: 0,
        yMaxSpeed: 0,
        zMaxSpeed: 0,
        count: 15,
        randomization: 'default'
    }),
    sample(BlockEntityData, {
        position: { x: 1, y: 64, z: -3 },
        type: 'minecraft:sign',
        data: SIGN_DATA
    }),
    sampleAt(BEFORE_26_4, Explode, {
        center: { x: 0.5, y: 64, z: 0.5 },
        radius: 4,
        blockCount: 12,
        playerKnockback: { x: 0, y: 0.5, z: -1 },
        explosionParticle: 'minecraft:explosion_emitter',
        sound: { id: 'minecraft:entity.generic.explode' },
        blockParticles: [
            { particle: 'minecraft:poof', scaling: 0.5, speed: 1, weight: 1 },
            { particle: 'minecraft:smoke', scaling: 1, speed: 1, weight: 1 }
        ],
        playSound: true
    }),
    sampleAt(
        FROM_26_4,
        Explode,
        {
            center: { x: 0.5, y: 64, z: 0.5 },
            radius: 4,
            blockCount: 12,
            playerKnockback: null,
            explosionParticle: 'minecraft:explosion_emitter',
            sound: { id: 'minecraft:entity.generic.explode' },
            blockParticles: [{ particle: 'minecraft:poof', scaling: 0.5, speed: 1, weight: 1 }],
            playSound: false
        },
        {
            center: { x: 0, y: 0, z: 0 },
            radius: 1,
            blockCount: 0,
            playerKnockback: null,
            explosionParticle: null,
            sound: null,
            blockParticles: [],
            playSound: false
        }
    ),
    sample(LightUpdate, {
        x: 2,
        z: -1,
        skyMask: [5],
        blockMask: [],
        emptySkyMask: [],
        emptyBlockMask: [5],
        skyLight: [Buffer.alloc(2048, 0x0f)],
        blockLight: []
    }),
    sample(ChunksBiomes, { chunks: [{ z: -3, x: 4, data: Buffer.from([0, 1, 1, 0]) }] }, { chunks: [] })
];

describe('every Java packet goes both ways', () => {
    it.each(RELEASES.map((release) => ({ release, version: release.minecraftVersion })))(
        'has a sample for each definition $version has',
        ({ release }) => {
            const sampled = new Set(
                SAMPLES.filter(({ releases }) => releases.includes(release)).map(({ definition }) => definition)
            );
            const missing = JAVA_PACKETS.filter(
                (definition) =>
                    javaPacketIdIn(release, definition) !== undefined &&
                    !sampled.has(definition) &&
                    !UNSAMPLED.has(definition)
            );
            expect(missing.map(({ name }) => name)).toEqual([]);
        }
    );

    it.each(
        SAMPLES.flatMap(({ definition, releases, roundTrips }) =>
            releases.flatMap((release) =>
                roundTrips.map((check, index) => ({
                    name: definition.name,
                    version: release.minecraftVersion,
                    index,
                    check: () => check(release)
                }))
            )
        )
    )('writes and reads back $name at $version, sample $index', ({ check }) => check());
});

describe('the brand payload', () => {
    it('reads back the name it carries', () => {
        expect(brandOf(brandPayload('JSPrismarine'))).toBe('JSPrismarine');
    });
});

describe('javaPacketsById', () => {
    it('lists every definition of a phase and direction under its id', () => {
        const byId = javaPacketsById(NEWEST_JAVA_RELEASE, 'play', 'clientbound');

        expect(byId.get(javaPacketId(NEWEST_JAVA_RELEASE, PlayLogin))).toEqual([PlayLogin]);
        expect(byId.get(javaPacketId(NEWEST_JAVA_RELEASE, PlayerInfoAdd))).toEqual([
            PlayerInfoAdd,
            PlayerInfoUpdateGameMode,
            PlayerInfoUpdateDisplayName,
            PlayerInfoInitializeChat
        ]);
        expect([...byId.values()].flat().every(({ phase, bound }) => phase === 'play' && bound === 'clientbound')).toBe(
            true
        );
    });
});
