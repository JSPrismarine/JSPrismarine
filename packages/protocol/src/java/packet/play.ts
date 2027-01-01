/**
 * The play phase. Ids come from the release's generated table, and the layouts that changed in
 * 26.x were read off the vanilla server's own encoders: `Login (play)` gained `onlineMode`,
 * `Confirm Teleportation` carries the position and rotation the client accepted, and 26.4's
 * spawn info leaves out the seed and the debug flag.
 */
import BinaryStream from '@jsprismarine/binaryutils';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';
import type { NBTTagCompound } from '@jsprismarine/nbt';

import { gated, versioned } from '../../wire/define';
import { SINCE_26_4, UNTIL_26_4 } from '../wire/javaGates';
import { javaWireVersion } from '../versions/javaTables';
import { bool, byteArray, custom, int8, list, optional, record, uint8 } from '../../wire/fieldTypes';
import {
    blockPosition,
    double,
    float,
    int,
    javaString,
    long,
    lpVec3,
    networkCompound,
    optionalNetworkCompound,
    optionalVarInt,
    sectionPosition,
    short,
    textComponent,
    uuid,
    varInt,
    varLong
} from '../wire/javaTypes';
import type { JavaBlockPosition, JavaText } from '../wire/javaTypes';
import { profileProperty } from './login';
import {
    CLIENT_INFORMATION,
    identifier,
    pluginData,
    RESOURCE_PACK_POP,
    RESOURCE_PACK_PUSH,
    RESOURCE_PACK_RESPONSE
} from './configuration';
import { commandNode } from './commandNodes';
import type { JavaSoundEvent } from './itemBehavior';
import { mobEffect, soundEvent } from './itemBehavior';
import { configuredRegistry, itemCost, itemStack, itemStackTemplate, untrustedItemStack } from './itemStack';
import type { JavaItemStack } from './itemStack';
import { defineJavaPacket } from './JavaPacket';
import { entryIn, enumOf, idIn, registryEntry } from './registryCodecs';
import { itemSet, javaItem, recipeDisplay, recipeDisplayEntry, slotDisplay } from './recipeDisplay';
import type { JavaRegistry } from '../versions/javaRegistry';

/**
 * `Disconnect (play)` (clientbound): ends the connection, with the reason as a text component.
 * @javaSource ClientboundDisconnectPacket.STREAM_CODEC
 */
export const PlayDisconnect = defineJavaPacket('Disconnect (play)', 'play/clientbound/disconnect', {
    reason: textComponent
});

/**
 * Vanilla's `CommonPlayerSpawnInfo`: the world a player spawns into, which a login and a respawn
 * both carry. 26.4 dropped the seed and the debug flag; writing either to a 26.4 client makes the
 * packet nine bytes too long and disconnects it.
 */
const SPAWN_INFO = {
    /** The dimension type's network id: its index in the `minecraft:dimension_type` registry. */
    dimensionType: varInt,
    dimension: identifier,
    hashedSeed: gated(UNTIL_26_4, long, 0n),
    gameMode: varInt,
    /** The game mode before the last change, or null for none. */
    previousGameMode: optionalVarInt,
    isDebug: gated(UNTIL_26_4, bool, false),
    isFlat: bool,
    deathLocation: optional(record({ dimension: identifier, position: long })),
    portalCooldown: varInt,
    seaLevel: varInt
};

/**
 * `Login (play)` (clientbound): the player's entity, the world it spawns in and the server's settings.
 * @javaSource ClientboundLoginPacket.STREAM_CODEC
 */
export const PlayLogin = defineJavaPacket('Login (play)', 'play/clientbound/login', {
    entityId: int,
    hardcore: bool,
    dimensions: list(identifier),
    maxPlayers: varInt,
    viewDistance: varInt,
    simulationDistance: varInt,
    reducedDebugInfo: bool,
    showDeathScreen: bool,
    doLimitedCrafting: bool,
    ...SPAWN_INFO,
    onlineMode: bool,
    enforcesSecureChat: bool
});

/**
 * `Synchronize Player Position` (clientbound): moves the client's own player, which confirms it by id.
 * @javaSource ClientboundPlayerPositionPacket.STREAM_CODEC
 */
export const SynchronizePlayerPosition = defineJavaPacket(
    'Synchronize Player Position',
    'play/clientbound/player_position',
    {
        teleportId: varInt,
        x: double,
        y: double,
        z: double,
        velocityX: double,
        velocityY: double,
        velocityZ: double,
        yaw: float,
        pitch: float,
        /** Which of the fields are relative, as `Relative` bits; zero for an absolute move. */
        flags: int
    }
);

/**
 * `Confirm Teleportation` (serverbound): the client applied a position, and where it put the player.
 * @javaSource ServerboundAcceptTeleportationPacket.STREAM_CODEC
 */
export const ConfirmTeleportation = defineJavaPacket('Confirm Teleportation', 'play/serverbound/accept_teleportation', {
    teleportId: varInt,
    x: double,
    y: double,
    z: double,
    yaw: float,
    pitch: float
});

/**
 * `Game Event` (clientbound): a change of state the client applies, by event number.
 * @javaSource ClientboundGameEventPacket.STREAM_CODEC
 */
export const GameEvent = defineJavaPacket('Game Event', 'play/clientbound/game_event', {
    event: uint8,
    value: float
});

/** The `Game Event` that tells a joining client to wait for chunks around it before showing the world. */
export const START_WAITING_FOR_LEVEL_CHUNKS = 13;

/**
 * `Game Event` 0: the player's bed or respawn anchor was missing or obstructed, which the client
 * says in its own words.
 * @javaSee ClientboundGameEventPacket.NO_RESPAWN_BLOCK_AVAILABLE
 */
export const NO_RESPAWN_BLOCK_AVAILABLE = 0;

/**
 * `Game Event` 6: the player's arrow hit another player, which the client dings for.
 * @javaSee ClientboundGameEventPacket.PLAY_ARROW_HIT_SOUND
 */
export const PLAY_ARROW_HIT_SOUND = 6;

/**
 * `Game Event` 9: a pufferfish stung the player.
 * @javaSee ClientboundGameEventPacket.PUFFER_FISH_STING
 */
export const PUFFER_FISH_STING = 9;

/**
 * `Game Event` 10: an elder guardian cursed the player, whose client shows its ghost, and plays
 * its sound unless the value is 0.
 * @javaSee ClientboundGameEventPacket.GUARDIAN_ELDER_EFFECT
 */
export const GUARDIAN_ELDER_EFFECT = 10;

/**
 * `Game Event` 11: whether the player respawns without a death screen, 1 for yes.
 * @javaSee ClientboundGameEventPacket.IMMEDIATE_RESPAWN
 */
export const IMMEDIATE_RESPAWN = 11;

/**
 * `Game Event` 12: whether the player crafts only the recipes it unlocked, 1 for yes.
 * @javaSee ClientboundGameEventPacket.LIMITED_CRAFTING
 */
export const LIMITED_CRAFTING = 12;

/** `Game Event` 1: rain begins, at no strength until a rain level follows. */
export const START_RAINING = 1;

/** `Game Event` 2: rain ends. */
export const STOP_RAINING = 2;

/** `Game Event` 7: how hard it rains, 0 to 1. */
export const RAIN_LEVEL_CHANGE = 7;

/** `Game Event` 8: how hard it storms, 0 to 1. */
export const THUNDER_LEVEL_CHANGE = 8;

/**
 * `Set Center Chunk` (clientbound): the chunk the client's view is centered on.
 * @javaSource ClientboundSetChunkCacheCenterPacket.STREAM_CODEC
 */
export const SetCenterChunk = defineJavaPacket('Set Center Chunk', 'play/clientbound/set_chunk_cache_center', {
    x: varInt,
    z: varInt
});

/**
 * `Chunk Batch Start` (clientbound): chunks follow, which the client times.
 * @javaSource ClientboundChunkBatchStartPacket.STREAM_CODEC
 */
export const ChunkBatchStart = defineJavaPacket('Chunk Batch Start', 'play/clientbound/chunk_batch_start', {});

/**
 * `Chunk Batch Finished` (clientbound): how many chunks the batch held.
 * @javaSource ClientboundChunkBatchFinishedPacket.STREAM_CODEC
 */
export const ChunkBatchFinished = defineJavaPacket('Chunk Batch Finished', 'play/clientbound/chunk_batch_finished', {
    batchSize: varInt
});

/**
 * `Chunk Batch Received` (serverbound): how many chunks a tick the client would like next.
 * @javaSource ServerboundChunkBatchReceivedPacket.STREAM_CODEC
 */
export const ChunkBatchReceived = defineJavaPacket('Chunk Batch Received', 'play/serverbound/chunk_batch_received', {
    chunksPerTick: float
});

/**
 * `Client Tick End` (serverbound): the client finished a tick, which the server times its
 * movement checks by.
 * @javaSource ServerboundClientTickEndPacket.STREAM_CODEC
 */
export const ClientTickEnd = defineJavaPacket('Client Tick End', 'play/serverbound/client_tick_end', {});

/**
 * `Clientbound Keep Alive (play)`: a number the client must send back, or the server drops it.
 * @javaSource ClientboundKeepAlivePacket.STREAM_CODEC
 */
export const ClientboundKeepAlive = defineJavaPacket('Clientbound Keep Alive (play)', 'play/clientbound/keep_alive', {
    id: long
});

/**
 * `Serverbound Keep Alive (play)`: the number the server sent.
 * @javaSource ServerboundKeepAlivePacket.STREAM_CODEC
 */
export const ServerboundKeepAlive = defineJavaPacket('Serverbound Keep Alive (play)', 'play/serverbound/keep_alive', {
    id: long
});

/**
 * `Ping Request (play)` (serverbound): a number the client times the round trip with, for the
 * ping chart on its debug screen.
 * @javaSource ServerboundPingRequestPacket.STREAM_CODEC
 */
export const PlayPingRequest = defineJavaPacket('Ping Request (play)', 'play/serverbound/ping_request', {
    timestamp: long
});

/**
 * `Pong Response (play)` (clientbound): the number the ping carried, sent back.
 * @javaSource ClientboundPongResponsePacket.STREAM_CODEC
 */
export const PlayPongResponse = defineJavaPacket('Pong Response (play)', 'play/clientbound/pong_response', {
    timestamp: long
});

/**
 * `Client Information (play)`: the client's settings, each time the player changes one.
 * @javaSource ServerboundClientInformationPacket.STREAM_CODEC
 */
export const PlayClientInformation = defineJavaPacket(
    'Client Information (play)',
    'play/serverbound/client_information',
    CLIENT_INFORMATION
);

/**
 * `Serverbound Plugin Message (play)`: a channel and its bytes.
 * @javaSource ServerboundCustomPayloadPacket.STREAM_CODEC
 */
export const PlayServerboundPluginMessage = defineJavaPacket(
    'Serverbound Plugin Message (play)',
    'play/serverbound/custom_payload',
    { channel: identifier, data: pluginData }
);

/**
 * `Server Data`: the server's description and its icon as PNG bytes, which the client shows in its
 * server list entry once it has played there.
 * @javaSource ClientboundServerDataPacket.STREAM_CODEC
 */
export const ServerData = defineJavaPacket('Server Data', 'play/clientbound/server_data', {
    motd: textComponent,
    icon: optional(byteArray)
});

/**
 * `Transfer (play)`: sends the client to another server, which it connects to as it would from its
 * server list. From 26.4 it carries string properties for the next server, which the client hands
 * on with its login.
 * @javaSource ClientboundTransferPacket.STREAM_CODEC
 */
export const PlayTransfer = defineJavaPacket('Transfer (play)', 'play/clientbound/transfer', {
    host: javaString(32_767),
    port: varInt,
    properties: gated(SINCE_26_4, list(record({ key: javaString(32_767), value: javaString(32_767) })), [])
});

/** A dialog a packet carries: one the client's `minecraft:dialog` registry names, or one written out. */
export type JavaDialog = { readonly id: string } | { readonly inline: NBTTagCompound };

/** The dialogs the configuration of the release being written registers, which a holder names by index. */
const DIALOGS = (): JavaRegistry => configuredRegistry('minecraft:dialog');

/**
 * `Holder<Dialog>`: a registered dialog's index plus one, or zero and then the dialog itself as
 * network NBT.
 * @javaSource Dialog.STREAM_CODEC
 */
const dialogHolder = custom<JavaDialog>(
    'Dialog',
    (s, value) => {
        if ('id' in value) {
            varInt.write(s, idIn(DIALOGS(), 'minecraft:dialog', value.id) + 1);
            return;
        }
        varInt.write(s, 0);
        networkCompound.write(s, value.inline);
    },
    (s) => {
        const holder = varInt.read(s);
        if (holder > 0) return { id: entryIn(DIALOGS(), 'minecraft:dialog', holder - 1) };
        return { inline: networkCompound.read(s) };
    }
);

/**
 * `Show Dialog (play)` (clientbound): opens a dialog screen over whatever the client shows, in
 * place of a dialog already open.
 * @javaSource ClientboundShowDialogPacket.STREAM_CODEC
 */
export const ShowDialog = defineJavaPacket('Show Dialog (play)', 'play/clientbound/show_dialog', {
    dialog: dialogHolder
});

/**
 * `Clear Dialog (play)` (clientbound): closes the dialog the client has open, if any.
 * @javaSource ClientboundClearDialogPacket.STREAM_CODEC
 */
export const ClearDialog = defineJavaPacket('Clear Dialog (play)', 'play/clientbound/clear_dialog', {});

/**
 * The most bytes a click's payload may take.
 * @javaSee ServerboundCustomClickActionPacket.UNTRUSTED_TAG_CODEC
 */
export const MAX_CLICK_PAYLOAD_BYTES = 65_536;

/** NBT's Compound tag id, which the one payload this server reads starts with. */
const NBT_COMPOUND = 10;

/**
 * A click's payload: a VarInt byte length, then one NBT tag of any type, or a lone end tag for
 * none. The server only reads a compound, which is what every dialog it sends asks the client for,
 * so a tag of another type reads as no payload.
 * @javaSource ServerboundCustomClickActionPacket.UNTRUSTED_TAG_CODEC
 */
const clickPayload = custom<NBTTagCompound | null>(
    'Click Payload',
    (s, payload) => {
        const body = new BinaryStream();
        optionalNetworkCompound.write(body, payload);
        const bytes = body.getBuffer();
        varInt.write(s, bytes.byteLength);
        s.write(bytes);
    },
    (s) => {
        const length = varInt.read(s);
        if (length < 0 || length > MAX_CLICK_PAYLOAD_BYTES)
            throw new ProtocolWireErrors.JavaByteArrayTooLong({ length, max: MAX_CLICK_PAYLOAD_BYTES });
        const bytes = s.read(length);
        if (bytes[0] !== NBT_COMPOUND) return null;
        return networkCompound.read(new BinaryStream(bytes));
    }
);

/**
 * `Custom Click Action (play)` (serverbound): the player pressed a dialog button or clicked text
 * whose action is `minecraft:custom`, with the id and payload the action names. A
 * `minecraft:dynamic/custom` action adds each of the dialog's inputs to the payload by its key.
 * @javaSource ServerboundCustomClickActionPacket.STREAM_CODEC
 */
export const CustomClickAction = defineJavaPacket(
    'Custom Click Action (play)',
    'play/serverbound/custom_click_action',
    { id: identifier, payload: clickPayload }
);

/** The flags byte the move packets end with: on the ground, and against a wall. */
const moveFlags = uint8;

/**
 * `Set Player Position` (serverbound).
 * @javaSource ServerboundMovePlayerPacket$Pos.STREAM_CODEC
 */
