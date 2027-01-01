/**
 * The play phase: what a player in the world does. Each packet decodes into the intent a Bedrock
 * client's packet decodes into, run by the same handlers in the same input step, and a move goes
 * through the movement a Bedrock input applies
 * ([ADR 0027](../../../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md)).
 *
 * Each input is queued for the input step and the next packet is read at once, as a Bedrock
 * client's are: waiting a tick on each one let a lagging server fall further behind the client with
 * every packet.
 */
import { JavaChunkPace } from '../javaChunkPace';
import { Gametype, WindowTypes } from '@jsprismarine/minecraft';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    PlayerActionStatus,
    UpdateAttributes,
    Attack,
    BlockChangedAck,
    ChatCommand,
    ChatMessage,
    ChatAck,
    ChatCommandSigned,
    ChatSessionUpdate,
    ChangeGameMode,
    ChangeDifficultyServerbound,
    LockDifficulty,
    ClientCommand,
    ContainerButtonClick,
    ContainerSlotStateChanged,
    RenameItem,
    SelectBundleItem,
    SelectTrade,
    SetBeacon,
    ContainerClick,
    CustomClickAction,
    ContainerCloseServerbound,
    ClientCommandAction,
    CommandSuggestion,
    ConfirmTeleportation,
    EditBook,
    Interact,
    JavaCommandBlockFlag,
    JavaCommandBlockMode,
    JavaHand,
    JavaRecipeBookType,
    JavaStructureUpdateType,
    MOVE_ON_GROUND,
    MovePlayerPos,
    MovePlayerPosRot,
    MovePlayerRot,
    MovePlayerStatusOnly,
    PickItemFromBlock,
    PickItemFromEntity,
    PlayerAction,
    PlayerCommand,
    PlayerCommandAction,
    PlayerInput,
    MoveVehicleServerbound,
    PaddleBoat,
    PlayerAbilitiesServerbound,
    JavaAbilityFlag,
    PlayerInputFlag,
    PlayClientInformation,
    PlayDisconnect,
    PlayerLoaded,
    PlayPingRequest,
    PlayPongResponse,
    ChunkBatchReceived,
    ClientTickEnd,
    PlayServerboundPluginMessage,
    Punch,
    RecipeBookChangeSettings,
    PlaceRecipe,
    RecipeBookSeenRecipe,
    ServerboundKeepAlive,
    SetCarriedItem,
    SetCommandBlock,
    SetCommandMinecart,
    SignUpdate,
    JavaSignTextSlot,
    SetStructureBlock,
    SetCreativeModeSlot,
    SetGameRule,
    SeenAdvancements,
    JavaSeenAdvancementsAction,
    UseItem,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';

import { isAllowedChatCharacter } from '@jsprismarine/text/chatCharacters';
import type { TranslationKey } from '../../../chat/ConsoleText';
import { EYE_HEIGHT } from '../../../entity/playerEyes';
import type { CommandBlockModeName, Intent, IntentKind, RecipeBook } from '../../../input/Intent';
import type PlayerSession from '../../../player/PlayerSession';
import { javaLocaleOf, javaViewDistanceOf } from '../javaClientInformation';
import type { JavaConnection } from '../JavaConnection';
import type { JavaWorldHost } from '../JavaConnections';
import { hearPluginMessage } from '../javaPlay';
import { javaCreativeSlotIntentOf, javaHotbarIntentOf } from '../javaInventory';
import {
    isBlockStatus,
    javaBreakSpeedOf,
    javaDropIntentOf,
    javaMiningIntentOf,
    javaReleaseIntentOf,
    javaSwapHandsIntentOf,
    javaStabIntentOf
} from '../javaMining';
import { javaGameRuleOf } from '../javaGameRules';
import { gametypeOfJava, JavaPresenter } from '../JavaPresenter';
import { javaUseItemOnIntentOf } from '../javaUseItemOn';
import { javaRecipeDisplaysOf } from '../javaRecipeBook';
import { outOfTurn } from './loginHandlers';
import type { JavaContext, JavaPacketHandler } from './JavaPacketHandler';
import { javaHandler } from './JavaPacketHandler';

