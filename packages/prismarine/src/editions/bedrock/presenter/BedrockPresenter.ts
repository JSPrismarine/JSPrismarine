import type { TextComponent } from '@jsprismarine/text/component';
import { toBedrockText, toRawMessage } from '@jsprismarine/text/bedrock';
import type { Weather } from '@jsprismarine/engine-systems';
import { BEDROCK_ACHIEVEMENTS } from '../bedrockAchievements';
import { bedrockStackAnswers } from '../stackAnswers';
import SyncWorldClocksPacket from '@jsprismarine/protocol/bedrock/packet/SyncWorldClocksPacket';
import StopSoundPacket from '@jsprismarine/protocol/bedrock/packet/StopSoundPacket';
import PlayerSkinPacket from '@jsprismarine/protocol/bedrock/packet/PlayerSkinPacket';
import ClientboundMapItemDataPacket from '@jsprismarine/protocol/bedrock/packet/ClientboundMapItemDataPacket';
import EmoteListPacket from '@jsprismarine/protocol/bedrock/packet/EmoteListPacket';
import { mapItemDataOf } from '../mapItemData';
import { worldClockSyncOf } from '../worldClock';
import ContainerSetDataPacket from '@jsprismarine/protocol/bedrock/packet/ContainerSetDataPacket';
import PlayerStartItemCooldownPacket from '@jsprismarine/protocol/bedrock/packet/PlayerStartItemCooldownPacket';
import PlayerEnchantOptionsPacket from '@jsprismarine/protocol/bedrock/packet/PlayerEnchantOptionsPacket';
import PlayerHotbarPacket from '@jsprismarine/protocol/bedrock/packet/PlayerHotbarPacket';
import UpdateTradePacket from '@jsprismarine/protocol/bedrock/packet/UpdateTradePacket';
import { AwardAchievementPacket, UpdateEquipPacket } from '@jsprismarine/protocol';
import { blockSlotName, clientSlotOrder, mountWindowOrder } from '../../../inventory/containerSlots';
import type { OpenBlockContainer } from '../../../player/PlayerSession';
import { deathAnimationPacket } from '../deathAnimation';
import { tradeOffersPayload } from '../tradeOffers';
import { mountEquipPayload } from '../mountEquip';
import type { ProtocolContext } from '@jsprismarine/protocol';
import { ContainerUiId } from '@jsprismarine/minecraft';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import ContainerOpenPacket from '@jsprismarine/protocol/bedrock/packet/ContainerOpenPacket';
import InventoryContentPacket from '@jsprismarine/protocol/bedrock/packet/InventoryContentPacket';
import InventorySlotPacket from '@jsprismarine/protocol/bedrock/packet/InventorySlotPacket';
import MobEquipmentPacket from '@jsprismarine/protocol/bedrock/packet/MobEquipmentPacket';
import VirtualContainerOpenPacket from '@jsprismarine/protocol/bedrock/packet/VirtualContainerOpenPacket';
import type HumanInventory from '../../../inventory/HumanInventory';
import { WindowIds } from '../../../inventory/WindowIds';
import { WindowTypes } from '../../../inventory/WindowTypes';
import type { Item } from '../../../item/Item';
import { wireStackOf } from '../wireStack';
import AvailableCommandsPacket from '@jsprismarine/protocol/bedrock/packet/AvailableCommandsPacket';
import ShowCreditsPacket, { CreditsState } from '@jsprismarine/protocol/bedrock/packet/ShowCreditsPacket';
import { CommandEnum } from '@jsprismarine/protocol/bedrock/wire/structures/CommandEnum';
import { commandDataOf, commandNameEnumOf } from '../../../command/availableCommands';
import { PLAYER_SOFT_ENUM } from '../../../command/jsprismarineCommands';
import type { BedrockChunkWire } from '../BedrockChunkWire';
import { rendersMinecraftCodesLiterally, stripMinecraftCodes } from '../../../utils/minecraftFormatting';
import { armorPackets } from '../../../network/replica/firstSight';
import { Vector3 } from '@jsprismarine/math';
import { Dimension, PlayerRespawnState } from '@jsprismarine/minecraft';
import { PlayerActionType, PlayStatus, PlayStatusPacket, SetHealthPacket } from '@jsprismarine/protocol';
import ChangeDimensionPacket from '@jsprismarine/protocol/bedrock/packet/ChangeDimensionPacket';
import PlayerActionPacket from '@jsprismarine/protocol/bedrock/packet/PlayerActionPacket';
import ActorEventPacket, { ActorEvent } from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';
import DeathInfoPacket from '@jsprismarine/protocol/bedrock/packet/DeathInfoPacket';
import GameRulesChangedPacket from '@jsprismarine/protocol/bedrock/packet/GameRulesChangedPacket';
import RespawnPacket from '@jsprismarine/protocol/bedrock/packet/RespawnPacket';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import MovementEffectPacket, { MovementEffectType } from '@jsprismarine/protocol/bedrock/packet/MovementEffectPacket';
import SetActorMotionPacket from '@jsprismarine/protocol/bedrock/packet/SetActorMotionPacket';
import UpdateAttributesPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAttributesPacket';
import type { Attribute } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { GameRule } from '@jsprismarine/protocol/bedrock/wire/structures/GameRule';
import type { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import type { Difficulty } from '@jsprismarine/minecraft';
import { Gametype } from '@jsprismarine/minecraft';
import {
    CommandOutputPacket,
    CommandOutputType,
    PositionMode,
    TakeItemActorPacket,
    TextPacketType
} from '@jsprismarine/protocol';
import CommandOriginData from '@jsprismarine/protocol/bedrock/wire/structures/CommandOriginData';
import CommandOriginType from '@jsprismarine/protocol/bedrock/wire/structures/CommandOriginType';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import ContainerClosePacket from '@jsprismarine/protocol/bedrock/packet/ContainerClosePacket';
import SetDifficultyPacket from '@jsprismarine/protocol/bedrock/packet/SetDifficultyPacket';
import SetSpawnPositionPacket, {
    SpawnPositionType
} from '@jsprismarine/protocol/bedrock/packet/SetSpawnPositionPacket';
import MovePlayerPacket from '@jsprismarine/protocol/bedrock/packet/MovePlayerPacket';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import RemoveActorPacket from '@jsprismarine/protocol/bedrock/packet/RemoveActorPacket';
import SetActorLinkPacket from '@jsprismarine/protocol/bedrock/packet/SetActorLinkPacket';
import SetDefaultGameTypePacket from '@jsprismarine/protocol/bedrock/packet/SetDefaultGameTypePacket';
import SetPlayerGameTypePacket from '@jsprismarine/protocol/bedrock/packet/SetPlayerGameTypePacket';
import AnimatePacket, { AnimateAction } from '@jsprismarine/protocol/bedrock/packet/AnimatePacket';
import TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import TransferPacket from '@jsprismarine/protocol/bedrock/packet/TransferPacket';
import ModalFormRequestPacket from '@jsprismarine/protocol/bedrock/packet/ModalFormRequestPacket';
import ClientboundCloseFormPacket from '@jsprismarine/protocol/bedrock/packet/ClientboundCloseFormPacket';
import UpdateAdventureSettingsPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAdventureSettingsPacket';
import UpdatePlayerGameTypePacket from '@jsprismarine/protocol/bedrock/packet/UpdatePlayerGameTypePacket';
import UnlockedRecipesPacket, {
    UnlockedRecipesType
} from '@jsprismarine/protocol/bedrock/packet/UnlockedRecipesPacket';

import type ClientConnection from '../../../network/ClientConnection';
import type PlayerSession from '../../../player/PlayerSession';
import type { ShownEntity } from '../../../world/ShownActor';
import type { ListedPlayer } from '../../../network/playerListEntry';
import type { AbilityTarget } from '../../../network/replica/firstSight';
import { abilitiesPacket, statusEffectPacket } from '../../../network/replica/firstSight';
import { shownWithEffects } from '../../../entity/movementEffects';
import type { StatusEffect, StatusEffectChange } from '../../../entity/StatusEffect';
import { riderLinkChanges } from './riderLinks';
import { bossEventOf } from './bedrockBossBar';
import { ClientOnlyActors } from './clientOnlyActors';
import { displaySlotPacketsOf, removeObjectivePacketOf, scorePacketOf } from './bedrockScoreboard';
import { titlePacketOf } from './bedrockTitle';
import { weatherPacketsOf } from './bedrockWeather';
import { commandTelemetryOf, killTelemetryOf } from './bedrockTelemetry';
import { playerListAddOf } from './bedrockPlayerList';
import { enchantOptionsOf } from './enchantOptions';
import type {
    BossBarChange,
    MessageKind,
    MoveMode,
    RecipeBookChange,
    ReportedKill,
    SessionPresenter,
    ShownActorData,
    ShownAdvancementMade,
    ShownBossBar,
    ShownOwnPosition,
    ShownContainer,
    ShownEnchantOffer,
    ShownInventory,
    ShownDeath,
    ShownMessage,
    ShownPlayerEvent,
    ShownSkin,
    ShownMapData,
    ShownMove,
    ShownMovement,
    ShownObjective,
    ShownCommands,
    CommandOutcome,
    ShownRespawnPoint,
    ShownScore,
    ShownTime,
    ShownTitle,
    ShownWorldChange,
    ShownWorldSpawn,
    WorldChangeShown,
    StackAnswers,
    ShownVehiclePose,
    ShownBiomeChunk
} from '../../../player/presenter/SessionPresenter';

/**
 * The `Text` type that shows each kind of message. `rawText` is `TextObject`, the one type whose
 * message the client parses as a JSON text object.
 */
const TEXT_TYPE: Readonly<Record<MessageKind, TextPacketType>> = {
    raw: TextPacketType.Raw,
    chat: TextPacketType.Chat,
    translation: TextPacketType.Translate,
    system: TextPacketType.SystemMessage,
    announcement: TextPacketType.Announcement,
    whisper: TextPacketType.Whisper,
    rawText: TextPacketType.TextObject,
    packLine: TextPacketType.Raw
};

/** Bedrock's translation key for each thing a bed tells a player, by Java's key for it. */
const BEDROCK_BED_KEYS: ReadonlyMap<string, string> = new Map([
    ['block.minecraft.bed.too_far_away', 'tile.bed.tooFar'],
    ['block.minecraft.bed.obstructed', 'tile.bed.obstructed'],
    ['block.minecraft.bed.not_safe', 'tile.bed.notSafe'],
    ['block.minecraft.bed.occupied', 'tile.bed.occupied'],
    ['block.minecraft.bed.no_sleep', 'tile.bed.noSleep'],
    ['block.minecraft.set_spawn', 'tile.bed.respawnSet']
]);

/**
 * A line a bed tells a Bedrock player: a gray `rawtext` object around its translation, as Bedrock
 * Dedicated Server sends it, down to the line break after the object.
 * @bdsSee sleep-through-night
 * @bdsSee bed-by-day
 */
const bedNoticePacket = (javaKey: string): TextPacket =>
    new TextPacket({
        type: TextPacketType.TextObject,
        needsTranslation: false,
        sourceName: '',
        message: `${JSON.stringify({ rawtext: [{ text: '§7' }, { translate: BEDROCK_BED_KEYS.get(javaKey) ?? javaKey }] })}\n`,
        parameters: [],
        xuid: '',
        platformChatId: '',
        filtered: ''
    });

/** The `MovePlayer` mode for each kind of movement. */
const POSITION_MODE: Readonly<Record<MoveMode, PositionMode>> = {
    normal: PositionMode.Normal,
    respawn: PositionMode.Respawn,
    teleport: PositionMode.Teleport,
    headRotation: PositionMode.OnlyHeadRot
};

/** The part of a connection a presenter sends through. */
export type PresenterConnection = Pick<ClientConnection, 'sendDataPacket'>;

/**
 * The `CraftingDataPacket` entries a Java recipe unlocks in the client's book. A recipe with none
 * is not in the book. Without one, a recipe is named by its own id, which is the id its entry
 * goes out under unless it is a transmute.
 */
export type RecipeBookEntries = (recipe: string) => readonly string[];

const UNLOCKED_RECIPES_TYPE = {
    initial: UnlockedRecipesType.INITIALLY_UNLOCKED_RECIPES,
    unlocked: UnlockedRecipesType.NEWLY_UNLOCKED_RECIPES,
    locked: UnlockedRecipesType.REMOVE_UNLOCKED_RECIPES
} as const;

/**
 * The session state Bedrock's packets carry beside what the contract hands a presenter: who the
 * player is, as a packet about the player names it, and the client's last input tick, which such
 * a packet stamps so the client rewinds to it.
 */
export interface BedrockSessionState {
    /** The player's runtime id. */
    readonly runtimeId: bigint;
    /** The tick of the last `PlayerAuthInput` the session handled; see `PlayerSession.recordInputTick`. */
    lastInputTick(): bigint;
    /** The client's platform, for decisions that depend on what the client can render. */
    deviceOs?(): number | undefined;
    /**
     * The player's own slots, in which Bedrock names each stack by a network id the server assigns
     * on the inventory, the codec context the stacks are written in, and the equipment the
     * player is shown wearing. Absent for a presenter built without a session, which shows no
     * inventory.
     */
    readonly inventory?: BedrockInventoryState;
    /** The loading screens the session waits on. Absent for a presenter built without a session. */
    readonly loadingScreens?: BedrockLoadingScreens;
    /** How the client is sent chunks. Absent for a presenter built without a session. */
    readonly chunks?: BedrockChunkWire;
    /**
     * Queues chunks the client holds to be sent again, through the session's chunk view. Absent
     * for a presenter built without a session.
     */
    resendChunks?(chunks: readonly { readonly x: number; readonly z: number }[]): void;
}

/** The loading screens a Bedrock client shows through a change of dimension. */
export interface BedrockLoadingScreens {
    /** Hands out the `Loading Screen Id` of a screen about to open, which the session waits on. */
    begin(): number;
}

/** What a Bedrock presenter reads to show the player its own slots. */
export interface BedrockInventoryState {
    /** The player's inventory. */
    inventory(): HumanInventory;
    /** The context the client's codec writes item stacks in. */
    codecContext(): StackContext;
    /** What the player wears and holds in the off hand, as `MobArmorEquipment` shows it. */
    equipment(): ShownArmor;
    /**
     * Opens a window of `containerType` for the client, which the session records beside the
     * windows its blocks open, and returns its id.
     */
    openWindow(containerType: number): number;
}

/** The `Full Container Name` the pinned servers write in every window's contents. */
const NO_CONTAINER_NAME = 0;

/** The block position a `PlayerActionPacket` carries when the action has no block. */
const NO_BLOCK = { x: 0, y: 0, z: 0 };

/** The context an item stack is written in. */
type StackContext = ProtocolContext;

/** A wearer's equipment, as `armorPackets` reads it. */
type ShownArmor = Parameters<typeof armorPackets>[1];

/** How many more times a chest's contents follow the player's windows. @bdsSee open-chest */
const CHEST_CONTENT_REPEATS = 2;

/** A session with no player yet, as a presenter built before one has an id. */
const NO_SESSION: BedrockSessionState = { runtimeId: 0n, lastInputTick: () => 0n };

/** One of the player's own slots as the wire carries it, under the id the client names the stack by. */
const ownSlotDescriptor = (item: Item | null, context: StackContext) =>
    wireStackOf(item).toStackDescriptor(context, item !== null && item.stackNetworkId > 0 ? item.stackNetworkId : null);

/**
 * The window and the container name a client numbers each of its player's own slots by, for the
 * containers it always has open. The ender chest is sent when one is opened, and the crafting
 * grid is emptied when its screen closes, so neither is here.
 */
const OWN_SLOT_WINDOWS: Readonly<Record<ShownContainer, { readonly windowId: number; readonly containerId: number }>> =
    {
        inventory: { windowId: WindowIds.INVENTORY, containerId: ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY },
        armor: { windowId: WindowIds.ARMOR, containerId: ContainerUiId.ARMOR_CONTAINER },
        offhand: { windowId: WindowIds.OFFHAND, containerId: ContainerUiId.OFFHAND },
        cursor: { windowId: WindowIds.PLAYER_ONLY_UI, containerId: ContainerUiId.CURSOR }
    };

/**
 * How many slots window 120, the player's armor, holds when a screen opens: the four armor pieces
 * and one more, at every protocol.
 * @bdsSee open-chest
 */
const ARMOR_WINDOW_SLOTS = 5;

/**
 * How many slots window 124, the player's own UI with the cursor at slot 0, holds when a screen
 * opens: 54 at protocol 2193, and 57 from protocol 2225 on.
 * @bdsSee open-crafting-table
 */
const playerUiSlotsAt = (protocolVersion: number): number => (protocolVersion >= 2225 ? 57 : 54);

/** `items` written as a window's contents, padded with empty slots to `slots`. */
const windowContents = (items: readonly (Item | null)[], slots: number, context: StackContext) =>
    Array.from({ length: Math.max(slots, items.length) }, (_, slot) => ownSlotDescriptor(items[slot] ?? null, context));

/** The outbound contract in Bedrock packets, over one client's connection. */
export class BedrockPresenter implements SessionPresenter {
    public readonly edition = 'bedrock';
    private readonly connection: PresenterConnection;
    private readonly bookEntries: RecipeBookEntries;
    private readonly state: BedrockSessionState;
    /** The riders this client was last shown on each vehicle, in seat order. */
    private readonly shownRiders = new Map<bigint, readonly bigint[]>();
    /** The actors this client is shown that no world holds; see `clientOnlyActors.ts`. */
    private readonly clientOnlyActors: ClientOnlyActors;
    /** Each boss bar on screen by the actor the client binds it to, which a `Query` names. */
    private readonly bossBarsByActor = new Map<bigint, number>();
    /**
     * Each boss bar that belongs to no entity, by bar id: the client-only actor it is bound to,
     * and the bar as it was last shown, which goes again when the actor is shown again.
     */
    private readonly standInBossBars = new Map<number, { readonly actor: bigint; bar: ShownBossBar }>();
    /** The window a mount's screen is open as, which closes with a type of its own. */
    private mountWindow: number | undefined;

    /** The next `Session Id` to hand a `VirtualContainerOpenPacket`, which the close names back. */
    private nextVirtualContainerSession = 1n;

    /**
     * @param connection - The connection the session's client is on.
     * @param bookEntries - The book entries of each recipe; see {@link RecipeBookEntries}.
     * @param state - The session state the packets about the player carry.
     */
    public constructor(
        connection: PresenterConnection,
        bookEntries: RecipeBookEntries = (recipe) => [recipe],
        state: BedrockSessionState = NO_SESSION
    ) {
        this.connection = connection;
        this.bookEntries = bookEntries;
        this.state = state;
        this.clientOnlyActors = new ClientOnlyActors(connection);
    }

    /**
     * The `PlayerInputTick` a packet about `runtimeId` carries: the client's last input tick for
     * its own player, and zero for anything else, as the docs ask.
     */
    private inputTickFor(runtimeId: bigint): bigint {
        return runtimeId === this.state.runtimeId ? this.state.lastInputTick() : 0n;
    }

    /** The session's inventory state, which a presenter built without a session lacks. */
    private inventoryState(): BedrockInventoryState {
        const state = this.state.inventory;
        if (state === undefined) throw new PrismarineNetworkErrors.PresenterHasNoSession();
        return state;
    }

    /**
     * Sends the player's own slots under `windowId`: the inventory, the hand it holds, the
     * armor, which is a window of its own, and the off hand under window 119. Every stack goes
     * out with the id the client will name it by in its requests. The armor's `Full Container
     * Name` has to say armor: the packet defaults to the player's combined hotbar and inventory,
     * which named the wrong container for window 120, and a player would open their screen to
     * four empty slots. The off hand goes out as one slot with no container name, the same
     * window {@link sendOwnWindows} sends after a screen opens. An empty off hand still sends
     * that one empty slot, so a client that held something there is cleared.
     */
    private async sendOwnInventory(windowId: number): Promise<void> {
        const state = this.inventoryState();
        const inventory = state.inventory();
        const context = state.codecContext();
        inventory.assignStackNetworkIds();

        const contents = new InventoryContentPacket();
        contents.items = inventory
            .container('inventory')
            .items()
            .map((item) => ownSlotDescriptor(item, context));
        contents.windowId = windowId;

        const slot = inventory.getHandSlot();
        const hand = new MobEquipmentPacket({
            runtimeEntityId: this.state.runtimeId,
            item: wireStackOf(inventory.equipment('mainhand')).toStackDescriptor(context),
            inventorySlot: slot,
            hotbarSlot: slot,
            windowId: WindowIds.INVENTORY
        });

        const armor = new InventoryContentPacket();
        armor.items = inventory
            .container('armor')
            .items()
            .map((item) => ownSlotDescriptor(item, context));
        armor.windowId = WindowIds.ARMOR;
        armor.containerId = ContainerUiId.ARMOR_CONTAINER;

        const offhand = new InventoryContentPacket();
        offhand.items = windowContents(inventory.container('offhand').items(), 1, context);
        offhand.windowId = WindowIds.OFFHAND;
        offhand.containerId = NO_CONTAINER_NAME;

        await Promise.all([
            this.connection.sendDataPacket(contents),
            this.connection.sendDataPacket(hand),
            this.connection.sendDataPacket(armor),
            this.connection.sendDataPacket(offhand),
            ...armorPackets(this.state.runtimeId, state.equipment(), context).map((packet) =>
                this.connection.sendDataPacket(packet)
            )
        ]);
    }

    /**
     * Sends the player's own slots, read from the session's inventory with the stack ids a Bedrock
     * client names stacks by, rather than from the plain stacks the contract hands a presenter.
     */
    public async showInventory(): Promise<void> {
        await this.sendOwnInventory(WindowIds.INVENTORY);
    }

    /**
     * Sends the player's own slots, as {@link showInventory} does: the stacks a closed screen put
     * back go out with the rest of the inventory.
     */
    public async showPutBack(): Promise<void> {
        await this.showInventory();
    }

    /** Sends `PlayerHotbar`, which selects the slot rather than only reporting it. */
    public async showHeldSlot(slot: number): Promise<void> {
        await this.connection.sendDataPacket(
            new PlayerHotbarPacket({ selectedSlot: slot, containerId: WindowIds.INVENTORY, shouldSelectSlot: true })
        );
    }

    /**
     * Opens the player's own inventory under a window of its own rather than under zero, which is
     * the inventory the client always has, and sends its contents under that window: a window whose
     * contents never arrive is one the client has no reason to keep. No position: a container an
     * actor carries is named by the actor, not by a block.
     * @see https://github.com/pmmp/PocketMine-MP/blob/stable/src/network/mcpe/InventoryManager.php (onClientOpenMainInventory)
     */
    public async openOwnInventory(): Promise<void> {
        const open = new ContainerOpenPacket();
        open.containerType = WindowTypes.INVENTORY;
        open.windowId = this.inventoryState().openWindow(open.containerType);
        open.containerEntityId = this.state.runtimeId;
        await Promise.all([this.connection.sendDataPacket(open), this.sendOwnInventory(open.windowId)]);
    }

    /**
     * Sends `InventorySlot` for one of the player's own slots, read from the session's inventory
     * under the stack network id the client is to name it by. Replication sends it for a
     * `slot-shown` occurrence: a slot whose write was undone holds a stack with a new id.
     */
    public async showOwnSlot(container: ShownContainer, slot: number): Promise<void> {
        const state = this.inventoryState();
        const inventory = state.inventory();
        inventory.assignStackNetworkIds();
        const item = inventory.slotItem(container, slot);
        if (item === undefined) return;

        const window = OWN_SLOT_WINDOWS[container];
        const packet = new InventorySlotPacket();
        packet.windowId = window.windowId;
        packet.containerId = window.containerId;
        packet.inventorySlot = slot;
        packet.item =
            item?.toStackDescriptor(state.codecContext(), item.stackNetworkId > 0 ? item.stackNetworkId : null) ?? null;
        await this.connection.sendDataPacket(packet);
    }

    /** The stack network id the player's inventory gives `item` in a window, or null for air. */
    private stackIdFor(item: Item): number | null {
        const id = this.inventoryState().inventory().assignStackNetworkId(item);
        return id > 0 ? id : null;
    }

    /**
     * Sends `ContainerOpen` for a block's screen, and what the block holds.
     *
     * The contents follow the open because a window whose contents never arrive is one the client
     * has no reason to keep. A furnace's or a brewing stand's go out as one complete primary
     * inventory: one packet per named slot left the client without the window's whole storage
     * model, and it refused moves into those slots before it sent a request. Every other screen
     * names each slot list under the container the client uses for requests to that part of it.
     * Every screen is followed by the four windows the player always has, as the pinned servers
     * follow it: see {@link sendOwnWindows}. A chest's contents then go out twice more.
     *
     * A station's properties go out before the open, every one of them, and the nonzero ones
     * again after it, as the pinned servers send a brewing stand's.
     * @bdsSee open-crafting-table
     * @bdsSee open-chest
     * @bdsSee open-brewing-stand
     */
    public async openContainer(
        window: OpenBlockContainer,
        contents: readonly (Item | null)[],
        _inventory?: ShownInventory,
        properties: ReadonlyMap<number, number> = new Map()
    ): Promise<void> {
        await this.showContainerData(window, properties);

        const open = new ContainerOpenPacket();
        open.windowId = window.windowId;
        open.containerType = window.screen;
        open.containerPos = window.position;
        // A block is not an actor, which is what -1 means here.
        open.containerEntityId = -1n;
        await this.connection.sendDataPacket(open);
        await this.showContainerData(window, new Map([...properties].filter(([, value]) => value !== 0)));

        const sendContents = async (): Promise<void> => {
            for (const content of this.blockContentPackets(window, contents))
                await this.connection.sendDataPacket(content);
        };
        await sendContents();
        await this.sendOwnWindows();
        if (window.screen === WindowTypes.CONTAINER) {
            // A chest's contents go out twice more after the player's windows, within a tick of
            // the open, whatever the chest holds and however long ago it changed, and no more
            // while the screen stays open.
            for (let repeat = 0; repeat < CHEST_CONTENT_REPEATS; repeat++) await sendContents();
        }
    }

    /**
     * The `InventoryContent` packet that carries what a block's screen holds, none for an empty
     * one. Every slot goes in one packet under the window, numbered as the client numbers it, with
     * no container name, as the pinned servers send a chest's. A furnace's requests name each of
     * its slots' containers apart, but its contents still go out as one window.
     * @bdsSee open-chest
     */
    private blockContentPackets(
        window: OpenBlockContainer,
        contents: readonly (Item | null)[]
    ): InventoryContentPacket[] {
        if (contents.length === 0) return [];
        const context = this.inventoryState().codecContext();
        const content = new InventoryContentPacket();
        content.windowId = window.windowId;
        content.containerId = NO_CONTAINER_NAME;
        content.items = clientSlotOrder(window.screen, contents).map((held) => {
            const item = wireStackOf(held);
            return item.toStackDescriptor(context, this.stackIdFor(item));
        });
        return [content];
    }

    /**
     * Sends the four windows the player always has, after a screen opened: the inventory under
     * window 0, the armor under 120, the player's UI under 124 and the off hand under 119, in that
     * order, which is what the pinned servers send after any screen, at every protocol. The UI's
     * size is the one per-protocol difference ({@link playerUiSlotsAt}). All four go out with no
     * container name, as the pinned servers send them.
     * @bdsSee open-chest
     */
    private async sendOwnWindows(): Promise<void> {
        const state = this.inventoryState();
        const inventory = state.inventory();
        const context = state.codecContext();
        inventory.assignStackNetworkIds();
        const window = (windowId: number, containerId: number, items: readonly (Item | null)[], slots: number) => {
            const contents = new InventoryContentPacket();
            contents.windowId = windowId;
            contents.containerId = containerId;
            contents.items = windowContents(items, slots, context);
            return this.connection.sendDataPacket(contents);
        };
        await Promise.all([
            window(WindowIds.INVENTORY, NO_CONTAINER_NAME, inventory.container('inventory').items(), 0),
            window(WindowIds.ARMOR, NO_CONTAINER_NAME, inventory.container('armor').items(), ARMOR_WINDOW_SLOTS),
            window(
                WindowIds.PLAYER_ONLY_UI,
                NO_CONTAINER_NAME,
                inventory.container('cursor').items(),
                playerUiSlotsAt(context.protocolVersion)
            ),
            window(WindowIds.OFFHAND, NO_CONTAINER_NAME, inventory.container('offhand').items(), 1)
        ]);
    }

    /**
     * Sends `UpdateTrade`, which opens the screen, then the window's slots: the two payments and
     * the result. No `ContainerOpen` comes first and none of the player's own windows follow, as
     * the pinned servers open it.
     * @bdsSee open-trade
     */
    public async openTrade(window: OpenBlockContainer): Promise<void> {
        await this.showTradeOffers(window);
        const contents = new InventoryContentPacket();
        contents.windowId = window.windowId;
        contents.containerId = NO_CONTAINER_NAME;
        contents.items = windowContents([...window.inputs, null], 0, this.inventoryState().codecContext());
        await this.connection.sendDataPacket(contents);
    }

    /**
     * Opens an item's screen as a virtual container: a bundle's contents.
     *
     * `VirtualContainerOpenPacket` exists only from protocol 2259; older codecs carry no wire id
     * for it, so a bundle's screen cannot be announced to them. The capability is decided before
     * the window is allocated, so an older codec never registers a window it cannot open.
     * @param title - The title the client draws for the screen.
     * @param contents - What the screen holds, one entry per slot.
     * @returns The window id and virtual session id assigned to the open, or undefined when the
     *   screen could not be announced to this client.
     */
    public async openScreen(
        title: string,
        contents: readonly Item[]
    ): Promise<{ readonly windowId: number; readonly sessionId: bigint } | undefined> {
        const state = this.inventoryState();
        const codec = state.codecContext();
        if (codec.protocolVersion < 2259) return undefined;
        const windowId = state.openWindow(WindowTypes.CONTAINER);
        const sessionId = this.nextVirtualContainerSession;
        this.nextVirtualContainerSession += 1n;

        const open = new VirtualContainerOpenPacket();
        open.containerId = windowId;
        open.sessionId = sessionId;
        open.title = title;
        open.slots = contents.map((item) => wireStackOf(item).toStackDescriptor(codec, this.stackIdFor(item)));
        await this.connection.sendDataPacket(open);

        const content = new InventoryContentPacket();
        content.windowId = windowId;
        content.containerId = NO_CONTAINER_NAME;
        content.items = contents.map((item) => wireStackOf(item).toStackDescriptor(codec, this.stackIdFor(item)));
        await this.connection.sendDataPacket(content);

        await this.sendOwnWindows();
        return { windowId, sessionId };
    }

    /** Sends `UpdateTrade`, the offers the client draws a trade screen from. */
    public async showTradeOffers(window: OpenBlockContainer): Promise<void> {
        const trade = window.trade;
        if (trade === undefined) return;
        const offers = trade.source.offers(trade.context());
        await this.connection.sendDataPacket(
            new UpdateTradePacket({
                containerId: window.windowId,
                type: WindowTypes.TRADE,
                size: offers.length,
                traderTier: trade.source.level - 1,
                entityUniqueId: trade.trader.getRuntimeId(),
                lastTradingPlayer: this.state.runtimeId,
                displayName: trade.title ?? trade.trader.getName(),
                useNewTradeScreen: true,
                usingEconomyTrade: true,
                data: tradeOffersPayload(offers, trade.source.tierRequirements())
            })
        );
    }

    /** Sends `PlayerEnchantOptions`, whose empty list clears the table. */
    public async showEnchantOffers(_window: OpenBlockContainer, offers: readonly ShownEnchantOffer[]): Promise<void> {
        await this.connection.sendDataPacket(new PlayerEnchantOptionsPacket({ options: enchantOptionsOf(offers) }));
    }

    /** Answers a packet's item stack requests with one `ItemStackResponse`. */
    public answerStackRequests(): StackAnswers {
        return bedrockStackAnswers(this.inventoryState().inventory(), (packet) =>
            this.connection.sendDataPacket(packet)
        );
    }

    /**
     * Sends nothing: a Bedrock client works an anvil's result out itself, and names the name it
     * typed in the request that takes it.
     */
    public async showAnvilResult(): Promise<void> {}

    /**
     * Sends one `ContainerSetData` per property, which is how a progress bar moves. A crafter's
     * slots that are off go out as no property: a Bedrock client draws them from the crafter's
     * block entity, whose change the pinned servers send instead. A beacon's levels and effects go
     * nowhere either: they are the Java beacon menu's data slots, and a Bedrock client is sent the
     * effects in the beacon's block entity.
     * @bdsSee toggle-crafter-slot
     */
    public async showContainerData(window: OpenBlockContainer, properties: ReadonlyMap<number, number>): Promise<void> {
        if (window.screen === WindowTypes.CRAFTER || window.screen === WindowTypes.BEACON) return;
        await Promise.all(
            [...properties].map(([id, value]) => {
                const packet = new ContainerSetDataPacket();
                packet.containerId = window.windowId;
                packet.id = id;
                packet.value = value;
                return this.connection.sendDataPacket(packet);
            })
        );
    }

    /**
     * Sends `InventorySlot` for slots of an open block's screen, each under the container that
     * screen numbers it in and under a stack network id of this player's, as when it opened, so
     * the client can still take it.
     */
    public async showContainerSlots(
        window: OpenBlockContainer,
        slots: readonly { readonly slot: number; readonly item: Item | null }[]
    ): Promise<void> {
        const context = this.inventoryState().codecContext();
        await Promise.all(
            slots.map(({ slot, item: held }) => {
                // A mount's window numbers its slots as the mount's container does.
                const mountSlot = window.mount?.slots[slot];
                const named =
                    mountSlot === undefined
                        ? blockSlotName(window.screen, slot)
                        : { containerId: ContainerUiId.LEVEL_ENTITY_CONTAINER, slotId: mountSlot };
                const item = wireStackOf(held);
                const packet = new InventorySlotPacket();
                packet.windowId = window.windowId;
                packet.containerId = named.containerId;
                packet.inventorySlot = named.slotId;
                packet.item = item.toStackDescriptor(context, this.stackIdFor(item));
                return this.connection.sendDataPacket(packet);
            })
        );
    }

    /**
     * Sends `UpdateAttributes`, the player's vitals and experience among them. The player's own
     * movement goes out with its Speed and Slowness applied, as its client moves it and a Bedrock
     * server sends it, and powder snow's slowdown; a Bedrock client works its sprint out itself.
     * @bdsSee speed-and-slowness
     */
    public async showAttributes(
        runtimeId: bigint,
        attributes: readonly Attribute[],
        own?: ShownMovement
    ): Promise<void> {
        const packet = new UpdateAttributesPacket();
        packet.runtimeEntityId = runtimeId;
        packet.attributes =
            own === undefined
                ? [...attributes]
                : attributes.map((attribute) => shownWithEffects(attribute, own.effects, own.frost));
        packet.tick = this.inputTickFor(runtimeId);
        await this.connection.sendDataPacket(packet);
    }

    /** Sends `MobEffect`, whose tick is the client's last input for its own player. */
    public async showStatusEffect(runtimeId: bigint, effect: StatusEffect, change: StatusEffectChange): Promise<void> {
        const packet = statusEffectPacket(runtimeId, effect, change, this.inputTickFor(runtimeId));
        if (packet !== undefined) await this.connection.sendDataPacket(packet);
    }

    /**
     * Sends `SetActorMotion` for the player. Its `Tick` is the client's last input tick: the
     * client rewinds to that tick, applies the velocity and replays what it predicted since.
     */
    public async showMotion({
        x,
        y,
        z
    }: {
        readonly x: number;
        readonly y: number;
        readonly z: number;
    }): Promise<void> {
        const packet = new SetActorMotionPacket();
        packet.runtimeEntityId = this.state.runtimeId;
        packet.motion = new Vector3(x, y, z);
        packet.tick = this.state.lastInputTick();
        await this.connection.sendDataPacket(packet);
    }

    /** Sends `SetActorData`. */
    public async showActorData(entity: ShownActorData, metadata?: Metadata): Promise<void> {
        const packet = new SetActorDataPacket();
        packet.runtimeEntityId = entity.getRuntimeId();
        packet.metadata = metadata ?? entity.metadata;
        packet.syncedProperties = entity.getSyncedProperties();
        packet.tick = this.inputTickFor(entity.getRuntimeId());
        await this.connection.sendDataPacket(packet);
    }

    /**
     * Sends `ActorEvent(SPAWN_ALIVE)` for the player and its health, as an unpinned Bedrock
     * Dedicated Server does when the respawn button is pressed. No `MovePlayer`: the client has
     * put itself at the `ReadyToSpawn` position already.
     */
    public async showRespawned(health: number): Promise<void> {
        const event = new ActorEventPacket();
        event.runtimeEntityId = this.state.runtimeId;
        event.event = ActorEvent.SPAWN_ALIVE;
        await Promise.all([
            this.connection.sendDataPacket(event),
            this.connection.sendDataPacket(new SetHealthPacket({ health }))
        ]);
    }

    /** Sends `GameRulesChanged`. */
    public async showGameRules(rules: readonly GameRule[]): Promise<void> {
        const packet = new GameRulesChangedPacket();
        packet.rulesList = [...rules];
        await this.connection.sendDataPacket(packet);
    }

    /** Sends `SyncWorldClocks` with the overworld clock, as a Bedrock server keeps a client's time. */
    public async sendTime({ dayTime, advancing }: ShownTime): Promise<void> {
        await this.connection.sendDataPacket(new SyncWorldClocksPacket(worldClockSyncOf(dayTime, advancing)));
    }

    /** Sends `SetPlayerGameType`. */
    public async sendGamemode(gamemode: Gametype): Promise<void> {
        await this.connection.sendDataPacket(new SetPlayerGameTypePacket({ gametype: gamemode }));
    }

    /** Sends `SetDefaultGameType`. */
    public async sendDefaultGameMode(gamemode: Gametype): Promise<void> {
        const reply = new SetDefaultGameTypePacket();
        reply.gamemode = gamemode;
        await this.connection.sendDataPacket(reply);
    }

    /**
     * Sends `UpdatePlayerGameType`, which the docs have the server send to every client after it
     * accepts a game type change, because each client caches the game type and permission flags
     * of every player it knows about.
     */
    public async sendPlayerGameMode(runtimeId: bigint, gamemode: Gametype, inputTick: bigint): Promise<void> {
        await this.connection.sendDataPacket(
            new UpdatePlayerGameTypePacket({ playerGameType: gamemode, targetPlayer: runtimeId, tick: inputTick })
        );
    }

    /**
     * Sends `UpdateAdventureSettings`. It names no actor and describes the client receiving it,
     * so it goes to that client alone: a spectator's `worldImmutable` sent to everyone froze the
     * world for every other client.
     */
    public async sendInteractionSettings(gamemode: Gametype): Promise<void> {
        const spectator = gamemode === Gametype.SPECTATOR;
        await this.connection.sendDataPacket(
            new UpdateAdventureSettingsPacket({
                worldImmutable: spectator,
                noAttackingPlayers: spectator,
                noAttackingMobs: spectator,
                autoJump: true,
                showNameTags: true
            })
        );
    }

    /** Sends `UpdateAbilities` (`abilitiesPacket`). */
    public async sendAbilities(target: AbilityTarget): Promise<void> {
        await this.connection.sendDataPacket(abilitiesPacket(target));
    }

    /** Queues the entity's own first-sight batch, which it builds once a flush for each codec. */
    public showEntity(entity: ShownEntity, session: PlayerSession): Promise<void> {
        return entity.spawnTo(session);
    }

    /** Sends `RemoveActor`; the server gives an entity one id for its runtime and unique ids. */
    public async hideEntity(runtimeId: bigint): Promise<void> {
        // A client drops the links of an actor it removes, so it is shown them again from nothing.
        this.shownRiders.delete(runtimeId);
        for (const [vehicle, riders] of this.shownRiders)
            if (riders.includes(runtimeId))
                this.shownRiders.set(
                    vehicle,
                    riders.filter((rider) => rider !== runtimeId)
                );
        const packet = new RemoveActorPacket();
        packet.uniqueEntityId = runtimeId;
        await this.connection.sendDataPacket(packet);
    }

    /** Sends `ActorEvent(DEATH_ANIMATION)`, which a Bedrock client plays the whole death animation from. */
    public async showEntityDying(runtimeId: bigint): Promise<void> {
        await this.connection.sendDataPacket(deathAnimationPacket(runtimeId));
    }

    /**
     * Sends nothing: `DEATH_ANIMATION` already started the whole animation, and the `RemoveActor`
     * of a mob's removal or the new `AddPlayer` of a player's revival follows.
     */
    public async showEntityGone(): Promise<void> {}

    /**
     * Sends a `SetActorLink` for each rider that got on or off, or moved between the steering seat
     * and a passenger's, since this client was last shown the vehicle's riders.
     */
    public async showRiders(vehicle: bigint, riders: readonly bigint[]): Promise<void> {
        const links = riderLinkChanges(vehicle, this.shownRiders.get(vehicle) ?? [], riders);
        if (riders.length === 0) this.shownRiders.delete(vehicle);
        else this.shownRiders.set(vehicle, [...riders]);
        await Promise.all(
            links.map((link) => {
                const packet = new SetActorLinkPacket();
                packet.link = link;
                return this.connection.sendDataPacket(packet);
            })
        );
    }

    /**
     * Sends `MoveActorAbsolute` for the vehicle, flagged to snap the actor the client moves itself
     * to where the server holds it.
     */
    public async showVehiclePosition(vehicle: bigint, { position, yaw, pitch }: ShownVehiclePose): Promise<void> {
        const packet = new MoveActorAbsolutePacket();
        packet.runtimeEntityId = vehicle;
        packet.flags = MoveActorAbsolutePacket.FLAG_TELEPORT | MoveActorAbsolutePacket.FLAG_FORCE_MOVE_LOCAL_ENTITY;
        packet.position = new Vector3(position.x, position.y, position.z);
        packet.pitch = pitch;
        packet.yaw = yaw;
        packet.headYaw = yaw;
        await this.connection.sendDataPacket(packet);
    }

    /** Sends nothing: a Bedrock client's moves go in the replicator's shared batches. */
    public async moveEntities(): Promise<void> {}

    /** Sends nothing: a Bedrock client's block changes go in the replicator's shared batches. */
    public async showBlocks(): Promise<void> {}

    /** Sends nothing: a Bedrock client animates the cracks from the replicator's level events. */
    public async showBlockCracks(): Promise<void> {}

    /** Sends nothing: a Bedrock client's sounds go in the replicator's shared batches. */
    public async playSound(): Promise<void> {}

    /** Sends `StopSound`, every sound when none is named. */
    public async stopSound(sound: string | undefined): Promise<void> {
        const packet = new StopSoundPacket();
        packet.soundName = sound ?? '';
        packet.stopAllSounds = sound === undefined;
        await this.connection.sendDataPacket(packet);
    }

    /**
     * Sends `PlayerSkin`, written by the server's own skin writer rather than the bytes the
     * changing client sent: those would carry whatever `TrustedSkinFlag` it claimed, where the
     * server vouches for no skin and writes false.
     */
    public async showSkin({ uuid, skin, skinName, previousSkinName }: ShownSkin): Promise<void> {
        const packet = new PlayerSkinPacket();
        packet.uuid = UUID.fromString(uuid);
        packet.skin = skin;
        packet.newSkinName = skinName;
        packet.oldSkinName = previousSkinName;
        await this.connection.sendDataPacket(packet);
    }

    /** Sends nothing: a Bedrock client is sent the hurt animation's actor event by the replicator. */
    public async showHurt(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's `Animate` and level events. */
    public async showAnimation(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's actor events. */
    public async showEntityEvent(): Promise<void> {}

    /** Sends `EmoteList` naming the player and the pieces. */
    public async showEquippedEmotes(runtimeId: bigint, emotes: readonly string[]): Promise<void> {
        await this.connection.sendDataPacket(
            new EmoteListPacket({ runtimeId, emoteIds: emotes.map((emote) => UUID.fromString(emote)) })
        );
    }

    /** Sends `ClientboundMapItemData` with the map's changed pixels and markers. */
    public async showMapData({ id, map, dimension, update }: ShownMapData): Promise<void> {
        await this.connection.sendDataPacket(
            new ClientboundMapItemDataPacket(mapItemDataOf(id, map, dimension, update))
        );
    }

    /**
     * Tells the player its home bed was missing or obstructed, by Bedrock's own key. The other
     * events have no Bedrock packet of their own, and send nothing.
     */
    public async showPlayerEvent(event: ShownPlayerEvent): Promise<void> {
        if (event === 'spawn-point-lost')
            await this.sendMessage({
                message: 'tile.bed.notValid',
                kind: 'translation',
                parameters: [],
                needsTranslation: true,
                sourceName: '',
                xuid: ''
            });
    }

    /** Sends nothing: Bedrock has no combat packet, and its client keeps no narrator of combat. */
    public async showCombat(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's `BlockEvent`. */
    public async showBlockEvent(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's level events. */
    public async showLevelEvent(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's `SpawnParticleEffect`. */
    public async showParticle(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's `BlockActorData`. */
    public async showBlockEntity(): Promise<void> {}

    /** Sends nothing: a Bedrock client works out its light from the blocks it holds. */
    public async showLight(): Promise<void> {}

    /**
     * Sends the chunks again, whose payload carries their biomes: Bedrock has no packet for the
     * biomes alone. They go out through the session's chunk queue, after the chunks it already
     * waits for.
     */
    public async showBiomes(chunks: readonly ShownBiomeChunk[]): Promise<void> {
        this.state.resendChunks?.(chunks.map((chunk) => ({ x: chunk.getX(), z: chunk.getZ() })));
    }

    /** Sends nothing: Bedrock has no transient block, and its client draws the landing from the block change. */
    public async showTransientBlock(): Promise<void> {}

    /** Sends nothing: a Bedrock client is sent the replicator's explosion level event. */
    public async showExplosion(): Promise<void> {}

    /** Sends nothing: a Bedrock client's entity data goes in the replicator's shared batches. */
    public async showEntityState(): Promise<void> {}

    /**
     * Sends `UpdateEquip`, which opens the mount's screen with its equippable slots, then the
     * window's slots in the screen's order: the saddle, then the armor. No `ContainerOpen` comes
     * first and none of the player's own windows follow, as the pinned servers open it.
     * @bdsSee ride-horse
     */
    public async openMountInventory(window: OpenBlockContainer, contents: readonly (Item | null)[]): Promise<void> {
        const mount = window.mount;
        if (mount === undefined) return;
        this.mountWindow = window.windowId;
        const equip = new UpdateEquipPacket();
        equip.containerId = window.windowId;
        equip.type = WindowTypes.HORSE;
        equip.size = 0;
        equip.entityUniqueId = mount.entity;
        equip.data = mountEquipPayload(mount.equippable);
        await this.connection.sendDataPacket(equip);
        const shown = new InventoryContentPacket();
        shown.windowId = window.windowId;
        shown.containerId = NO_CONTAINER_NAME;
        const context = this.inventoryState().codecContext();
        // The mount's container whole, in its own order, as the pinned servers send it.
        // @bdsSee chest-donkey
        shown.items = mountWindowOrder(mount.slots, contents, null).map((held) => {
            const stack = wireStackOf(held);
            return stack.toStackDescriptor(context, this.stackIdFor(stack));
        });
        await this.connection.sendDataPacket(shown);
    }

    /** Sends nothing: a Bedrock client draws every part a skin has, and has no setting that hides one. */
    public async showSkinParts(): Promise<void> {}

    /** Sends nothing: a Bedrock client's equipment goes in the replicator's shared batches. */
    public async showEquipment(): Promise<void> {}

    /** Sends nothing: a Bedrock client's vitals are attributes, which {@link showAttributes} sends. */
    public async showVitals(): Promise<void> {}

    /** Sends `PlayerStartItemCooldown`, which names the category itself. */
    public async showItemCooldown(category: string, ticks: number): Promise<void> {
        await this.connection.sendDataPacket(
            new PlayerStartItemCooldownPacket({ itemCategory: category, durationTicks: ticks })
        );
    }

    /** Sends nothing: a Bedrock client's experience is two attributes, which {@link showAttributes} sends. */
    public async showExperience(): Promise<void> {}

    /** Sends nothing: the world's `UPDATE_STACK_SIZE` actor event tells a Bedrock client. */
    public async showItemCount(): Promise<void> {}

    /** Sends `SetActorData` with the player's own metadata, whose gliding flag is off. */
    public async showGlideRefused(player: ShownActorData): Promise<void> {
        await this.showActorData(player);
    }

    /** Sends nothing: the world's `FIREWORKS_EXPLODE` actor event tells a Bedrock client. */
    public async showFireworkExplosion(): Promise<void> {}

    /**
     * Sends `MovementEffect` with the glide boost, which the client predicts on its own and is
     * told the length of here, stamped with the input tick it answers.
     */
    public async showGlideBoost(ticks: number): Promise<void> {
        await this.connection.sendDataPacket(
            new MovementEffectPacket({
                targetRuntimeId: this.state.runtimeId,
                effectType: MovementEffectType.GLIDE_BOOST,
                effectDuration: ticks,
                tick: this.state.lastInputTick()
            })
        );
    }

    /** Sends `TakeItemActor`, which carries no count: the client animates the whole stack. */
    public async showPickUp(item: bigint, collector: bigint): Promise<void> {
        const take = new TakeItemActorPacket();
        take.itemRuntimeEntityId = item;
        take.takerRuntimeEntityId = collector;
        await this.connection.sendDataPacket(take);
    }

    /** Sends `Respawn(SearchingForSpawn)`, the first half of Bedrock's respawn exchange, and `DeathInfo`. */
    public async showDeath({ key, parameters, respawnAt }: ShownDeath): Promise<void> {
        // The screen's copy of the cause, then `Respawn(SearchingForSpawn)`, which says where the
        // player will come back and which the client waits for before it offers the button. The
        // pinned servers send them in this order, at every protocol, and the `Respawn`'s
        // `Player Runtime Id` is 0. PocketMine's `DeathPacketHandler` sends them the other way.
        // @bdsSee death-screen
        // Both sent before either is awaited: the connection keeps the order they are called in.
        await Promise.all([
            this.connection.sendDataPacket(new DeathInfoPacket({ cause: key, messages: [...parameters] })),
            this.connection.sendDataPacket(
                new RespawnPacket({
                    position: respawnAt,
                    state: PlayerRespawnState.SEARCHING_FOR_SPAWN,
                    runtimeEntityId: 0n
                })
            )
        ]);
    }

    /** Sends `LegacyTelemetryEvent` as BDS does; see {@link killTelemetryOf}. */
    public async reportKill(kill: ReportedKill): Promise<void> {
        await this.connection.sendDataPacket(killTelemetryOf(kill));
    }

    /**
     * True: a Bedrock client stands its player at the `ReadyToSpawn` position
     * {@link showRespawnPoint} sent, and keeps its chunks.
     */
    public readonly placesItselfOnRespawn = true;

    /** Sends nothing: a Bedrock client comes back where {@link showRespawnPoint} told it. */
    public async showRespawn(): Promise<void> {}

    /**
     * Sends the server's half of Bedrock's respawn exchange: `Respawn(SearchingForSpawn)` at the
     * block, then `Respawn(ReadyToSpawn)` at the eyes, or the second alone without a block.
     *
     * A player whose bed is gone, with a standing spot recorded beside it, is first sent
     * `SearchingForSpawn` at that spot: every pinned server tries the bed's spot first and
     * sends the world spawn it falls back to after it. A bed set once records no spot, and its
     * loss sends the world spawn alone.
     * @bdsSee respawn-at-lost-bed
     *
     * Sending only `ReadyToSpawn` to a dead player leaves the client on "Respawning" for ever: it
     * waits to be told where it comes back before it offers the button. `Player Runtime Id` is
     * always 0, as in every `Respawn` the pinned servers send, at every protocol.
     * @bdsSee respawn
     */
    public async showRespawnPoint({ lost, block, eyes }: ShownRespawnPoint): Promise<void> {
        const respawn = (position: ShownRespawnPoint['eyes'], state: PlayerRespawnState) =>
            this.connection.sendDataPacket(new RespawnPacket({ position, state, runtimeEntityId: 0n }));
        await Promise.all([
            ...(lost === undefined ? [] : [respawn(lost, PlayerRespawnState.SEARCHING_FOR_SPAWN)]),
            ...(block === undefined ? [] : [respawn(block, PlayerRespawnState.SEARCHING_FOR_SPAWN)]),
            respawn(eyes, PlayerRespawnState.READY_TO_SPAWN)
        ]);
    }

    /**
     * Sends `ChangeDimension` under a new loading screen, and the server's
     * `PlayerAction(ChangeDimensionAck)`, which the session's chunks follow. The client shows the
     * screen until it has loaded into the new dimension, and the session waits for it to close.
     *
     * The pinned servers send no `StopSound` and no `PlayStatus` in this exchange, at every
     * protocol: the client stops its sounds itself, and `PlayStatus(PlayerSpawn)` is the join's.
     * They send the acknowledgment after the publisher updates that bring the chunks in. This
     * sends it ahead of the chunks, which the client takes as well.
     * @bdsSee change-dimension
     *
     * A client sent `ChangeDimension` into the dimension it is already in never closes the
     * screen, so a move between two worlds of one Bedrock id first goes through another
     * dimension and back, each step under a screen of its own.
     */
    public showWorldChange({ from, dimension, feet, eyes, keepData }: ShownWorldChange): WorldChangeShown {
        const sends: Promise<void>[] = [];
        if (from.bedrockId === dimension.bedrockId) sends.push(this.detourFrom(dimension.bedrockId, eyes));
        const loadingScreen = this.loadingScreens().begin();
        sends.push(
            this.connection.sendDataPacket(
                new ChangeDimensionPacket({
                    dimension: dimension.bedrockId,
                    position: new Vector3(eyes.x, eyes.y, eyes.z),
                    respawn: !keepData,
                    loadingScreenId: loadingScreen
                })
            ),
            // Since 1.19.50 the server sends the acknowledgment that used to be the client's; the
            // client still answers with its own copy afterwards.
            this.connection.sendDataPacket(
                new PlayerActionPacket({
                    runtimeEntityId: this.state.runtimeId,
                    action: PlayerActionType.ChangeDimensionAck,
                    blockPosition: NO_BLOCK,
                    resultPosition: NO_BLOCK,
                    blockFace: 0
                })
            )
        );
        // The client forgets every actor as it changes dimension, the client-only ones too.
        sends.push(this.clientOnlyActors.showAgain(feet));
        return { sent: Promise.all(sends).then(() => undefined), loadingScreen };
    }

    /**
     * The detour {@link showWorldChange} takes between two worlds of one Bedrock id: through one
     * other dimension and back, each under a loading screen of its own, ahead of the real
     * `ChangeDimension`. A client sent `ChangeDimension` into the dimension it is already in never
     * closes the screen, so the detour forces a real dimension change first so the client clears
     * its chunks and actors for the level it leaves.
     */
    private detourFrom(bedrockId: number, eyes: ShownWorldChange['eyes']): Promise<void> {
        const away = bedrockId === Dimension.NETHER ? Dimension.OVERWORLD : Dimension.NETHER;
        const position = new Vector3(eyes.x, eyes.y, eyes.z);
        return this.connection.sendDataPacket(
            new ChangeDimensionPacket({
                dimension: away,
                position,
                respawn: false,
                loadingScreenId: this.loadingScreens().begin()
            })
        );
    }

    /** Sends `PlayStatus(PlayerSpawn)`, ahead of anything else queued, as the join's last word. */
    public async showSpawned(): Promise<void> {
        await this.connection.sendDataPacket(new PlayStatusPacket({ status: PlayStatus.PlayerSpawn }), true);
    }

    /** Sends `ShowCredits(Start)` for the player. */
    public async showCredits(): Promise<void> {
        const packet = new ShowCreditsPacket();
        packet.playerRuntimeId = this.state.runtimeId;
        packet.creditsState = CreditsState.Start;
        await this.connection.sendDataPacket(packet);
    }

    /**
     * Sends `AvailableCommands`: one `CommandData` per command, each branch of its tree an
     * overload, and the player names as a soft enum.
     */
    public async showCommands({ commands, players }: ShownCommands): Promise<void> {
        const packet = new AvailableCommandsPacket();
        // The names `/ban` and `/pardon` complete from. The packet keeps the first soft enum of a
        // name it meets, so this one, with values, wins over the empty one a parameter names.
        const names = new CommandEnum();
        names.soft = true;
        names.name = PLAYER_SOFT_ENUM;
        names.values = [...players];
        packet.softEnums = [names];
        packet.commandData = commands.map(({ command, level }) => commandDataOf(command, level));
        // Without it the client offers no namespaced command, such as a script's `jsp:tpsbar`.
        packet.hardcodedEnums = [commandNameEnumOf(commands.map(({ command }) => command))];
        await this.connection.sendDataPacket(packet);
    }

    /** Sends nothing: a Bedrock client has no advancements screen. */
    public async showAdvancements(): Promise<void> {}

    /** Sends nothing: a Bedrock client has no advancements screen. */
    public async showAdvancementsTab(): Promise<void> {}

    /** Sends nothing: a Bedrock client has no statistics screen. */
    public async showStatistics(): Promise<void> {}

    /** Sends nothing: a Bedrock client's settings screen shows the rules {@link showGameRules} sends. */
    public async showGameRuleValues(): Promise<void> {}

    /** Sends nothing: a Bedrock client completes command lines itself, from `AvailableCommands`. */
    public async showCommandSuggestions(): Promise<void> {}

    /**
     * Sends `CommandOutput` with the request's origin, UUID included, and whether the command ran
     * as its `Success Count`. It carries no messages, since the command's own have already gone
     * out. A command that ran is also reported as telemetry, as BDS tells its player, which only
     * matters to a client that can earn achievements.
     */
    public async showCommandOutcome({ request, line, ran, achievements }: CommandOutcome): Promise<void> {
        await this.connection.sendDataPacket(
            new CommandOutputPacket({
                originData: new CommandOriginData(
                    CommandOriginType.Player,
                    UUID.fromString(request.uuid),
                    request.requestId,
                    request.playerEntityId
                ),
                outputType: CommandOutputType.AllOutput,
                successCount: ran ? 1 : 0,
                outputMessages: [],
                dataSet: null
            })
        );
        if (ran && achievements) await this.connection.sendDataPacket(commandTelemetryOf(this.state.runtimeId, line));
    }

    /** The session's chunk wire, which a presenter built without a session lacks. */
    public get chunkWire(): BedrockChunkWire {
        const chunks = this.state.chunks;
        if (chunks === undefined) throw new PrismarineNetworkErrors.PresenterHasNoSession();
        return chunks;
    }

    /** The session's loading screens, which a presenter built without a session lacks. */
    private loadingScreens(): BedrockLoadingScreens {
        const screens = this.state.loadingScreens;
        if (screens === undefined) throw new PrismarineNetworkErrors.PresenterHasNoSession();
        return screens;
    }

    /** Sends one `PlayerList` Add with every entry. */
    public async sendPlayerList(players: readonly ListedPlayer[]): Promise<void> {
        await this.connection.sendDataPacket(playerListAddOf(players));
    }

    /** Sends `MovePlayer`. */
    public async sendMove({
        runtimeId,
        position,
        pitch,
        yaw,
        headYaw,
        onGround,
        mode,
        inputTick
    }: ShownMove): Promise<void> {
        await this.connection.sendDataPacket(
            new MovePlayerPacket({
                runtimeEntityId: runtimeId,
                position,
                pitch,
                yaw,
                headYaw,
                mode: POSITION_MODE[mode],
                onGround,
                // "If client bound this has no meaning", so it is always zero here.
                ridingEntityRuntimeId: 0n,
                // The server does not model why a teleport happened, so the cause is Unknown (0)
                // and the source actor type is 0.
                teleportData: mode === 'teleport' ? { cause: 0, sourceActorType: 0 } : null,
                tick: inputTick
            })
        );
    }

    /**
     * Sends `ContainerClose` back with the id and type the client sent, and `Server Initiated
     * Close` false, since the player closed this one. A Bedrock client takes its screen down
     * first and waits for this answer before it opens the next container. A mount's screen, which
     * opened with no `ContainerOpen`, closes with the type `NONE`, as the pinned servers close it.
     * @bdsSee ride-horse
     */
    public async containerClosed(window: number, clientContainerType: number): Promise<void> {
        const pk = new ContainerClosePacket();
        pk.containerId = window;
        const mountScreen = window === this.mountWindow;
        if (mountScreen) this.mountWindow = undefined;
        pk.containerType = mountScreen ? WindowTypes.NONE : clientContainerType;
        pk.serverInitiatedClose = false;
        await this.connection.sendDataPacket(pk);
    }

    /**
     * Sends `Text`, with `Filtered Message` empty: it is the text after chat filtering, which a
     * dedicated server leaves empty for its own messages. Repeating the message there doubled
     * the payload.
     */
    public async sendMessage({
        message,
        component,
        kind,
        parameters,
        needsTranslation,
        sourceName,
        xuid
    }: ShownMessage): Promise<void> {
        const strip = rendersMinecraftCodesLiterally(this.state.deviceOs?.());
        const fmt = (text: string): string => (strip ? stripMinecraftCodes(text) : text);
        if (component !== undefined && kind !== 'chat') {
            const raw = toRawMessage(component);
            const line = raw.rawtext.every((part) => 'text' in part);
            await this.connection.sendDataPacket(
                new TextPacket({
                    type: line ? TEXT_TYPE[kind] : TEXT_TYPE.rawText,
                    needsTranslation: line ? needsTranslation : false,
                    sourceName: fmt(sourceName),
                    message: line ? fmt(toBedrockText(component)) : JSON.stringify(raw),
                    parameters: line ? parameters.map(fmt) : [],
                    xuid,
                    platformChatId: '',
                    filtered: ''
                })
            );
            return;
        }
        await this.connection.sendDataPacket(
            new TextPacket({
                type: TEXT_TYPE[kind],
                needsTranslation,
                sourceName: fmt(sourceName),
                message: fmt(message),
                parameters: parameters.map(fmt),
                xuid,
                platformChatId: '',
                filtered: ''
            })
        );
    }

    /**
     * Sends the text without its clicks and hovers, which Bedrock lacks: a line with `§` codes, or a
     * `rawtext` object when the client has a translation to look up.
     */
    public async sendText(text: TextComponent): Promise<void> {
        const raw = toRawMessage(text);
        // An empty text names nothing to show: sending it would put an empty message on a
        // TextPacket, which the client rejects as malformed.
        if (raw.rawtext.length === 0) return;
        const line = raw.rawtext.every((part) => 'text' in part);
        await this.sendMessage({
            message: line ? toBedrockText(text) : JSON.stringify(raw),
            kind: line ? 'raw' : 'rawText',
            parameters: [],
            needsTranslation: false,
            sourceName: '',
            xuid: ''
        });
    }

    /** Sends the bed's line; see {@link bedNoticePacket}. */
    public async showBedNotice(key: string): Promise<void> {
        await this.connection.sendDataPacket(bedNoticePacket(key));
    }

    /**
     * Sends `Text` with `chat.type.achievement`, Bedrock's nearest key: "%s has just earned the
     * achievement %s". A Bedrock client has no string for a Java title's key, so the advancement
     * is named by its English title.
     */
    public async showAdvancementMade({ player, name }: ShownAdvancementMade): Promise<void> {
        await this.sendMessage({
            message: 'chat.type.achievement',
            kind: 'translation',
            parameters: [player, name],
            needsTranslation: true,
            sourceName: '',
            xuid: ''
        });
    }

    /** Sends `AwardAchievement` for an advancement that stands for an Xbox achievement. */
    public async showAdvancementEarned(id: string): Promise<void> {
        const achievementId = BEDROCK_ACHIEVEMENTS.get(id);
        if (achievementId === undefined) return;
        await this.connection.sendDataPacket(new AwardAchievementPacket({ achievementId }));
    }

    /** Sends the bed's line that the spawn moved; see {@link bedNoticePacket}. */
    public async showSpawnSet(): Promise<void> {
        await this.connection.sendDataPacket(bedNoticePacket('block.minecraft.set_spawn'));
    }

    /**
     * Sends nothing: Bedrock Dedicated Server tells a player who sleeps alone nothing of the count,
     * and the client draws its own sleep screen.
     * @bdsSee sleep-through-night
     */
    public async showSleepStatus(): Promise<void> {}

    /**
     * Sends `Animate` with `WakeUp`, to the sleeper's own client as well as to the others.
     * @bdsSee sleep-through-night
     */
    public async showWakeUp(runtimeId: bigint): Promise<void> {
        const packet = new AnimatePacket();
        packet.runtimeEntityId = runtimeId;
        packet.action = AnimateAction.WakeUp;
        await this.connection.sendDataPacket(packet);
    }

    /**
     * Sends nothing: a Bedrock client stands its own player up beside the bed, and Bedrock
     * Dedicated Server sends it no move.
     * @bdsSee sleep-through-night
     */
    public async showStoodUp(): Promise<void> {}

    /** Sends nothing: the teleport before it carries the rotation that faces the point. */
    public async showLookAt(): Promise<void> {}

    /**
     * Sends `BossEvent`; see {@link bossEventOf}. A client keys a bar by its actor and shows one
     * bar per actor, so a bar that belongs to no entity is bound to a client-only actor of its
     * own, added with the bar and removed with it.
     */
    public showBossBar(change: BossBarChange, bar: ShownBossBar): Promise<void> {
        const actor = bar.actorUniqueId;
        if (actor === undefined) return this.showStandInBossBar(change, bar);
        if (change === 'add') this.bossBarsByActor.set(actor, bar.id);
        else if (change === 'remove' && this.bossBarsByActor.get(actor) === bar.id) this.bossBarsByActor.delete(actor);
        return this.connection.sendDataPacket(bossEventOf(change, bar, actor));
    }

    /**
     * Shows a change to a bar that belongs to no entity, bound to its client-only actor. A change
     * to a bar this client was not shown sends nothing.
     */
    private showStandInBossBar(change: BossBarChange, bar: ShownBossBar): Promise<void> {
        const shown = this.standInBossBars.get(bar.id);
        if (change === 'remove') {
            if (shown === undefined) return Promise.resolve();
            this.standInBossBars.delete(bar.id);
            this.bossBarsByActor.delete(shown.actor);
            return Promise.all([
                this.connection.sendDataPacket(bossEventOf('remove', bar, shown.actor)),
                this.clientOnlyActors.remove(shown.actor)
            ]).then(() => undefined);
        }
        if (shown !== undefined) {
            shown.bar = bar;
            return this.connection.sendDataPacket(bossEventOf(change, bar, shown.actor));
        }
        // Only an Add shows a bar; the client has nothing to update before one.
        if (change !== 'add') return Promise.resolve();
        // The Add goes after each AddActor, as the client drops the bar with its actor.
        const { id, sent } = this.clientOnlyActors.add('marker', (actor) => {
            const current = this.standInBossBars.get(bar.id);
            return this.connection.sendDataPacket(bossEventOf('add', current?.bar ?? bar, actor));
        });
        this.standInBossBars.set(bar.id, { actor: id, bar });
        this.bossBarsByActor.set(id, bar.id);
        return sent;
    }

    /**
     * The boss bar this client has on screen bound to an actor, which its `Query` names.
     * @param actor - The actor's unique id, as the client sent it.
     * @returns The bar's {@link ShownBossBar.id}, or undefined when no bar is bound to the actor.
     */
    public bossBarShownFor(actor: bigint): number | undefined {
        return this.bossBarsByActor.get(actor);
    }

    /** Keeps the client-only actors near the player; see {@link ClientOnlyActors.follow}. */
    public showOwnPosition(position: ShownOwnPosition): Promise<void> {
        return this.clientOnlyActors.follow(position);
    }

    /** Sends `SetTitle`; see {@link titlePacketOf}. */
    public async showTitle(title: ShownTitle): Promise<void> {
        await this.connection.sendDataPacket(titlePacketOf(title));
    }

    /** Sends `SetDisplayObjective`, then `SetScore` with every score the slot shows. */
    public async showDisplaySlot(slot: string, objective: ShownObjective | undefined): Promise<void> {
        // Queued together, so no other packet comes between the header and its scores.
        await Promise.all(
            displaySlotPacketsOf(slot, objective).map((packet) => this.connection.sendDataPacket(packet))
        );
    }

    /** Sends `SetScore` with the holder's new score, or its removal. */
    public async showScore(
        objective: string,
        holder: Omit<ShownScore, 'value'>,
        value: number | undefined
    ): Promise<void> {
        await this.connection.sendDataPacket(scorePacketOf(objective, holder, value));
    }

    /** Sends `RemoveObjective`. */
    public async removeObjective(objective: string): Promise<void> {
        await this.connection.sendDataPacket(removeObjectivePacketOf(objective));
    }

    /** Sends the level events that take the client's sky to the weather; see {@link weatherPacketsOf}. */
    public async showWeather(from: Weather | undefined, to: Weather): Promise<void> {
        await Promise.all(weatherPacketsOf(from, to).map((packet) => this.connection.sendDataPacket(packet)));
    }

    /** Sends `SetDifficulty`. Bedrock's options screen has no lock to show. */
    public async showDifficulty(difficulty: Difficulty): Promise<void> {
        await this.connection.sendDataPacket(new SetDifficultyPacket({ difficulty }));
    }

    /** Sends `SetSpawnPosition` as the world's spawn. */
    public async showWorldSpawn({ dimension, position }: ShownWorldSpawn): Promise<void> {
        const blockPosition = { x: position.x, y: position.y, z: position.z };
        await this.connection.sendDataPacket(
            new SetSpawnPositionPacket({
                type: SpawnPositionType.WorldSpawn,
                position: blockPosition,
                dimension: dimension.bedrockId,
                blockPosition
            })
        );
    }

    /** Not shown: a Bedrock client follows the server's ticks and has no tick rate of its own. */
    public async showTicking(): Promise<void> {}

    /** Not shown: a Bedrock client follows the server's ticks and has no tick rate of its own. */
    public async showTickStep(): Promise<void> {}

    /** Not shown: Bedrock has no world border to draw. The server still enforces it. */
    public async showWorldBorder(): Promise<void> {}

    /** Not shown: Bedrock has no world border to draw. */
    public async showWorldBorderChange(): Promise<void> {}

    /**
     * Sends `UnlockedRecipes` with the book entries of the recipes. A delta that names no entry
     * is not sent; the whole book is, so a player with none still gets an empty book.
     */
    public async showRecipeBook(change: RecipeBookChange): Promise<void> {
        const recipes = change.recipes.flatMap(this.bookEntries);
        if (recipes.length === 0 && change.kind !== 'initial') return;

        await this.connection.sendDataPacket(
            new UnlockedRecipesPacket({ type: UNLOCKED_RECIPES_TYPE[change.kind], recipes })
        );
    }

    /**
     * Not shown: a Bedrock client fills its grid from its recipe book itself, through
     * `ItemStackRequest`, and lays out the ghost of a recipe it lacks the items for on its own.
     */
    public async showGhostRecipe(): Promise<void> {}

    /** Sends `Transfer`, which keeps the world the client has loaded until the other server's arrives. */
    public async transfer(host: string, port: number): Promise<void> {
        await this.connection.sendDataPacket(
            new TransferPacket({
                address: host,
                port,
                reloadWorld: false,
                gatheringsConfig: null,
                transferSettings: null
            })
        );
    }

    /** Sends `ModalFormRequest` with the form's JSON as it is. */
    public async showForm(formId: number, json: string): Promise<void> {
        await this.connection.sendDataPacket(Object.assign(new ModalFormRequestPacket(), { formId, formUiJson: json }));
    }

    /** Sends `ClientboundCloseForm`. */
    public async closeForms(): Promise<void> {
        await this.connection.sendDataPacket(new ClientboundCloseFormPacket({}));
    }
}