export const MovePlayerPos = defineJavaPacket('Set Player Position', 'play/serverbound/move_player_pos', {
    x: double,
    y: double,
    z: double,
    flags: moveFlags
});

/**
 * `Set Player Position and Rotation` (serverbound).
 * @javaSource ServerboundMovePlayerPacket$PosRot.STREAM_CODEC
 */
export const MovePlayerPosRot = defineJavaPacket(
    'Set Player Position and Rotation',
    'play/serverbound/move_player_pos_rot',
    { x: double, y: double, z: double, yaw: float, pitch: float, flags: moveFlags }
);

/**
 * `Set Player Rotation` (serverbound).
 * @javaSource ServerboundMovePlayerPacket$Rot.STREAM_CODEC
 */
export const MovePlayerRot = defineJavaPacket('Set Player Rotation', 'play/serverbound/move_player_rot', {
    yaw: float,
    pitch: float,
    flags: moveFlags
});

/**
 * `Set Player Movement Flags` (serverbound).
 * @javaSource ServerboundMovePlayerPacket$StatusOnly.STREAM_CODEC
 */
export const MovePlayerStatusOnly = defineJavaPacket(
    'Set Player Movement Flags',
    'play/serverbound/move_player_status_only',
    { flags: moveFlags }
);

/** `Player Command` (serverbound) actions, by the order of vanilla's `ServerboundPlayerCommandPacket.Action`. */
export enum PlayerCommandAction {
    StopSleeping = 0,
    StartSprinting = 1,
    StopSprinting = 2,
    StartRidingJump = 3,
    StopRidingJump = 4,
    OpenInventory = 5,
    StartFallFlying = 6
}

/**
 * `Player Command` (serverbound): the player got out of bed, started or stopped sprinting, or
 * jumped with or opened the inventory of what it rides. `data` is a riding jump's strength.
 * @javaSource ServerboundPlayerCommandPacket.STREAM_CODEC
 */
export const PlayerCommand = defineJavaPacket('Player Command', 'play/serverbound/player_command', {
    entityId: varInt,
    action: varInt,
    data: varInt
});

/** The bits of `Player Input`'s flags, as vanilla's `Input` writes them. */
export enum PlayerInputFlag {
    Forward = 0x01,
    Backward = 0x02,
    Left = 0x04,
    Right = 0x08,
    Jump = 0x10,
    Shift = 0x20,
    Sprint = 0x40
}

/**
 * `Player Input` (serverbound): the movement keys the player holds, sent each time they change.
 * @javaSource ServerboundPlayerInputPacket.STREAM_CODEC
 */
export const PlayerInput = defineJavaPacket('Player Input', 'play/serverbound/player_input', { flags: uint8 });

/** The flags of `Player Abilities`, both ways. A serverbound one carries only {@link JavaAbilityFlag.Flying}. */
export enum JavaAbilityFlag {
    Invulnerable = 0x01,
    Flying = 0x02,
    MayFly = 0x04,
    Instabuild = 0x08
}

/**
 * `Player Abilities` (clientbound): what the player may do, a set of {@link JavaAbilityFlag}s, and
 * how fast it flies and walks.
 * @javaSource ClientboundPlayerAbilitiesPacket.write
 */
export const PlayerAbilities = defineJavaPacket('Player Abilities', 'play/clientbound/player_abilities', {
    flags: uint8,
    flyingSpeed: float,
    walkingSpeed: float
});

/**
 * `Player Abilities` (serverbound): the player started or stopped flying, as
 * {@link JavaAbilityFlag.Flying} in `flags`.
 * @javaSource ServerboundPlayerAbilitiesPacket.write
 */
export const PlayerAbilitiesServerbound = defineJavaPacket('Player Abilities', 'play/serverbound/player_abilities', {
    flags: uint8
});

/** The move flags' bit for a player standing on the ground. */
export const MOVE_ON_GROUND = 0x01;

/**
 * `System Chat Message` (clientbound): text the client shows in chat, or over the hotbar when `overlay`.
 * @javaSource ClientboundSystemChatPacket.STREAM_CODEC
 */
export const SystemChat = defineJavaPacket('System Chat Message', 'play/clientbound/system_chat', {
    content: textComponent,
    overlay: bool
});

/** A chat signature: 256 bytes, with no length in front. */
export const signature = custom<Buffer>(
    'Byte Array (256)',
    (s, v) => s.write(v),
    (s) => s.read(256)
);

/** Which of the last 20 messages the client has seen, as a fixed 20-bit set in 3 bytes, bit 0 first. */
const acknowledged = custom<Buffer>(
    'Fixed BitSet (20)',
    (s, v) => s.write(v),
    (s) => s.read(3)
);

/**
 * `Chat Message` (serverbound): what the player typed, signed when the client has a chat session,
 * with the messages it has seen since its last report: how far its window moved, a 20-bit set of
 * which it saw, and a checksum of their signatures.
 * @javaSource ServerboundChatPacket.STREAM_CODEC
 */
export const ChatMessage = defineJavaPacket('Chat Message', 'play/serverbound/chat', {
    message: javaString(256),
    timestamp: long,
    salt: long,
    signature: optional(signature),
    lastSeenOffset: varInt,
    acknowledged,
    checksum: uint8
});

/**
 * `Chat Command` (serverbound): a command the player typed, without its slash.
 * @javaSource ServerboundChatCommandPacket.STREAM_CODEC
 */
export const ChatCommand = defineJavaPacket('Chat Command', 'play/serverbound/chat_command', {
    command: javaString(32_767)
});

/** `Game Event` 3: the client's own game mode changed, to the value's game mode. */
export const CHANGE_GAME_MODE = 3;

/**
 * `Game Event` 4: the player left the End through its exit portal and is shown the credits. The
 * client sends `Client Command` 0 once they end.
 */
export const WIN_GAME = 4;

/**
 * `Player Loaded` (serverbound): the client has the world around it and shows the player.
 * @javaSource ServerboundPlayerLoadedPacket.STREAM_CODEC
 */
export const PlayerLoaded = defineJavaPacket('Player Loaded', 'play/serverbound/player_loaded', {});

/** An angle as one byte: 256 steps to a turn. */
const angle = custom<number>(
    'Angle',
    (s, degrees) => s.writeByte(Math.round((((degrees % 360) + 360) % 360) * (256 / 360)) & 0xff),
    (s) => (s.readByte() * 360) / 256
);

/**
 * A low-precision vector, which carries a spawned entity's velocity. Only the zero vector, one zero
 * byte, is written and read: the server sends entities at rest.
 */
const restingVelocity = custom<null>(
    'LpVec3',
    (s) => s.writeByte(0),
    (s) => {
        const first = s.readByte();
        if (first !== 0) throw new ProtocolWireErrors.JavaVelocityNotAtRest();
        return null;
    }
);

/**
 * `Spawn Entity` (clientbound): an entity coming into view, by type id, at rest.
 * @javaSource ClientboundAddEntityPacket.STREAM_CODEC
 */
export const AddEntity = defineJavaPacket('Spawn Entity', 'play/clientbound/add_entity', {
    entityId: varInt,
    uuid,
    type: varInt,
    x: double,
    y: double,
    z: double,
    velocity: restingVelocity,
    pitch: angle,
    yaw: angle,
    headYaw: angle,
    data: varInt
});

/**
 * `Set Passengers` (clientbound): who rides an entity, in the order they got on, the first of
 * them steering it. A client seats each one it knows and lets off any it had seated before.
 * @javaSource ClientboundSetPassengersPacket.STREAM_CODEC
 */
export const SetPassengers = defineJavaPacket('Set Passengers', 'play/clientbound/set_passengers', {
    vehicle: varInt,
    passengers: list(varInt)
});

/**
 * `Move Vehicle` (clientbound): where the vehicle a client steers is, which puts it back there.
 * @javaSource ClientboundMoveVehiclePacket.STREAM_CODEC
 */
export const MoveVehicleClientbound = defineJavaPacket('Move Vehicle', 'play/clientbound/move_vehicle', {
    x: double,
    y: double,
    z: double,
    yaw: float,
    pitch: float
});

/**
 * `Move Vehicle` (serverbound): where the client moved the vehicle its player steers.
 * @javaSource ServerboundMoveVehiclePacket.STREAM_CODEC
 */
export const MoveVehicleServerbound = defineJavaPacket('Move Vehicle', 'play/serverbound/move_vehicle', {
    x: double,
    y: double,
    z: double,
    yaw: float,
    pitch: float,
    onGround: bool
});

/**
 * `Paddle Boat` (serverbound): which of its boat's paddles the player rows with.
 * @javaSource ServerboundPaddleBoatPacket.STREAM_CODEC
 */
export const PaddleBoat = defineJavaPacket('Paddle Boat', 'play/serverbound/paddle_boat', {
    left: bool,
    right: bool
});

/**
 * `Open Horse Screen` (clientbound): opens the inventory screen of the mount an entity id names,
 * with `inventoryColumns` columns of chest slots, three rows each. Its slots follow in
 * `Set Container Content`.
 * @javaSource ClientboundMountScreenOpenPacket.write
 */
export const MountScreenOpen = defineJavaPacket('Open Horse Screen', 'play/clientbound/mount_screen_open', {
    window: varInt,
    inventoryColumns: varInt,
    entityId: int
});

/**
 * `Remove Entities` (clientbound): entities leaving view.
 * @javaSource ClientboundRemoveEntitiesPacket.STREAM_CODEC
 */
export const RemoveEntities = defineJavaPacket('Remove Entities', 'play/clientbound/remove_entities', {
    entityIds: list(varInt)
});

/**
 * `Teleport Entity` (clientbound): an entity's absolute position and facing.
 * @javaSource ClientboundTeleportEntityPacket.STREAM_CODEC
 */
export const TeleportEntity = defineJavaPacket('Teleport Entity', 'play/clientbound/teleport_entity', {
    entityId: varInt,
    x: double,
    y: double,
    z: double,
    velocityX: double,
    velocityY: double,
    velocityZ: double,
    yaw: float,
    pitch: float,
    /** Which of the fields are relative, as `Relative` bits; zero for an absolute move. */
    flags: int,
    onGround: bool
});

/**
 * `Set Head Rotation` (clientbound): where an entity's head faces.
 * @javaSource ClientboundRotateHeadPacket.STREAM_CODEC
 */
export const RotateHead = defineJavaPacket('Set Head Rotation', 'play/clientbound/rotate_head', {
    entityId: varInt,
    headYaw: angle
});

/**
 * `Link Entities`: who holds a mob's leash, which a client draws the lead to. A holder of 0 cuts
 * the lead. A client keeps a holder it does not know yet and ties the lead once it is shown it.
 * @javaSource ClientboundSetEntityLinkPacket.write
 */
export const SetEntityLink = defineJavaPacket('Link Entities', 'play/clientbound/set_entity_link', {
    sourceId: int,
    destId: int
});

/** The point of an entity a look starts from or aims at, by `EntityAnchorArgument.Anchor`'s order. */
export enum JavaEntityAnchor {
    Feet = 0,
    Eyes = 1
}

/**
 * `Look At`: turns the client's own player to face a point, from its feet or its eyes. With an
 * entity, a client that knows the entity aims at its feet or eyes as it sees them, and at the
 * point otherwise.
 * @javaSource ClientboundPlayerLookAtPacket.write
 */
export const PlayerLookAt = defineJavaPacket('Look At', 'play/clientbound/player_look_at', {
    fromAnchor: varInt,
    x: double,
    y: double,
    z: double,
    entity: optional(record({ entityId: varInt, toAnchor: varInt }))
});

/**
 * What an `Animate` packet plays on an entity, by `ClientboundAnimatePacket`'s constants. An arm
 * swing has a packet of its own.
 */
export enum JavaAnimation {
    /**
     * A sleeper getting out of bed, which also lifts the dark from a player's own screen.
     * @javaSee ClientboundAnimatePacket.WAKE_UP
     */
    WakeUp = 0,
    /** @javaSee ClientboundAnimatePacket.CRITICAL_HIT */
    CriticalHit = 1,
    /** @javaSee ClientboundAnimatePacket.MAGIC_CRITICAL_HIT */
    MagicCriticalHit = 2
}

/**
 * `Entity Animation`: an animation the client plays on an entity, such as a sleeper getting up.
 * @javaSource ClientboundAnimatePacket.write
 */
export const Animate = defineJavaPacket('Entity Animation', 'play/clientbound/animate', {
    entityId: varInt,
    /** One of {@link JavaAnimation}. */
    action: uint8
});

/**
 * `Entity Event`: something that happened to an entity, which the client plays as an animation,
 * a sound or particles. The entity id is a plain int here, not a VarInt.
 * @javaSource ClientboundEntityEventPacket.write
 */
export const EntityEvent = defineJavaPacket('Entity Event', 'play/clientbound/entity_event', {
    entityId: int,
    event: int8
});

/** The entity events this server sends, by the ids vanilla's `EntityEvent` gives them. */
export enum JavaEntityEvent {
    /**
     * A living entity died: a mob falls over in its death animation, and every one plays its
     * death sound. A player falls over when its health, in its entity data, reaches 0.
     * @javaSee EntityEvent.DEATH
     */
    Death = 3,
    /**
     * A firework rocket explodes: the client draws the burst of the explosions its stack holds
     * and plays the blast, or a plain pop for a rocket with none.
     * @javaSee EntityEvent.FIREWORKS_EXPLODE
     */
    FireworksExplode = 17,
    /**
     * An animal fell in love, which the client draws as hearts about it.
     * @javaSee EntityEvent.IN_LOVE_HEARTS
     */
    InLoveHearts = 18,
    /**
     * A dead entity's body vanishes in a puff of smoke, at the end of its death animation.
     * @javaSee EntityEvent.POOF
     */
    Poof = 60
}

/** `Player Info Update` actions, as bits of the set the packet opens with. */
export enum PlayerInfoAction {
    AddPlayer = 0x01,
    UpdateGameMode = 0x04,
    UpdateListed = 0x08,
    UpdateDisplayName = 0x20
}

/**
 * `Player Info Update` (clientbound) adding players to the tab list: their profile, and listed.
 * The action set is fixed to adding and listing, whose fields each entry carries in that order.
 * @javaSource ClientboundPlayerInfoUpdatePacket.STREAM_CODEC
 */
export const PlayerInfoAdd = defineJavaPacket('Player Info Update', 'play/clientbound/player_info_update', {
    actions: uint8,
    players: list(record({ uuid, name: javaString(16), properties: list(profileProperty), listed: bool }))
});

/**
 * `Player Info Update` (clientbound) changing players' game modes, which the tab list shows: a
 * spectator's entry is gray and italic. The action set is fixed to
 * {@link PlayerInfoAction.UpdateGameMode}, whose one field each entry carries.
 * @javaSource ClientboundPlayerInfoUpdatePacket.STREAM_CODEC
 */
export const PlayerInfoUpdateGameMode = defineJavaPacket(
    'Player Info Update (game mode)',
    'play/clientbound/player_info_update',
    { actions: uint8, players: list(record({ uuid, gameMode: varInt })) }
);

/**
 * `Player Info Update` (clientbound) changing a listed player's display name, which the tab list
 * shows above its name: the action set is fixed to
 * {@link PlayerInfoAction.UpdateDisplayName}, whose one field each entry carries.
 * @javaSource ClientboundPlayerInfoUpdatePacket.STREAM_CODEC
 */
export const PlayerInfoUpdateDisplayName = defineJavaPacket(
    'Player Info Update (display name)',
    'play/clientbound/player_info_update',
    { actions: uint8, players: list(record({ uuid, displayName: optional(textComponent) })) }
);