/** The recipe book each of vanilla's `RecipeBookType`s is. */
const RECIPE_BOOK_OF: ReadonlyMap<number, RecipeBook> = new Map([
    [JavaRecipeBookType.Crafting, 'crafting'],
    [JavaRecipeBookType.Furnace, 'furnace'],
    [JavaRecipeBookType.BlastFurnace, 'blastFurnace'],
    [JavaRecipeBookType.Smoker, 'smoker']
]);

/** The behavior family's name for each of vanilla's command block modes. */
const COMMAND_BLOCK_MODE_OF: ReadonlyMap<number, CommandBlockModeName> = new Map([
    [JavaCommandBlockMode.Redstone, 'impulse'],
    [JavaCommandBlockMode.Auto, 'repeat'],
    [JavaCommandBlockMode.Sequence, 'chain']
]);

/** Java's difficulties, peaceful to hard, which its difficulty ids wrap around. */
const JAVA_DIFFICULTIES = 4;

/** The hotbar's slots, which a Java book edit names; 40, the off hand, is no slot of the inventory's. */
const HOTBAR_SLOTS = 9;

/** The most pages vanilla's `Edit Book` codec takes. */
const MAX_JAVA_BOOK_PAGES = 100;

/**
 * Java's formatting codes, which a sign's lines lose before they are kept.
 * @javaSource ChatFormatting.STRIP_FORMATTING_PATTERN
 */
const FORMATTING_CODE = /§[0-9a-fk-or]/gi;

/** The action each of vanilla's structure block update types asks for, beside the settings every one carries. */
const STRUCTURE_OPERATION_OF: ReadonlyMap<number, string> = new Map([
    [JavaStructureUpdateType.SaveArea, 'save'],
    [JavaStructureUpdateType.LoadArea, 'load'],
    [JavaStructureUpdateType.ScanArea, 'scan']
]);

/**
 * The signatures a line's report of the messages its client saw names, from what the client was
 * sent, or undefined when the report does not fit.
 * @javaSee ServerGamePacketListenerImpl.unpackAndApplyLastSeen
 */
const acknowledge = (
    connection: JavaContext['connection'],
    { lastSeenOffset, acknowledged, checksum }: { lastSeenOffset: number; acknowledged: Buffer; checksum: number }
): Uint8Array[] | undefined =>
    connection.chat?.lastSeen.applyUpdate({ offset: lastSeenOffset, acknowledged, checksum });

/**
 * Tells a client in play why it is disconnected, in vanilla's words, and hangs up.
 * @param connection - The connection.
 * @param key - The reason's translation key.
 */
const hangUpWith = (connection: JavaConnection, key: TranslationKey): void => {
    connection.send(PlayDisconnect, { reason: { translate: key } });
    void connection.close();
};

/**
 * A command as the player typed it. The client sends it without its slash, so one whose name
 * starts with a slash of its own, such as `//set`, gets the first one back: the command manager
 * takes one off any line.
 */
const lineOf = (command: string): string => (command.startsWith('/') ? `/${command}` : command);

/**
 * Hangs up on a client whose chat line or command holds a character no chat box types, as
 * vanilla does.
 * @javaSee ServerGamePacketListenerImpl.isChatMessageIllegal
 * @returns Whether it hung up.
 */
const refusesIllegalChat = (connection: JavaConnection, text: string): boolean => {
    if (Array.from(text).every(isAllowedChatCharacter)) return false;
    hangUpWith(connection, 'multiplayer.disconnect.illegal_characters');
    return true;
};

/**
 * Whether every coordinate and angle of a move is a finite number. A NaN or an infinity would go
 * into the player's position and from there into every client that sees it.
 * @javaSee ServerGamePacketListenerImpl.containsInvalidValues
 */
const isFiniteMove = (...values: readonly number[]): boolean => values.every(Number.isFinite);

/** The player's session and world, which every packet of a player in the world needs. */
const inWorld = (
    { connection, services }: JavaContext,
    definition: JavaPacketDefinition
): { readonly session: PlayerSession; readonly world: JavaWorldHost } => {
    const { session } = connection;
    const { world } = services.options;
    if (session === undefined || world === undefined) throw outOfTurn(connection, definition);
    return { session, world };
};

/**
 * The Java recipe id a recipe book display id names, among the server's recipes as the client's
 * book numbers them.
 */
const recipeOfDisplay = (context: JavaContext, packet: JavaPacketDefinition, display: number): string | undefined =>
    javaRecipeDisplaysOf(
        inWorld(context, packet).session.getServer().getContent().recipes,
        context.connection.protocol.tables.ITEMS
    ).recipeOf(display);

/**
 * A handler that runs the intent a packet decodes into, if it decodes into one.
 * @param packet - The packet.
 * @param intentOf - The intent, or undefined for a packet the world does nothing with.
 * @returns The handler.
 */
const intentHandler = <D extends JavaPacketDefinition, K extends IntentKind>(
    packet: D,
    intentOf: (payload: JavaPayload<D>, context: JavaContext) => Intent<K> | undefined
): JavaPacketHandler =>
    javaHandler(packet, (payload, context) => {
        const { session, world } = inWorld(context, packet);
        const intent = intentOf(payload, context);
        if (intent !== undefined) context.connection.queue(world.players.intent(session, intent));
    }) as JavaPacketHandler;

/**
 * A handler of a block packet the client numbered, which the server answers with
 * `Acknowledge Block Change` once the intent it decoded into has applied. The input step applies
 * the intent and the same synchronous tick sends the blocks it changed (ADR 0015), so the answer
 * follows them, as vanilla's does. An answer before them would put the predicted block back on the
 * client's screen for a tick.
 */
const acknowledgedHandler = <D extends JavaPacketDefinition>(
    packet: D,
    of: (
        payload: JavaPayload<D>,
        session: PlayerSession,
        world: JavaWorldHost,
        connection: JavaConnection
    ) => { readonly intent: Intent<IntentKind> | undefined; readonly sequence: number | undefined }
): JavaPacketHandler =>
    javaHandler(packet, (payload, context) => {
        const { session, world } = inWorld(context, packet);
        const { connection } = context;
        const { intent, sequence } = of(payload, session, world, connection);
        const applied = intent === undefined ? Promise.resolve() : world.players.intent(session, intent);
        connection.queue(
            sequence === undefined ? applied : applied.then(() => connection.send(BlockChangedAck, { sequence }))
        );
    }) as JavaPacketHandler;

/**
 * One move packet, as the movement a Bedrock input reports; the session brings the chunks it moves
 * the player toward into view, as it does a Bedrock player's.
 * Each move packet carries part of the pose, and the rest is the last move's. A coordinate or an
 * angle that is not a finite number ends the connection before the pose takes it, as vanilla's
 * `handleMovePlayer` does.
 */
const moveHandler = <D extends JavaPacketDefinition>(
    packet: D,
    read: (payload: JavaPayload<D>) => {
        readonly position?: { readonly x: number; readonly y: number; readonly z: number };
        readonly rotation?: { readonly yaw: number; readonly pitch: number };
        readonly flags: number;
    }
): JavaPacketHandler =>
    javaHandler(packet, (payload, context) => {
        const { session, world } = inWorld(context, packet);
        const { connection } = context;
        const pose = connection.pose!;
        const { position, rotation, flags } = read(payload);
        if (
            !isFiniteMove(
                position?.x ?? 0,
                position?.y ?? 0,
                position?.z ?? 0,
                rotation?.yaw ?? 0,
                rotation?.pitch ?? 0
            )
        ) {
            hangUpWith(connection, 'multiplayer.disconnect.invalid_player_movement');
            return;
        }
        const wasOnGround = pose.onGround;
        const fromY = pose.y;
        if (position !== undefined) {
            pose.x = position.x;
            pose.y = position.y;
            pose.z = position.z;
        }
        if (rotation !== undefined) {
            pose.yaw = rotation.yaw;
            pose.pitch = rotation.pitch;
        }
        pose.onGround = (flags & MOVE_ON_GROUND) !== 0;
        const handledTeleport = connection.teleportHandled === true;
        connection.teleportHandled = false;
        const { players } = world;
        connection.queue(
            players.intent(session, {
                kind: 'move',
                position: { x: pose.x, y: pose.y + EYE_HEIGHT, z: pose.z },
                pitch: pose.pitch,
                yaw: pose.yaw,
                headYaw: pose.yaw,
                onGround: pose.onGround,
                handledTeleport
            })
        );
        // A Java client sends no jump of its own: a player that left the ground going up jumped.
        // @javaSee ServerGamePacketListenerImpl.handleMovePlayer
        if (wasOnGround && !pose.onGround && pose.y > fromY)
            connection.queue(players.intent(session, { kind: 'jump' }));
    }) as JavaPacketHandler;