/**
 * `Player Info Remove` (clientbound): players leaving the tab list.
 * @javaSource ClientboundPlayerInfoRemovePacket.STREAM_CODEC
 */
export const PlayerInfoRemove = defineJavaPacket('Player Info Remove', 'play/clientbound/player_info_remove', {
    uuids: list(uuid)
});

/**
 * `Block Update` (clientbound): one block's new state, by its state id.
 * @javaSource ClientboundBlockUpdatePacket.STREAM_CODEC
 */
export const BlockUpdate = defineJavaPacket('Block Update', 'play/clientbound/block_update', {
    position: blockPosition,
    state: varInt
});

/**
 * `Set Block Destroy Stage` (clientbound): the cracks one breaker has made in a block, by the
 * breaker's id. A stage from 0 to 9 draws that many tenths of the cracks, and any other clears
 * them. The client keeps one stage per breaker, so its own player's id is the one it overwrites
 * as it mines.
 * @javaSource ClientboundBlockDestructionPacket.write
 */
export const BlockDestruction = defineJavaPacket('Set Block Destroy Stage', 'play/clientbound/block_destruction', {
    breaker: varInt,
    position: blockPosition,
    stage: uint8
});

/**
 * The categories a client sets a volume for, by `SoundSource`'s ids, which a sound names to be
 * played at that category's volume.
 * @javaSource SoundSource.$VALUES
 */
export const JAVA_SOUND_SOURCES = [
    'master',
    'music',
    'record',
    'weather',
    'block',
    'hostile',
    'neutral',
    'player',
    'ambient',
    'voice',
    'ui'
] as const;

/** One of {@link JAVA_SOUND_SOURCES}. */
export type JavaSoundSource = (typeof JAVA_SOUND_SOURCES)[number];

const soundSource = enumOf('Sound Source', JAVA_SOUND_SOURCES);

/**
 * `Sound Effect` (clientbound): a sound at a point, in eighths of a block. The seed picks which of
 * the event's sound files plays, and the client draws the same one for the same seed.
 * @javaSource ClientboundSoundPacket.write
 */
export const Sound = defineJavaPacket('Sound Effect', 'play/clientbound/sound', {
    sound: soundEvent,
    source: soundSource,
    x: int,
    y: int,
    z: int,
    volume: float,
    pitch: float,
    seed: long
});

/**
 * `Entity Sound Effect` (clientbound): a sound that follows an entity, by the entity's id, for as
 * long as it plays.
 * @javaSource ClientboundSoundEntityPacket.write
 */
export const SoundEntity = defineJavaPacket('Entity Sound Effect', 'play/clientbound/sound_entity', {
    sound: soundEvent,
    source: soundSource,
    entityId: varInt,
    volume: float,
    pitch: float,
    seed: long
});

/** Which sounds a `Stop Sound` stops: those of a category, those by an id, both, or with neither, every sound. */
export interface JavaStopSound {
    readonly source?: JavaSoundSource;
    readonly sound?: string;
}

/** The `Stop Sound` flag that says a category follows. */
const STOP_SOURCE = 1;
/** The `Stop Sound` flag that says a sound id follows. */
const STOP_SOUND = 2;

/**
 * The filter of a `Stop Sound`: a byte of flags, then the category and the sound id each names.
 * @javaSource ClientboundStopSoundPacket.write
 */
const stopSoundFilter = custom<JavaStopSound>(
    'Stop Sound Filter',
    (s, { source, sound }) => {
        s.writeByte((source === undefined ? 0 : STOP_SOURCE) | (sound === undefined ? 0 : STOP_SOUND));
        if (source !== undefined) soundSource.write(s, source);
        if (sound !== undefined) identifier.write(s, sound);
    },
    (s) => {
        const flags = s.readByte();
        const source = (flags & STOP_SOURCE) === 0 ? undefined : soundSource.read(s);
        const sound = (flags & STOP_SOUND) === 0 ? undefined : identifier.read(s);
        return { ...(source === undefined ? {} : { source }), ...(sound === undefined ? {} : { sound }) };
    }
);

/**
 * `Stop Sound` (clientbound): stops the sounds playing on the client that the filter names, as
 * `/stopsound` does.
 * @javaSource ClientboundStopSoundPacket.write
 */
export const StopSound = defineJavaPacket('Stop Sound', 'play/clientbound/stop_sound', {
    stop: stopSoundFilter
});