/**
 * What a player in the world sends that the server reads. The rest, such as the client's tick end,
 * waits for the slices of `docs/plans/java-multiprotocol.md` that bring it.
 */
export const PLAY_HANDLERS: readonly JavaPacketHandler[] = [
    javaHandler(ServerboundKeepAlive, ({ id }, { connection }) => {
        connection.keepAlive?.answered(id);
    }),
    // The client's answer to a batch of chunks, and how many a tick it takes from now on.
    javaHandler(ChunkBatchReceived, ({ chunksPerTick }, { connection }) => {
        if (connection.session?.presenter.chunkWire.pace instanceof JavaChunkPace)
            connection.session.presenter.chunkWire.pace.acknowledged(chunksPerTick);
    }),
    // The client finished a tick, which the server times its movement checks by.
    intentHandler(ClientTickEnd, () => ({ kind: 'clientTickEnd' })),
    // The ping chart on the client's debug screen times this round trip.
    javaHandler(PlayPingRequest, (ping, { connection }) => connection.send(PlayPongResponse, ping)),
    javaHandler(PlayServerboundPluginMessage, (message, context) => hearPluginMessage(message, context)),
    // A dialog's button: the answer to the script form the dialog shows, as a Bedrock client's
    // `ModalFormResponse` decodes into. A click that answers no open form does nothing.
    intentHandler(CustomClickAction, ({ id, payload }, context) => {
        const { presenter } = inWorld(context, CustomClickAction).session;
        const answer = presenter instanceof JavaPresenter ? presenter.answerFormClick(id, payload) : undefined;
        return answer === undefined ? undefined : { kind: 'answerForm', ...answer };
    }),
    // A changed setting: the language a script reads, the parts of the skin everyone sees, and
    // the view distance, which the session grants as it grants a Bedrock client's radius request.
    // One changed while the player is still joining is kept for the join, which reads it once the
    // player is in the world.
    javaHandler(PlayClientInformation, (information, context) => {
        const before = context.connection.information;
        context.connection.information = information;
        if (context.connection.session === undefined) return;
        const { session, world } = inWorld(context, PlayClientInformation);
        if (information.language !== before?.language) {
            context.connection.queue(
                world.players.intent(session, { kind: 'setLocale', locale: javaLocaleOf(information.language) })
            );
        }
        if (information.modelCustomisation !== before?.modelCustomisation) {
            context.connection.queue(
                world.players.intent(session, { kind: 'setSkinParts', parts: information.modelCustomisation })
            );
        }
        // Against the last radius asked for rather than the session's, which an earlier request
        // still waiting for the input step has yet to change.
        const radius = javaViewDistanceOf(information.viewDistance, world.viewDistance());
        if (radius === context.connection.viewDistance) return;
        context.connection.viewDistance = radius;
        context.connection.queue(world.players.intent(session, { kind: 'setViewDistance', radius, maxRadius: 0 }));
    }),
    // The position the client accepted, which a respawn or a teleport moved it to, is where its
    // next move that leaves the position out starts from.
    javaHandler(ConfirmTeleportation, ({ x, y, z, yaw, pitch }, { connection }) => {
        connection.teleportHandled = true;
        if (connection.pose !== undefined) Object.assign(connection.pose, { x, y, z, yaw, pitch });
    }),
    // The client loaded the world around its player, which ends its join.
    intentHandler(PlayerLoaded, (_, { connection }) => {
        connection.loaded = true;
        return { kind: 'playerInitialized' };
    }),
    // A line the client signed carries its signature on, when the messages it says it saw fit what
    // it was sent; a report that does not is no signature to relay, and the line goes unsigned.
    // @javaSee ServerGamePacketListenerImpl.handleChat
    intentHandler(ChatMessage, (chat, { connection }) => {
        if (refusesIllegalChat(connection, chat.message)) return undefined;
        const seen = acknowledge(connection, chat);
        const link = chat.signature !== null && seen !== undefined ? connection.chat?.nextLink() : undefined;
        return chat.signature === null || seen === undefined || link === undefined
            ? { kind: 'chat', message: chat.message }
            : {
                  kind: 'chat',
                  message: chat.message,
                  signature: {
                      sessionId: link.sessionId,
                      index: link.index,
                      timestamp: chat.timestamp,
                      salt: chat.salt,
                      signature: chat.signature,
                      lastSeen: seen
                  }
              };
    }),
    intentHandler(ChatCommand, ({ command }, { connection }) =>
        refusesIllegalChat(connection, command) ? undefined : { kind: 'runCommand', command: lineOf(command) }
    ),
    // A command with message arguments, which the client signed. The command runs as any other;
    // only the messages it saw are kept, so its later lines stay in step.
    // @javaSee ServerGamePacketListenerImpl.handleSignedChatCommand
    intentHandler(ChatCommandSigned, (command, { connection }) => {
        if (refusesIllegalChat(connection, command.command)) return undefined;
        acknowledge(connection, command);
        return { kind: 'runCommand', command: lineOf(command.command) };
    }),
    // How far the client's window of seen messages moved.
    // @javaSee ServerGamePacketListenerImpl.handleChatAck
    javaHandler(ChatAck, ({ offset }, { connection, services }) => {
        if (connection.chat?.lastSeen.applyOffset(offset) === false)
            services.options.log.debug(
                `Java connection ${connection.transport.id} acknowledged ${offset} messages it was not sent`
            );
    }),
    // The chat session the client signs with from now on, shared with every Java client that
    // lists the player. A client that Mojang did not vouch for has no key the others can check,
    // as an offline server ignores its session.
    // @javaSee ServerGamePacketListenerImpl.handleChatSessionUpdate
    javaHandler(ChatSessionUpdate, ({ session: chat }, context) => {
        const { connection } = context;
        if (connection.chat?.enabled !== true || connection.verified !== true) return;
        const current = connection.chat.session;
        if (current !== undefined && chat.expiresAt < current.expiresAt) return;
        connection.chat.startSession(chat);
        const { session, world } = inWorld(context, ChatSessionUpdate);
        world.players.shareChatSession(session, chat);
    }),
    intentHandler(CommandSuggestion, ({ id, command }) => ({ kind: 'completeCommand', request: id, line: command })),
    moveHandler(MovePlayerPos, ({ x, y, z, flags }) => ({ position: { x, y, z }, flags })),
    moveHandler(MovePlayerPosRot, ({ x, y, z, yaw, pitch, flags }) => ({
        position: { x, y, z },
        rotation: { yaw, pitch },
        flags
    })),
    moveHandler(MovePlayerRot, ({ yaw, pitch, flags }) => ({ rotation: { yaw, pitch }, flags })),
    moveHandler(MovePlayerStatusOnly, ({ flags }) => ({ flags })),
    // The F3+F4 switcher's pick, which the handler applies only for a player who may run
    // `/gamemode`, as Bedrock's dropdown is.
    // @javaSee ServerGamePacketListenerImpl.handleChangeGameMode
    intentHandler(ChangeGameMode, ({ mode }) => ({ kind: 'changeGameMode', gamemode: gametypeOfJava(mode) })),
    // The options screen's difficulty, which the handler applies only for a player who may run
    // `/difficulty`. An id past the four wraps, as Java's `Difficulty.BY_ID` reads it.
    // @javaSee Difficulty.BY_ID
    intentHandler(ChangeDifficultyServerbound, ({ difficulty }) => ({
        kind: 'setDifficulty',
        difficulty: ((difficulty % JAVA_DIFFICULTIES) + JAVA_DIFFICULTIES) % JAVA_DIFFICULTIES
    })),
    // The options screen's difficulty lock, which the handler applies only for a player who may
    // run `/difficulty`.
    // @javaSee ServerGamePacketListenerImpl.handleLockDifficulty
    intentHandler(LockDifficulty, ({ locked }) => ({ kind: 'lockDifficulty', locked })),
    intentHandler(SetCarriedItem, ({ slot }) => javaHotbarIntentOf(slot)),
    intentHandler(SetCreativeModeSlot, (stack, { connection, services }) =>
        javaCreativeSlotIntentOf(stack, services.itemsOf(connection.protocol), services.options.customItems)
    ),
    // The death screen's button, the end of the credits, and the requests of the statistics and
    // game rules screens. The client sends the same respawn for the credits' end as for the death
    // screen's button, and vanilla tells them apart by whether the player has just won the game.
    intentHandler(ClientCommand, ({ action }, context) => {
        switch (action) {
            case ClientCommandAction.PerformRespawn:
                return inWorld(context, ClientCommand).session.pendingCreditsArrival() === undefined
                    ? { kind: 'pressRespawn' }
                    : { kind: 'finishCredits' };
            case ClientCommandAction.RequestStats:
                return { kind: 'requestStatistics' };
            case ClientCommandAction.RequestGameRuleValues:
                return { kind: 'requestGameRules' };
            default:
                return undefined;
        }
    }),
    // The close of a screen, which the server answers by emptying what it left behind.
    intentHandler(ContainerCloseServerbound, ({ window }, context) => {
        const open = inWorld(context, ContainerCloseServerbound).session.getOpenBlockContainer();
        return {
            kind: 'closeContainer',
            window,
            containerType: open?.windowId === window ? open.screen : WindowTypes.INVENTORY
        };
    }),
    // A click on a window's slot, which the server works out the moves of.
    intentHandler(ContainerClick, ({ window, slot, button, input }) => ({
        kind: 'clickContainer',
        window,
        slot,
        button,
        input
    })),
    // The offer picked on an open trade screen.
    intentHandler(SelectTrade, ({ item }) => ({ kind: 'selectTrade', index: item })),
    // The name typed into an open anvil's field.
    intentHandler(RenameItem, ({ name }) => ({ kind: 'renameItem', name })),
    // The effects chosen on an open beacon's screen.
    intentHandler(SetBeacon, ({ primary, secondary }) => ({ kind: 'setBeaconEffects', primary, secondary })),
    // A press of one of a window's buttons, such as an enchanting table's rows.
    intentHandler(ContainerButtonClick, ({ window, button }) => ({ kind: 'pressContainerButton', window, button })),
    // The stack picked in a bundle's tooltip. Vanilla refuses an index below -1 as it reads the
    // packet, and the server drops it.
    intentHandler(SelectBundleItem, ({ slot, index }) =>
        index >= -1 ? { kind: 'selectBundleItem', slot, index } : undefined
    ),
    // A tab the advancements screen opened. Closing the screen changes nothing.
    intentHandler(SeenAdvancements, ({ seen }) =>
        seen.action === JavaSeenAdvancementsAction.OpenedTab
            ? { kind: 'selectAdvancementsTab', tab: seen.tab }
            : undefined
    ),
    // The rules the game rules screen changed. A value the rule's type does not read is no
    // change, as vanilla drops it.
    intentHandler(SetGameRule, ({ entries }) => ({
        kind: 'setGameRules',
        rules: entries.flatMap(({ rule, value }) => {
            const read = javaGameRuleOf(rule, value);
            return read === undefined ? [] : [read];
        })
    })),
    // Sprinting starts and stops by command; getting out of bed and starting a glide are ones too.
    // A Java client never says it stopped gliding: the server ends the glide itself, as Java's
    // `LivingEntity.updateFallFlying` does. A riding jump and a ridden mount's inventory go to
    // the mount the player rides.
    intentHandler(PlayerCommand, ({ action, data }) => {
        switch (action) {
            case PlayerCommandAction.StartSprinting:
                return { kind: 'setSprinting', sprinting: true };
            case PlayerCommandAction.StopSprinting:
                return { kind: 'setSprinting', sprinting: false };
            case PlayerCommandAction.StopSleeping:
                return { kind: 'leaveBed' };
            case PlayerCommandAction.StartFallFlying:
                return { kind: 'setGliding', gliding: true };
            // The jump strength, which the mount's handler turns down at zero, as vanilla does.
            case PlayerCommandAction.StartRidingJump:
                return { kind: 'startRidingJump', strength: data };
            case PlayerCommandAction.StopRidingJump:
                return { kind: 'stopRidingJump' };
            case PlayerCommandAction.OpenInventory:
                return { kind: 'openMountInventory' };
            default:
                return undefined;
        }
    }),
    // The held keys, each time they change: the jump and sneak buttons scripts hear of, the sneak
    // itself, which a Java client says only here, and the movement keys a minecart reads.
    javaHandler(PlayerInput, ({ flags }, context) => {
        const { session, world } = inWorld(context, PlayerInput);
        const sneak = (flags & PlayerInputFlag.Shift) !== 0;
        const { connection } = context;
        connection.queue(
            world.players.intent(session, { kind: 'holdButtons', jump: (flags & PlayerInputFlag.Jump) !== 0, sneak })
        );
        connection.queue(world.players.intent(session, { kind: 'setSneaking', sneaking: sneak }));
        connection.queue(
            world.players.intent(session, {
                kind: 'holdMoveKeys',
                forward: (flags & PlayerInputFlag.Forward) !== 0,
                backward: (flags & PlayerInputFlag.Backward) !== 0,
                left: (flags & PlayerInputFlag.Left) !== 0,
                right: (flags & PlayerInputFlag.Right) !== 0
            })
        );
    }),
    // Where the client moved the vehicle its player steers; the handler checks that it steers it.
    // A coordinate or an angle that is not a finite number ends the connection, as vanilla's
    // `handleMoveVehicle` does.
    intentHandler(MoveVehicleServerbound, ({ x, y, z, yaw, pitch, onGround }, { connection }) => {
        if (!isFiniteMove(x, y, z, yaw, pitch)) {
            hangUpWith(connection, 'multiplayer.disconnect.invalid_vehicle_movement');
            return undefined;
        }
        return { kind: 'moveVehicle', position: { x, y, z }, yaw, pitch, onGround };
    }),
    // The paddles the player rows its boat with.
    intentHandler(PaddleBoat, ({ left, right }) => ({ kind: 'paddleBoat', left, right })),
    // A double tap of jump that starts or stops flying, which the handler allows only for a
    // player who may fly, as vanilla's `handlePlayerAbilities` does.
    intentHandler(PlayerAbilitiesServerbound, ({ flags }) => ({
        kind: 'setFlying',
        flying: (flags & JavaAbilityFlag.Flying) !== 0
    })),
    // A middle click. Java's entity ids are the server's runtime ids.
    intentHandler(PickItemFromBlock, ({ position, includeData }) => ({
        kind: 'pickBlock',
        position,
        withData: includeData
    })),
    intentHandler(PickItemFromEntity, ({ entityId, includeData }) => ({
        kind: 'pickEntity',
        target: BigInt(entityId),
        withData: includeData
    })),
    // A use at nothing. As with a use on a block, a Java client sends the off hand's only when the
    // main hand's did nothing, and the server uses what the main hand holds either way.
    acknowledgedHandler(UseItem, ({ hand, sequence }) => ({
        intent: hand === JavaHand.Main ? { kind: 'useItem', held: false } : undefined,
        sequence
    })),
    intentHandler(Attack, ({ entityId }) => ({ kind: 'attackEntity', target: BigInt(entityId) })),
    // A swing of the main hand, which the client sends with every left click, whether or not it
    // hit anything. It names no cause, so the swing carries none.
    // @javaSee ServerGamePacketListenerImpl.handlePunch
    intentHandler(Punch, () => ({ kind: 'animate', animation: 'swing', data: 0, swingSource: null })),
    // The off hand's interaction follows the main hand's that did nothing, as a use's does.
    intentHandler(Interact, ({ entityId, hand }) =>
        hand === JavaHand.Main ? { kind: 'interactEntity', target: BigInt(entityId) } : undefined
    ),
    // A recipe book opened, closed or filtered. An ordinal past the four books is no book.
    intentHandler(RecipeBookChangeSettings, ({ bookType, isOpen, isFiltering }) => {
        const book = RECIPE_BOOK_OF.get(bookType);
        return book === undefined ? undefined : { kind: 'setRecipeBook', book, open: isOpen, filtering: isFiltering };
    }),
    // A click on a recipe in a window's book, and a look at a highlighted one, each naming the
    // recipe by its display's id. An id past the server's displays names no recipe.
    intentHandler(PlaceRecipe, ({ window, recipe, useMaxItems }, context) => {
        const id = recipeOfDisplay(context, PlaceRecipe, recipe);
        return id === undefined ? undefined : { kind: 'placeRecipe', window, recipe: id, useMaxItems };
    }),
    intentHandler(RecipeBookSeenRecipe, ({ recipe }, context) => {
        const id = recipeOfDisplay(context, RecipeBookSeenRecipe, recipe);
        return id === undefined ? undefined : { kind: 'seeRecipe', recipe: id };
    }),
    // The whole book, signed when it carries a title. An off-hand book, slot 40, is not one the
    // server's inventory holds, and more pages than vanilla's codec takes is no client's.
    intentHandler(EditBook, ({ slot, pages, title }) =>
        slot >= 0 && slot < HOTBAR_SLOTS && pages.length <= MAX_JAVA_BOOK_PAGES
            ? { kind: 'editBook', slot, edit: { kind: 'setPages', pages, title } }
            : undefined
    ),
    // A Java screen sends no name, tick delay or first-tick setting, so the block keeps its own.
    intentHandler(SetCommandBlock, ({ position, command, mode, flags }) => {
        const named = COMMAND_BLOCK_MODE_OF.get(mode);
        return named === undefined
            ? undefined
            : {
                  kind: 'editCommandBlock',
                  position,
                  mode: named,
                  conditional: (flags & JavaCommandBlockFlag.Conditional) !== 0,
                  needsRedstone: (flags & JavaCommandBlockFlag.Automatic) === 0,
                  command,
                  trackOutput: (flags & JavaCommandBlockFlag.TrackOutput) !== 0
              };
    }),
    // One face of a sign, its lines without their formatting codes. An id past the two faces is
    // the back, as vanilla's `SignTextSlot.BY_ID` reads it.
    // @javaSee ServerGamePacketListenerImpl.handleSignUpdate
    intentHandler(SignUpdate, ({ position, lines, slot }) => {
        const text = lines.map((line) => line.replaceAll(FORMATTING_CODE, '')).join('\n');
        return slot === JavaSignTextSlot.Front
            ? { kind: 'editSign', position, front: text }
            : { kind: 'editSign', position, back: text };
    }),
    intentHandler(SetCommandMinecart, ({ entityId, command, trackOutput }) => ({
        kind: 'editCommandMinecart',
        target: BigInt(entityId),
        command,
        trackOutput
    })),
    // Every update stores the screen's settings, and a save, a load or a scan then acts on the
    // area, as vanilla's `handleSetStructureBlock` does.
    javaHandler(SetStructureBlock, ({ position, name, updateType }, context) => {
        const { session, world } = inWorld(context, SetStructureBlock);
        const { connection } = context;
        connection.queue(world.players.intent(session, { kind: 'editStructureBlock', position, structure: name }));
        const operation = STRUCTURE_OPERATION_OF.get(updateType);
        if (operation !== undefined) {
            connection.queue(
                world.players.intent(session, { kind: 'useStructureBlock', position, structure: name, operation })
            );
        }
    }),
    acknowledgedHandler(UseItemOn, (use) => ({ intent: javaUseItemOnIntentOf(use), sequence: use.sequence })),
    acknowledgedHandler(PlayerAction, (action, session, world, connection) => {
        const { gamemode } = session.getPlayer();
        // A borrowed state breaks as the block it borrows on the client, so the client's own
        // mining stops while its player mines one, and starts again on any other block.
        const borrowed =
            action.status === PlayerActionStatus.StartDestroyBlock &&
            gamemode !== Gametype.CREATIVE &&
            world.players.borrowsAt(session, action.position);
        if (isBlockStatus(action.status) && borrowed !== (connection.miningStopped ?? false)) {
            connection.miningStopped = borrowed;
            connection.send(UpdateAttributes, javaBreakSpeedOf(Number(session.getRuntimeId()), borrowed));
        }
        return {
            intent:
                javaMiningIntentOf(action, gamemode, borrowed) ??
                javaDropIntentOf(action.status) ??
                javaReleaseIntentOf(action.status) ??
                javaSwapHandsIntentOf(action.status) ??
                javaStabIntentOf(action.status),
            // Only the block statuses are numbered for an answer, whether the server acted on them or not.
            sequence: isBlockStatus(action.status) ? action.sequence : undefined
        };
    }),
    // A slot of the open crafter turned off or on. The packet names the crafter by its window, so a
    // window that is not the open crafter's toggles nothing.
    // @javaSee ServerGamePacketListenerImpl.handleContainerSlotStateChanged
    intentHandler(ContainerSlotStateChanged, ({ slot, window, enabled }, context) => {
        const open = inWorld(context, ContainerSlotStateChanged).session.getOpenBlockContainer();
        if (open?.windowId !== window || open.screen !== WindowTypes.CRAFTER) return undefined;
        const { position } = open;
        return {
            kind: 'toggleCrafterSlot',
            position: { x: position.getX(), y: position.getY(), z: position.getZ() },
            slot,
            disabled: !enabled
        };
    })
];