/** One block of a section's update: its state id, and its place within the section. */
export interface SectionBlock {
    readonly state: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** A section block as one VarLong: the state id above twelve bits of x, z and y, four bits each. */
const sectionBlock = custom<SectionBlock>(
    'Section Block',
    (s, { state, x, y, z }) => varLong.write(s, (BigInt(state) << 12n) | BigInt((x << 8) | (z << 4) | y)),
    (s) => {
        const packed = varLong.read(s);
        const place = Number(packed & 0xfffn);
        return { state: Number(packed >> 12n), x: place >> 8, y: place & 15, z: (place >> 4) & 15 };
    }
);

/**
 * `Update Section Blocks` (clientbound): several blocks of one section at once.
 * @javaSource ClientboundSectionBlocksUpdatePacket.STREAM_CODEC
 */
export const SectionBlocksUpdate = defineJavaPacket('Update Section Blocks', 'play/clientbound/section_blocks_update', {
    section: sectionPosition,
    blocks: list(sectionBlock)
});

/**
 * `Player Action` (serverbound) statuses, by the order of vanilla's `ServerboundPlayerActionPacket.Action`.
 * 26.x put `ChangeDestroyDirection` second, which moved every later one up by one.
 */
export enum PlayerActionStatus {
    StartDestroyBlock = 0,
    ChangeDestroyDirection = 1,
    AbortDestroyBlock = 2,
    StopDestroyBlock = 3,
    DropAllItems = 4,
    DropItem = 5,
    ReleaseUseItem = 6,
    SwapItemWithOffhand = 7,
    Stab = 8
}

/**
 * `Player Action` (serverbound): mining a block, and the hand's other actions. `face` is the
 * direction's 3D data value, 0 to 5 for down, up, north, south, west and east, and `sequence` is
 * what the server's `Block Changed Ack` answers.
 * @javaSource ServerboundPlayerActionPacket.STREAM_CODEC
 */
export const PlayerAction = defineJavaPacket('Player Action', 'play/serverbound/player_action', {
    status: varInt,
    position: blockPosition,
    face: uint8,
    sequence: varInt
});

/**
 * `Acknowledge Block Change` (clientbound): the client's block predictions up to `sequence` are answered.
 * @javaSource ClientboundBlockChangedAckPacket.STREAM_CODEC
 */
export const BlockChangedAck = defineJavaPacket('Acknowledge Block Change', 'play/clientbound/block_changed_ack', {
    sequence: varInt
});

/**
 * `Pick Item From Block` (serverbound): the player middle-clicked the block at `position`, and
 * with `includeData` held the key that copies the block's data onto the item.
 * @javaSource ServerboundPickItemFromBlockPacket.STREAM_CODEC
 */
export const PickItemFromBlock = defineJavaPacket('Pick Item From Block', 'play/serverbound/pick_item_from_block', {
    position: blockPosition,
    includeData: bool
});

/**
 * `Pick Item From Entity` (serverbound): the player middle-clicked the entity `entityId`, and
 * with `includeData` held the key that copies the entity's data onto the item.
 * @javaSource ServerboundPickItemFromEntityPacket.STREAM_CODEC
 */
export const PickItemFromEntity = defineJavaPacket('Pick Item From Entity', 'play/serverbound/pick_item_from_entity', {
    entityId: varInt,
    includeData: bool
});

/**
 * `Set Container Content` (clientbound): every slot of a window, and what the cursor carries.
 * Window 0 is the player's own inventory: 0 the crafting result, 1 to 4 the crafting grid, 5 to 8
 * the armor from the head down, 9 to 35 the main inventory, 36 to 44 the hotbar and 45 the off hand.
 * @javaSource ClientboundContainerSetContentPacket.STREAM_CODEC
 */
export const ContainerSetContent = defineJavaPacket('Set Container Content', 'play/clientbound/container_set_content', {
    window: varInt,
    stateId: varInt,
    items: list(itemStack),
    carried: itemStack
});

/**
 * `Open Screen` (clientbound): opens a window on the client, of a menu type, under a title. Its
 * slots follow in `Set Container Content`.
 * @javaSource ClientboundOpenScreenPacket.STREAM_CODEC
 */
export const OpenScreen = defineJavaPacket('Open Screen', 'play/clientbound/open_screen', {
    window: varInt,
    menu: registryEntry((t) => t.MENUS, 'minecraft:menu'),
    title: textComponent
});

/**
 * `Close Container` (clientbound): the server closed a window the client has open.
 * @javaSource ClientboundContainerClosePacket.STREAM_CODEC
 */
export const ContainerClose = defineJavaPacket('Close Container', 'play/clientbound/container_close', {
    window: varInt
});

/**
 * `Close Container` (serverbound): the client closed a window.
 * @javaSource ServerboundContainerClosePacket.STREAM_CODEC
 */
export const ContainerCloseServerbound = defineJavaPacket('Close Container', 'play/serverbound/container_close', {
    window: varInt
});

/**
 * `Rename Item`: the name the player typed into an anvil's field, which the client sends with
 * each change, and with the item's own name when an item goes into the anvil.
 * @javaSource ServerboundRenameItemPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V
 */
export const RenameItem = defineJavaPacket('Rename Item', 'play/serverbound/rename_item', {
    name: javaString(32_767)
});

/**
 * `Select Trade`: the offer the player picked on a merchant's screen, by its place in the offers.
 * @javaSource ServerboundSelectTradePacket.write
 */
export const SelectTrade = defineJavaPacket('Select Trade', 'play/serverbound/select_trade', {
    item: varInt
});

/**
 * `Click Container Button`: the client pressed one of a window's buttons, such as an enchanting
 * table's rows, by the id the menu gives it.
 * @javaSource ServerboundContainerButtonClickPacket.STREAM_CODEC
 */
export const ContainerButtonClick = defineJavaPacket(
    'Click Container Button',
    'play/serverbound/container_button_click',
    {
        window: varInt,
        button: varInt
    }
);

/**
 * `Bundle Item Selected`: the stack the player picked in a bundle's tooltip, which the next
 * right click takes out of it. The slot is the open window's, and the index the stack's place
 * in the bundle's contents, or -1 for none.
 * @javaSource ServerboundSelectBundleItemPacket.write
 */
export const SelectBundleItem = defineJavaPacket('Bundle Item Selected', 'play/serverbound/bundle_item_selected', {
    slot: varInt,
    index: varInt
});

/**
 * `Set Beacon`: the effects the player chose on a beacon's screen, each by its status effect, or
 * null for none. The client sends it from the screen's confirm button, with an item in the
 * payment slot.
 * @javaSource ServerboundSetBeaconPacket.STREAM_CODEC
 */
export const SetBeacon = defineJavaPacket('Set Beacon', 'play/serverbound/set_beacon', {
    primary: optional(mobEffect),
    secondary: optional(mobEffect)
});

/** How a `Click Container` click moves stacks, by id. */
export const JAVA_CONTAINER_INPUTS = [
    'pickup',
    'quickMove',
    'swap',
    'clone',
    'throw',
    'quickCraft',
    'pickupAll'
] as const;

/** One of {@link JAVA_CONTAINER_INPUTS}. */
export type JavaContainerInput = (typeof JAVA_CONTAINER_INPUTS)[number];

/**
 * A stack as a click reports it: its item, its count and a hash of each data component its
 * patch adds or removes, so the server can check its slot agrees without the whole stack.
 * Null for an empty slot.
 * @javaSource HashedStack.STREAM_CODEC
 */
export const hashedStack = optional(
    record({
        item: registryEntry((t) => t.ITEMS, 'minecraft:item'),
        count: varInt,
        added: list(
            record({
                component: registryEntry((t) => t.DATA_COMPONENT_TYPES, 'minecraft:data_component_type'),
                hash: int
            })
        ),
        removed: list(registryEntry((t) => t.DATA_COMPONENT_TYPES, 'minecraft:data_component_type'))
    })
);

/**
 * `Click Container` (serverbound): a click on a window's slot, with the slots the client changed
 * as it predicted the click and what the cursor carries afterwards. A slot of -999 is outside
 * the window.
 * @javaSource ServerboundContainerClickPacket.STREAM_CODEC
 */
export const ContainerClick = defineJavaPacket('Click Container', 'play/serverbound/container_click', {
    window: varInt,
    stateId: varInt,
    slot: short,
    button: int8,
    input: enumOf('Container Input', JAVA_CONTAINER_INPUTS),
    changed: list(record({ slot: short, stack: hashedStack })),
    carried: hashedStack
});

/**
 * One offer of a merchant's screen: what it asks for, what it gives, whether it is sold out, its
 * uses, the experience it pays the trader and what the demand and the discounts did to its price.
 * @javaSource MerchantOffer.writeToStream
 */
const merchantOffer = record({
    costA: itemCost,
    result: itemStack,
    costB: optional(itemCost),
    outOfStock: bool,
    uses: int,
    maxUses: int,
    xp: int,
    specialPrice: int,
    priceMultiplier: float,
    demand: int
});

/**
 * `Merchant Offers`: the offers a merchant's screen draws, with the trader's level and
 * experience for its progress bar.
 * @javaSource ClientboundMerchantOffersPacket.write
 */
export const MerchantOffers = defineJavaPacket('Merchant Offers', 'play/clientbound/merchant_offers', {
    window: varInt,
    offers: list(merchantOffer),
    villagerLevel: varInt,
    villagerXp: varInt,
    showProgress: bool,
    canRestock: bool
});

/**
 * `Set Container Property` (clientbound): one property of a window, by the id its menu gives it,
 * such as a furnace's progress.
 * @javaSource ClientboundContainerSetDataPacket.write
 */
export const ContainerSetData = defineJavaPacket('Set Container Property', 'play/clientbound/container_set_data', {
    window: varInt,
    property: short,
    value: short
});

/**
 * `Set Cursor Item` (clientbound): what the cursor carries, apart from any window.
 * @javaSource ClientboundSetCursorItemPacket.STREAM_CODEC
 */
export const SetCursorItem = defineJavaPacket('Set Cursor Item', 'play/clientbound/set_cursor_item', {
    item: itemStack
});

/**
 * `Set Container Slot` (clientbound): one slot of a window.
 * @javaSource ClientboundContainerSetSlotPacket.STREAM_CODEC
 */
export const ContainerSetSlot = defineJavaPacket('Set Container Slot', 'play/clientbound/container_set_slot', {
    window: varInt,
    stateId: varInt,
    slot: short,
    item: itemStack
});

/**
 * `Set Cooldown` (clientbound): the items of a cooldown group cannot be used for `duration` ticks,
 * which the client draws over them. A group is an item's own identifier unless its
 * `minecraft:use_cooldown` component names another.
 * @javaSource ClientboundCooldownPacket.STREAM_CODEC
 */
export const Cooldown = defineJavaPacket('Set Cooldown', 'play/clientbound/cooldown', {
    cooldownGroup: identifier,
    duration: varInt
});

/**
 * `Set Held Item` (clientbound): the hotbar slot the player holds, 0 to 8.
 * @javaSource ClientboundSetHeldSlotPacket.STREAM_CODEC
 */
export const SetHeldSlot = defineJavaPacket('Set Held Item', 'play/clientbound/set_held_slot', {
    slot: varInt
});

/**
 * `Change Game Mode` (serverbound): the game mode an operator picked in the F3+F4 switcher, by
 * Java's game mode id.
 * @javaSource ServerboundChangeGameModePacket.STREAM_CODEC
 */
export const ChangeGameMode = defineJavaPacket('Change Game Mode', 'play/serverbound/change_game_mode', {
    mode: varInt
});

/**
 * `Set Held Item` (serverbound): the hotbar slot the player moved its hand to, 0 to 8.
 * @javaSource ServerboundSetCarriedItemPacket.STREAM_CODEC
 */
export const SetCarriedItem = defineJavaPacket('Set Held Item', 'play/serverbound/set_carried_item', {
    slot: short
});

/**
 * `Set Creative Mode Slot` (serverbound): a creative player put a stack in a slot of its inventory, or emptied it.
 * @javaSource ServerboundSetCreativeModeSlotPacket.STREAM_CODEC
 */
export const SetCreativeModeSlot = defineJavaPacket(
    'Set Creative Mode Slot',
    'play/serverbound/set_creative_mode_slot',
    { slot: short, item: untrustedItemStack }
);

/** The hands a player uses items with, by vanilla's `InteractionHand` ids. */
export enum JavaHand {
    Main = 0,
    Off = 1
}

/**
 * `Use Item On` (serverbound): the player used the item in a hand on a block's face. The cursor is
 * where on the block, each coordinate from 0 to 1; `inside` says the eyes were inside the block,
 * and `worldBorderHit` that the click landed on the world border. `sequence` is what the server's
 * `Acknowledge Block Change` answers.
 * @javaSource ServerboundUseItemOnPacket.STREAM_CODEC
 */
export const UseItemOn = defineJavaPacket('Use Item On', 'play/serverbound/use_item_on', {
    hand: varInt,
    position: blockPosition,
    face: varInt,
    cursorX: float,
    cursorY: float,
    cursorZ: float,
    inside: bool,
    worldBorderHit: bool,
    sequence: varInt
});

/**
 * `Use Item` (serverbound): the player used the item in `hand` at nothing, facing `yaw` and
 * `pitch`. `sequence` numbers it for `Acknowledge Block Change`, as a block use's is.
 * @javaSource ServerboundUseItemPacket.STREAM_CODEC
 */
export const UseItem = defineJavaPacket('Use Item', 'play/serverbound/use_item', {
    hand: varInt,
    sequence: varInt,
    yaw: float,
    pitch: float
});

/**
 * `Attack` (serverbound): the player hit the entity `entityId`.
 * @javaSource ServerboundAttackPacket.STREAM_CODEC
 */
export const Attack = defineJavaPacket('Attack', 'play/serverbound/attack', { entityId: varInt });

/**
 * `Punch` (serverbound): the player swung its main hand, at an entity, a block or the air.
 * @javaSource ServerboundPunchPacket.STREAM_CODEC
 */
export const Punch = defineJavaPacket('Punch', 'play/serverbound/punch', {});

/**
 * `Interact` (serverbound): the player used the item in `hand` on the entity `entityId`,
 * clicking it at `location`, relative to the entity's position. `sneaking` is whether the
 * player held the sneak key, vanilla's secondary action.
 * @javaSource ServerboundInteractPacket.STREAM_CODEC
 */
export const Interact = defineJavaPacket('Interact', 'play/serverbound/interact', {
    entityId: varInt,
    hand: varInt,
    location: lpVec3,
    sneaking: bool
});

/** A recipe book's type, by its ordinal in vanilla's `RecipeBookType`. */
export enum JavaRecipeBookType {
    Crafting = 0,
    Furnace = 1,
    BlastFurnace = 2,
    Smoker = 3
}

/**
 * `Change Recipe Book Settings` (serverbound): the player opened or closed a recipe book, or
 * turned its filter for the recipes it can make on or off. `bookType` is a
 * {@link JavaRecipeBookType}.
 * @javaSource ServerboundRecipeBookChangeSettingsPacket.write
 */
export const RecipeBookChangeSettings = defineJavaPacket(
    'Change Recipe Book Settings',
    'play/serverbound/recipe_book_change_settings',
    { bookType: varInt, isOpen: bool, isFiltering: bool }
);

/** The flag a `Recipe Book Add` entry sets to pop a toast for a recipe the player just unlocked. */
export const RECIPE_BOOK_NOTIFICATION = 1;

/** The flag a `Recipe Book Add` entry sets to mark a recipe the player has not looked at yet. */
export const RECIPE_BOOK_HIGHLIGHT = 2;

/**
 * `Recipe Book Add` (clientbound): recipes the player's book gained, each with its
 * {@link RECIPE_BOOK_NOTIFICATION} and {@link RECIPE_BOOK_HIGHLIGHT} flags. With `replace` the
 * entries are the whole book, which the client starts from at join.
 * @javaSource ClientboundRecipeBookAddPacket.STREAM_CODEC
 * @javaSource ClientboundRecipeBookAddPacket$Entry.STREAM_CODEC
 */
export const RecipeBookAdd = defineJavaPacket('Recipe Book Add', 'play/clientbound/recipe_book_add', {
    entries: list(record({ contents: recipeDisplayEntry, flags: int8 })),
    replace: bool
});

/**
 * `Recipe Book Remove` (clientbound): the displays of the recipes the player's book lost.
 * @javaSource ClientboundRecipeBookRemovePacket.STREAM_CODEC
 */
export const RecipeBookRemove = defineJavaPacket('Recipe Book Remove', 'play/clientbound/recipe_book_remove', {
    recipes: list(varInt)
});

/** One recipe book's settings: whether it is open beside its screen, and whether it lists only what the player can make. */
const recipeBookTypeSettings = record({ open: bool, filtering: bool });

/**
 * `Recipe Book Settings` (clientbound): each of the four books' settings, which the client opens
 * its screens with.
 * @javaSource ClientboundRecipeBookSettingsPacket.STREAM_CODEC
 * @javaSource RecipeBookSettings.STREAM_CODEC
 */
export const RecipeBookSettings = defineJavaPacket('Recipe Book Settings', 'play/clientbound/recipe_book_settings', {
    crafting: recipeBookTypeSettings,
    furnace: recipeBookTypeSettings,
    blastFurnace: recipeBookTypeSettings,
    smoker: recipeBookTypeSettings
});

/**
 * `Place Ghost Recipe` (clientbound): the recipe a `Place Recipe` asked for, which the inventory
 * could not fill, drawn faded into the window's grid.
 * @javaSource ClientboundPlaceGhostRecipePacket.STREAM_CODEC
 */
export const PlaceGhostRecipe = defineJavaPacket('Place Ghost Recipe', 'play/clientbound/place_ghost_recipe', {
    window: varInt,
    recipe: recipeDisplay
});

/**
 * `Place Recipe` (serverbound): the player clicked a recipe in the book of an open window, by the
 * display id the book lists it with. `useMaxItems` is a shift-click, which fills the grid with as
 * many crafts as the inventory holds.
 * @javaSource ServerboundPlaceRecipePacket.STREAM_CODEC
 */
export const PlaceRecipe = defineJavaPacket('Place Recipe', 'play/serverbound/place_recipe', {
    window: varInt,
    recipe: varInt,
    useMaxItems: bool
});

/**
 * `Recipe Book Seen Recipe` (serverbound): the player looked at a highlighted recipe, which stops
 * being highlighted.
 * @javaSource ServerboundRecipeBookSeenRecipePacket.STREAM_CODEC
 */
export const RecipeBookSeenRecipe = defineJavaPacket(
    'Recipe Book Seen Recipe',
    'play/serverbound/recipe_book_seen_recipe',
    { recipe: varInt }
);

/**
 * `Update Recipes` (clientbound): what the client needs of the server's recipes beside the book:
 * the items each furnace, smithing and brewing slot takes, and every stonecutter recipe, which the
 * stonecutter's screen lists by its input.
 * @javaSource ClientboundUpdateRecipesPacket.STREAM_CODEC
 * @javaSource RecipePropertySet.STREAM_CODEC
 */
export const UpdateRecipes = defineJavaPacket('Update Recipes', 'play/clientbound/update_recipes', {
    propertySets: list(record({ id: identifier, items: list(javaItem) })),
    stonecutterRecipes: list(record({ input: itemSet, display: slotDisplay }))
});

/**
 * `Edit Book` (serverbound): the pages of the book and quill in hotbar slot `slot`, or the off
 * hand's at 40, and its title when the player signed it. Vanilla's codec takes at most 100 pages
 * of 1024 characters.
 * @javaSource ServerboundEditBookPacket.STREAM_CODEC
 */
export const EditBook = defineJavaPacket('Edit Book', 'play/serverbound/edit_book', {
    slot: varInt,
    pages: list(javaString(1024)),
    title: optional(javaString(32))
});

/** Which face of a sign a `Sign Update` writes, by vanilla's `SignTextSlot` id. */
export enum JavaSignTextSlot {
    Back = 0,
    Front = 1
}

/** The lines a sign face holds, which `Sign Update` sends with no count before them. */
const SIGN_UPDATE_LINES = 4;

/** One line of a sign, as vanilla's codec reads it. */
const signLine = javaString(384);

/** A sign face's four lines, each up to 384 characters; a write pads a shorter list with empty lines. */
const signLines = custom<string[]>(
    `list<${signLine.wire}, ${SIGN_UPDATE_LINES}>`,
    (stream, lines) => {
        for (let line = 0; line < SIGN_UPDATE_LINES; line++) signLine.write(stream, lines[line] ?? '');
    },
    (stream) => Array.from({ length: SIGN_UPDATE_LINES }, () => signLine.read(stream))
);

/**
 * `Update Sign` (serverbound): the lines the player wrote on one face of the sign at `position`.
 * `slot` is a {@link JavaSignTextSlot}.
 * @javaSource ServerboundSignUpdatePacket.STREAM_CODEC
 */
export const SignUpdate = defineJavaPacket('Update Sign', 'play/serverbound/sign_update', {
    position: blockPosition,
    lines: signLines,
    slot: varInt
});

/** A command block's mode, by its ordinal in vanilla's `CommandBlockEntity.Mode`. */
export enum JavaCommandBlockMode {
    Sequence = 0,
    Auto = 1,
    Redstone = 2
}

/** The flags of `Set Command Block`. */
export enum JavaCommandBlockFlag {
    TrackOutput = 0x01,
    Conditional = 0x02,
    Automatic = 0x04
}

/**
 * `Set Command Block` (serverbound): the command and options a player set on a command block's
 * screen. `mode` is a {@link JavaCommandBlockMode} and `flags` a set of {@link JavaCommandBlockFlag}s.
 * @javaSource ServerboundSetCommandBlockPacket.write
 */
export const SetCommandBlock = defineJavaPacket('Program Command Block', 'play/serverbound/set_command_block', {
    position: blockPosition,
    command: javaString(32_767),
    mode: varInt,
    flags: uint8
});

/**
 * `Set Command Minecart` (serverbound): the command a command block minecart runs, by entity id.
 * @javaSource ServerboundSetCommandMinecartPacket.write
 */
export const SetCommandMinecart = defineJavaPacket(
    'Program Command Block Minecart',
    'play/serverbound/set_command_minecart',
    { entityId: varInt, command: javaString(32_767), trackOutput: bool }
);

/** What a `Set Structure Block` asks for, by its ordinal in vanilla's `StructureBlockEntity.UpdateType`. */
export enum JavaStructureUpdateType {
    UpdateData = 0,
    SaveArea = 1,
    LoadArea = 2,
    ScanArea = 3
}

/**
 * `Set Structure Block` (serverbound): the settings a player left in a structure block's screen,
 * and with `updateType` an action on its area. `mode`, `mirror` and `rotation` are the ordinals of
 * vanilla's `StructureMode`, `Mirror` and `Rotation`; the offset and the size are signed bytes, and
 * `flags` holds ignore entities (1), show air (2), show the bounding box (4) and strict (8).
 * @javaSource ServerboundSetStructureBlockPacket.write
 */
export const SetStructureBlock = defineJavaPacket('Program Structure Block', 'play/serverbound/set_structure_block', {
    position: blockPosition,
    updateType: varInt,
    mode: varInt,
    name: javaString(32_767),
    offsetX: int8,
    offsetY: int8,
    offsetZ: int8,
    sizeX: int8,
    sizeY: int8,
    sizeZ: int8,
    mirror: varInt,
    rotation: varInt,
    data: javaString(32_767),
    integrity: float,
    seed: varLong,
    flags: uint8
});

/**
 * `Set Health` (clientbound): the player's own health, food level and saturation.
 * @javaSource ClientboundSetHealthPacket.STREAM_CODEC
 */
export const SetHealth = defineJavaPacket('Set Health', 'play/clientbound/set_health', {
    health: float,
    food: varInt,
    saturation: float
});

/** How an attribute modifier changes its attribute, by `AttributeModifier.Operation`'s ids. */
export const JAVA_ATTRIBUTE_OPERATIONS = ['add_value', 'add_multiplied_base', 'add_multiplied_total'] as const;

/** One of {@link JAVA_ATTRIBUTE_OPERATIONS}. */
export type JavaAttributeOperation = (typeof JAVA_ATTRIBUTE_OPERATIONS)[number];

/** A modifier on an attribute, which the client applies over the attribute's base. */
export interface JavaAttributeModifier {
    /** The modifier's id, which a later update replaces it by. */
    readonly id: string;
    readonly amount: number;
    readonly operation: JavaAttributeOperation;
}

/** An attribute's base value and modifiers, as `Update Attributes` sets them. */
export interface JavaAttributeSnapshot {
    /** The attribute's id in the `minecraft:attribute` registry. */
    readonly attribute: string;
    readonly base: number;
    readonly modifiers: readonly JavaAttributeModifier[];
}

/**
 * An attribute modifier: its id, amount and operation.
 * @javaSource ClientboundUpdateAttributesPacket$AttributeSnapshot.MODIFIER_STREAM_CODEC
 */
const attributeModifier = record({
    id: identifier,
    amount: double,
    operation: enumOf('Attribute Operation', JAVA_ATTRIBUTE_OPERATIONS)
});

/**
 * An attribute's snapshot: the attribute by its registry id, its base and its modifiers.
 * @javaSource ClientboundUpdateAttributesPacket$AttributeSnapshot.STREAM_CODEC
 */
const attributeSnapshot = record({
    attribute: registryEntry((t) => t.ATTRIBUTES, 'minecraft:attribute'),
    base: double,
    modifiers: list(attributeModifier)
});

/**
 * `Update Attributes` (clientbound): the base and modifiers of some of an entity's attributes,
 * which replace what the client held for each attribute named and leave the rest.
 * @javaSource ClientboundUpdateAttributesPacket.STREAM_CODEC
 */
export const UpdateAttributes = defineJavaPacket('Update Attributes', 'play/clientbound/update_attributes', {
    entityId: varInt,
    attributes: list(attributeSnapshot)
});

/** The flags of `Update Mob Effect`. */
export enum JavaMobEffectFlag {
    Ambient = 0x01,
    Visible = 0x02,
    ShowIcon = 0x04,
    /** The client fades the effect's look in, as for an effect just added. */
    Blend = 0x08
}

/**
 * `Update Mob Effect` (clientbound): an effect the entity has, its level (`amplifier`, one below
 * the potency shown), the ticks it has left (-1 for no end) and a set of {@link JavaMobEffectFlag}s.
 * @javaSource ClientboundUpdateMobEffectPacket.write
 */
export const UpdateMobEffect = defineJavaPacket('Entity Effect', 'play/clientbound/update_mob_effect', {
    entityId: varInt,
    effect: mobEffect,
    amplifier: varInt,
    duration: varInt,
    flags: int8
});

/**
 * `Remove Mob Effect` (clientbound): an effect the entity no longer has.
 * @javaSource ClientboundRemoveMobEffectPacket.STREAM_CODEC
 */
export const RemoveMobEffect = defineJavaPacket('Remove Entity Effect', 'play/clientbound/remove_mob_effect', {
    entityId: varInt,
    effect: mobEffect
});

/**
 * `Combat Death` (clientbound): a player died, which opens its client's death screen with the message.
 * @javaSource ClientboundPlayerCombatKillPacket.STREAM_CODEC
 */
export const PlayerCombatKill = defineJavaPacket('Combat Death', 'play/clientbound/player_combat_kill', {
    playerId: varInt,
    message: textComponent
});

/** `Client Command` (serverbound) actions, by vanilla's `ServerboundClientCommandPacket.Action` order. */
export enum ClientCommandAction {
    PerformRespawn = 0,
    RequestStats = 1,
    RequestGameRuleValues = 2
}

/**
 * `Client Command` (serverbound): the death screen's respawn button, and requests for statistics.
 * @javaSource ServerboundClientCommandPacket.STREAM_CODEC
 */
export const ClientCommand = defineJavaPacket('Client Command', 'play/serverbound/client_command', {
    action: varInt
});

/**
 * `Respawn` (clientbound): the player is spawned again into a world, which a death's respawn and a
 * change of dimension send. `dataToKeep` keeps the attributes (1) and the entity data (2) the
 * client had; a respawn after death keeps neither.
 * @javaSource ClientboundRespawnPacket.STREAM_CODEC
 */
export const Respawn = defineJavaPacket('Respawn', 'play/clientbound/respawn', {
    ...SPAWN_INFO,
    dataToKeep: uint8
});

/** Equipment slots, by vanilla's `EquipmentSlot` order, which numbers them on the wire. */
export enum JavaEquipmentSlot {
    MainHand = 0,
    OffHand = 1,
    Feet = 2,
    Legs = 3,
    Chest = 4,
    Head = 5,
    Body = 6,
    Saddle = 7
}

/** One slot of an entity's equipment and what is in it. */
export interface JavaEquipment {
    readonly slot: JavaEquipmentSlot;
    readonly item: JavaItemStack | null;
}

/** The bit a slot's byte carries while more slots follow it. */
const MORE_EQUIPMENT = 0x80;

/** The equipment list: each slot's byte, with {@link MORE_EQUIPMENT} on all but the last, then its stack. */
const equipmentList = custom<JavaEquipment[]>(
    'Equipment',
    (s, entries) =>
        entries.forEach(({ slot, item }, index) => {
            s.writeByte(index < entries.length - 1 ? slot | MORE_EQUIPMENT : slot);
            itemStack.write(s, item);
        }),
    (s) => {
        const entries: JavaEquipment[] = [];
        for (let more = true; more;) {
            const byte = s.readByte();
            more = (byte & MORE_EQUIPMENT) !== 0;
            entries.push({ slot: byte & ~MORE_EQUIPMENT, item: itemStack.read(s) });
        }
        return entries;
    }
);

/**
 * `Set Equipment` (clientbound): what an entity holds and wears, slot by slot; at least one slot.
 * @javaSource ClientboundSetEquipmentPacket.STREAM_CODEC
 */
export const SetEquipment = defineJavaPacket('Set Equipment', 'play/clientbound/set_equipment', {
    entityId: varInt,
    equipment: equipmentList
});

/**
 * The entity data serializers this server writes, by their 26.3 registration ids.
 * @javaSee EntityDataSerializers.ITEM_STACK
 */
export enum JavaEntityDataSerializer {
    Byte = 0,
    Int = 1,
    Float = 3,
    ItemStack = 7,
    /**
     * True or false, such as whether a firework rocket flies straight.
     * @javaSee EntityDataSerializers.BOOLEAN
     */
    Boolean = 8,
    /**
     * A block position or none, such as the bed a living entity lies in.
     * @javaSee EntityDataSerializers.OPTIONAL_BLOCK_POS
     */
    OptionalBlockPos = 11,
    /**
     * A villager's type, profession and level.
     * @javaSee EntityDataSerializers.VILLAGER_DATA
     */
    VillagerData = 18,
    /**
     * A whole number from 0 up, or none, such as the entity a firework rocket boosts.
     * @javaSee EntityDataSerializers.OPTIONAL_UNSIGNED_INT
     */
    OptionalUnsignedInt = 19,
    Pose = 20,
    /**
     * A painting's variant, as a holder of `minecraft:painting_variant`.
     * @javaSee EntityDataSerializers.PAINTING_VARIANT
     */
    PaintingVariant = 34
}

/**
 * A painting variant: one the client's `minecraft:painting_variant` registry names, or one written
 * out in full with its size, texture and optional title and author.
 */
export type JavaPaintingVariant =
    | { readonly id: string }
    | {
          readonly inline: {
              readonly width: number;
              readonly height: number;
              readonly assetId: string;
              readonly title: JavaText | null;
              readonly author: JavaText | null;
          };
      };

/** The painting variants the configuration of the release being written registers. */
const PAINTING_VARIANTS = () => configuredRegistry('minecraft:painting_variant');

/**
 * `Holder<PaintingVariant>`: a registered variant's index plus one, or zero and then the variant
 * itself as width, height, asset id, optional title and optional author.
 * @javaSource PaintingVariant.STREAM_CODEC
 * @javaSee ByteBufCodecs.holder
 */
const paintingVariant = custom<JavaPaintingVariant>(
    'Painting Variant',
    (s, value) => {
        if ('id' in value) {
            varInt.write(s, idIn(PAINTING_VARIANTS(), 'minecraft:painting_variant', value.id) + 1);
            return;
        }
        varInt.write(s, 0);
        varInt.write(s, value.inline.width);
        varInt.write(s, value.inline.height);
        identifier.write(s, value.inline.assetId);
        optional(textComponent).write(s, value.inline.title);
        optional(textComponent).write(s, value.inline.author);
    },
    (s) => {
        const holder = varInt.read(s);
        if (holder > 0) return { id: entryIn(PAINTING_VARIANTS(), 'minecraft:painting_variant', holder - 1) };
        return {
            inline: {
                width: varInt.read(s),
                height: varInt.read(s),
                assetId: identifier.read(s),
                title: optional(textComponent).read(s),
                author: optional(textComponent).read(s)
            }
        };
    }
);

/**
 * A villager's data: its type, the biome it dresses for, its profession, by their ids in the
 * `minecraft:villager_type` and `minecraft:villager_profession` registries, and its level.
 */
export interface JavaVillagerData {
    readonly type: number;
    readonly profession: number;
    readonly level: number;
}

/**
 * One entity data entry: its index on the entity, its serializer and its value.
 */
export type JavaEntityDataEntry =
    | {
          readonly index: number;
          readonly serializer:
              | JavaEntityDataSerializer.Byte
              | JavaEntityDataSerializer.Int
              | JavaEntityDataSerializer.Float
              | JavaEntityDataSerializer.Pose;
          readonly value: number;
      }
    | {
          readonly index: number;
          readonly serializer: JavaEntityDataSerializer.ItemStack;
          readonly value: JavaItemStack | null;
      }
    | {
          readonly index: number;
          readonly serializer: JavaEntityDataSerializer.VillagerData;
          readonly value: JavaVillagerData;
      }
    | {
          readonly index: number;
          readonly serializer: JavaEntityDataSerializer.OptionalBlockPos;
          readonly value: JavaBlockPosition | null;
      }
    | {
          readonly index: number;
          readonly serializer: JavaEntityDataSerializer.Boolean;
          readonly value: boolean;
      }
    | {
          readonly index: number;
          readonly serializer: JavaEntityDataSerializer.OptionalUnsignedInt;
          readonly value: number | null;
      }
    | {
          readonly index: number;
          readonly serializer: JavaEntityDataSerializer.PaintingVariant;
          readonly value: JavaPaintingVariant;
      };

/** The byte that ends an entity's data. */
const END_OF_ENTITY_DATA = 0xff;

/** The entries, each as its index, its serializer's VarInt id and its value, then {@link END_OF_ENTITY_DATA}. */
const entityData = custom<JavaEntityDataEntry[]>(
    'Entity Metadata',
    (s, entries) => {
        for (const entry of entries) {
            s.writeByte(entry.index);
            varInt.write(s, entry.serializer);
            if (entry.serializer === JavaEntityDataSerializer.ItemStack) itemStack.write(s, entry.value);
            else if (entry.serializer === JavaEntityDataSerializer.VillagerData) {
                varInt.write(s, entry.value.type);
                varInt.write(s, entry.value.profession);
                varInt.write(s, entry.value.level);
            } else if (entry.serializer === JavaEntityDataSerializer.OptionalBlockPos) {
                bool.write(s, entry.value !== null);
                if (entry.value !== null) blockPosition.write(s, entry.value);
            } else if (entry.serializer === JavaEntityDataSerializer.Boolean) bool.write(s, entry.value);
            // Java's `OPTIONAL_UNSIGNED_INT` writes none as 0 and a value as one more than it, as
            // an int, so the largest value wraps to the negative VarInt Java writes.
            else if (entry.serializer === JavaEntityDataSerializer.OptionalUnsignedInt)
                varInt.write(s, entry.value === null ? 0 : (entry.value + 1) | 0);
            else if (entry.serializer === JavaEntityDataSerializer.PaintingVariant)
                paintingVariant.write(s, entry.value);
            else if (entry.serializer === JavaEntityDataSerializer.Byte) s.writeByte(entry.value);
            else if (entry.serializer === JavaEntityDataSerializer.Float) float.write(s, entry.value);
            else varInt.write(s, entry.value);
        }
        s.writeByte(END_OF_ENTITY_DATA);
    },
    (s) => {
        const entries: JavaEntityDataEntry[] = [];
        for (let index = s.readByte(); index !== END_OF_ENTITY_DATA; index = s.readByte()) {
            const serializer = varInt.read(s);
            if (serializer === JavaEntityDataSerializer.Byte) entries.push({ index, serializer, value: s.readByte() });
            else if (serializer === JavaEntityDataSerializer.Float)
                entries.push({ index, serializer, value: float.read(s) });
            else if (serializer === JavaEntityDataSerializer.ItemStack)
                entries.push({ index, serializer, value: itemStack.read(s) });
            else if (serializer === JavaEntityDataSerializer.VillagerData) {
                const type = varInt.read(s);
                const profession = varInt.read(s);
                entries.push({ index, serializer, value: { type, profession, level: varInt.read(s) } });
            } else if (serializer === JavaEntityDataSerializer.OptionalBlockPos) {
                entries.push({ index, serializer, value: bool.read(s) ? blockPosition.read(s) : null });
            } else if (serializer === JavaEntityDataSerializer.Boolean) {
                entries.push({ index, serializer, value: bool.read(s) });
            } else if (serializer === JavaEntityDataSerializer.OptionalUnsignedInt) {
                const raw = varInt.read(s);
                // Read back unsigned: a VarInt above the int range comes back negative.
                entries.push({ index, serializer, value: raw === 0 ? null : (raw - 1) >>> 0 });
            } else if (serializer === JavaEntityDataSerializer.PaintingVariant) {
                entries.push({ index, serializer, value: paintingVariant.read(s) });
            } else if (serializer === JavaEntityDataSerializer.Int || serializer === JavaEntityDataSerializer.Pose) {
                entries.push({ index, serializer, value: varInt.read(s) });
            } else throw new ProtocolWireErrors.JavaEntityDataSerializerUnread({ serializer });
        }
        return entries;
    }
);

/**
 * `Set Entity Metadata` (clientbound): some of an entity's data, by index.
 * @javaSource ClientboundSetEntityDataPacket.STREAM_CODEC
 */
export const SetEntityData = defineJavaPacket('Set Entity Metadata', 'play/clientbound/set_entity_data', {
    entityId: varInt,
    entries: entityData
});

/**
 * `Take Item Entity`: an item, an arrow or an orb flies to the entity that picked it up, which the
 * client draws before it removes the item.
 * @javaSource ClientboundTakeItemEntityPacket.STREAM_CODEC
 */
export const TakeItemEntity = defineJavaPacket('Pickup Item', 'play/clientbound/take_item_entity', {
    itemId: varInt,
    collectorId: varInt,
    amount: varInt
});

/**
 * `Set Experience`: the experience bar, from 0 to 1, the level, and the total points.
 * @javaSource ClientboundSetExperiencePacket.STREAM_CODEC
 */
export const SetExperience = defineJavaPacket('Set Experience', 'play/clientbound/set_experience', {
    progress: float,
    level: varInt,
    total: varInt
});

/** The bits of an entity's shared flags, at entity data index 0. */
export enum JavaEntityFlag {
    OnFire = 0x01,
    Crouching = 0x02,
    Sprinting = 0x08,
    Swimming = 0x10,
    Invisible = 0x20,
    Glowing = 0x40,
    FallFlying = 0x80
}

/** Poses, by vanilla's `Pose` order, at entity data index 6. */
export enum JavaPose {
    Standing = 0,
    FallFlying = 1,
    Sleeping = 2,
    Swimming = 3,
    Crouching = 5
}

/**
 * `Boss Event` operations, by vanilla's `ClientboundBossEventPacket.OperationType` order, which
 * numbers them on the wire.
 */
export enum JavaBossEventOperation {
    Add = 0,
    Remove = 1,
    UpdateProgress = 2,
    UpdateName = 3,
    UpdateStyle = 4,
    UpdateProperties = 5
}

/** Boss bar colors, by vanilla's `BossEvent.BossBarColor` order. */
export enum JavaBossBarColor {
    Pink = 0,
    Blue = 1,
    Red = 2,
    Green = 3,
    Yellow = 4,
    Purple = 5,
    White = 6
}

/** How a boss bar is divided, by vanilla's `BossEvent.BossBarOverlay` order. */
export enum JavaBossBarOverlay {
    Progress = 0,
    Notched6 = 1,
    Notched10 = 2,
    Notched12 = 3,
    Notched20 = 4
}

/** The bits of a boss bar's flags byte. */
export enum JavaBossBarFlag {
    DarkenScreen = 0x01,
    PlayMusic = 0x02,
    CreateWorldFog = 0x04
}

/** One `Boss Event` operation and what it carries. */
export type JavaBossEvent =
    | {
          readonly type: JavaBossEventOperation.Add;
          readonly title: JavaText;
          readonly progress: number;
          readonly color: JavaBossBarColor;
          readonly overlay: JavaBossBarOverlay;
          readonly flags: number;
      }
    | { readonly type: JavaBossEventOperation.Remove }
    | { readonly type: JavaBossEventOperation.UpdateProgress; readonly progress: number }
    | { readonly type: JavaBossEventOperation.UpdateName; readonly title: JavaText }
    | {
          readonly type: JavaBossEventOperation.UpdateStyle;
          readonly color: JavaBossBarColor;
          readonly overlay: JavaBossBarOverlay;
      }
    | { readonly type: JavaBossEventOperation.UpdateProperties; readonly flags: number };

/**
 * The operation: its VarInt type, then its fields, as each of vanilla's `Operation.write` lays
 * them out. The title is a text component, the progress a float, the color and the overlay
 * VarInts, and the flags one byte of {@link JavaBossBarFlag}.
 */
const bossEventOperation = custom<JavaBossEvent>(
    'Boss Event Operation',
    (s, event) => {
        varInt.write(s, event.type);
        switch (event.type) {
            case JavaBossEventOperation.Add:
                textComponent.write(s, event.title);
                float.write(s, event.progress);
                varInt.write(s, event.color);
                varInt.write(s, event.overlay);
                uint8.write(s, event.flags);
                break;
            case JavaBossEventOperation.Remove:
                break;
            case JavaBossEventOperation.UpdateProgress:
                float.write(s, event.progress);
                break;
            case JavaBossEventOperation.UpdateName:
                textComponent.write(s, event.title);
                break;
            case JavaBossEventOperation.UpdateStyle:
                varInt.write(s, event.color);
                varInt.write(s, event.overlay);
                break;
            case JavaBossEventOperation.UpdateProperties:
                uint8.write(s, event.flags);
                break;
        }
    },
    (s): JavaBossEvent => {
        const operation = varInt.read(s);
        switch (operation) {
            case JavaBossEventOperation.Add:
                return {
                    type: operation,
                    title: textComponent.read(s),
                    progress: float.read(s),
                    color: varInt.read(s),
                    overlay: varInt.read(s),
                    flags: uint8.read(s)
                };
            case JavaBossEventOperation.Remove:
                return { type: operation };
            case JavaBossEventOperation.UpdateProgress:
                return { type: operation, progress: float.read(s) };
            case JavaBossEventOperation.UpdateName:
                return { type: operation, title: textComponent.read(s) };
            case JavaBossEventOperation.UpdateStyle:
                return { type: operation, color: varInt.read(s), overlay: varInt.read(s) };
            case JavaBossEventOperation.UpdateProperties:
                return { type: operation, flags: uint8.read(s) };
            default:
                throw new ProtocolWireErrors.JavaBossEventOperationUnknown({ operation });
        }
    }
);

/**
 * `Boss Event` (clientbound): adds, removes or updates one boss bar at the top of the screen. The
 * client keys its bars by the UUID, which the server picks.
 * @javaSource ClientboundBossEventPacket.STREAM_CODEC
 */
export const BossEvent = defineJavaPacket('Boss Event', 'play/clientbound/boss_event', {
    uuid,
    operation: bossEventOperation
});

/**
 * `Set Title Text` (clientbound): shows the title in the middle of the screen, with the subtitle
 * the client was last sent.
 * @javaSource ClientboundSetTitleTextPacket.STREAM_CODEC
 */
export const SetTitleText = defineJavaPacket('Set Title Text', 'play/clientbound/set_title_text', {
    text: textComponent
});

/**
 * `Set Subtitle Text` (clientbound): the subtitle the next title shows beneath it.
 * @javaSource ClientboundSetSubtitleTextPacket.STREAM_CODEC
 */
export const SetSubtitleText = defineJavaPacket('Set Subtitle Text', 'play/clientbound/set_subtitle_text', {
    text: textComponent
});

/**
 * `Set Action Bar Text` (clientbound): text above the hotbar.
 * @javaSource ClientboundSetActionBarTextPacket.STREAM_CODEC
 */
export const SetActionBarText = defineJavaPacket('Set Action Bar Text', 'play/clientbound/set_action_bar_text', {
    text: textComponent
});

/**
 * `Set Title Animation Times` (clientbound): how many ticks a title fades in, stays and fades out.
 * @javaSource ClientboundSetTitlesAnimationPacket.STREAM_CODEC
 */
export const SetTitlesAnimation = defineJavaPacket(
    'Set Title Animation Times',
    'play/clientbound/set_titles_animation',
    {
        fadeIn: int,
        stay: int,
        fadeOut: int
    }
);

/**
 * `Clear Titles` (clientbound): takes the title and subtitle off the screen, and with `resetTimes`
 * puts the animation times back to the client's defaults.
 * @javaSource ClientboundClearTitlesPacket.STREAM_CODEC
 */
export const ClearTitles = defineJavaPacket('Clear Titles', 'play/clientbound/clear_titles', { resetTimes: bool });

/** The number format types, by their index in vanilla's `NumberFormatTypes` registry. */
export enum JavaNumberFormatType {
    Blank = 0,
    Styled = 1,
    Fixed = 2
}

/** How a score is drawn: hidden, or replaced by fixed text. The styled format is not read. */
export type JavaNumberFormat =
    | { readonly type: JavaNumberFormatType.Blank }
    | { readonly type: JavaNumberFormatType.Fixed; readonly text: JavaText };

/**
 * A number format: its VarInt type, then a fixed format's text, as vanilla's `NumberFormatTypes`
 * codecs lay it out.
 */
const numberFormat = custom<JavaNumberFormat>(
    'Number Format',
    (s, format) => {
        varInt.write(s, format.type);
        if (format.type === JavaNumberFormatType.Fixed) textComponent.write(s, format.text);
    },
    (s): JavaNumberFormat => {
        const format = varInt.read(s);
        switch (format) {
            case JavaNumberFormatType.Blank:
                return { type: format };
            case JavaNumberFormatType.Fixed:
                return { type: format, text: textComponent.read(s) };
            default:
                throw new ProtocolWireErrors.JavaNumberFormatUnread({ format });
        }
    }
);

/** `Update Objectives` methods, the byte vanilla's `ClientboundSetObjectivePacket` writes. */
export enum JavaObjectiveMethod {
    Add = 0,
    Remove = 1,
    Change = 2
}

/** How an objective's scores are drawn in the tab list: as numbers, or as hearts. */
export enum JavaObjectiveRenderType {
    Integer = 0,
    Hearts = 1
}

/** One `Update Objectives` method and what it carries. */
export type JavaObjectiveChange =
    | {
          readonly method: JavaObjectiveMethod.Add | JavaObjectiveMethod.Change;
          readonly displayName: JavaText;
          readonly renderType: JavaObjectiveRenderType;
          readonly numberFormat: JavaNumberFormat | null;
      }
    | { readonly method: JavaObjectiveMethod.Remove };

const optionalNumberFormat = optional(numberFormat);

/**
 * The method: its byte, then for an add or a change the display name, the render type as a
 * VarInt and the optional number format, as vanilla's `ClientboundSetObjectivePacket.write` lays
 * them out. A removal carries nothing more.
 */
const objectiveChange = custom<JavaObjectiveChange>(
    'Objective Change',
    (s, change) => {
        uint8.write(s, change.method);
        if (change.method === JavaObjectiveMethod.Remove) return;
        textComponent.write(s, change.displayName);
        varInt.write(s, change.renderType);
        optionalNumberFormat.write(s, change.numberFormat);
    },
    (s): JavaObjectiveChange => {
        const method = uint8.read(s);
        switch (method) {
            case JavaObjectiveMethod.Remove:
                return { method };
            case JavaObjectiveMethod.Add:
            case JavaObjectiveMethod.Change:
                return {
                    method,
                    displayName: textComponent.read(s),
                    renderType: varInt.read(s),
                    numberFormat: optionalNumberFormat.read(s)
                };
            default:
                throw new ProtocolWireErrors.JavaObjectiveMethodUnknown({ method });
        }
    }
);

/**
 * `Update Objectives` (clientbound): adds, removes or renames one scoreboard objective. A client
 * shows an objective's scores only once it was added.
 * @javaSource ClientboundSetObjectivePacket.STREAM_CODEC
 */
export const SetObjective = defineJavaPacket('Update Objectives', 'play/clientbound/set_objective', {
    objective: javaString(32_767),
    change: objectiveChange
});

/** Display slots, by vanilla's `DisplaySlot` ids. The team-colored sidebars follow from 3. */
export enum JavaDisplaySlot {
    List = 0,
    Sidebar = 1,
    BelowName = 2
}

/**
 * `Display Objective` (clientbound): which objective a display slot shows, or an empty name for
 * none.
 * @javaSource ClientboundSetDisplayObjectivePacket.STREAM_CODEC
 */
export const SetDisplayObjective = defineJavaPacket('Display Objective', 'play/clientbound/set_display_objective', {
    slot: varInt,
    objective: javaString(32_767)
});

/**
 * `Update Score` (clientbound): one holder's score in one objective, with an optional display
 * name and number format that the objective's own stand in for when absent.
 * @javaSource ClientboundSetScorePacket.STREAM_CODEC
 */
export const SetScore = defineJavaPacket('Update Score', 'play/clientbound/set_score', {
    owner: javaString(32_767),
    objective: javaString(32_767),
    score: varInt,
    displayName: optional(textComponent),
    numberFormat: optionalNumberFormat
});

/**
 * `Reset Score` (clientbound): takes a holder's score out of one objective, or out of every
 * objective when the objective is null.
 * @javaSource ClientboundResetScorePacket.STREAM_CODEC
 */
export const ResetScore = defineJavaPacket('Reset Score', 'play/clientbound/reset_score', {
    owner: javaString(32_767),
    objective: optional(javaString(32_767))
});

/** One world clock's state, as vanilla's `ClockNetworkState` writes it. */
const clockState = record({
    /** The clock's network id: its index in the `minecraft:world_clock` registry. */
    clock: varInt,
    totalTicks: varLong,
    partialTick: float,
    /** How many of its ticks the clock moves a game tick: 1 while it runs, 0 while it is held. */
    rate: float
});

/**
 * `Update Time` (clientbound): the game time, then the world clocks that changed, which draw the
 * sun, the moon and the sky. The clocks are a map from clock to state, written as a count and its
 * entries.
 * @javaSource ClientboundSetTimePacket.STREAM_CODEC
 */
export const SetTime = defineJavaPacket('Update Time', 'play/clientbound/set_time', {
    gameTime: long,
    clocks: list(clockState)
});

/**
 * `Set Default Spawn Position` (clientbound): the world's spawn, which a compass points to.
 * @javaSource ClientboundSetDefaultSpawnPositionPacket.STREAM_CODEC
 */
export const SetDefaultSpawnPosition = defineJavaPacket(
    'Set Default Spawn Position',
    'play/clientbound/set_default_spawn_position',
    { dimension: identifier, position: blockPosition, yaw: float, pitch: float }
);

/** Difficulties, by vanilla's `Difficulty` ids, which Bedrock numbers the same way. */
export enum JavaDifficulty {
    Peaceful = 0,
    Easy = 1,
    Normal = 2,
    Hard = 3
}

/**
 * `Change Difficulty` (clientbound): the difficulty the options screen shows, and whether it is
 * locked.
 * @javaSource ClientboundChangeDifficultyPacket.STREAM_CODEC
 */
export const ChangeDifficulty = defineJavaPacket('Change Difficulty', 'play/clientbound/change_difficulty', {
    difficulty: varInt,
    locked: bool
});

/**
 * `Change Difficulty` (serverbound): the difficulty an operator picked on the options screen, by
 * Java's id, which Bedrock's `Difficulty` numbers alike.
 * @javaSource ServerboundChangeDifficultyPacket.STREAM_CODEC
 */
export const ChangeDifficultyServerbound = defineJavaPacket('Change Difficulty', 'play/serverbound/change_difficulty', {
    difficulty: varInt
});

/**
 * `Lock Difficulty` (serverbound): an operator locked the difficulty from the options screen.
 * @javaSource ServerboundLockDifficultyPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V
 */
export const LockDifficulty = defineJavaPacket('Lock Difficulty', 'play/serverbound/lock_difficulty', {
    locked: bool
});

/**
 * `Unload Chunk` (clientbound): a chunk the client drops. The position is vanilla's packed
 * `ChunkPos`, a long whose high half is z and low half x, so z comes first on the wire.
 * @javaSource ClientboundForgetLevelChunkPacket.STREAM_CODEC
 */
export const ForgetLevelChunk = defineJavaPacket('Unload Chunk', 'play/clientbound/forget_level_chunk', {
    z: int,
    x: int
});

/**
 * `Set Render Distance` (clientbound): the radius of chunks the client keeps.
 * @javaSource ClientboundSetChunkCacheRadiusPacket.STREAM_CODEC
 */
export const SetChunkCacheRadius = defineJavaPacket('Set Render Distance', 'play/clientbound/set_chunk_cache_radius', {
    radius: varInt
});

/**
 * `Set Simulation Distance` (clientbound): the radius of chunks the client simulates.
 * @javaSource ClientboundSetSimulationDistancePacket.STREAM_CODEC
 */
export const SetSimulationDistance = defineJavaPacket(
    'Set Simulation Distance',
    'play/clientbound/set_simulation_distance',
    { distance: varInt }
);

/**
 * `Set Ticking State` (clientbound): the ticks per second the client runs at, and whether the game
 * is frozen.
 * @javaSource ClientboundTickingStatePacket.STREAM_CODEC
 */
export const TickingState = defineJavaPacket('Set Ticking State', 'play/clientbound/ticking_state', {
    tickRate: float,
    frozen: bool
});

/**
 * `Step Tick` (clientbound): how many ticks a frozen game runs, 0 to end a step.
 * @javaSource ClientboundTickingStepPacket.STREAM_CODEC
 */
export const TickingStep = defineJavaPacket('Step Tick', 'play/clientbound/ticking_step', { steps: varInt });

/**
 * `Initialize World Border`: the whole border of the client's dimension, sent at join and on a
 * change of dimension. `lerpTime` is the ticks left of a size change from `oldSize` to `newSize`,
 * 0 when the border stands still; `warningTime` is in ticks too.
 * @javaSource ClientboundInitializeBorderPacket.write
 */
export const InitializeBorder = defineJavaPacket('Initialize World Border', 'play/clientbound/initialize_border', {
    newCenterX: double,
    newCenterZ: double,
    oldSize: double,
    newSize: double,
    lerpTime: varLong,
    newAbsoluteMaxSize: varInt,
    warningBlocks: varInt,
    warningTime: varInt
});

/**
 * `Set Border Center`: the border's new center.
 * @javaSource ClientboundSetBorderCenterPacket.write
 */
export const SetBorderCenter = defineJavaPacket('Set Border Center', 'play/clientbound/set_border_center', {
    newCenterX: double,
    newCenterZ: double
});

/**
 * `Set Border Lerp Size`: the border starts moving from `oldSize` to `newSize` over `lerpTime`
 * ticks.
 * @javaSource ClientboundSetBorderLerpSizePacket.write
 */
export const SetBorderLerpSize = defineJavaPacket('Set Border Lerp Size', 'play/clientbound/set_border_lerp_size', {
    oldSize: double,
    newSize: double,
    lerpTime: varLong
});

/**
 * `Set Border Size`: the border jumps to a size and stops moving.
 * @javaSource ClientboundSetBorderSizePacket.write
 */
export const SetBorderSize = defineJavaPacket('Set Border Size', 'play/clientbound/set_border_size', {
    size: double
});

/**
 * `Set Border Warning Delay`: how many ticks before a shrinking border arrives the client tints
 * the screen.
 * @javaSource ClientboundSetBorderWarningDelayPacket.write
 */
export const SetBorderWarningDelay = defineJavaPacket(
    'Set Border Warning Delay',
    'play/clientbound/set_border_warning_delay',
    { warningDelay: varInt }
);

/**
 * `Set Border Warning Distance`: how many blocks from the border the client tints the screen.
 * @javaSource ClientboundSetBorderWarningDistancePacket.write
 */
export const SetBorderWarningDistance = defineJavaPacket(
    'Set Border Warning Distance',
    'play/clientbound/set_border_warning_distance',
    { warningBlocks: varInt }
);

/**
 * `Add Resource Pack (play)`: a pack the client downloads and applies while it plays.
 * @javaSource ClientboundResourcePackPushPacket.STREAM_CODEC
 */
export const PlayResourcePackPush = defineJavaPacket(
    'Add Resource Pack (play)',
    'play/clientbound/resource_pack_push',
    RESOURCE_PACK_PUSH
);

/**
 * `Remove Resource Pack (play)`: drops a pack the server pushed, or every one.
 * @javaSource ClientboundResourcePackPopPacket.STREAM_CODEC
 */
export const PlayResourcePackPop = defineJavaPacket(
    'Remove Resource Pack (play)',
    'play/clientbound/resource_pack_pop',
    RESOURCE_PACK_POP
);

/**
 * `Resource Pack Response (play)`: what the client did with a pack the server pushed.
 * @javaSource ServerboundResourcePackPacket.STREAM_CODEC
 */
export const PlayResourcePackResponse = defineJavaPacket(
    'Resource Pack Response (play)',
    'play/serverbound/resource_pack',
    RESOURCE_PACK_RESPONSE
);

/** The command tree: every node the client may use, numbered, and the root's number. */
const COMMAND_TREE = {
    nodes: list(commandNode),
    rootIndex: varInt
};

/**
 * `Commands` (clientbound): the command tree the client completes and checks command lines
 * against.
 * @javaSource ClientboundCommandsPacket.STREAM_CODEC
 */
export const Commands = defineJavaPacket('Commands', 'play/clientbound/commands', COMMAND_TREE);

/**
 * `Commands (configuration)` (clientbound): the same tree, which 26.4 lets a server send before
 * play. Vanilla sends it only in play, from `Commands.sendCommands`, and so does this server; the
 * client package reads it. The client handles both in its common listener, which 26.3 lacks. 26.4
 * registers the play packet's own codec for it.
 * @javaSource ClientboundCommandsPacket.STREAM_CODEC
 */
export const ConfigurationCommands = defineJavaPacket(
    'Commands (configuration)',
    'configuration/clientbound/commands',
    COMMAND_TREE
);

/**
 * `Command Suggestions Request` (serverbound): the client asks what the command line it is typing
 * could go on with, numbering the request. The line has its slash.
 * @javaSource ServerboundCommandSuggestionPacket.STREAM_CODEC
 */
export const CommandSuggestion = defineJavaPacket(
    'Command Suggestions Request',
    'play/serverbound/command_suggestion',
    {
        id: varInt,
        command: javaString(32_500)
    }
);

/**
 * `Command Suggestions Response` (clientbound): the answer to a request, by its number: the span of
 * the line the suggestions replace, and each one's text and tooltip.
 * @javaSource ClientboundCommandSuggestionsPacket.STREAM_CODEC
 */
export const CommandSuggestions = defineJavaPacket(
    'Command Suggestions Response',
    'play/clientbound/command_suggestions',
    {
        id: varInt,
        start: varInt,
        length: varInt,
        suggestions: list(record({ text: javaString(32_767), tooltip: optional(textComponent) }))
    }
);

/** `Custom Chat Completions` actions, by vanilla's `ClientboundCustomChatCompletionsPacket.Action` order. */
export enum JavaChatCompletionsAction {
    Add = 0,
    Remove = 1,
    Set = 2
}

/**
 * `Custom Chat Completions` (clientbound): words the chat box completes besides the players' names,
 * added to, taken from or replacing the ones it has.
 * @javaSource ClientboundCustomChatCompletionsPacket.STREAM_CODEC
 */
export const CustomChatCompletions = defineJavaPacket(
    'Custom Chat Completions',
    'play/clientbound/custom_chat_completions',
    {
        action: varInt,
        entries: list(javaString(32_767))
    }
);

/** One game rule and its value as text: `true` or `false`, or a whole number. */
const gameRuleValue = record({ rule: identifier, value: javaString(32_767) });

/**
 * `Game Rule Values` (clientbound): the world's game rules, by their `minecraft:game_rule` ids,
 * which an operator's game rules screen shows.
 * @javaSource ClientboundGameRuleValuesPacket.STREAM_CODEC
 */
export const GameRuleValues = defineJavaPacket('Game Rule Values', 'play/clientbound/game_rule_values', {
    values: list(gameRuleValue)
});

/**
 * `Set Game Rule` (serverbound): the rules an operator changed on its game rules screen.
 * @javaSource ServerboundSetGameRulePacket.STREAM_CODEC
 */
export const SetGameRule = defineJavaPacket('Set Game Rule', 'play/serverbound/set_game_rule', {
    entries: list(gameRuleValue)
});

/**
 * `Award Statistics` (clientbound): the totals of a player's statistics, each by its statistic
 * type's id and its entry's id in that type's registry, which the statistics screen shows.
 * @javaSource ClientboundAwardStatsPacket.STREAM_CODEC
 */
export const AwardStats = defineJavaPacket('Award Statistics', 'play/clientbound/award_stats', {
    stats: list(record({ type: varInt, stat: varInt, value: varInt }))
});

/** `Advancement Type`: the frame an advancement is drawn in, by vanilla's order. */
export enum JavaAdvancementFrame {
    Task = 0,
    Challenge = 1,
    Goal = 2
}

/** What a client draws for an advancement in its tab and its toast. */
export interface JavaAdvancementDisplay {
    readonly title: JavaText;
    readonly description: JavaText;
    readonly icon: JavaItemStack;
    readonly frame: JavaAdvancementFrame;
    /** A root's tab background, as its texture asset id, or null. */
    readonly background: string | null;
    readonly showToast: boolean;
    readonly hidden: boolean;
}

/** The display flags: a background follows, a toast shows on completion, and hidden until done. */
const DISPLAY_HAS_BACKGROUND = 0x01;
const DISPLAY_SHOW_TOAST = 0x02;
const DISPLAY_HIDDEN = 0x04;

/**
 * `Advancement Display`: the title, the description, the icon, the frame, then the flags and the
 * background the flags say follows. Whether it is announced in chat is the server's, and not sent.
 * @javaSource DisplayInfo.serializeToNetwork
 */
const advancementDisplay = custom<JavaAdvancementDisplay>(
    'Advancement Display',
    (s, display) => {
        textComponent.write(s, display.title);
        textComponent.write(s, display.description);
        itemStackTemplate.write(s, display.icon);
        varInt.write(s, display.frame);
        int.write(
            s,
            (display.background === null ? 0 : DISPLAY_HAS_BACKGROUND) |
                (display.showToast ? DISPLAY_SHOW_TOAST : 0) |
                (display.hidden ? DISPLAY_HIDDEN : 0)
        );
        if (display.background !== null) identifier.write(s, display.background);
    },
    (s) => {
        const title = textComponent.read(s);
        const description = textComponent.read(s);
        const icon = itemStackTemplate.read(s);
        const frame = varInt.read(s);
        const flags = int.read(s);
        const background = (flags & DISPLAY_HAS_BACKGROUND) === 0 ? null : identifier.read(s);
        return {
            title,
            description,
            icon,
            frame,
            background,
            showToast: (flags & DISPLAY_SHOW_TOAST) !== 0,
            hidden: (flags & DISPLAY_HIDDEN) !== 0
        };
    }
);

/**
 * `Update Advancements` (clientbound): the advancements a player is shown, each placed in its tab,
 * the ones it no longer is, and its progress on them. `reset` replaces what the client had, as
 * the first update of a join does.
 * @javaSource ClientboundUpdateAdvancementsPacket.STREAM_CODEC
 */
export const UpdateAdvancements = defineJavaPacket('Update Advancements', 'play/clientbound/update_advancements', {
    reset: bool,
    added: list(
        record({
            id: identifier,
            parent: optional(identifier),
            display: optional(advancementDisplay),
            requirements: list(list(javaString(32_767))),
            sendsTelemetryEvent: bool,
            x: float,
            y: float
        })
    ),
    removed: list(identifier),
    progress: list(
        record({
            id: identifier,
            /** Each criterion, with when it was met in milliseconds since the epoch, or null. */
            criteria: list(record({ name: javaString(32_767), obtained: optional(long) }))
        })
    ),
    showAdvancements: bool
});

/**
 * `Select Advancements Tab` (clientbound): the tab the advancements screen opens on, by its
 * root's id, or null for none.
 * @javaSource ClientboundSelectAdvancementsTabPacket.STREAM_CODEC
 */
export const SelectAdvancementsTab = defineJavaPacket(
    'Select Advancements Tab',
    'play/clientbound/select_advancements_tab',
    { tab: optional(identifier) }
);

/** `Seen Advancements` actions, by vanilla's `ServerboundSeenAdvancementsPacket.Action` order. */
export enum JavaSeenAdvancementsAction {
    OpenedTab = 0,
    ClosedScreen = 1
}

/**
 * `Seen Advancements` (serverbound): the advancements screen opened a tab, by its root's id, or
 * closed. Only an opened tab carries an id.
 * @javaSource ServerboundSeenAdvancementsPacket.STREAM_CODEC
 */
export const SeenAdvancements = defineJavaPacket('Seen Advancements', 'play/serverbound/seen_advancements', {
    seen: custom<
        | { readonly action: JavaSeenAdvancementsAction.ClosedScreen }
        | { readonly action: JavaSeenAdvancementsAction.OpenedTab; readonly tab: string }
    >(
        'Seen Advancements',
        (s, seen) => {
            varInt.write(s, seen.action);
            if (seen.action === JavaSeenAdvancementsAction.OpenedTab) identifier.write(s, seen.tab);
        },
        (s) =>
            varInt.read(s) === JavaSeenAdvancementsAction.OpenedTab
                ? { action: JavaSeenAdvancementsAction.OpenedTab, tab: identifier.read(s) }
                : { action: JavaSeenAdvancementsAction.ClosedScreen }
    )
});

/**
 * `Byte Array (n)`: a VarInt length, then the bytes, at most `max` of them.
 * @param max - The most bytes the field allows.
 */
const boundedBytes = (max: number) =>
    custom<Buffer>(
        `Byte Array (${max})`,
        (s, v) => {
            if (v.byteLength > max) throw new ProtocolWireErrors.JavaByteArrayTooLong({ length: v.byteLength, max });
            varInt.write(s, v.byteLength);
            s.write(v);
        },
        (s) => {
            const length = varInt.read(s);
            if (length > max) throw new ProtocolWireErrors.JavaByteArrayTooLong({ length, max });
            return s.read(length);
        }
    );

/**
 * A player's chat session: its id, and the profile public key its messages are signed with,
 * which Mojang signed for the player with the key's expiry.
 * @javaSource RemoteChatSession$Data.STREAM_CODEC
 */
export const chatSession = record({
    sessionId: uuid,
    /** When the key expires, in milliseconds since the epoch. */
    expiresAt: long,
    /** The key, as X.509 DER. */
    publicKey: boundedBytes(512),
    keySignature: boundedBytes(4096)
});

/** A player's chat session, as plain data. */
export type JavaChatSession = ReturnType<typeof chatSession.read>;

/**
 * `Player Session` (serverbound): the chat session the client signs its messages with from now on.
 * @javaSource ServerboundChatSessionUpdatePacket.STREAM_CODEC
 */
export const ChatSessionUpdate = defineJavaPacket('Player Session', 'play/serverbound/chat_session_update', {
    session: chatSession
});

/**
 * `Message Acknowledgment` (serverbound): how many messages the client's last-seen window moved
 * past since its last report.
 * @javaSource ServerboundChatAckPacket.STREAM_CODEC
 */
export const ChatAck = defineJavaPacket('Message Acknowledgment', 'play/serverbound/chat_ack', { offset: varInt });

/**
 * `Signed Chat Command` (serverbound): a command, without its slash, with a signature for each
 * argument that is a message, and the messages the client has seen as a chat message reports them.
 * @javaSource ServerboundChatCommandSignedPacket.STREAM_CODEC
 */
export const ChatCommandSigned = defineJavaPacket('Signed Chat Command', 'play/serverbound/chat_command_signed', {
    command: javaString(32_767),
    timestamp: long,
    salt: long,
    argumentSignatures: list(record({ name: javaString(16), signature })),
    lastSeenOffset: varInt,
    acknowledged,
    checksum: uint8
});

/** `Player Info Update`'s action that shares a player's chat session. */
export const INITIALIZE_CHAT = 0x02;

/**
 * `Player Info Update` (clientbound) sharing players' chat sessions, by which a client checks
 * their messages; null for a player who has none. The action set is fixed to {@link INITIALIZE_CHAT}.
 * @javaSource ClientboundPlayerInfoUpdatePacket.STREAM_CODEC
 */
export const PlayerInfoInitializeChat = defineJavaPacket(
    'Player Info Update (chat session)',
    'play/clientbound/player_info_update',
    { actions: uint8, players: list(record({ uuid, session: optional(chatSession) })) }
);

/**
 * A signature as a chat packet names it: by its index in the client's cache of signatures, or in
 * full when the cache does not hold it.
 * @javaSource MessageSignature$Packed.write
 */
export type JavaPackedSignature = { readonly id: number } | { readonly signature: Buffer };

const packedSignature = custom<JavaPackedSignature>(
    'Packed Message Signature',
    (s, packed) => {
        if ('id' in packed) varInt.write(s, packed.id + 1);
        else {
            varInt.write(s, 0);
            signature.write(s, packed.signature);
        }
    },
    (s) => {
        const id = varInt.read(s) - 1;
        return id < 0 ? { signature: signature.read(s) } : { id };
    }
);

/** `Filter Mask`'s types, by their ids. */
export enum JavaFilterMaskType {
    PassThrough = 0,
    FullyFiltered = 1,
    PartiallyFiltered = 2
}

/** Which characters of a message a text filter hid. */
export type JavaFilterMask =
    | { readonly type: JavaFilterMaskType.PassThrough | JavaFilterMaskType.FullyFiltered }
    | { readonly type: JavaFilterMaskType.PartiallyFiltered; readonly mask: Buffer };

/**
 * `Filter Mask`: its type, and for a partly filtered message the hidden characters as a bit set's bytes.
 * @javaSource FilterMask.STREAM_CODEC
 */
const filterMask = custom<JavaFilterMask>(
    'Filter Mask',
    (s, mask) => {
        varInt.write(s, mask.type);
        if (mask.type === JavaFilterMaskType.PartiallyFiltered) byteArray.write(s, mask.mask);
    },
    (s) => {
        const type = varInt.read(s);
        if (type === JavaFilterMaskType.PartiallyFiltered) return { type, mask: byteArray.read(s) };
        return {
            type:
                type === JavaFilterMaskType.FullyFiltered
                    ? JavaFilterMaskType.FullyFiltered
                    : JavaFilterMaskType.PassThrough
        };
    }
);

/**
 * `Chat Type`: the chat type by its index in the `minecraft:chat_type` registry the configuration
 * sent, written as the index plus one, the sender's name, and a target's for a whisper.
 * @javaSource ChatType$Bound.STREAM_CODEC
 */
const chatType = record({
    type: custom<number>(
        'Chat Type Holder',
        (s, id) => varInt.write(s, id + 1),
        (s) => {
            const id = varInt.read(s) - 1;
            if (id < 0) throw new ProtocolWireErrors.JavaChatTypeInline();
            return id;
        }
    ),
    name: textComponent,
    target: optional(textComponent)
});

/**
 * `Player Chat Message` (clientbound): a player's message, numbered by the recipient's count of
 * them and by the sender's chain, signed when the sender's session signed it, with the body the
 * signature covers: the text, when it was sent, its salt and the messages its sender had seen.
 * @javaSource ClientboundPlayerChatPacket.STREAM_CODEC
 */
export const PlayerChat = defineJavaPacket('Player Chat Message', 'play/clientbound/player_chat', {
    globalIndex: varInt,
    sender: uuid,
    index: varInt,
    signature: optional(signature),
    content: javaString(256),
    timestamp: long,
    salt: long,
    lastSeen: list(packedSignature),
    unsignedContent: optional(textComponent),
    filterMask,
    chatType
});

/**
 * `Disguised Chat Message` (clientbound): a message shown as chat under a name, with nothing to
 * check it by, as a message from a sender the client has no chat session for goes.
 * @javaSource ClientboundDisguisedChatPacket.STREAM_CODEC
 */
export const DisguisedChat = defineJavaPacket('Disguised Chat Message', 'play/clientbound/disguised_chat', {
    message: textComponent,
    chatType
});

/**
 * `Delete Message` (clientbound): takes a signed message off the client's screen, by its signature.
 * @javaSource ClientboundDeleteChatPacket.STREAM_CODEC
 */
export const DeleteChat = defineJavaPacket('Delete Message', 'play/clientbound/delete_chat', {
    signature: packedSignature
});

/**
 * `Set Player Inventory Slot` (clientbound): one slot of the player's own inventory, numbered as
 * the inventory numbers it rather than as a window does: the hotbar 0 to 8, the main inventory 9
 * to 35, then the armor from the feet up and the offhand. Vanilla sends it for each slot a stack
 * goes back into as a closing window returns what it held.
 * @javaSource ClientboundSetPlayerInventoryPacket.STREAM_CODEC
 */
export const SetPlayerInventory = defineJavaPacket(
    'Set Player Inventory Slot',
    'play/clientbound/set_player_inventory',
    {
        slot: varInt,
        item: itemStack
    }
);

/**
 * `Change Container Slot State`: the client turned one of an open crafter's nine slots off, or
 * on again. `enabled` is the slot's new state, true for on.
 * @javaSource ServerboundContainerSlotStateChangedPacket.write
 */
export const ContainerSlotStateChanged = defineJavaPacket(
    'Change Container Slot State',
    'play/serverbound/container_slot_state_changed',
    {
        slot: varInt,
        window: varInt,
        enabled: bool
    }
);

/**
 * `Hurt Animation` (clientbound): the client's own player was hurt from a direction, which tilts
 * its camera that way. The yaw is the direction of the blow from where the player faces.
 * @javaSource ClientboundHurtAnimationPacket.write
 */
export const HurtAnimation = defineJavaPacket('Hurt Animation', 'play/clientbound/hurt_animation', {
    entityId: varInt,
    yaw: float
});

/** The damage types the server configured the client with, which a damage event names by index. */
const DAMAGE_TYPES = (): JavaRegistry => configuredRegistry('minecraft:damage_type');

/**
 * `Damage Event` (clientbound): an entity took damage of a type, from what and from where. The
 * client flashes it red, plays its hurt sound and, for its own player, records what hurt it.
 * The cause is the entity behind the damage and the direct one what landed it, each as its id or
 * null for none.
 * @javaSource ClientboundDamageEventPacket.write
 */
export const DamageEvent = defineJavaPacket('Damage Event', 'play/clientbound/damage_event', {
    entityId: varInt,
    sourceType: registryEntry(DAMAGE_TYPES, 'minecraft:damage_type'),
    sourceCause: optionalVarInt,
    sourceDirect: optionalVarInt,
    sourcePosition: optional(record({ x: double, y: double, z: double }))
});

/**
 * How an arm swings, by `SwingAnimationType`'s ids: an ordinary whack, or a spear's stab.
 * @javaSee SwingAnimationType.WHACK
 */
export const JAVA_SWING_ANIMATIONS = ['none', 'whack', 'stab'] as const;

/**
 * `Swing Animation` (clientbound): an entity swings an arm, the swing's shape and its length in
 * ticks. An ordinary swing is a whack of six ticks.
 * @javaSource ClientboundSwingAnimationPacket.STREAM_CODEC
 * @javaSource SwingAnimation.STREAM_CODEC
 */
export const SwingAnimation = defineJavaPacket('Swing Animation', 'play/clientbound/swing_animation', {
    entityId: varInt,
    /** One of {@link JavaHand}. */
    hand: varInt,
    animation: enumOf('Swing Animation Type', JAVA_SWING_ANIMATIONS),
    duration: varInt
});

/**
 * `Set Entity Velocity` (clientbound): an entity's velocity in blocks a tick. For the client's
 * own player it is the push of a knockback, which the client moves itself by.
 * @javaSource ClientboundSetEntityMotionPacket.STREAM_CODEC
 */
export const SetEntityMotion = defineJavaPacket('Set Entity Velocity', 'play/clientbound/set_entity_motion', {
    entityId: varInt,
    velocity: lpVec3
});

/**
 * `Add Entity Velocity` (clientbound), new in 26.4: an impulse added to an entity's velocity in
 * blocks a tick. 26.4's `ServerExplosion.hurtEntities` sends it to the player an explosion
 * pushes, the push 26.3 sent inside `Explosion`. This server pushes a player with
 * `Set Entity Velocity` on every release, explosions included, so it sends none; the client
 * package reads it.
 * @javaSee ServerExplosion.hurtEntities
 * @javaSource ClientboundAddEntityMotionPacket.STREAM_CODEC
 */
export const AddEntityMotion = defineJavaPacket('Add Entity Velocity', 'play/clientbound/add_entity_motion', {
    entityId: varInt,
    impulse: lpVec3
});

/**
 * `Projectile Power` (clientbound): how hard a fireball or a wind charge accelerates each tick,
 * which the client moves it by between the server's updates.
 * @javaSource ClientboundProjectilePowerPacket.write
 */
export const ProjectilePower = defineJavaPacket('Projectile Power', 'play/clientbound/projectile_power', {
    entityId: varInt,
    power: double
});

/**
 * `Enter Combat` (clientbound): the client's own player is in combat, which the narrator reads.
 * @javaSource ClientboundPlayerCombatEnterPacket.STREAM_CODEC
 */
export const PlayerCombatEnter = defineJavaPacket('Enter Combat', 'play/clientbound/player_combat_enter', {});

/**
 * `End Combat` (clientbound): the client's own player left combat, after the ticks it lasted.
 * @javaSource ClientboundPlayerCombatEndPacket.write
 */
export const PlayerCombatEnd = defineJavaPacket('End Combat', 'play/clientbound/player_combat_end', {
    duration: varInt
});

/**
 * `Block Action` (clientbound): an event a block plays, such as a chest's lid opening, whose
 * action and parameter the block reads. The block is its id in the block registry, not a state.
 * @javaSource ClientboundBlockEventPacket.write
 */
export const BlockEvent = defineJavaPacket('Block Action', 'play/clientbound/block_event', {
    position: blockPosition,
    action: uint8,
    parameter: uint8,
    block: registryEntry((t) => t.BLOCKS, 'minecraft:block')
});

/**
 * `World Event` (clientbound): a numbered effect at a block, such as a block's break particles
 * and sound, with the data the effect reads. A global one is heard from anywhere.
 * @javaSource ClientboundLevelEventPacket.write
 */
export const LevelEvent = defineJavaPacket('World Event', 'play/clientbound/level_event', {
    event: int,
    position: blockPosition,
    data: int,
    global: bool
});

/**
 * The particle types that carry options after their id, such as a block particle's state, which
 * {@link particle} does not write.
 */
const PARTICLES_WITH_OPTIONS: ReadonlySet<string> = new Set([
    'minecraft:block',
    'minecraft:block_marker',
    'minecraft:geyser',
    'minecraft:geyser_base',
    'minecraft:geyser_poof',
    'minecraft:geyser_plume',
    'minecraft:dragon_breath',
    'minecraft:dust',
    'minecraft:dust_color_transition',
    'minecraft:effect',
    'minecraft:entity_effect',
    'minecraft:falling_dust',
    'minecraft:tinted_leaves',
    'minecraft:sculk_charge',
    'minecraft:flash',
    'minecraft:instant_effect',
    'minecraft:item',
    'minecraft:vibration',
    'minecraft:trail',
    'minecraft:shriek',
    'minecraft:dust_pillar',
    'minecraft:block_crumble',
    'minecraft:sulfur_cube_goo'
]);

/**
 * The particle types 26.4 gave options to, which 26.3 writes with none.
 * @javaSee ParticleTypes.CURRENT_DOWN
 * @javaSee ParticleTypes.BUBBLE_COLUMN_UP
 */
const PARTICLES_WITH_OPTIONS_SINCE_26_4: ReadonlySet<string> = new Set([
    'minecraft:current_down',
    'minecraft:bubble_column_up'
]);

/** Whether a particle type carries options in the release being encoded or decoded. */
const hasOptions = (type: string): boolean =>
    PARTICLES_WITH_OPTIONS.has(type) ||
    (PARTICLES_WITH_OPTIONS_SINCE_26_4.has(type) && SINCE_26_4.includedAt(javaWireVersion()));

/** The particle type registry's entries, by network id. */
const particleType = registryEntry((t) => t.PARTICLE_TYPES, 'minecraft:particle_type');

/**
 * `Particle`: a particle type by id, then its options. Only the types with no options are
 * written; one with options throws, as its options would be missing from the wire.
 * @javaSource ParticleTypes.STREAM_CODEC
 */
export const particle = custom<string>(
    'Particle',
    (s, type) => {
        if (hasOptions(type)) throw new ProtocolWireErrors.JavaParticleHasOptions({ type });
        particleType.write(s, type);
    },
    (s) => {
        const type = particleType.read(s);
        if (hasOptions(type)) throw new ProtocolWireErrors.JavaParticleHasOptions({ type });
        return type;
    }
);

/** How the client spreads a particle burst, by the ids of the packet's `RandomizationType`. */
export const JAVA_PARTICLE_RANDOMIZATIONS = ['default', 'alternative', 'alternative_with_speed'] as const;

/**
 * `Particle` (clientbound): a burst of particles about a point, spread by the distances and
 * moving up to the speeds given. A count of zero is one particle moving by the distances.
 * @javaSource ClientboundLevelParticlesPacket.STREAM_CODEC
 */
export const LevelParticles = defineJavaPacket('Particle', 'play/clientbound/level_particles', {
    particle,
    overrideLimiter: bool,
    alwaysShow: bool,
    x: double,
    y: double,
    z: double,
    xDist: float,
    yDist: float,
    zDist: float,
    xMaxSpeed: float,
    yMaxSpeed: float,
    zMaxSpeed: float,
    count: varInt,
    randomization: enumOf('Particle Randomization', JAVA_PARTICLE_RANDOMIZATIONS)
});

/**
 * `Block Entity Data` (clientbound): a block entity's data, such as a sign's text, as network NBT.
 * @javaSource ClientboundBlockEntityDataPacket.STREAM_CODEC
 */
export const BlockEntityData = defineJavaPacket('Block Entity Data', 'play/clientbound/block_entity_data', {
    position: blockPosition,
    type: registryEntry((t) => t.BLOCK_ENTITY_TYPES, 'minecraft:block_entity_type'),
    data: networkCompound
});

/** A vector of three doubles, as `Vec3.STREAM_CODEC` writes one. */
const vec3 = record({ x: double, y: double, z: double });

/**
 * One kind of particle an explosion throws off the blocks it breaks, how large and how fast, and
 * how often it is picked among the others.
 * @javaSource ExplosionParticleInfo.STREAM_CODEC
 */
const explosionParticle = record({ particle, scaling: float, speed: float, weight: varInt });

/**
 * What 26.3's `Explosion` writes for a part 26.4 lets the packet leave out: the particle and the
 * sound a small explosion makes, which `playSound` then keeps quiet.
 */
const EXPLOSION_FALLBACK_PARTICLE = 'minecraft:explosion';
const EXPLOSION_FALLBACK_SOUND = { id: 'minecraft:entity.generic.explode' };

/**
 * `Explosion` (clientbound): an explosion the client draws and hears.
 *
 * 26.3 sends the push it gave the client's own player, or null for none, and always a particle
 * and a sound, which it plays only when `playSound` is set. 26.4 sends the push as its own
 * packet, and an explosion with no particle or no sound leaves it out, so null here: 26.3 writes
 * a small explosion's in its place, unplayed.
 * @javaSource ClientboundExplodePacket.STREAM_CODEC
 */
export const Explode = defineJavaPacket('Explosion', 'play/clientbound/explode', {
    center: vec3,
    radius: float,
    blockCount: int,
    playerKnockback: gated(UNTIL_26_4, optional(vec3), null),
    explosionParticle: versioned<string | null>(
        [
            UNTIL_26_4,
            custom(
                'Particle',
                (s, type) => particle.write(s, type ?? EXPLOSION_FALLBACK_PARTICLE),
                (s) => particle.read(s)
            )
        ],
        [SINCE_26_4, optional(particle)]
    ),
    sound: versioned<JavaSoundEvent | null>(
        [
            UNTIL_26_4,
            custom(
                'Holder<SoundEvent>',
                (s, sound) => soundEvent.write(s, sound ?? EXPLOSION_FALLBACK_SOUND),
                (s) => soundEvent.read(s)
            )
        ],
        [SINCE_26_4, optional(soundEvent)]
    ),
    blockParticles: list(explosionParticle),
    playSound: gated(UNTIL_26_4, bool, false)
});

/**
 * `Add Transient Block` (clientbound): the block state a falling block came to rest as, which the
 * client draws at once so nothing flickers between the entity going and the block update coming.
 * @javaSource ClientboundAddTransientBlockPacket.write
 */
export const AddTransientBlock = defineJavaPacket('Add Transient Block', 'play/clientbound/add_transient_block', {
    position: blockPosition,
    state: varInt
});

/** One marker on a map: its type, where it sits in half-pixels from the center, its turn and a name. */
export interface JavaMapDecoration {
    readonly type: string;
    /** From -128 to 127, two to a pixel, from the left. */
    readonly x: number;
    /** From -128 to 127, two to a pixel, from the top. */
    readonly y: number;
    /** Sixteenths of a full turn, 0 to 15. */
    readonly rotation: number;
    readonly name: JavaText | null;
}

/**
 * A map marker on the wire.
 * @javaSource MapDecoration.STREAM_CODEC
 */
const mapDecoration = record({
    type: registryEntry((t) => t.MAP_DECORATION_TYPES, 'minecraft:map_decoration_type'),
    x: int8,
    y: int8,
    rotation: int8,
    name: optional(textComponent)
});

/** A rectangle of a map's pixels, each a packed map color id, row by row. */
export interface JavaMapPatch {
    readonly startX: number;
    readonly startY: number;
    readonly width: number;
    readonly height: number;
    readonly colors: Buffer;
}

/**
 * The changed pixels of a map: a width of 0 for none, or the width, height, corner and colors.
 * @javaSource MapItemSavedData$MapPatch.STREAM_CODEC
 */
const mapPatch = custom<JavaMapPatch | null>(
    'Map Patch',
    (s, patch) => {
        if (patch === null) {
            s.writeByte(0);
            return;
        }
        s.writeByte(patch.width);
        s.writeByte(patch.height);
        s.writeByte(patch.startX);
        s.writeByte(patch.startY);
        byteArray.write(s, patch.colors);
    },
    (s) => {
        const width = s.readByte();
        if (width === 0) return null;
        const height = s.readByte();
        const startX = s.readByte();
        const startY = s.readByte();
        return { startX, startY, width, height, colors: byteArray.read(s) };
    }
);

/**
 * `Map Data` (clientbound): a map's scale and lock, its markers when they changed, and the pixels
 * that changed. A client draws a map item whose `minecraft:map_id` names the map.
 * @javaSource ClientboundMapItemDataPacket.STREAM_CODEC
 */
export const MapItemData = defineJavaPacket('Map Data', 'play/clientbound/map_item_data', {
    mapId: varInt,
    scale: int8,
    locked: bool,
    decorations: optional(list(mapDecoration)),
    patch: mapPatch
});
