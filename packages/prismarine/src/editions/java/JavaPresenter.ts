/**
 * The outbound contract in Java Edition packets
 * ([ADR 0026](../../../../../docs/adr/0026-java-is-a-second-protocol-family-over-one-world.md)).
 *
 * It covers what the first milestone shows a Java player: chat and system messages, its own
 * position, and its game mode. The rest of the contract has no Java packet yet and sends nothing,
 * each saying which slice of `docs/plans/java-multiprotocol.md` brings it.
 */
import type { TextComponent } from '@jsprismarine/text/component';
import { fromBedrockText } from '@jsprismarine/text/bedrock';
import type { Weather } from '@jsprismarine/engine-systems';
import type { Difficulty } from '@jsprismarine/minecraft';
import { Gametype, LevelSoundEvent, WindowTypes } from '@jsprismarine/minecraft';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import type { JavaItemStack } from '@jsprismarine/protocol/java/packet/itemStack';
import type { TradeStack } from '@jsprismarine/trading';
import type { Recipe } from '@jsprismarine/recipes';
import type {
    JavaChatSession,
    JavaEntityDataEntry,
    JavaVillagerData,
    SectionBlock
} from '@jsprismarine/protocol/java/packet/play';
import { ChunksBiomes, LevelChunkWithLight, LightUpdate } from '@jsprismarine/protocol/java/chunk/levelChunk';
import {
    JavaAbilityFlag,
    PlayerAbilities,
    PlaceGhostRecipe,
    RECIPE_BOOK_HIGHLIGHT,
    RECIPE_BOOK_NOTIFICATION,
    RecipeBookAdd,
    RecipeBookRemove,
    RecipeBookSettings,
    UpdateRecipes,
    Animate,
    AddEntity,
    AwardStats,
    Sound,
    SelectAdvancementsTab,
    UpdateAdvancements,
    BossEvent,
    SetExperience,
    TakeItemEntity,
    ChangeDifficulty,
    ClearTitles,
    ForgetLevelChunk,
    RAIN_LEVEL_CHANGE,
    SetChunkCacheRadius,
    SetDefaultSpawnPosition,
    SetSimulationDistance,
    SetTime,
    START_RAINING,
    STOP_RAINING,
    WIN_GAME,
    THUNDER_LEVEL_CHANGE,
    TickingState,
    PlayTransfer,
    ShowDialog,
    ClearDialog,
    TickingStep,
    InitializeBorder,
    SetBorderCenter,
    SetBorderLerpSize,
    SetBorderSize,
    SetBorderWarningDelay,
    SetBorderWarningDistance,
    ChunkBatchFinished,
    Commands,
    CommandSuggestions as CommandSuggestionsResponse,
    ChunkBatchStart,
    SetCenterChunk,
    BlockDestruction,
    BlockUpdate,
    CHANGE_GAME_MODE,
    Cooldown,
    ContainerSetContent,
    ContainerSetData,
    ContainerSetSlot,
    MerchantOffers,
    OpenScreen,
    SetCursorItem,
    SetPlayerInventory,
    PlayerCombatKill,
    Respawn,
    SetHealth,
    START_WAITING_FOR_LEVEL_CHUNKS,
    GameEvent,
    GameRuleValues,
    PlayerInfoAction,
    PlayerInfoAdd,
    PlayerInfoRemove,
    PlayerInfoUpdateDisplayName,
    PlayerInfoUpdateGameMode,
    ResetScore,
    RemoveEntities,
    SetPassengers,
    MoveVehicleClientbound,
    MountScreenOpen,
    RotateHead,
    SetEntityLink,
    PlayerLookAt,
    JavaEntityAnchor,
    EntityEvent,
    JavaEntityEvent,
    JavaAnimation,
    JavaEntityDataSerializer,
    JavaEntityFlag,
    JavaEquipmentSlot,
    JavaPose,
    SectionBlocksUpdate,
    SetEntityData,
    SetEquipment,
    SetHeldSlot,
    SetActionBarText,
    SetDisplayObjective,
    SetObjective,
    SetScore,
    SetSubtitleText,
    SetTitlesAnimation,
    SetTitleText,
    SynchronizePlayerPosition,
    JavaDisplaySlot,
    JavaObjectiveMethod,
    JavaObjectiveRenderType,
    JavaBossBarColor,
    JavaBossBarOverlay,
    JavaBossEventOperation,
    SystemChat,
    DisguisedChat,
    INITIALIZE_CHAT,
    JavaFilterMaskType,
    PlayerChat,
    PlayerInfoInitializeChat,
    TeleportEntity,
    JavaMobEffectFlag,
    RemoveMobEffect,
    UpdateAttributes,
    UpdateMobEffect,
    BlockEntityData,
    BlockEvent,
    SoundEntity,
    StopSound,
    AddTransientBlock,
    MapItemData,
    NO_RESPAWN_BLOCK_AVAILABLE,
    PLAY_ARROW_HIT_SOUND,
    PUFFER_FISH_STING,
    GUARDIAN_ELDER_EFFECT,
    IMMEDIATE_RESPAWN,
    LIMITED_CRAFTING,
    DamageEvent,
    Explode,
    HurtAnimation,
    JavaHand,
    LevelEvent,
    LevelParticles,
    PlayerCombatEnd,
    PlayerCombatEnter,
    ProjectilePower,
    SetEntityMotion,
    SwingAnimation
} from '@jsprismarine/protocol/java/packet/play';
import type { Attribute } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { bedrockIdentifierToJava } from '@jsprismarine/mapping';
import type { NBTTagCompound } from '@jsprismarine/nbt';
import type { StatusEffect, StatusEffectChange } from '../../entity/StatusEffect';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';
import type { JavaText } from '@jsprismarine/protocol/java/wire/javaTypes';
import { withAddonFallbacks } from './javaTextFallbacks';
import { hyphenatedUuid } from '@jsprismarine/protocol/java/wire/javaTypes';

import { totalExperiencePoints } from '../../entity/Experience';
import { DEFAULT_RECIPE_BOOK_SETTINGS } from '../../crafting/recipeBook';
import { javaDisplaysOf, javaRecipeDisplaysOf } from './javaRecipeBook';
import type { HangingFacing } from '../../entity/data/hangingEntities';
import { PAINTING } from '../../entity/data/paintings';
import { EYE_HEIGHT } from '../../entity/playerEyes';
import { javaRawMessageOf, javaRawTextOf } from './javaRawText';
import type { FormDialog, JavaFormAnswer, JavaFormHost } from './javaFormDialogs';
import { FORM_CLICK_ID, FormCancelReason, javaFormAnswerOf, javaFormDialogOf } from './javaFormDialogs';
import type {
    BossBarChange,
    SessionPresenter,
    ShownAnimation,
    ShownBlockEvent,
    ShownCombat,
    ShownEntityEvent,
    ShownExplosion,
    ShownHurt,
    ShownLevelEvent,
    ShownBiomeChunk,
    ShownLight,
    ShownParticle,
    ShownPlayerEvent,
    ShownMapData,
    ShownBlockChange,
    ShownBlockCracks,
    ShownBossBar,
    ShownBossBarColor,
    ShownBossBarStyle,
    ShownChatSender,
    ShownCommands,
    ShownContainer,
    ShownEnchantOffer,
    ShownDeath,
    ShownAdvancementMade,
    ShownDimension,
    ShownEntityMove,
    ShownEntityState,
    ShownVillager,
    ShownEquipment,
    ShownExperience,
    ShownInventory,
    ShownOwnSlot,
    ShownActorData,
    ShownMessage,
    ShownMove,
    ShownLookAt,
    ShownMovement,
    ShownSleepStatus,
    ShownObjective,
    ShownRespawn,
    ShownScore,
    ShownSound,
    ShownStack,
    ShownTicking,
    RecipeBookChange,
    ShownTime,
    ShownTitle,
    ShownVitals,
    ShownWorldChange,
    ShownWorldSpawn,
    WorldChangeShown,
    StackAnswers,
    ShownVehiclePose
} from '../../player/presenter/SessionPresenter';
import type { ShownEntity, ShownProfile } from '../../world/ShownActor';
import type { ShownWorldBorder, WorldBorderChange } from '../../world/WorldBorder';
import type { ChunkWire } from '../../player/ChunkView';
import type { AbilityTarget } from '../../network/replica/firstSight';
import { HOTBAR_SIZE } from '../../inventory/EntityInventory';
import type { Item } from '../../item/Item';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import { shownStackOf } from '../../player/presenter/shownInventory';
import { javaEnchantPropertiesOf } from './javaEnchanting';
import { javaMerchantOfferOf, javaTradeTitleOf } from './javaMerchant';
import { tradeItemOf } from '../../inventory/merchantTrade';
import { javaScreenOf } from './javaScreens';
import { INVENTORY_RESULT_SLOT } from '../../inventory/inventoryWindow';
import {
    BREW_TICKS,
    BREWING_DATA_BREW_TIME,
    BREWING_DATA_FUEL_AMOUNT,
    BREWING_DATA_FUEL_TOTAL
} from '../../world/brewing';
import { FURNACE_DATA_BURN_DURATION, FURNACE_DATA_BURN_REMAINING, FURNACE_DATA_COOK_TICKS } from '../../world/cooking';
import { CRAFTER_SLOTS } from '../../inventory/crafterSlots';
import { SLEEP_STATUS_MESSAGES, SPAWN_SET_MESSAGE } from '../../world/sleeping';
import { STONECUTTER_DATA_RECIPE } from '../../inventory/workstationTakes';
import { BEACON_DATA_LEVELS, BEACON_DATA_PRIMARY, BEACON_DATA_SECONDARY, beaconEffectOfId } from '../../world/beacon';
import { shownEntityStateOf } from '../../player/presenter/shownEntityState';
import type { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import type { EditionTranslation } from './editionTranslation';
import { javaCommandNodesOf } from './javaCommands';
import { javaStatisticsOf } from './javaStatistics';
import { CLEARED_CRACKS, javaCrackBreakerOf } from './javaMining';
import { javaSoundOf } from './javaSounds';
import type { JavaSoundTranslations } from './javaSounds';
import type { JavaChat } from './javaSecureChat';
import { javaAdvancementsOf } from './javaAdvancements';
import type { ShownAdvancements } from '../../advancement/shown';
import type { ShownStatistic } from '../../player/statistics';
import type { CommandSuggestions } from '../../command/CommandManager';
import type { ShownGameRule } from '../../content/world/gameRules';
import type { GameRule } from '@jsprismarine/protocol/bedrock/wire/structures/GameRule';
import { GameRuleValueType } from '@jsprismarine/protocol/bedrock/wire/structures/GameRule';
import { GameRules } from '../../world/GameRuleManager';
import type { JavaChunkLight } from './javaChunk';
import { JavaChunkTranslator, javaLightUpdateOf } from './javaChunk';
import { javaBlockEntityOf, javaStateFacing } from './javaBlockEntities';
import { JavaChunkPace } from './javaChunkPace';
import { projectileFlight } from '../../entity/data/projectileFlight';
import type { JavaCustomItems } from './JavaCustomItems';
import { javaComponentTextOf, javaItemComponentsOf } from './javaItemComponents';
import {
    javaBlockTranslation,
    javaEntityTranslation,
    javaItemTranslation,
    javaWaterloggedOf
} from './editionTranslation';

/**
 * An entry's place in a registry the configuration sent a client of a release.
 * @param tables - The release's tables.
 * @param registry - The registry, such as `minecraft:chat_type`.
 * @param entry - The entry.
 * @returns Its network id, or -1 for one the registry lacks.
 */
const configuredIndexOf = ({ CONFIGURATION }: JavaProtocol['tables'], registry: string, entry: string): number =>
    CONFIGURATION.registries.find((each) => each.registry === registry)?.entries.indexOf(entry) ?? -1;

/** `minecraft:chat`'s place in the chat types the configuration sent, which a player's line is shown as. */
const chatTypeOf = (tables: JavaProtocol['tables']): number =>
    Math.max(0, configuredIndexOf(tables, 'minecraft:chat_type', 'minecraft:chat'));

/** The longest line `Player Chat Message` carries, which a Java chat box cannot exceed. */
const MAX_PLAYER_CHAT = 256;

/**
 * The block sounds a Java client plays itself for its own player: it places the block, or opens
 * the door or presses the button, before the server answers, and plays the sound as it does. A
 * vanilla server plays these with the player as the source, which leaves that player out. A
 * button's release and a pressure plate are the server's alone.
 * @javaSee BlockItem.place
 * @javaSee DoorBlock.playSound
 * @javaSee TrapDoorBlock.playSound
 * @javaSee FenceGateBlock.useWithoutItem
 * @javaSee ButtonBlock.playSound
 */
const OWN_PLAYER_SOUNDS: ReadonlySet<LevelSoundEvent> = new Set([
    LevelSoundEvent.PLACE,
    LevelSoundEvent.DOOR_OPEN,
    LevelSoundEvent.DOOR_CLOSE,
    LevelSoundEvent.TRAPDOOR_OPEN,
    LevelSoundEvent.TRAPDOOR_CLOSE,
    LevelSoundEvent.FENCE_GATE_OPEN,
    LevelSoundEvent.FENCE_GATE_CLOSE,
    LevelSoundEvent.BUTTON_CLICK_ON
]);

/** The `Game Event` each player event is sent as. */
const JAVA_PLAYER_EVENTS: Readonly<Record<ShownPlayerEvent, { readonly event: number; readonly value: number }>> = {
    'spawn-point-lost': { event: NO_RESPAWN_BLOCK_AVAILABLE, value: 0 },
    'arrow-hit-player': { event: PLAY_ARROW_HIT_SOUND, value: 0 },
    'pufferfish-sting': { event: PUFFER_FISH_STING, value: 0 },
    // 1 plays the curse's sound, which a silent elder guardian leaves out; none is silent here.
    'elder-guardian-curse': { event: GUARDIAN_ELDER_EFFECT, value: 1 }
};

/** The damage type a blow of a type the client was not configured with goes out as. */
const GENERIC_DAMAGE = 'minecraft:generic';

/**
 * How long an ordinary arm swing lasts, in ticks: `SwingAnimation.DEFAULT`'s whack.
 * @javaSee SwingAnimation.DEFAULT
 */
const SWING_TICKS = 6;

/** The Java level event each shown level event plays, by vanilla's `LevelEvent` numbers. */
const JAVA_LEVEL_EVENTS: Readonly<Record<ShownLevelEvent['kind'], number>> = {
    /** @javaSee LevelEvent.PARTICLES_AND_SOUND_DESTROY_BLOCK */
    'block-broken': 2001,
    /** @javaSee LevelEvent.SOUND_ZOMBIE_WOODEN_DOOR */
    'door-knocked': 1019,
    /** @javaSee LevelEvent.SOUND_ZOMBIE_DOOR_CRASH */
    'door-broken': 1021,
    /** @javaSee LevelEvent.PARTICLES_EYE_OF_ENDER_DEATH */
    'eye-of-ender-shattered': 2003
};

/**
 * What a Java client is shown for each Bedrock particle effect content names: the particles
 * vanilla draws for the same thing, or the level event that draws them. A name not listed has
 * no Java counterpart here and is not shown.
 */
const JAVA_PARTICLES: Readonly<
    Record<
        string,
        | { readonly kind: 'particles'; readonly type: string; readonly count: number; readonly spread: number }
        | { readonly kind: 'level-event'; readonly event: number; readonly data: number }
    >
> = {
    /**
     * A villager's happy sparkles, which Java draws for its entity event 14 as five particles
     * about the villager.
     * @javaSee Villager.handleEntityEvent
     */
    'minecraft:villager_happy': { kind: 'particles', type: 'minecraft:happy_villager', count: 5, spread: 0.3 },
    /**
     * A farmer's bone meal, which Java plays as level event 1505 with fifteen particles.
     * @javaSee UseBonemeal.tick
     */
    'minecraft:crop_growth_emitter': { kind: 'level-event', event: 1505, data: 15 }
};

/**
 * The particle a large explosion draws at its center, and a small one's, as `Level.explode`
 * passes them to `ServerLevel.explode`.
 * @javaSee ServerLevel.explode
 */
const LARGE_EXPLOSION_PARTICLE = 'minecraft:explosion_emitter';
const SMALL_EXPLOSION_PARTICLE = 'minecraft:explosion';

/**
 * The particles an explosion throws off the blocks it breaks: poof at half size and smoke, each
 * picked as often as the other, as `Level` builds them.
 * @javaSee Level.DEFAULT_EXPLOSION_BLOCK_PARTICLES
 */
const EXPLOSION_BLOCK_PARTICLES = [
    { particle: 'minecraft:poof', scaling: 0.5, speed: 1, weight: 1 },
    { particle: 'minecraft:smoke', scaling: 1, speed: 1, weight: 1 }
];

/** A UUID for an entity that has none of its own to show, made from its id so it stays the same. */
const entityUuidOf = (runtimeId: bigint): string => hyphenatedUuid(runtimeId.toString(16).padStart(32, '0'));

/** The Java anchor a look starts from or aims at. */
const javaAnchorOf = (anchor: ShownLookAt['from']): JavaEntityAnchor =>
    anchor === 'eyes' ? JavaEntityAnchor.Eyes : JavaEntityAnchor.Feet;

/**
 * A boss bar's UUID, made from the bar's number so it stays the same for the bar's life. A
 * client keys its bars by UUID alone, apart from its entities'.
 * @param id - The bar.
 */
export const bossBarUuidOf = (id: number): string => hyphenatedUuid(id.toString(16).padStart(32, '0'));

/** Java's color for each boss bar color. Java has no rebecca purple, so it draws purple. */
const JAVA_BOSS_BAR_COLOR = {
    pink: JavaBossBarColor.Pink,
    blue: JavaBossBarColor.Blue,
    red: JavaBossBarColor.Red,
    green: JavaBossBarColor.Green,
    yellow: JavaBossBarColor.Yellow,
    purple: JavaBossBarColor.Purple,
    rebeccaPurple: JavaBossBarColor.Purple,
    white: JavaBossBarColor.White
} as const satisfies Record<ShownBossBarColor, JavaBossBarColor>;

/** Java's overlay for each boss bar style. */
const JAVA_BOSS_BAR_OVERLAY = {
    progress: JavaBossBarOverlay.Progress,
    notched6: JavaBossBarOverlay.Notched6,
    notched10: JavaBossBarOverlay.Notched10,
    notched12: JavaBossBarOverlay.Notched12,
    notched20: JavaBossBarOverlay.Notched20
} as const satisfies Record<ShownBossBarStyle, JavaBossBarOverlay>;

/**
 * A dotted lowercase key with a letter in it, such as `entity.minecraft.ender_dragon`, which a
 * client translates.
 */
const TRANSLATION_KEY = /^(?=.*[a-z])[a-z0-9_]+(?:\.[a-z0-9_]+)+$/;

/**
 * A boss bar's title as Java text. A Bedrock client translates a title that is a key, as the
 * dragon fight's is, so a key goes to Java as a translation and anything else as written.
 * @param title - The title.
 * @returns The text.
 */
export const javaBossBarTitleOf = (title: TextComponent): JavaText =>
    typeof title === 'string' && TRANSLATION_KEY.test(title) ? { translate: title } : title;

/**
 * A boss bar change as Java's `Boss Event` operation. The bar carries no flags: it neither darkens
 * the sky, plays boss music nor makes fog.
 * @param change - What changed.
 * @param bar - The bar after the change.
 * @param fill - Fills in the title's fallbacks; see {@link withAddonFallbacks}.
 * @returns The packet's fields.
 */
export const javaBossEventOf = (
    change: BossBarChange,
    bar: ShownBossBar,
    fill: (text: JavaText) => JavaText = (text) => text
): JavaPayload<typeof BossEvent> => {
    const uuid = bossBarUuidOf(bar.id);
    switch (change) {
        case 'add':
            return {
                uuid,
                operation: {
                    type: JavaBossEventOperation.Add,
                    title: fill(javaBossBarTitleOf(bar.title)),
                    progress: bar.progress,
                    color: JAVA_BOSS_BAR_COLOR[bar.color],
                    overlay: JAVA_BOSS_BAR_OVERLAY[bar.style],
                    flags: 0
                }
            };
        case 'remove':
            return { uuid, operation: { type: JavaBossEventOperation.Remove } };
        case 'progress':
            return { uuid, operation: { type: JavaBossEventOperation.UpdateProgress, progress: bar.progress } };
        case 'name':
            return {
                uuid,
                operation: { type: JavaBossEventOperation.UpdateName, title: fill(javaBossBarTitleOf(bar.title)) }
            };
    }
};

/** The largest number a signed VarInt holds. */
const MAX_VAR_INT = 2_147_483_647;

/**
 * A cooking station's properties by the ids a Java furnace menu gives them, from the ids the
 * station reports them under: the fuel's burn left and its whole burn, then the cook so far.
 * @javaSee AbstractFurnaceBlockEntity.dataAccess
 */
const JAVA_FURNACE_PROPERTIES: ReadonlyMap<number, number> = new Map([
    [FURNACE_DATA_BURN_REMAINING, 0],
    [FURNACE_DATA_BURN_DURATION, 1],
    [FURNACE_DATA_COOK_TICKS, 2]
]);

/** The Java furnace menu's property for how long the cook takes, which its arrow is a fraction of. */
const JAVA_COOK_TOTAL = 3;

/**
 * A brewing stand's properties by the ids a Java brewing stand menu gives them, from the ids the
 * stand reports them under: the brew's ticks left, the fuel's brews left and the last fuel's whole.
 * @javaSee BrewingStandBlockEntity$1.get
 */
const JAVA_BREWING_PROPERTIES: ReadonlyMap<number, number> = new Map([
    [BREWING_DATA_BREW_TIME, 0],
    [BREWING_DATA_FUEL_AMOUNT, 1],
    [BREWING_DATA_FUEL_TOTAL, 3]
]);

/** The Java brewing stand menu's property for how long the brew takes, which its arrow is a fraction of. */
const JAVA_BREW_TOTAL = 2;

/**
 * A crafter's slots by the data slots a Java crafter menu shows them in: slot `n` is data slot `n`,
 * 1 while the slot is off.
 * @javaSee CrafterMenu.isSlotDisabled
 */
const JAVA_CRAFTER_PROPERTIES: ReadonlyMap<number, number> = new Map(
    Array.from({ length: CRAFTER_SLOTS }, (_, slot) => [slot, slot])
);

/**
 * How a Java menu with properties numbers them, and the total its progress arrow is a fraction
 * of, which the block does not report and the client is told once.
 */
interface JavaMenuData {
    /** The menu's id of each property, by the id the block reports it under. */
    readonly properties: ReadonlyMap<number, number>;
    /** The menu's property for the total, and the total, for a menu with a progress arrow. */
    readonly total?: { readonly property: number; readonly value: number };
    /**
     * The value the menu takes for a property, by the id the block reports it under, where the two
     * differ, in the ids of the client's release.
     */
    readonly shownValue?: (id: number, value: number, tables: JavaProtocol['tables']) => number;
}

/**
 * A beacon's effect as the beacon menu's data slots carry it: its id in the release's
 * `minecraft:mob_effect` registry plus one, or 0 for none. The block reports the Bedrock effect id.
 * @javaSource BeaconMenu.encodeEffect
 */
const javaBeaconEffectOf = (bedrockId: number, { MOB_EFFECTS }: JavaProtocol['tables']): number => {
    const effect = beaconEffectOfId(bedrockId);
    const id = effect === null || effect === undefined ? undefined : MOB_EFFECTS.idOf(effect);
    return id === undefined ? 0 : id + 1;
};

/**
 * The beacon menu's data slots: the pyramid's levels, then the two effects.
 * @javaSee BeaconBlockEntity$1.get
 */
const JAVA_BEACON_DATA: JavaMenuData = {
    properties: new Map([
        [BEACON_DATA_LEVELS, 0],
        [BEACON_DATA_PRIMARY, 1],
        [BEACON_DATA_SECONDARY, 2]
    ]),
    shownValue: (id, value, tables) => (id === BEACON_DATA_LEVELS ? value : javaBeaconEffectOf(value, tables))
};

/**
 * The anvil menu's result slot, and its one property: the levels the result costs.
 * @javaSee AnvilMenu.cost
 */
const JAVA_ANVIL_RESULT_SLOT = 2;
const JAVA_ANVIL_COST = 0;

/**
 * The stonecutter menu's one data slot: the picked recipe's place in the input's list.
 * @javaSee StonecutterMenu.selectedRecipeIndex
 */
const JAVA_STONECUTTER_DATA: JavaMenuData = { properties: new Map([[STONECUTTER_DATA_RECIPE, 0]]) };

/** The merchant menu's slots before the player's: the two payments and the result. */
const MERCHANT_SLOTS = 3;

/**
 * The properties of each screen that has them. A cook's total is vanilla's default for the
 * station, as a Bedrock client assumes it: a recipe with a cooking time of its own draws its
 * arrow at the default's pace. A brew's is the 400 ticks every vanilla fuel brews at.
 * @javaSee AbstractCookingRecipe.cookingTime()I
 */
const JAVA_MENU_DATA: ReadonlyMap<WindowTypes, JavaMenuData> = new Map([
    [WindowTypes.FURNACE, { properties: JAVA_FURNACE_PROPERTIES, total: { property: JAVA_COOK_TOTAL, value: 200 } }],
    [
        WindowTypes.BLAST_FURNACE,
        { properties: JAVA_FURNACE_PROPERTIES, total: { property: JAVA_COOK_TOTAL, value: 100 } }
    ],
    [WindowTypes.SMOKER, { properties: JAVA_FURNACE_PROPERTIES, total: { property: JAVA_COOK_TOTAL, value: 100 } }],
    [
        WindowTypes.BREWING_STAND,
        { properties: JAVA_BREWING_PROPERTIES, total: { property: JAVA_BREW_TOTAL, value: BREW_TICKS } }
    ],
    [WindowTypes.CRAFTER, { properties: JAVA_CRAFTER_PROPERTIES }],
    [WindowTypes.BEACON, JAVA_BEACON_DATA],
    [WindowTypes.STONECUTTER, JAVA_STONECUTTER_DATA]
]);

/** The player's own inventory window, which the client always has. */
const INVENTORY_WINDOW = 0;

/** The inventory window's first crafting grid slot, after the result at 0. */
const INVENTORY_GRID_FIRST = 1;

/**
 * Each horizontal facing as Java's 3D data value, which `Spawn Entity` carries as a hanging
 * entity's direction: down 0, up 1, north 2, south 3, west 4, east 5.
 *
 * @javaSee Direction.get3DDataValue
 */
const JAVA_DIRECTION: Readonly<Record<HangingFacing, number>> = { north: 2, south: 3, west: 4, east: 5 };

/** The slots of the player's inventory window: the crafting result, its grid, armor, the inventory and the off hand. */
const WINDOW_SLOTS = 46;

/**
 * Where a slot of the player's containers sits in its Java inventory window: armor from 5, head
 * first, the 27 slots above the hotbar from 9, the hotbar from 36, and the off hand at 45.
 * @param container - The container.
 * @param slot - The slot within it, numbered as the server numbers it.
 */
export const javaWindowSlotOf = (container: Exclude<ShownContainer, 'cursor'>, slot: number): number => {
    if (container === 'armor') return 5 + slot;
    if (container === 'offhand') return 45;
    return slot < 9 ? 36 + slot : slot;
};

/** Each equipment slot and the Java slot that shows it. */
const JAVA_EQUIPMENT_SLOTS: readonly (readonly [keyof ShownEquipment, JavaEquipmentSlot])[] = [
    ['mainhand', JavaEquipmentSlot.MainHand],
    ['offhand', JavaEquipmentSlot.OffHand],
    ['head', JavaEquipmentSlot.Head],
    ['chest', JavaEquipmentSlot.Chest],
    ['legs', JavaEquipmentSlot.Legs],
    ['feet', JavaEquipmentSlot.Feet],
    ['body', JavaEquipmentSlot.Body]
];

/**
 * Where a Java entity type keeps one of its synced fields, from the release's entity data layout,
 * or undefined when the type has no such field or Java writes it with another serializer.
 *
 * Java numbers a class's fields after its superclasses', so the same field sits at different
 * indices on different types, and a type without it holds some other field there. A client that
 * reads a value of another serializer at an index drops the connection, so every entry the server
 * sends is looked up here, by the type it showed the entity as.
 * @param javaType - The Java entity type, such as `minecraft:zombie_villager`.
 * @param field - The field as Java names it, such as `LivingEntity.DATA_HEALTH_ID`.
 * @param serializer - The serializer the server writes the value with.
 * @param tables - The tables of the release the client speaks, whose entity data layout places the field.
 */
export const javaFieldIndex = (
    javaType: string | undefined,
    field: string,
    serializer: JavaEntityDataSerializer,
    { ENTITY_DATA }: JavaProtocol['tables'] = NEWEST_JAVA_RELEASE.tables
): number | undefined => {
    const found = javaType === undefined ? undefined : ENTITY_DATA.fieldOf(javaType, field);
    return found?.serializer === serializer ? found.index : undefined;
};

/**
 * The fields that hold a villager's data, one for each class that declares its own: a villager's
 * and a zombie villager's, which sit at different indices.
 */
const VILLAGER_DATA_FIELDS = ['Villager.DATA_VILLAGER_DATA', 'ZombieVillager.DATA_VILLAGER_DATA'] as const;

/**
 * The fields that say a mob is a baby, one for each class that declares its own. A Java client
 * draws a baby's model, which is not the adult's scaled down, only from this field: Bedrock's
 * smaller `minecraft:scale` reaches it as nothing.
 */
const BABY_FIELDS = [
    'AgeableMob.DATA_BABY_ID',
    'Zombie.DATA_BABY_ID',
    'Piglin.DATA_BABY_ID',
    'Zoglin.DATA_BABY_ID'
] as const;

/**
 * The bit of a horse's flags that stands it on its hind legs.
 * @javaSource AbstractHorse.FLAG_STANDING
 */
const JAVA_HORSE_STANDING = 32;

/**
 * An entity's state as Java's entity data: the shared flags byte and the pose, whether it is a
 * baby, then the bed, the beam and the villager data the state carries and the type has fields
 * for, a boat's paddles, a horse's flags and a camel's dash.
 * @javaSee AbstractBoat.DATA_ID_PADDLE_LEFT
 * @javaSee AbstractBoat.DATA_ID_PADDLE_RIGHT
 * @javaSee AbstractHorse.DATA_ID_FLAGS
 * @javaSee Camel.DASH
 * @param state - The state.
 * @param javaType - The Java entity type the client was shown, such as `minecraft:villager`,
 * which says where each field goes. Without one, nothing is sent.
 * @param tables - The tables of the release the client speaks.
 * @returns The entity data entries.
 */
export const javaEntityDataOf = (
    state: ShownEntityState,
    javaType: string | undefined,
    tables: JavaProtocol['tables'] = NEWEST_JAVA_RELEASE.tables
): JavaEntityDataEntry[] => {
    const flags =
        (state.onFire ? JavaEntityFlag.OnFire : 0) |
        (state.sneaking ? JavaEntityFlag.Crouching : 0) |
        (state.sprinting ? JavaEntityFlag.Sprinting : 0) |
        (state.swimming ? JavaEntityFlag.Swimming : 0) |
        (state.invisible ? JavaEntityFlag.Invisible : 0) |
        (state.gliding ? JavaEntityFlag.FallFlying : 0);
    // The pose draws the body; one state wins, in the order a client would show them.
    const pose = state.sleeping
        ? JavaPose.Sleeping
        : state.gliding
          ? JavaPose.FallFlying
          : state.swimming
            ? JavaPose.Swimming
            : state.sneaking
              ? JavaPose.Crouching
              : JavaPose.Standing;
    const entries: JavaEntityDataEntry[] = [];
    const flagsAt = javaFieldIndex(javaType, 'Entity.DATA_SHARED_FLAGS_ID', JavaEntityDataSerializer.Byte, tables);
    if (flagsAt !== undefined)
        entries.push({ index: flagsAt, serializer: JavaEntityDataSerializer.Byte, value: flags });
    const poseAt = javaFieldIndex(javaType, 'Entity.DATA_POSE', JavaEntityDataSerializer.Pose, tables);
    if (poseAt !== undefined) entries.push({ index: poseAt, serializer: JavaEntityDataSerializer.Pose, value: pose });
    const babyAt = BABY_FIELDS.map((field) =>
        javaFieldIndex(javaType, field, JavaEntityDataSerializer.Boolean, tables)
    ).find((index) => index !== undefined);
    if (babyAt !== undefined)
        entries.push({ index: babyAt, serializer: JavaEntityDataSerializer.Boolean, value: state.baby === true });
    // Whether the entity is silent, which keeps a Java client from playing the sounds it plays
    // for the entity itself, such as its steps.
    const silentAt = javaFieldIndex(javaType, 'Entity.DATA_SILENT', JavaEntityDataSerializer.Boolean, tables);
    if (state.silent !== undefined && silentAt !== undefined)
        entries.push({ index: silentAt, serializer: JavaEntityDataSerializer.Boolean, value: state.silent });
    // The bed an entity that has lain in one lies in, which only a living entity has a field for.
    const bedAt = javaFieldIndex(
        javaType,
        'LivingEntity.SLEEPING_POS_ID',
        JavaEntityDataSerializer.OptionalBlockPos,
        tables
    );
    if (state.bed !== undefined && bedAt !== undefined)
        entries.push({ index: bedAt, serializer: JavaEntityDataSerializer.OptionalBlockPos, value: state.bed });
    const beamAt = javaFieldIndex(
        javaType,
        'EndCrystal.DATA_BEAM_TARGET',
        JavaEntityDataSerializer.OptionalBlockPos,
        tables
    );
    if (state.beam !== undefined && beamAt !== undefined)
        entries.push({ index: beamAt, serializer: JavaEntityDataSerializer.OptionalBlockPos, value: state.beam });
    const villagerAt = VILLAGER_DATA_FIELDS.map((field) =>
        javaFieldIndex(javaType, field, JavaEntityDataSerializer.VillagerData, tables)
    ).find((index) => index !== undefined);
    const villager = state.villager === undefined ? undefined : javaVillagerDataOf(state.villager, tables);
    if (villager !== undefined && villagerAt !== undefined)
        entries.push({ index: villagerAt, serializer: JavaEntityDataSerializer.VillagerData, value: villager });
    // A boat's paddles, which a client turns while their field is set.
    for (const [field, rowing] of [
        ['AbstractBoat.DATA_ID_PADDLE_LEFT', state.paddles?.left === true],
        ['AbstractBoat.DATA_ID_PADDLE_RIGHT', state.paddles?.right === true]
    ] as const) {
        const at = javaFieldIndex(javaType, field, JavaEntityDataSerializer.Boolean, tables);
        if (at !== undefined) entries.push({ index: at, serializer: JavaEntityDataSerializer.Boolean, value: rowing });
    }
    // A horse's flags, of which the server shows the stand; a client rears the horse while it is set.
    const horseFlagsAt = javaFieldIndex(javaType, 'AbstractHorse.DATA_ID_FLAGS', JavaEntityDataSerializer.Byte);
    if (horseFlagsAt !== undefined)
        entries.push({
            index: horseFlagsAt,
            serializer: JavaEntityDataSerializer.Byte,
            value: state.standing === true ? JAVA_HORSE_STANDING : 0
        });
    const dashAt = javaFieldIndex(javaType, 'Camel.DASH', JavaEntityDataSerializer.Boolean);
    if (dashAt !== undefined)
        entries.push({ index: dashAt, serializer: JavaEntityDataSerializer.Boolean, value: state.dashing === true });
    return entries;
};

/** No flags, standing and grown, which a Java client draws a new entity with. */
const NEW_ENTITY_STATE: ShownEntityState = {
    onFire: false,
    sneaking: false,
    sprinting: false,
    swimming: false,
    invisible: false,
    gliding: false,
    sleeping: false,
    baby: false
};

/**
 * What a client is told of an entity of a Java type it has just been shown, as
 * {@link JavaPresenter.showEntityState} compares it: {@link NEW_ENTITY_STATE}, so a state that is
 * no more than that needs no send. Which fields the type has decides how many values that is.
 */
const newEntityDataOf = (javaType: string | undefined, tables: JavaProtocol['tables']): string =>
    JSON.stringify(javaEntityDataOf(NEW_ENTITY_STATE, javaType, tables).map(({ value }) => value));

/**
 * A villager's data by the ids a Java client knows its type and its profession by, or undefined
 * for one this release has no entry for.
 * @javaSee Villager.DATA_VILLAGER_DATA
 */
const javaVillagerDataOf = (
    { type, profession, level }: ShownVillager,
    { VILLAGER_TYPES, VILLAGER_PROFESSIONS }: JavaProtocol['tables']
): JavaVillagerData | undefined => {
    const typeId = VILLAGER_TYPES.idOf(type);
    const professionId = VILLAGER_PROFESSIONS.idOf(profession);
    return typeId === undefined || professionId === undefined
        ? undefined
        : { type: typeId, profession: professionId, level };
};

/** Every part of a skin shown: the cape, the jacket, both sleeves, both trouser legs and the hat. */
export const ALL_SKIN_PARTS = 0x7f;

/**
 * The field that holds which parts of a player's skin are shown, as Java names it.
 * @javaSee Avatar.DATA_PLAYER_MODE_CUSTOMISATION
 */
// biome-ignore lint/plugin/no-british-spellings: Java's own field name, which the layout looks it up by.
export const SKIN_PARTS_FIELD = 'Avatar.DATA_PLAYER_MODE_CUSTOMISATION';

/**
 * `Set Entity Metadata` with the parts of a player's skin a client draws. A Java client draws no
 * cape, jacket, sleeves, trouser legs or hat on a player, its own included, until it is told.
 * @param entityId - The player's entity id.
 * @param parts - One bit a part, as a Java client's settings name them.
 * @param javaType - The Java type the client was shown the player as, which places the field.
 * @param tables - The tables of the release the client speaks.
 * @returns The packet, with no entries for a type without skin parts.
 */
export const javaSkinPartsOf = (
    entityId: number,
    parts: number,
    javaType: string | undefined,
    tables: JavaProtocol['tables'] = NEWEST_JAVA_RELEASE.tables
): JavaPayload<typeof SetEntityData> => {
    const index = javaFieldIndex(javaType, SKIN_PARTS_FIELD, JavaEntityDataSerializer.Byte, tables);
    return {
        entityId,
        entries: index === undefined ? [] : [{ index, serializer: JavaEntityDataSerializer.Byte, value: parts }]
    };
};

/**
 * Sends one Java packet to the session's client. A packet that waits behind a chunk still being
 * compressed returns a promise for when it is handed to the transport.
 */
export type JavaSend = <D extends JavaPacketDefinition>(definition: D, value: JavaPayload<D>) => Promise<void> | void;

/**
 * A player's flying speed, which Bedrock's abilities send too.
 * @javaSource Abilities.<init>
 */
const JAVA_FLYING_SPEED = 0.05;

/**
 * A player's walking speed, which Bedrock's abilities send too.
 * @javaSource Abilities.<init>
 */
const JAVA_WALKING_SPEED = 0.1;

/** One attribute as `Update Attributes` carries it. */
type JavaAttributeSnapshot = JavaPayload<typeof UpdateAttributes>['attributes'][number];

/**
 * The modifiers Speed and Slowness put on Java's `movement_speed` a level, under Java's ids.
 * @javaSee MobEffects.SPEED
 * @javaSee MobEffects.SLOWNESS
 */
const JAVA_MOVEMENT_EFFECTS = [
    { effect: 'minecraft:speed', id: 'minecraft:effect.speed', perLevel: 0.20000000298023224 },
    { effect: 'minecraft:slowness', id: 'minecraft:effect.slowness', perLevel: -0.15000000596046448 }
] as const;

/**
 * The modifier a sprint puts on Java's `movement_speed`.
 * @javaSource LivingEntity.SPEED_MODIFIER_SPRINTING
 */
const JAVA_SPRINTING_MODIFIER = {
    id: 'minecraft:sprinting',
    amount: 0.30000001192092896,
    operation: 'add_multiplied_total'
} as const;

/**
 * The id of the modifier powder snow's cold puts on Java's `movement_speed`.
 * @javaSource LivingEntity.SPEED_MODIFIER_POWDER_SNOW_ID
 */
const JAVA_POWDER_SNOW_MODIFIER = 'minecraft:powder_snow';

/**
 * The modifiers on a player's movement: powder snow's slowdown, Speed's and Slowness's for its
 * effects, and its sprint.
 */
const javaMovementModifiersOf = ({
    effects,
    sprinting,
    frost = 0
}: ShownMovement): JavaAttributeSnapshot['modifiers'] => {
    const held = new Map(effects.map(({ id, amplifier }) => [id, amplifier]));
    const modifiers: JavaAttributeSnapshot['modifiers'] = JAVA_MOVEMENT_EFFECTS.flatMap(({ effect, id, perLevel }) => {
        const amplifier = held.get(effect);
        return amplifier === undefined
            ? []
            : [{ id, amount: perLevel * (amplifier + 1), operation: 'add_multiplied_total' as const }];
    });
    if (frost !== 0) modifiers.unshift({ id: JAVA_POWDER_SNOW_MODIFIER, amount: frost, operation: 'add_value' });
    return sprinting ? [...modifiers, JAVA_SPRINTING_MODIFIER] : modifiers;
};

/**
 * Java's attribute for each Bedrock attribute a Java client is shown of its own player, and the
 * base it takes: a Bedrock health's maximum is Java's `max_health`.
 */
const JAVA_ATTRIBUTE_OF: ReadonlyMap<
    string,
    { readonly attribute: string; readonly base: (attribute: Attribute) => number }
> = new Map([
    [AttributeIds.Movement, { attribute: 'minecraft:movement_speed', base: (attribute) => attribute.getValue() }],
    [AttributeIds.Health, { attribute: 'minecraft:max_health', base: (attribute) => attribute.getMax() }],
    [
        AttributeIds.KnockbackResistence,
        { attribute: 'minecraft:knockback_resistance', base: (attribute) => attribute.getValue() }
    ],
    [AttributeIds.Luck, { attribute: 'minecraft:luck', base: (attribute) => attribute.getValue() }]
]);

/**
 * A player's own attributes as `Update Attributes` carries them. The rest of what Bedrock keeps,
 * the vitals and experience among it, reach a Java client through their own packets.
 */
export const javaAttributesOf = (attributes: readonly Attribute[], own: ShownMovement): JavaAttributeSnapshot[] =>
    attributes.flatMap((attribute) => {
        const java = JAVA_ATTRIBUTE_OF.get(attribute.getName());
        if (java === undefined) return [];
        const modifiers = attribute.getName() === AttributeIds.Movement ? javaMovementModifiersOf(own) : [];
        return [{ attribute: java.attribute, base: java.base(attribute), modifiers }];
    });

/** Java's game modes, by Bedrock's numbers: Bedrock's spectator is 6, Java's is 3. */
export const javaGameModeOf = (gamemode: Gametype): number =>
    gamemode === Gametype.SPECTATOR ? 3 : gamemode === Gametype.CREATIVE ? 1 : gamemode === Gametype.ADVENTURE ? 2 : 0;

/**
 * The game mode a Java game mode id names, by Bedrock's numbers. An id past Java's four is
 * survival, as Java's `GameType.byId` reads it.
 * @javaSee GameType.byId
 */
export const gametypeOfJava = (mode: number): Gametype =>
    mode === 3
        ? Gametype.SPECTATOR
        : mode === 1
          ? Gametype.CREATIVE
          : mode === 2
            ? Gametype.ADVENTURE
            : Gametype.SURVIVAL;

/**
 * The Overworld's world clock, by its index in the `minecraft:world_clock` registry a client was
 * configured with: the clock its sky draws from.
 */
const overworldClockOf = (tables: JavaProtocol['tables']): number =>
    Math.max(0, configuredIndexOf(tables, 'minecraft:world_clock', 'minecraft:overworld'));

/** Java's spelling of the vanilla dimensions, which a `dimension_type` id and its level share. */
const OVERWORLD = 'minecraft:overworld';
const NETHER = 'minecraft:the_nether';

/**
 * The world a Java player spawns into, as `Login (play)` and `Respawn` both carry it. The level
 * takes the dimension type's name, as vanilla's three do. A type the client was not configured
 * with, a custom one, is drawn as the Overworld's.
 * @param dimension - The dimension the player is in.
 * @param gamemode - The player's game mode.
 * @param tables - The tables of the release the client speaks, whose dimension types it was configured with.
 * @returns The spawn fields.
 */
export const javaSpawnInfoOf = (
    { id, seaLevel }: ShownDimension,
    gamemode: Gametype,
    tables: JavaProtocol['tables'] = NEWEST_JAVA_RELEASE.tables
) => {
    const index = configuredIndexOf(tables, 'minecraft:dimension_type', id);
    return {
        dimensionType:
            index === -1 ? Math.max(0, configuredIndexOf(tables, 'minecraft:dimension_type', OVERWORLD)) : index,
        dimension: id,
        hashedSeed: 0n,
        gameMode: javaGameModeOf(gamemode),
        previousGameMode: null,
        isDebug: false,
        isFlat: false,
        deathLocation: null,
        portalCooldown: 0,
        seaLevel
    };
};

/** `Respawn`'s `dataToKeep` for a player who lives on: its attributes (1) and its entity data (2). */
const KEEP_ALL_DATA = 3;

/**
 * A title instruction as the Java packet that carries it. A Java client keeps a title's timing
 * until a reset, as a Bedrock client does.
 * @param send - Sends the packet.
 * @param title - The instruction.
 */
export const sendJavaTitle = (
    send: JavaSend,
    title: ShownTitle,
    fill: (text: JavaText) => JavaText = (text) => text
): void => {
    switch (title.kind) {
        case 'clear':
            send(ClearTitles, { resetTimes: false });
            return;
        case 'reset':
            send(ClearTitles, { resetTimes: true });
            return;
        case 'times':
            send(SetTitlesAnimation, { fadeIn: title.fadeIn, stay: title.stay, fadeOut: title.fadeOut });
            return;
    }
    const value =
        typeof title.text === 'string' ? (title.raw === true ? javaRawTextOf(title.text) : title.text) : title.text;
    const text = fill(value);
    if (title.kind === 'title') send(SetTitleText, { text });
    else if (title.kind === 'subtitle') send(SetSubtitleText, { text });
    else send(SetActionBarText, { text });
};

/** Java's display slot for each slot Bedrock has; Java has team-colored sidebars Bedrock lacks. */
const JAVA_DISPLAY_SLOTS: ReadonlyMap<string, JavaDisplaySlot> = new Map([
    ['list', JavaDisplaySlot.List],
    ['sidebar', JavaDisplaySlot.Sidebar],
    ['belowname', JavaDisplaySlot.BelowName]
]);

/**
 * A message as Java text. A player's chat takes vanilla's `chat.type.text` translation, which
 * draws `<name> message`; a Bedrock translation key loses the `%` Bedrock marks it with; a
 * `rawtext` object, which `/tellraw` sends, and a behavior pack's line keep the look their `§` codes
 * have on Bedrock.
 * @param message - The message.
 * @returns The text.
 */
export const javaTextOf = ({ message, kind, parameters, needsTranslation, sourceName }: ShownMessage): JavaText => {
    if (kind === 'chat' && sourceName !== '') return { translate: 'chat.type.text', with: [sourceName, message] };
    if (needsTranslation || kind === 'translation') {
        return {
            translate: message.replace(/^%/, ''),
            with: parameters.map((parameter) => parameter.replace(/^%/, ''))
        };
    }
    if (kind === 'rawText') return javaRawMessageOf(message);
    if (kind === 'packLine') return fromBedrockText(message);
    return message;
};

/** What a chunk queued for a Java client counts against the session's queue limit, as an estimate. */
const JAVA_QUEUED_CHUNK_BYTES = 64 * 1024;

/**
 * The entity types a Java client draws facing the other way from their yaw: the ender dragon,
 * whose Java `yRot` points at its tail, since `EnderDragon.aiStep` flies it along the negative z
 * of its own facing. The server keeps every entity's yaw the way it faces, which is what Bedrock
 * draws, so a Java client is sent the dragon's turned half a circle.
 *
 * @javaSee EnderDragon.aiStep
 */
const TAIL_FACING_TYPES: ReadonlySet<string> = new Set(['minecraft:ender_dragon']);

/** A yaw turned half a circle, kept within -180 to 180. */
const turnedAround = (yaw: number): number => (yaw >= 0 ? yaw - 180 : yaw + 180);

/** One Java client's half of a session. */
export class JavaPresenter implements SessionPresenter {
    public readonly edition = 'java';
    /** The id the next server-initiated move carries; the join's position took 1. */
    private nextTeleport = 2;
    /** The players the client was shown, by entity, whose profiles leave its tab list with them. */
    private readonly shownPlayers = new Map<bigint, string>();
    private readonly entities: EditionTranslation<string, number | undefined>;
    /** The tables of the release the client speaks, which the ids it is sent come from. */
    private readonly tables: JavaProtocol['tables'];
    /** The shared flags and pose each shown entity was last sent, as `flags,pose`. */
    private readonly entityData = new Map<bigint, string>();
    /** Who holds each shown entity's leash as the client was last told; an entity left out is led by nobody. */
    private readonly leashHolders = new Map<bigint, bigint>();
    /** The stack each item entity was shown with, which a merge changes the count of. */
    private readonly itemStacks = new Map<bigint, ShownStack>();
    /** The dead entities whose bodies vanished at the end of their death animation, which the client no longer holds. */
    private readonly vanished = new Set<bigint>();
    /** The shown entities whose yaw a Java client reads turned around; see {@link TAIL_FACING_TYPES}. */
    private readonly tailFacing = new Set<bigint>();
    /** The Java type each entity was shown as, by name, which says where its entity data goes. */
    private readonly javaTypes = new Map<bigint, string>();
    /** The client's own player's UUID, once its tab list entry was sent. */
    private ownUuid: string | undefined;
    /** The objectives the client was told of, with the display name it was last sent. */
    private readonly objectives = new Map<string, string>();
    /** The objective each Java display slot shows. */
    private readonly slots = new Map<JavaDisplaySlot, string>();
    /** The weather the client was last shown, or undefined before it was shown any. */
    private weather: Weather | undefined;
    /** The holders each known objective has a score sent for, which a later snapshot without them resets. */
    private readonly holders = new Map<string, Set<string>>();

    /**
     * @param send - Sends to the session's client.
     * @param ownRuntimeId - The session's own player, whose moves its client is told.
     * @param blocks - Bedrock runtime ids to Java state ids, which every Java session can share.
     * @param items - Bedrock item identifiers to Java item ids, which every Java session can share.
     * @param columns - The world's chunks as a Java client is sent them, which every Java session
     *   can share.
     * @param customItems - The custom items, which a stack shows as its base item with a model.
     * @param chat - The connection's secure chat.
     * @param chatSessionOf - The chat session a listed player's client named.
     * @param addonTextOf - An addon's own text for a translation key.
     * @param release - The release the client speaks, whose ids it is sent; `blocks`, `items` and
     *   `columns` must give the ids of the same release.
     * @param forms - What the player's forms need of the session: whether the player is too busy
     *   for one, and how to answer one in the player's place.
     */
    public constructor(
        private readonly send: JavaSend,
        private readonly ownRuntimeId: bigint,
        private readonly blocks: EditionTranslation<number, number> = javaBlockTranslation(),
        private readonly items: EditionTranslation<string, number | undefined> = javaItemTranslation(),
        private readonly columns: JavaChunkTranslator = new JavaChunkTranslator(blocks),
        private readonly customItems?: Pick<JavaCustomItems, 'stackOf'>,
        private readonly chat?: JavaChat,
        private readonly chatSessionOf: (uuid: string) => JavaChatSession | undefined = () => undefined,
        private readonly addonTextOf: (key: string) => string | undefined = () => undefined,
        private readonly release: JavaProtocol = NEWEST_JAVA_RELEASE,
        private readonly forms: JavaFormHost = { busy: () => false, answer: () => {} }
    ) {
        this.tables = release.tables;
        this.entities = javaEntityTranslation(release.tables);
        // The client's own player is never shown through `showEntity`, but its state and its skin
        // parts are sent all the same.
        this.javaTypes.set(ownRuntimeId, 'minecraft:player');
    }

    /**
     * The parts of its own skin the client was last told to draw, which a respawn after a death
     * sends again.
     */
    private ownSkinParts = ALL_SKIN_PARTS;

    /** How fast the client takes its chunks, which it says after each batch. */
    public readonly chunkPace = new JavaChunkPace();

    /** The chunk the client's view was last centered on, which a center only moves. */
    private center: { readonly x: number; readonly z: number } | undefined;

    /**
     * Chunks as vanilla sends them: `Set Center Chunk` when the view moves, and each batch between
     * `Chunk Batch Start` and `Chunk Batch Finished`, with the light the server's light engine
     * keeps. Each chunk is written once the one before it was handed to the transport, so at most
     * one waits uncompressed. The session decides which chunks, and when.
     */
    public readonly chunkWire: ChunkWire = {
        // Written when it is sent, from the column as it is then, so a queued chunk keeps only an
        // estimate of its bytes against the queue's limit.
        prepare: (chunk) => ({ chunk, memoryBytes: JAVA_QUEUED_CHUNK_BYTES }),
        center: async ({ x, z }) => {
            if (this.center?.x === x && this.center.z === z) return;
            this.center = { x, z };
            this.send(SetCenterChunk, { x, z });
        },
        send: async (chunks, session, progress) => {
            const systems = session.getWorld().getSystems();
            const light: JavaChunkLight = {
                sky: (chunkX, sectionY, chunkZ) => systems.getSectionLight('sky', chunkX, sectionY, chunkZ),
                block: (chunkX, sectionY, chunkZ) => systems.getSectionLight('block', chunkX, sectionY, chunkZ)
            };
            this.send(ChunkBatchStart, {});
            let batchSize = 0;
            for (const [index, { chunk }] of chunks.entries()) {
                // The client answers a batch cut short by a change of world too.
                if (!progress.stillCurrent()) break;
                progress.sending(index);
                await this.send(LevelChunkWithLight, this.columns.columnOf(chunk, light));
                progress.sent(index);
                batchSize += 1;
            }
            this.send(ChunkBatchFinished, { batchSize });
            this.chunkPace.batchSent();
        },
        forget: async (chunks) => {
            for (const { x, z } of chunks) this.send(ForgetLevelChunk, { x, z });
        },
        // The server simulates as far as it shows, as the login's two distances say.
        radius: async (distance) => {
            this.send(SetChunkCacheRadius, { radius: distance });
            this.send(SetSimulationDistance, { distance });
        },
        pace: this.chunkPace
    };

    /**
     * The window's state id, which the client echoes with each click so the server can tell a click
     * made on a stale screen. Moved on with every change the server sends.
     */
    private stateId = 0;

    /** The seed of the next sound, which picks among an event's sound files: one more each sound. */
    private soundSeed = 0n;

    /** How the sounds this client is sent name Bedrock's entity types and blocks. */
    private readonly soundTranslations: JavaSoundTranslations = {
        entityTypeOf: (bedrockType) => {
            const id = this.entities.toJava(bedrockType);
            return id === undefined ? undefined : this.tables.ENTITY_TYPES.nameOf(id);
        },
        blockOf: (runtimeId) => this.tables.BLOCK_STATES.stateOf(this.blocks.toJava(runtimeId))?.name
    };

    /** The storage screen open on the client, and how many of its slots are the block's. */
    private openScreenByWindow:
        | { readonly window: number; readonly size: number; readonly screen: WindowTypes; totalShown?: boolean }
        | undefined;

    /**
     * A stack in Java's terms; an item Java has nothing for shows as an empty slot. A container
     * item's slots go in its `minecraft:container`, up to the last one Java shows anything in, as
     * vanilla lists them, and a bundle's stacks in its `minecraft:bundle_contents`, less any Java
     * has nothing for.
     * @javaSee ItemContainerContents.fromItems
     */
    private javaStackOf(stack: ShownStack | null): JavaItemStack | null {
        if (stack === null) return null;
        // A custom item is its base item naming its own model, under what the stack itself sets.
        const custom = this.items.toJava(stack.name) === undefined ? this.customItems?.stackOf(stack.name) : undefined;
        const item = custom === undefined ? this.items.toJava(stack.name) : this.tables.ITEMS.idOf(custom.base);
        if (item === undefined) return null;
        const slots = (stack.contents ?? []).map((slot) => this.javaStackOf(slot));
        const last = slots.findLastIndex((slot) => slot !== null);
        const bundle = (stack.bundle ?? []).flatMap((held) => this.javaStackOf(held) ?? []);
        const components = {
            ...custom?.components,
            ...javaItemComponentsOf(stack),
            ...(last < 0 ? {} : { 'minecraft:container': slots.slice(0, last + 1) }),
            ...(bundle.length === 0 ? {} : { 'minecraft:bundle_contents': bundle })
        };
        return Object.keys(components).length === 0
            ? { item, count: stack.count }
            : { item, count: stack.count, components };
    }

    /**
     * Sends `Update Time` with the game time and the Overworld's clock, which runs at the client
     * between updates unless the day is held.
     */
    public async sendTime({ dayTime, gameTime, advancing }: ShownTime): Promise<void> {
        this.send(SetTime, {
            gameTime: BigInt(gameTime),
            clocks: [
                {
                    clock: overworldClockOf(this.tables),
                    totalTicks: BigInt(dayTime),
                    partialTick: 0,
                    rate: advancing ? 1 : 0
                }
            ]
        });
    }

    /** Sends `Game Event` 3, which sets the client's own game mode. */
    public async sendGamemode(gamemode: Gametype): Promise<void> {
        this.send(GameEvent, { event: CHANGE_GAME_MODE, value: javaGameModeOf(gamemode) });
    }

    /** Not shown: a Java client is not told the server's default game mode. */
    public async sendDefaultGameMode(): Promise<void> {}

    /** Nothing to answer: a Java client does not wait for the server to confirm a close. */
    public async containerClosed(window: number): Promise<void> {
        if (this.openScreenByWindow?.window === window) this.openScreenByWindow = undefined;
    }

    /**
     * Sends `Player Info Update` with a listed player's game mode, which its tab list entry
     * shows. A player the client has no entry for is not shown.
     */
    public async sendPlayerGameMode(runtimeId: bigint, gamemode: Gametype): Promise<void> {
        const uuid = runtimeId === this.ownRuntimeId ? this.ownUuid : this.shownPlayers.get(runtimeId);
        if (uuid === undefined) return;
        this.send(PlayerInfoUpdateGameMode, {
            actions: PlayerInfoAction.UpdateGameMode,
            players: [{ uuid, gameMode: javaGameModeOf(gamemode) }]
        });
    }

    /** Not shown: Java has no packet of its own for these; its abilities carry what it needs. */
    public async sendInteractionSettings(): Promise<void> {}

    /**
     * Sends `Player Abilities` for the client's own player, from its game mode and flight as
     * Bedrock's `UpdateAbilities` reads them. Another player's abilities are not shown to a Java
     * client, which has no packet for them.
     * @javaSee GameType.updatePlayerAbilities
     */
    public async sendAbilities(target: AbilityTarget): Promise<void> {
        if (target.runtimeId !== this.ownRuntimeId) return;
        const creative = target.gamemode === Gametype.CREATIVE;
        const spectator = target.gamemode === Gametype.SPECTATOR;
        const flags =
            (creative || spectator ? JavaAbilityFlag.Invulnerable : 0) |
            (spectator || target.flying ? JavaAbilityFlag.Flying : 0) |
            (creative || spectator || target.canFly ? JavaAbilityFlag.MayFly : 0) |
            (creative ? JavaAbilityFlag.Instabuild : 0);
        this.send(PlayerAbilities, { flags, flyingSpeed: JAVA_FLYING_SPEED, walkingSpeed: JAVA_WALKING_SPEED });
    }

    /** Not sent: a Java client's tab list fills as players come into view, from {@link showEntity}. */
    public async sendPlayerList(): Promise<void> {}

    /**
     * Lists a profile in the client's tab list. A Java client draws a player's skin from the
     * `textures` property of its entry, its own player's included, and the default skin without one.
     * A profile with a game mode is listed with it. A profile with a display name is listed with it,
     * so a tab-list name set before the player came into view is shown at once.
     * @param profile - The player's profile.
     */
    public listProfile({ uuid, name, displayName, textures, gamemode }: ShownProfile): void {
        this.send(PlayerInfoAdd, {
            actions: PlayerInfoAction.AddPlayer | PlayerInfoAction.UpdateListed,
            players: [
                {
                    uuid,
                    name,
                    properties: textures === undefined ? [] : [{ name: 'textures', ...textures }],
                    listed: true
                }
            ]
        });
        // The player's chat session, by which the client checks the player's signed messages.
        const session = this.chat?.enabled === true ? this.chatSessionOf(uuid) : undefined;
        if (session !== undefined) this.sendChatSession(uuid, session);
        if (displayName !== undefined) this.sendListedName(uuid, displayName);
        if (gamemode === undefined) return;
        this.send(PlayerInfoUpdateGameMode, {
            actions: PlayerInfoAction.UpdateGameMode,
            players: [{ uuid, gameMode: javaGameModeOf(gamemode) }]
        });
    }

    /**
     * Updates a listed player's display name in the client's tab list, or clears it so the login
     * name shows again. Sends `Player Info Update` with {@link PlayerInfoAction.UpdateDisplayName}.
     * A player the client has no entry for is not shown.
     * @param uuid - The listed player.
     * @param name - The display name, or undefined to clear it.
     */
    public setListedName(uuid: string, name?: string): void {
        if (!this.lists(uuid)) return;
        this.sendListedName(uuid, name);
    }

    /** Sends a display name update for a listed player. */
    private sendListedName(uuid: string, name?: string): void {
        this.send(PlayerInfoUpdateDisplayName, {
            actions: PlayerInfoAction.UpdateDisplayName,
            players: [{ uuid, displayName: name ?? null }]
        });
    }

    /**
     * Shares a player's new chat session, when the client lists the player.
     * @param uuid - The player.
     * @param session - The session its client named.
     */
    public shareChatSession(uuid: string, session: JavaChatSession): void {
        if (this.chat?.enabled !== true || !this.lists(uuid)) return;
        this.sendChatSession(uuid, session);
    }

    /** Whether the client's tab list has a player, which a message from the player needs. */
    private lists(uuid: string): boolean {
        return uuid === this.ownUuid || [...this.shownPlayers.values()].includes(uuid);
    }

    /** Sends `Player Info Update` with one player's chat session. */
    private sendChatSession(uuid: string, session: JavaChatSession): void {
        this.send(PlayerInfoInitializeChat, { actions: INITIALIZE_CHAT, players: [{ uuid, session }] });
    }

    /**
     * Lists the client's own player in its tab list, which later changes of its game mode update.
     * @param profile - The player's profile.
     */
    public listOwnProfile(profile: ShownProfile): void {
        this.ownUuid = profile.uuid;
        this.listProfile(profile);
    }

    /**
     * Moves the client's own player, whose feet Java places where the contract names its eyes,
     * less the eye height. Another player's move comes with other players in PR 10.
     */
    public async sendMove({ runtimeId, position, yaw, pitch }: ShownMove): Promise<void> {
        if (runtimeId !== this.ownRuntimeId) return;
        this.send(SynchronizePlayerPosition, {
            teleportId: this.nextTeleport++,
            x: position.getX(),
            y: position.getY() - EYE_HEIGHT,
            z: position.getZ(),
            velocityX: 0,
            velocityY: 0,
            velocityZ: 0,
            yaw,
            pitch,
            flags: 0
        });
    }

    /**
     * Shows an entity by its plain facts: a player's profile first, which a player entity needs
     * in the client's tab list, then `Spawn Entity` and the head's facing. An entity with no facts,
     * of a type Java has no entity for, or a painting that faces no wall, is not shown. A painting
     * is then sent its variant, which a Java client draws the picture from.
     *
     * A hanging entity's facing goes in the packet's data. A Java client hangs a painting by it
     * and throws, dropping the connection, on one that is not horizontal, so a painting whose
     * facing is not yet logged must not be sent with the default 0, which is down.
     * @javaSee HangingEntity.recreateFromPacket
     */
    public async showEntity(entity: ShownEntity): Promise<void> {
        const facts = entity.describe?.();
        const type = facts === undefined ? undefined : this.entities.toJava(facts.type);
        if (facts === undefined || type === undefined) return;
        if (facts.type === PAINTING && facts.facing === undefined) return;
        const runtimeId = entity.getRuntimeId();
        if (facts.player !== undefined) {
            this.listProfile(facts.player);
            this.shownPlayers.set(runtimeId, facts.player.uuid);
        }
        this.vanished.delete(runtimeId);
        const javaType = this.tables.ENTITY_TYPES.nameOf(type);
        if (javaType === undefined) this.javaTypes.delete(runtimeId);
        else this.javaTypes.set(runtimeId, javaType);
        const turned = TAIL_FACING_TYPES.has(facts.type);
        if (turned) this.tailFacing.add(runtimeId);
        else this.tailFacing.delete(runtimeId);
        const yaw = turned ? turnedAround(facts.yaw) : facts.yaw;
        const headYaw = turned ? turnedAround(facts.headYaw) : facts.headYaw;
        this.send(AddEntity, {
            entityId: Number(runtimeId),
            uuid: facts.player?.uuid ?? entityUuidOf(runtimeId),
            type,
            x: facts.feet.x,
            y: facts.feet.y,
            z: facts.feet.z,
            velocity: null,
            pitch: facts.pitch,
            yaw,
            headYaw,
            data: facts.facing === undefined ? 0 : JAVA_DIRECTION[facts.facing]
        });
        this.send(RotateHead, { entityId: Number(runtimeId), headYaw });
        // A fireball's push each tick, which the client moves it by between moves.
        const flight = projectileFlight(facts.type, {});
        if (flight.order === 'hurting')
            this.send(ProjectilePower, { entityId: Number(runtimeId), power: flight.acceleration ?? 0 });
        if (facts.player !== undefined) await this.showSkinParts(runtimeId, facts.player.skinParts ?? ALL_SKIN_PARTS);
        // Only what it has: a client shows an entity it was just told of with empty hands.
        const equipment = this.javaEquipmentOf(facts.equipment ?? {}).filter(({ item }) => item !== null);
        if (equipment.length > 0) this.send(SetEquipment, { entityId: Number(runtimeId), equipment });
        this.entityData.delete(runtimeId);
        this.leashHolders.delete(runtimeId);
        if (facts.state !== undefined) await this.showEntityState(runtimeId, facts.state);
        // What an item and an orb are drawn as: without it, an item is a stack of nothing and an
        // orb the smallest there is.
        if (facts.item !== undefined) {
            this.itemStacks.set(runtimeId, facts.item);
            this.sendItemStack(runtimeId, facts.item);
        }
        // What a rocket's burst is drawn from, the glider it boosts, and whether it flies straight.
        if (facts.firework !== undefined) {
            const { item, attachedTo, shotAtAngle } = facts.firework;
            const entries: JavaEntityDataEntry[] = [];
            const itemAt = javaFieldIndex(
                javaType,
                'FireworkRocketEntity.DATA_ID_FIREWORKS_ITEM',
                JavaEntityDataSerializer.ItemStack,
                this.tables
            );
            if (itemAt !== undefined)
                entries.push({
                    index: itemAt,
                    serializer: JavaEntityDataSerializer.ItemStack,
                    value: this.javaStackOf(item)
                });
            const attachedAt = javaFieldIndex(
                javaType,
                'FireworkRocketEntity.DATA_ATTACHED_TO_TARGET',
                JavaEntityDataSerializer.OptionalUnsignedInt,
                this.tables
            );
            if (attachedAt !== undefined)
                entries.push({
                    index: attachedAt,
                    serializer: JavaEntityDataSerializer.OptionalUnsignedInt,
                    value: attachedTo === undefined ? null : Number(attachedTo)
                });
            const angleAt = javaFieldIndex(
                javaType,
                'FireworkRocketEntity.DATA_SHOT_AT_ANGLE',
                JavaEntityDataSerializer.Boolean,
                this.tables
            );
            if (angleAt !== undefined)
                entries.push({ index: angleAt, serializer: JavaEntityDataSerializer.Boolean, value: shotAtAngle });
            if (entries.length > 0) this.send(SetEntityData, { entityId: Number(runtimeId), entries });
        }
        const valueAt = javaFieldIndex(javaType, 'ExperienceOrb.DATA_VALUE', JavaEntityDataSerializer.Int, this.tables);
        if (facts.experience !== undefined && valueAt !== undefined) {
            this.send(SetEntityData, {
                entityId: Number(runtimeId),
                entries: [{ index: valueAt, serializer: JavaEntityDataSerializer.Int, value: facts.experience }]
            });
        }
        // The picture a painting shows. Without it a Java client draws the first variant of its
        // registry, whose size can differ from the wall the server checked.
        const paintingAt = javaFieldIndex(
            javaType,
            'Painting.DATA_PAINTING_VARIANT_ID',
            JavaEntityDataSerializer.PaintingVariant,
            this.tables
        );
        if (facts.paintingVariant !== undefined && paintingAt !== undefined) {
            this.send(SetEntityData, {
                entityId: Number(runtimeId),
                entries: [
                    {
                        index: paintingAt,
                        serializer: JavaEntityDataSerializer.PaintingVariant,
                        value: { id: facts.paintingVariant }
                    }
                ]
            });
        }
    }

    /**
     * Sends `Set Entity Metadata` with the shared flags and the pose, when they differ from what
     * the client was last sent; a client shows a new entity standing, with no flags. Bedrock's
     * metadata changes for much a Java client does not show, such as the air a player has left.
     * An entity the client was never shown is sent nothing, since there is no type to place its
     * fields by.
     *
     * A change of who holds its leash goes out as `Link Entities`, which a client that starts
     * seeing a leashed mob is sent too, the holder 0 when the lead is cut.
     * @javaSee ServerEntity.sendPairingData
     */
    public async showEntityState(runtimeId: bigint, state: ShownEntityState): Promise<void> {
        this.showLeashHolder(runtimeId, state.leashHolder);
        const javaType = this.javaTypes.get(runtimeId);
        const entries = javaEntityDataOf(state, javaType, this.tables);
        if (entries.length === 0) return;
        const shown = JSON.stringify(entries.map(({ value }) => value));
        if ((this.entityData.get(runtimeId) ?? newEntityDataOf(javaType, this.tables)) === shown) return;
        this.entityData.set(runtimeId, shown);
        this.send(SetEntityData, { entityId: Number(runtimeId), entries });
    }

    /**
     * Sends `Link Entities` when who holds an entity's leash differs from what the client was
     * last told. A client shown the entity afresh was told nobody.
     * @javaSee ClientboundSetEntityLinkPacket.<init>(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Entity;)V
     */
    private showLeashHolder(runtimeId: bigint, holder: bigint | undefined): void {
        if (!this.javaTypes.has(runtimeId) || this.leashHolders.get(runtimeId) === holder) return;
        if (holder === undefined) this.leashHolders.delete(runtimeId);
        else this.leashHolders.set(runtimeId, holder);
        this.send(SetEntityLink, { sourceId: Number(runtimeId), destId: holder === undefined ? 0 : Number(holder) });
    }

    /**
     * Sends the parts of a player's skin the client draws, its own player's included.
     * @param runtimeId - The player.
     * @param parts - One bit a part, the cape first.
     */
    public async showSkinParts(runtimeId: bigint, parts: number): Promise<void> {
        if (runtimeId === this.ownRuntimeId) this.ownSkinParts = parts;
        const skin = javaSkinPartsOf(Number(runtimeId), parts, this.javaTypes.get(runtimeId), this.tables);
        if (skin.entries.length > 0) this.send(SetEntityData, skin);
    }

    /** Every slot, so one emptied since the last send is cleared, in Java's slots and items. */
    private javaEquipmentOf(equipment: ShownEquipment) {
        return JAVA_EQUIPMENT_SLOTS.map(([name, slot]) => ({ slot, item: this.javaStackOf(equipment[name] ?? null) }));
    }

    /** Sends `Set Equipment` with every slot, the empty ones included. */
    public async showEquipment(runtimeId: bigint, equipment: ShownEquipment): Promise<void> {
        this.send(SetEquipment, { entityId: Number(runtimeId), equipment: this.javaEquipmentOf(equipment) });
    }

    /**
     * Sends the player's own shared flags and pose again, though they did not change: a Java
     * client that started a glide shows it until it is told otherwise, which is why Java's
     * `stopFallFlying` sets the flag and clears it again to force the send.
     * @javaSee LivingEntity.stopFallFlying
     */
    public async showGlideRefused(player: ShownActorData): Promise<void> {
        // No state is the empty string, so the next state differs from what was last sent.
        this.entityData.set(player.getRuntimeId(), '');
        await this.showActorData(player);
    }

    /**
     * Sends `Entity Event` 17, the rocket's burst, as Java's `FireworkRocketEntity.explode` does.
     * @javaSee FireworkRocketEntity.explode
     */
    public async showFireworkExplosion(rocket: bigint): Promise<void> {
        this.send(EntityEvent, { entityId: Number(rocket), event: JavaEntityEvent.FireworksExplode });
    }

    /**
     * Sends nothing: a Java client boosts its own player from the rocket's attached entity, which
     * the rocket's entity data names.
     */
    public async showGlideBoost(): Promise<void> {}

    /** Sends `Set Entity Metadata` with the item entity's stack and its new count. */
    public async showItemCount(item: bigint, count: number): Promise<void> {
        const shown = this.itemStacks.get(item);
        if (shown === undefined) return;
        const stack = { ...shown, count };
        this.itemStacks.set(item, stack);
        this.sendItemStack(item, stack);
    }

    /** Sends the stack an item entity holds, which Java has no count-only update for. */
    private sendItemStack(runtimeId: bigint, stack: ShownStack): void {
        const index = javaFieldIndex(
            this.javaTypes.get(runtimeId),
            'ItemEntity.DATA_ITEM',
            JavaEntityDataSerializer.ItemStack,
            this.tables
        );
        if (index === undefined) return;
        this.send(SetEntityData, {
            entityId: Number(runtimeId),
            entries: [{ index, serializer: JavaEntityDataSerializer.ItemStack, value: this.javaStackOf(stack) }]
        });
    }

    /**
     * Sends `Remove Entities`, unless the body already vanished at the end of its death, and
     * takes a player off the tab list too.
     */
    public async hideEntity(runtimeId: bigint): Promise<void> {
        this.entityData.delete(runtimeId);
        this.leashHolders.delete(runtimeId);
        this.itemStacks.delete(runtimeId);
        this.tailFacing.delete(runtimeId);
        this.javaTypes.delete(runtimeId);
        if (!this.vanished.delete(runtimeId)) this.send(RemoveEntities, { entityIds: [Number(runtimeId)] });
        const uuid = this.shownPlayers.get(runtimeId);
        if (uuid === undefined) return;
        this.shownPlayers.delete(runtimeId);
        this.send(PlayerInfoRemove, { uuids: [uuid] });
    }

    /**
     * Sends the entity's health as 0, then `Entity Event` 3, as vanilla's `LivingEntity.die` does.
     * The event alone tips a mob over, and a player only once its health reads 0: the client
     * leaves a player's health to the server. An entity Java does not shape as a living one has
     * no health and no death animation, and is sent neither.
     * @javaSee LivingEntity.die
     */
    public async showEntityDying(runtimeId: bigint): Promise<void> {
        const entityId = Number(runtimeId);
        const health = javaFieldIndex(
            this.javaTypes.get(runtimeId),
            'LivingEntity.DATA_HEALTH_ID',
            JavaEntityDataSerializer.Float,
            this.tables
        );
        if (health === undefined) return;
        this.send(SetEntityData, {
            entityId,
            entries: [{ index: health, serializer: JavaEntityDataSerializer.Float, value: 0 }]
        });
        this.send(EntityEvent, { entityId, event: JavaEntityEvent.Death });
    }

    /**
     * Sends `Entity Event` 60, the puff of smoke, and `Remove Entities`, as vanilla's
     * `LivingEntity.tickDeath` does once the animation has run. A Java client keeps a dead body
     * lying until it is removed, and a dead player stays in the world until it respawns.
     * @javaSee LivingEntity.tickDeath
     */
    public async showEntityGone(runtimeId: bigint): Promise<void> {
        const entityId = Number(runtimeId);
        this.send(EntityEvent, { entityId, event: JavaEntityEvent.Poof });
        this.send(RemoveEntities, { entityIds: [entityId] });
        this.vanished.add(runtimeId);
    }

    /**
     * Sends `Set Passengers` with every rider, as vanilla's `ServerEntity` does whenever the
     * passengers change: the client seats the ones it knows and lets off the rest.
     * @javaSee ServerEntity.sendChanges
     */
    public async showRiders(vehicle: bigint, riders: readonly bigint[]): Promise<void> {
        this.send(SetPassengers, { vehicle: Number(vehicle), passengers: riders.map(Number) });
    }

    /** Sends `Move Vehicle`, which puts the client's vehicle where the server holds it. */
    public async showVehiclePosition(_vehicle: bigint, { position, yaw, pitch }: ShownVehiclePose): Promise<void> {
        this.send(MoveVehicleClientbound, { ...position, yaw, pitch });
    }

    /** Sends each move as `Teleport Entity` and the head's facing; a player's eyes become its feet. */
    public async moveEntities(moves: readonly ShownEntityMove[]): Promise<void> {
        for (const move of moves) {
            const { runtimeId, position, pitch, onGround } = move;
            const turned = this.tailFacing.has(runtimeId);
            const yaw = turned ? turnedAround(move.yaw) : move.yaw;
            const headYaw = turned ? turnedAround(move.headYaw) : move.headYaw;
            const lift = this.shownPlayers.has(runtimeId) ? EYE_HEIGHT : 0;
            this.send(TeleportEntity, {
                entityId: Number(runtimeId),
                x: position.x,
                y: position.y - lift,
                z: position.z,
                velocityX: 0,
                velocityY: 0,
                velocityZ: 0,
                yaw,
                pitch,
                flags: 0,
                onGround
            });
            this.send(RotateHead, { entityId: Number(runtimeId), headYaw });
        }
    }

    /**
     * Sends `Add Transient Block` with the block's Java state, as vanilla's falling block does on
     * landing for the players tracking it.
     * @javaSee FallingBlockEntity.tick
     */
    public async showTransientBlock({ x, y, z, runtimeId, waterlogged }: ShownBlockChange): Promise<void> {
        const main = this.blocks.toJava(runtimeId);
        this.send(AddTransientBlock, {
            position: { x, y, z },
            state: waterlogged ? javaWaterloggedOf(main, this.tables) : main
        });
    }

    /**
     * Sends a section's one changed block as `Block Update`, and a section's several as one
     * `Update Section Blocks`, as vanilla does. A later change to a block in the same tick wins.
     */
    public async showBlocks(changes: readonly ShownBlockChange[]): Promise<void> {
        const sections = new Map<string, { x: number; y: number; z: number; blocks: Map<number, SectionBlock> }>();
        for (const { x, y, z, runtimeId, waterlogged, facing } of changes) {
            const key = `${x >> 4},${y >> 4},${z >> 4}`;
            let section = sections.get(key);
            if (section === undefined) {
                section = { x: x >> 4, y: y >> 4, z: z >> 4, blocks: new Map() };
                sections.set(key, section);
            }
            const mapped = this.blocks.toJava(runtimeId);
            const main = facing === undefined ? mapped : javaStateFacing(mapped, facing, this.tables);
            const state = waterlogged ? javaWaterloggedOf(main, this.tables) : main;
            const block = { state, x: x & 15, y: y & 15, z: z & 15 };
            section.blocks.set((block.x << 8) | (block.z << 4) | block.y, block);
        }
        for (const section of sections.values()) {
            const blocks = [...section.blocks.values()];
            const [only] = blocks;
            if (blocks.length === 1 && only !== undefined) {
                this.send(BlockUpdate, {
                    position: { x: section.x * 16 + only.x, y: section.y * 16 + only.y, z: section.z * 16 + only.z },
                    state: only.state
                });
            } else this.send(SectionBlocksUpdate, { section: { x: section.x, y: section.y, z: section.z }, blocks });
        }
    }

    /**
     * Sends each block's cracks as `Set Block Destroy Stage`, as the block's own breaker: a
     * negative id no entity has, which the client keeps apart from the cracks its own player
     * predicts and clears as it mines.
     */
    public async showBlockCracks(cracks: readonly ShownBlockCracks[]): Promise<void> {
        for (const { x, y, z, stage } of cracks)
            this.send(BlockDestruction, {
                breaker: javaCrackBreakerOf(x, y, z),
                position: { x, y, z },
                stage: stage ?? CLEARED_CRACKS
            });
    }

    /**
     * Sends a sound as `Sound Effect`, at its point in eighths of a block, the way vanilla rounds
     * it. A sound Java has no event for sends nothing, and neither does one of
     * {@link OWN_PLAYER_SOUNDS} this client's own player made, which its client played itself.
     * @javaSource ClientboundSoundPacket.<init>(Lnet/minecraft/core/Holder;Lnet/minecraft/sounds/SoundSource;DDDFFJ)V
     */
    public async playSound(sound: ShownSound): Promise<void> {
        if (sound.kind === 'block' && sound.madeBy === this.ownRuntimeId && OWN_PLAYER_SOUNDS.has(sound.event)) return;
        // A named sound names its player only where Java's block class played it with that player
        // as the source, which leaves the player out: a comparator switched by hand.
        if (sound.kind === 'named' && sound.madeBy === this.ownRuntimeId) return;
        const played = javaSoundOf(sound, this.soundTranslations);
        if (played === undefined) return;
        if (sound.kind === 'named' && sound.entity !== undefined) {
            this.send(SoundEntity, {
                sound: { id: played.id },
                source: played.source,
                entityId: Number(sound.entity),
                volume: played.volume,
                pitch: played.pitch,
                seed: this.soundSeed++
            });
            return;
        }
        this.send(Sound, {
            sound: { id: played.id },
            source: played.source,
            x: Math.trunc(sound.x * 8),
            y: Math.trunc(sound.y * 8),
            z: Math.trunc(sound.z * 8),
            volume: played.volume,
            pitch: played.pitch,
            seed: this.soundSeed++
        });
    }

    /**
     * Sends `Stop Sound` for every category, naming the sound by its Java event when one is given:
     * a Bedrock definition goes as the Java event it plays as, and one Java has none for stops
     * nothing.
     * @javaSee StopSoundCommand.stopSound
     */
    public async stopSound(sound: string | undefined): Promise<void> {
        if (sound === undefined) {
            this.send(StopSound, { stop: {} });
            return;
        }
        const named = javaSoundOf(
            { kind: 'named', name: sound, volume: 1, pitch: 1, x: 0, y: 0, z: 0 },
            this.soundTranslations
        );
        if (named !== undefined) this.send(StopSound, { stop: { sound: named.id } });
    }

    /**
     * Sends nothing. A Java client draws a player's skin from the textures its profile carries,
     * signed by Mojang, which a Bedrock player's skin change mid-session does not change.
     */
    public async showSkin(): Promise<void> {}

    /**
     * Sends `Damage Event`, which flashes the entity, plays its hurt sound and, for the client's
     * own player, records what hurt it, as `ServerLevel.broadcastDamageEvent` does; and for the
     * client's own player `Hurt Animation` too, which tilts its camera toward the blow, as
     * `ServerPlayer.indicateDamage` does.
     * @javaSee ServerLevel.broadcastDamageEvent
     * @javaSee ServerPlayer.indicateDamage
     */
    public async showHurt({ runtimeId, damageType, cause, direct, yaw }: ShownHurt): Promise<void> {
        const entityId = Number(runtimeId);
        this.send(DamageEvent, {
            entityId,
            // A damage event names one of the damage types the client was configured with.
            sourceType:
                configuredIndexOf(this.tables, 'minecraft:damage_type', damageType) >= 0 ? damageType : GENERIC_DAMAGE,
            sourceCause: cause === undefined ? null : Number(cause),
            sourceDirect: direct === undefined ? null : Number(direct),
            sourcePosition: null
        });
        if (runtimeId === this.ownRuntimeId) this.send(HurtAnimation, { entityId, yaw });
    }

    /**
     * Sends `Swing Animation` for an arm swing, as `LivingEntity.swing` does, and `Entity
     * Animation` for a critical hit, as `Player.crit` and `Player.magicCrit` do.
     * @javaSee Player.crit
     * @javaSee Player.magicCrit
     */
    public async showAnimation(runtimeId: bigint, animation: ShownAnimation): Promise<void> {
        const entityId = Number(runtimeId);
        if (animation === 'swing') {
            this.send(SwingAnimation, { entityId, hand: JavaHand.Main, animation: 'whack', duration: SWING_TICKS });
            return;
        }
        this.send(Animate, {
            entityId,
            action: animation === 'critical' ? JavaAnimation.CriticalHit : JavaAnimation.MagicCriticalHit
        });
    }

    /** Sends the `Entity Event` that plays it, as `ServerLevel.broadcastEntityEvent` does. */
    public async showEntityEvent(runtimeId: bigint, event: ShownEntityEvent): Promise<void> {
        if (event === 'love-hearts')
            this.send(EntityEvent, { entityId: Number(runtimeId), event: JavaEntityEvent.InLoveHearts });
    }

    /** Sends nothing: Java Edition has no emotes, so a Java client has nothing to download. */
    public async showEquippedEmotes(): Promise<void> {}

    /**
     * Sends `Map Data` with the map's scale and lock, its markers when they changed, and the
     * changed pixels, which a map already keeps as Java's packed colors.
     * @javaSee MapItemSavedData$HoldingPlayer.nextUpdatePacket
     */
    public async showMapData({ id, map, update }: ShownMapData): Promise<void> {
        const { patch, decorations } = update;
        this.send(MapItemData, {
            mapId: id,
            scale: map.scale,
            locked: map.locked,
            decorations:
                decorations === undefined
                    ? null
                    : decorations.flatMap(({ type, x, y, rotation }) =>
                          this.tables.MAP_DECORATION_TYPES.idOf(type) === undefined
                              ? []
                              : [{ type, x, y, rotation, name: null }]
                      ),
            patch: patch === undefined ? null : { ...patch, colors: Buffer.from(patch.colors) }
        });
    }

    /**
     * Sends the `Game Event` for it: the missing respawn block, the arrow's ding, the pufferfish's
     * sting, or the elder guardian's curse with its sound.
     * @javaSee ServerPlayer.findRespawnAndUseSpawnBlock
     * @javaSee AbstractArrow.onHitEntity
     * @javaSee Pufferfish.touch
     * @javaSee MobEffectUtil.addEffectToPlayersAround
     */
    public async showPlayerEvent(event: ShownPlayerEvent): Promise<void> {
        this.send(GameEvent, JAVA_PLAYER_EVENTS[event]);
    }

    /**
     * Sends `Enter Combat` or `End Combat`, as `ServerPlayer.onEnterCombat` and
     * `ServerPlayer.onLeaveCombat` do.
     * @javaSee ServerPlayer.onEnterCombat
     * @javaSee ServerPlayer.onLeaveCombat
     */
    public async showCombat(combat: ShownCombat): Promise<void> {
        if (combat.kind === 'enter') this.send(PlayerCombatEnter, {});
        else this.send(PlayerCombatEnd, { duration: combat.durationTicks });
    }

    /**
     * Sends `Block Action` with the block it happened to, by its id in the block registry, which
     * the client checks against the block it holds there.
     * @javaSee ServerLevel.runBlockEvents
     */
    public async showBlockEvent({ x, y, z, type, value, block }: ShownBlockEvent): Promise<void> {
        const name = this.tables.BLOCK_STATES.stateOf(this.blocks.toJava(block))?.name;
        if (name === undefined) return;
        this.send(BlockEvent, { position: { x, y, z }, action: type & 0xff, parameter: value & 0xff, block: name });
    }

    /**
     * Sends `World Event`. A block broken by the client's own player is left out: its client
     * played the particles and the sound itself, and vanilla's `levelEvent` leaves that player out.
     * @javaSee ServerLevel.levelEvent(Lnet/minecraft/world/entity/Entity;ILnet/minecraft/core/BlockPos;I)V
     */
    public async showLevelEvent(event: ShownLevelEvent): Promise<void> {
        if (event.kind === 'block-broken' && event.madeBy === this.ownRuntimeId) return;
        this.send(LevelEvent, {
            event: JAVA_LEVEL_EVENTS[event.kind],
            position: { x: Math.floor(event.x), y: Math.floor(event.y), z: Math.floor(event.z) },
            data: event.kind === 'block-broken' ? this.blocks.toJava(event.block) : 0,
            global: false
        });
    }

    /** Sends the particles, or the level event, that vanilla draws for the effect. */
    public async showParticle({ name, x, y, z }: ShownParticle): Promise<void> {
        const shown = JAVA_PARTICLES[name];
        if (shown === undefined) return;
        if (shown.kind === 'level-event') {
            this.send(LevelEvent, {
                event: shown.event,
                position: { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) },
                data: shown.data,
                global: false
            });
            return;
        }
        this.send(LevelParticles, {
            particle: shown.type,
            overrideLimiter: false,
            alwaysShow: false,
            x,
            y,
            z,
            xDist: shown.spread,
            yDist: shown.spread,
            zDist: shown.spread,
            xMaxSpeed: 0,
            yMaxSpeed: 0,
            zMaxSpeed: 0,
            count: shown.count,
            randomization: 'default'
        });
    }

    /** Sends `Block Entity Data` for a block entity a Java client draws from its data, such as a sign. */
    public async showBlockEntity(
        { x, y, z }: { readonly x: number; readonly y: number; readonly z: number },
        compound: NBTTagCompound
    ): Promise<void> {
        const entity = javaBlockEntityOf(compound);
        if (entity !== undefined)
            this.send(BlockEntityData, { position: { x, y, z }, type: entity.type, data: entity.data });
    }

    /**
     * Sends `Update Light` for the sections whose light changed, as vanilla's chunk holder does
     * once a tick for the sections its light engine changed.
     * @javaSee ChunkHolder.broadcastChanges
     */
    public async showLight(light: ShownLight): Promise<void> {
        const update = javaLightUpdateOf(light);
        if (
            update.skyMask.length +
                update.emptySkyMask.length +
                update.blockMask.length +
                update.emptyBlockMask.length ===
            0
        )
            return;
        this.send(LightUpdate, update);
    }

    /**
     * Sends `Chunk Biomes` with every chunk's biomes in one packet, as vanilla's chunk map sends
     * each player the chunks it holds after `/fillbiome`.
     * @javaSee ChunkMap.resendBiomesForChunks
     */
    public async showBiomes(chunks: readonly ShownBiomeChunk[]): Promise<void> {
        if (chunks.length === 0) return;
        this.send(ChunksBiomes, {
            chunks: chunks.map((chunk) => ({ z: chunk.getZ(), x: chunk.getX(), data: this.columns.biomesOf(chunk) }))
        });
    }

    /**
     * Sends `Explosion`, the large kind's particle for a blast that broke blocks with a radius of 2
     * or more, as `ServerExplosion.isSmall` decides. The push goes out as the player's own velocity,
     * and the sound as the blast's sound, so the packet carries neither.
     * @javaSee ServerLevel.explode
     * @javaSee ServerExplosion.isSmall
     */
    public async showExplosion({ x, y, z, radius, blockCount, large }: ShownExplosion): Promise<void> {
        this.send(Explode, {
            center: { x, y, z },
            radius,
            blockCount,
            playerKnockback: null,
            explosionParticle: large ? LARGE_EXPLOSION_PARTICLE : SMALL_EXPLOSION_PARTICLE,
            // The blast's own sound plays it, so the packet's is left out, or unplayed on 26.3.
            sound: null,
            blockParticles: EXPLOSION_BLOCK_PARTICLES,
            playSound: false
        });
    }

    /**
     * Sends the inventory window's whole content, its crafting grid and the grid's result among
     * it, then the hotbar slot the hand holds.
     */
    public async showInventory({ inventory, armor, offhand, handSlot, crafting }: ShownInventory): Promise<void> {
        const items = new Array<JavaItemStack | null>(WINDOW_SLOTS).fill(null);
        if (crafting !== undefined) {
            items[INVENTORY_RESULT_SLOT] = this.javaStackOf(crafting.result);
            crafting.grid.forEach((stack, slot) => (items[INVENTORY_GRID_FIRST + slot] = this.javaStackOf(stack)));
        }
        inventory.forEach((stack, slot) => (items[javaWindowSlotOf('inventory', slot)] = this.javaStackOf(stack)));
        armor.forEach((stack, slot) => (items[javaWindowSlotOf('armor', slot)] = this.javaStackOf(stack)));
        items[javaWindowSlotOf('offhand', 0)] = this.javaStackOf(offhand);
        this.send(ContainerSetContent, { window: INVENTORY_WINDOW, stateId: ++this.stateId, items, carried: null });
        this.send(SetHeldSlot, { slot: handSlot });
    }

    /**
     * Sends `Set Player Inventory Slot` for each slot a closed screen put a stack back into, as
     * vanilla's inventory does for each stack a closing menu returns, then the inventory window's
     * whole content, which holds what the menu's next sync sends of the grid and the slots.
     * @javaSee Inventory.placeItemBackInInventory(Lnet/minecraft/world/item/ItemStack;ZLnet/minecraft/util/Prediction;)V
     * @javaSee Inventory.createInventoryUpdatePacket
     */
    public async showPutBack(putBack: readonly ShownOwnSlot[], inventory: ShownInventory): Promise<void> {
        for (const { slot, stack } of putBack) this.send(SetPlayerInventory, { slot, item: this.javaStackOf(stack) });
        await this.showInventory(inventory);
    }

    /** Sends one slot of the inventory window. */
    public async showOwnSlot(container: ShownContainer, slot: number, stack: ShownStack | null): Promise<void> {
        // The cursor is no slot of the inventory window, and a Java client is told it apart.
        if (container === 'cursor') {
            this.send(SetCursorItem, { item: this.javaStackOf(stack) });
            return;
        }
        this.send(ContainerSetSlot, {
            window: INVENTORY_WINDOW,
            stateId: ++this.stateId,
            slot: javaWindowSlotOf(container, slot),
            item: this.javaStackOf(stack)
        });
    }

    /**
     * Sends `Open Screen` for a block's window, then the window's slots: the block's or the
     * workstation's own, then the player's main inventory and hotbar, then a station's properties,
     * as vanilla's menu sends its data slots after its contents. A screen `javaScreenOf` has no
     * Java menu for opens nothing: the lectern, which holds no book yet
     * ([#4080](https://github.com/JSPrismarine/JSPrismarine/issues/4080)). A villager's trades
     * open through {@link openTrade}.
     * @javaSee AbstractContainerMenu.sendAllDataToRemote
     */
    public async openContainer(
        window: OpenBlockContainer,
        contents: readonly (Item | null)[],
        inventory: ShownInventory,
        properties: ReadonlyMap<number, number> = new Map()
    ): Promise<void> {
        const screen = javaScreenOf(window.identifier, window.screen, contents.length);
        if (screen === undefined) return;
        // A crafting table's slots are the player's grid, which is empty as the screen opens.
        const slots = Array.from({ length: screen.slots ?? contents.length }, (_, slot) => contents[slot] ?? null);
        this.openScreenByWindow = { window: window.windowId, size: slots.length, screen: window.screen };
        this.send(OpenScreen, { window: window.windowId, menu: screen.menu, title: { translate: screen.title } });
        this.showScreen(window.windowId, slots.map(shownStackOf), inventory, null);
        if (properties.size > 0) await this.showContainerData(window, properties);
    }

    /**
     * Opens an item's screen for the player. Java's client draws bundle UIs itself, so nothing
     * goes out for a bundle's screen here.
     */
    public async openScreen(
        _title: string,
        _contents: readonly Item[]
    ): Promise<{ readonly windowId: number; readonly sessionId: bigint } | undefined> {
        return undefined;
    }

    /**
     * Sends `Set Container Content` for the open screen as the server holds it: the block's slots,
     * the player's own below them and what the cursor carries.
     * @param window - The window, which is shown only while it is the open screen.
     * @param contents - The block's slots.
     * @param inventory - The player's own inventory.
     * @param cursor - What the cursor carries.
     */
    private showScreen(
        window: number,
        contents: readonly (ShownStack | null)[],
        inventory: ShownInventory,
        cursor: ShownStack | null
    ): void {
        if (this.openScreenByWindow?.window !== window) return;
        // Below the block's slots, the main inventory's three rows and then the hotbar, as
        // vanilla adds the player's slots to every storage menu.
        const own = [...inventory.inventory.slice(HOTBAR_SIZE), ...inventory.inventory.slice(0, HOTBAR_SIZE)];
        this.send(ContainerSetContent, {
            window,
            stateId: ++this.stateId,
            items: [...contents, ...own].map((stack) => this.javaStackOf(stack)),
            carried: this.javaStackOf(cursor)
        });
    }

    /**
     * Sends `Open Screen` for the merchant menu under the trader's title, then the offers, then the
     * screen's slots: the two payments, an empty result, and the player's own below them.
     */
    public async openTrade(window: OpenBlockContainer, inventory: ShownInventory): Promise<void> {
        const trade = window.trade;
        if (trade === undefined) return;
        const javaType = this.entities.toJava(trade.trader.getType());
        const title = javaTradeTitleOf(
            trade.title,
            javaType === undefined ? undefined : this.tables.ENTITY_TYPES.nameOf(javaType)
        );
        this.openScreenByWindow = { window: window.windowId, size: MERCHANT_SLOTS, screen: WindowTypes.TRADE };
        this.send(OpenScreen, { window: window.windowId, menu: 'minecraft:merchant', title: { translate: title } });
        await this.showTradeOffers(window);
        this.showScreen(window.windowId, [...window.inputs.slice(0, 2), null].map(shownStackOf), inventory, null);
    }

    /**
     * Sends `Open Horse Screen` for the mount and the screen's slots, as Java's
     * `ServerPlayer.openHorseInventory` does: a client draws a horse's, a donkey's, a llama's or a
     * camel's screen from the entity it names, with the chest columns the packet gives.
     * @javaSee ServerPlayer.openHorseInventory
     */
    public async openMountInventory(
        window: OpenBlockContainer,
        contents: readonly (Item | null)[],
        inventory: ShownInventory
    ): Promise<void> {
        const mount = window.mount;
        if (mount === undefined) return;
        this.openScreenByWindow = { window: window.windowId, size: contents.length, screen: window.screen };
        this.send(MountScreenOpen, {
            window: window.windowId,
            inventoryColumns: mount.columns,
            entityId: Number(mount.entity)
        });
        this.showScreen(window.windowId, contents.map(shownStackOf), inventory, null);
    }

    /**
     * Sends `Merchant Offers`, the offers the merchant screen draws, with the trader's level and
     * experience for its bar. A villager shows its progress and restocks; a wandering trader does
     * neither.
     * @javaSee Merchant.openTradingScreen
     */
    public async showTradeOffers(window: OpenBlockContainer): Promise<void> {
        const trade = window.trade;
        if (trade === undefined || this.openScreenByWindow?.window !== window.windowId) return;
        // A stack no Java item stands for is shown as a barrier rather than left out, so each offer keeps its place.
        const stackOf = (stack: TradeStack): JavaItemStack =>
            this.javaStackOf(shownStackOf(tradeItemOf(stack))) ?? {
                item: this.tables.ITEMS.idOf('minecraft:barrier') ?? 0,
                count: stack.count
            };
        const offers = trade.source.offers(trade.context()).map((live) => javaMerchantOfferOf(live, stackOf));
        const villager = trade.title?.startsWith('entity.villager.') ?? false;
        this.send(MerchantOffers, {
            window: window.windowId,
            offers,
            villagerLevel: trade.source.level,
            villagerXp: trade.source.experience,
            showProgress: villager,
            canRestock: villager
        });
    }

    /** Sends the enchantment menu's ten `Set Container Property` values, while the table is the open screen. */
    public async showEnchantOffers(
        window: OpenBlockContainer,
        offers: readonly ShownEnchantOffer[],
        seed: number
    ): Promise<void> {
        const open = this.openScreenByWindow;
        if (open?.window !== window.windowId || open.screen !== WindowTypes.ENCHANTMENT) return;
        for (const property of javaEnchantPropertiesOf(offers, seed)) {
            this.send(ContainerSetData, { window: open.window, ...property });
        }
    }

    /**
     * Shows nothing: a Java client names no stack moves and waits on no answer. Its clicks are
     * shown back as the window the server holds.
     */
    public answerStackRequests(): StackAnswers {
        return { add: () => {}, show: async () => {} };
    }

    /** Sends the anvil's result slot and its cost, the menu's one property, while the anvil is the open screen. */
    public async showAnvilResult(window: OpenBlockContainer, result: ShownStack | null, cost: number): Promise<void> {
        const open = this.openScreenByWindow;
        if (open?.window !== window.windowId || open.screen !== WindowTypes.ANVIL) return;
        this.send(ContainerSetSlot, {
            window: open.window,
            stateId: ++this.stateId,
            slot: JAVA_ANVIL_RESULT_SLOT,
            item: this.javaStackOf(result)
        });
        this.send(ContainerSetData, { window: open.window, property: JAVA_ANVIL_COST, value: cost });
    }

    /**
     * Sends `Set Container Property` for each property of the open cooking station, brewing stand,
     * crafter, beacon or stonecutter under the Java menu's id and as the menu numbers its value, and the
     * total a station's arrow is a fraction of the first time.
     */
    public async showContainerData(window: OpenBlockContainer, properties: ReadonlyMap<number, number>): Promise<void> {
        const open = this.openScreenByWindow;
        const menu = open === undefined ? undefined : JAVA_MENU_DATA.get(open.screen);
        if (open?.window !== window.windowId || menu === undefined) return;
        for (const [id, value] of properties) {
            const property = menu.properties.get(id);
            if (property === undefined) continue;
            this.send(ContainerSetData, {
                window: open.window,
                property,
                value: menu.shownValue?.(id, value, this.tables) ?? value
            });
        }
        if (menu.total !== undefined && open.totalShown !== true) {
            open.totalShown = true;
            this.send(ContainerSetData, { window: open.window, ...menu.total });
        }
    }

    /** Sends `Set Container Slot` for each slot of the open storage screen that changed. */
    public async showContainerSlots(
        window: OpenBlockContainer,
        slots: readonly { readonly slot: number; readonly item: Item | null }[]
    ): Promise<void> {
        const open = this.openScreenByWindow;
        if (open?.window !== window.windowId) return;
        for (const { slot, item } of slots) {
            if (slot >= open.size) continue;
            this.send(ContainerSetSlot, {
                window: window.windowId,
                stateId: ++this.stateId,
                slot,
                item: this.javaStackOf(shownStackOf(item))
            });
        }
    }

    /** Sends `Set Held Slot`. */
    public async showHeldSlot(slot: number): Promise<void> {
        this.send(SetHeldSlot, { slot });
    }

    /** Sends nothing: a Java client opens its own inventory without the server. */
    public async openOwnInventory(): Promise<void> {}

    /**
     * Sends `Set Cooldown`. A Java client names a cooldown by group, which is the item's own
     * identifier unless its `minecraft:use_cooldown` names another, so a category goes out as the
     * item it names: `shield` as `minecraft:shield`. A category that names no Java item, such as
     * Bedrock's `chorusfruit`, draws over nothing.
     * @javaSee ItemCooldowns.getCooldownGroup
     */
    public async showItemCooldown(category: string, ticks: number): Promise<void> {
        this.send(Cooldown, {
            cooldownGroup: category.includes(':') ? category : `minecraft:${category}`,
            duration: ticks
        });
    }

    /** Sends `Set Health`: Java's food level is a whole number, as the hunger bar's halves are. */
    public async showVitals({ health, food, saturation }: ShownVitals): Promise<void> {
        this.send(SetHealth, { health, food: Math.round(food), saturation });
    }

    /**
     * Sends `Set Experience`, with the total points the level and the bar hold. Java's total is a
     * signed VarInt, which a level in the tens of thousands overflows, so it stops at the largest.
     */
    public async showExperience(experience: ShownExperience): Promise<void> {
        this.send(SetExperience, {
            progress: experience.progress,
            level: experience.level,
            total: Math.min(totalExperiencePoints(experience), MAX_VAR_INT)
        });
    }

    /** Sends `Pickup Item`. */
    public async showPickUp(item: bigint, collector: bigint, count: number): Promise<void> {
        this.send(TakeItemEntity, { itemId: Number(item), collectorId: Number(collector), amount: count });
    }

    /** Not sent: a Java client counts no kills itself; the server awards its advancements. */
    public async reportKill(): Promise<void> {}

    /** Sends `Combat Death` for the client's own player, which opens its death screen with the message. */
    public async showDeath({ key, parameters }: ShownDeath): Promise<void> {
        this.send(PlayerCombatKill, {
            playerId: Number(this.ownRuntimeId),
            message: { translate: key, with: [...parameters] }
        });
    }

    /**
     * Sends `Update Attributes` for the client's own player: its speed with Speed's, Slowness's and
     * the sprint's modifiers, as Java keeps them, and its maximum health, knockback resistance and
     * luck. The client replaces every modifier an attribute had with the ones sent, its own sprint
     * among them, so the sprint goes with the speed. Another entity's attributes are not sent: a
     * Java client refuses them for an entity that is not living, and draws no mob's attributes.
     * @javaSee ServerEntity.sendDirtyEntityData
     */
    public async showAttributes(
        runtimeId: bigint,
        attributes: readonly Attribute[],
        own?: ShownMovement
    ): Promise<void> {
        if (runtimeId !== this.ownRuntimeId) return;
        const shown = javaAttributesOf(attributes, own ?? { effects: [], sprinting: false });
        if (shown.length > 0) this.send(UpdateAttributes, { entityId: Number(runtimeId), attributes: shown });
    }

    /**
     * Sends `Update Mob Effect` or `Remove Mob Effect` for the client's own player, which draws
     * the effect's icon and the time it has left, as a Java server tells only the player itself.
     * An effect Java has no entry for is not sent.
     * @javaSee ServerPlayer.onEffectAdded
     * @javaSee ServerPlayer.onEffectUpdated
     * @javaSee ServerPlayer.onEffectsRemoved
     */
    public async showStatusEffect(runtimeId: bigint, effect: StatusEffect, change: StatusEffectChange): Promise<void> {
        if (runtimeId !== this.ownRuntimeId) return;
        const java = bedrockIdentifierToJava('mob_effect', effect.id);
        if (java === undefined || this.tables.MOB_EFFECTS.idOf(java) === undefined) return;
        const entityId = Number(runtimeId);
        if (change === 'remove') {
            this.send(RemoveMobEffect, { entityId, effect: java });
            return;
        }
        this.send(UpdateMobEffect, {
            entityId,
            effect: java,
            amplifier: effect.amplifier,
            duration: effect.durationTicks,
            flags:
                (effect.ambient ? JavaMobEffectFlag.Ambient : 0) |
                (effect.showParticles ? JavaMobEffectFlag.Visible : 0) |
                (effect.showIcon ? JavaMobEffectFlag.ShowIcon : 0) |
                // An added effect fades in; an updated one is already on screen.
                (change === 'add' ? JavaMobEffectFlag.Blend : 0)
        });
    }

    /**
     * Sends `Set Entity Velocity` for the client's own player, which pushes it: a knockback, as
     * vanilla sends a player it marked hurt.
     * @javaSee ServerEntity.sendChanges
     */
    public async showMotion(motion: { readonly x: number; readonly y: number; readonly z: number }): Promise<void> {
        this.send(SetEntityMotion, { entityId: Number(this.ownRuntimeId), velocity: motion });
    }

    /**
     * Sends the client's own player's state, its pose and the bed it lies in among it, as a Java
     * server sends a player its own entity data with everyone else's. Another entity's state goes
     * out through `showEntityState`.
     * @javaSee ServerEntity.sendDirtyEntityData
     */
    public async showActorData(entity: ShownActorData, metadata?: Metadata): Promise<void> {
        const runtimeId = entity.getRuntimeId();
        if (runtimeId !== this.ownRuntimeId) return;
        await this.showEntityState(runtimeId, shownEntityStateOf(metadata ?? entity.metadata));
    }

    /** Sends nothing: a Java client comes back alive with the `Respawn` that {@link showRespawn} sends. */
    public async showRespawned(): Promise<void> {}

    /**
     * Tells the client of a change to the rules it reads itself, immediate respawn and limited
     * crafting, through `Game Event`. The rest it is shown through `showGameRuleValues`, when it
     * asks.
     * @javaSee GameRules.IMMEDIATE_RESPAWN
     * @javaSee GameRules.LIMITED_CRAFTING
     */
    public async showGameRules(rules: readonly GameRule[]): Promise<void> {
        for (const { ruleName, ruleValue } of rules) {
            if (ruleValue.type !== GameRuleValueType.Boolean) continue;
            const on = ruleValue.value;
            if (ruleName === GameRules.DoImmediateRespawn)
                this.send(GameEvent, { event: IMMEDIATE_RESPAWN, value: on ? 1 : 0 });
            else if (ruleName === GameRules.DoLimitedCrafting)
                this.send(GameEvent, { event: LIMITED_CRAFTING, value: on ? 1 : 0 });
        }
    }

    /**
     * Sends `Respawn` into the player's dimension, keeping the player's data unless it died, and
     * the event that has the client wait for the chunks around where it comes back, as vanilla
     * does. The position follows from the session.
     *
     * The client keeps the chunks it holds when `Respawn` names the dimension it is already in,
     * so a move between two worlds of one dimension goes through another dimension first.
     *
     * A respawn that keeps no data makes the client a new player with default entity data, which
     * draws no cape, jacket, sleeves, trouser legs or hat, so the parts it was shown go out again,
     * as vanilla's restored player sends its entity data.
     * @javaSee ServerPlayer.restoreFrom
     */
    public async showRespawn({ gamemode, dimension, keepData, replacesWorld }: ShownRespawn): Promise<void> {
        const dataToKeep = keepData ? KEEP_ALL_DATA : 0;
        if (replacesWorld) {
            const away = dimension.id === NETHER ? OVERWORLD : NETHER;
            this.send(Respawn, { ...javaSpawnInfoOf({ ...dimension, id: away }, gamemode, this.tables), dataToKeep });
        }
        this.send(Respawn, { ...javaSpawnInfoOf(dimension, gamemode, this.tables), dataToKeep });
        this.send(GameEvent, { event: START_WAITING_FOR_LEVEL_CHUNKS, value: 0 });
        if (!keepData) {
            await this.showSkinParts(this.ownRuntimeId, this.ownSkinParts);
            // Its flags and pose start over too, so the next state goes out whatever it is.
            this.entityData.delete(this.ownRuntimeId);
        }
        // A client spawned again holds no chunks, so the next center is sent whatever it is.
        this.center = undefined;
        // Nor its weather, which the world's resend of the current weather shows it again.
        this.weather = undefined;
    }

    /** Sends nothing: a Java client is told it spawned by its own join. */
    public async showSpawned(): Promise<void> {}

    /**
     * Sends `Game Event` 4, with the value 0 vanilla sends. The client rolls the credits and sends
     * `Client Command` 0 when they end, which decodes into the finish while they are pending.
     * @javaSee ServerPlayer.showEndCredits
     * @javaSee ServerGamePacketListenerImpl.handleClientCommand
     */
    public async showCredits(): Promise<void> {
        this.send(GameEvent, { event: WIN_GAME, value: 0 });
    }

    /**
     * Sends `Commands`: the tree itself, with only the nodes the player may use, which the client
     * completes and checks a command line against as it is typed. An argument only the server
     * knows the values of asks for them with `Command Suggestion`.
     */
    public async showCommands({ graph }: ShownCommands): Promise<void> {
        this.send(Commands, javaCommandNodesOf(graph(), this.release.protocolVersion));
    }

    /** Sends `Update Advancements`, with toasts on. */
    public async showAdvancements(change: ShownAdvancements): Promise<void> {
        this.send(UpdateAdvancements, javaAdvancementsOf(change, this.tables.ITEMS));
    }

    /** Sends `Select Advancements Tab`. */
    public async showAdvancementsTab(tab: string | null): Promise<void> {
        this.send(SelectAdvancementsTab, { tab });
    }

    /** Sends `Award Statistics` with every statistic the release can name. */
    public async showStatistics(statistics: readonly ShownStatistic[]): Promise<void> {
        this.send(AwardStats, { stats: javaStatisticsOf(statistics, this.entities, this.tables) });
    }

    /** Sends `Game Rule Values`, each value as the text vanilla writes it. */
    public async showGameRuleValues(rules: readonly ShownGameRule[]): Promise<void> {
        this.send(GameRuleValues, { values: rules.map(({ rule, value }) => ({ rule, value: String(value) })) });
    }

    /** Sends `Command Suggestions Response`, naming the request it answers. */
    public async showCommandSuggestions(
        request: number,
        { start, length, matches }: CommandSuggestions
    ): Promise<void> {
        this.send(CommandSuggestionsResponse, {
            id: request,
            start,
            length,
            suggestions: matches.map(({ text, tooltip }) => ({ text, tooltip }))
        });
    }

    /** Nothing to answer: a Java client numbers no command line it sends. */
    public async showCommandOutcome(): Promise<void> {}

    /** False: the respawn spawns a Java client again, with {@link showRespawn}. */
    public readonly placesItselfOnRespawn = false;

    /** Sends nothing: a Java client is told where it comes back by the respawn itself. */
    public async showRespawnPoint(): Promise<void> {}

    /**
     * Spawns the client again into the new world, with {@link showRespawn}: Java has no loading
     * screen to close, so the change is complete once it is sent.
     */
    public showWorldChange(change: ShownWorldChange): WorldChangeShown {
        return { sent: this.showRespawn(change), loadingScreen: undefined };
    }

    /** Sends `System Chat Message` with the message as Java text; see {@link javaTextOf}. */
    /**
     * Sends a message. With secure chat, a player's own line is player chat, signed when the
     * author's client signed it, from an author the client lists, and disguised chat under the
     * author's name otherwise, as a Bedrock player's always is. Any other line, and every line
     * without secure chat, is a system message.
     */
    /**
     * Sends the line over the hotbar a bed tells a player with.
     * @javaSee AbstractBedBlock.useWithoutItem
     */
    public async showBedNotice(key: string): Promise<void> {
        this.send(SystemChat, { content: { translate: key }, overlay: true });
    }

    /**
     * Sends the chat line that the spawn moved.
     * @javaSee ServerPlayer.setRespawnPosition
     */
    public async showSpawnSet(): Promise<void> {
        this.send(SystemChat, { content: { translate: SPAWN_SET_MESSAGE }, overlay: false });
    }

    /**
     * Sends the line vanilla broadcasts: `chat.type.advancement.<frame>` with the player's name and
     * the title in square brackets, which the client reads in its own language. Vanilla also colors
     * the title by its frame and shows the description on hover, which {@link JavaText} cannot
     * carry yet.
     * @javaSee AdvancementType.createAnnouncement
     * @javaSee Advancement.decorateName
     */
    public async showAdvancementMade({ player, display, name }: ShownAdvancementMade): Promise<void> {
        const title = javaComponentTextOf(display.title) ?? name;
        this.send(SystemChat, {
            content: {
                translate: `chat.type.advancement.${display.frame}`,
                with: [player, { translate: 'chat.square_brackets', with: [title] }]
            },
            overlay: false
        });
    }

    /** Nothing: a Java client earns no Xbox achievement. */
    public async showAdvancementEarned(): Promise<void> {}

    /**
     * Sends the count over the hotbar, or that the night is passing once enough sleep.
     * @javaSee ServerLevel.announceSleepStatus
     */
    public async showSleepStatus({ sleeping, needed, skipping }: ShownSleepStatus): Promise<void> {
        const content: JavaText = skipping
            ? { translate: SLEEP_STATUS_MESSAGES.skipping }
            : { translate: SLEEP_STATUS_MESSAGES.counting, with: [String(sleeping), String(needed)] };
        this.send(SystemChat, { content, overlay: true });
    }

    /**
     * Sends `Animate` with `WakeUp`, to the sleeper's own client as well as to the others.
     * @javaSee ServerPlayer.stopSleepInBed
     */
    public async showWakeUp(runtimeId: bigint): Promise<void> {
        this.send(Animate, { entityId: Number(runtimeId), action: JavaAnimation.WakeUp });
    }

    /**
     * Teleports the player to where it stood up, as a Java server does once a sleeper is up.
     * @javaSee ServerPlayer.stopSleepInBed
     */
    public async showStoodUp(move: ShownMove): Promise<void> {
        await this.sendMove(move);
    }

    /**
     * Sends `Look At`, which turns the client's own player to face the point, or the entity there
     * when the client knows it.
     * @javaSee ServerPlayer.lookAt(Lnet/minecraft/commands/arguments/EntityAnchorArgument$Anchor;Lnet/minecraft/world/phys/Vec3;)V
     * @javaSee ServerPlayer.lookAt(Lnet/minecraft/commands/arguments/EntityAnchorArgument$Anchor;Lnet/minecraft/world/entity/Entity;Lnet/minecraft/commands/arguments/EntityAnchorArgument$Anchor;)V
     */
    public async showLookAt({ from, at, entity }: ShownLookAt): Promise<void> {
        this.send(PlayerLookAt, {
            fromAnchor: javaAnchorOf(from),
            x: at.x,
            y: at.y,
            z: at.z,
            entity:
                entity === undefined
                    ? null
                    : { entityId: Number(entity.runtimeId), toAnchor: javaAnchorOf(entity.anchor) }
        });
    }

    /**
     * Sends a chat line as `Player Chat` when the client signs its chat and the line is a
     * player's, and every other message as `System Chat`.
     */
    public async sendMessage(message: ShownMessage): Promise<void> {
        const { sender } = message;
        if (this.chat?.enabled !== true || message.kind !== 'chat' || sender === undefined) {
            this.send(SystemChat, {
                content: this.withFallbacks(message.component ?? javaTextOf(message)),
                overlay: false
            });
            return;
        }
        const chatType = { type: chatTypeOf(this.tables), name: message.sourceName, target: null };
        if (!this.lists(sender.uuid) || message.message.length > MAX_PLAYER_CHAT) {
            this.send(DisguisedChat, { message: message.message, chatType });
            return;
        }
        this.sendPlayerChat(this.chat, message.message, sender, chatType);
    }

    /** Sends `System Chat Message`, which carries the text whole. */
    public async sendText(text: TextComponent): Promise<void> {
        this.send(SystemChat, { content: this.withFallbacks(text), overlay: false });
    }

    /**
     * Sends `Player Chat Message`, naming each signature the author saw by this client's cache, and
     * then remembers the message's signature as the client does.
     * @javaSee ServerGamePacketListenerImpl.sendPlayerChatMessage
     */
    private sendPlayerChat(
        chat: JavaChat,
        content: string,
        { uuid, signature }: ShownChatSender,
        chatType: { readonly type: number; readonly name: string; readonly target: null }
    ): void {
        this.send(PlayerChat, {
            globalIndex: chat.globalIndex++,
            sender: uuid,
            index: signature?.index ?? 0,
            signature: signature === undefined ? null : Buffer.from(signature.signature),
            content,
            timestamp: signature?.timestamp ?? BigInt(Date.now()),
            salt: signature?.salt ?? 0n,
            lastSeen: (signature?.lastSeen ?? []).map((seen) => chat.cache.pack(seen)),
            unsignedContent: null,
            filterMask: { type: JavaFilterMaskType.PassThrough },
            chatType
        });
        if (signature === undefined) return;
        chat.cache.push(signature.lastSeen, signature.signature);
        chat.lastSeen.addPending(signature.signature);
    }

    /**
     * Text with the fallback an addon gives each of its keys, which a client offered no pack
     * holding the key shows.
     */
    private readonly withFallbacks = (text: JavaText): JavaText => withAddonFallbacks(text, this.addonTextOf);

    /** Sends nothing: a Java client knows where its player is, and this shows nothing beside it. */
    public async showOwnPosition(): Promise<void> {}

    /** Sends `Boss Event`; see {@link javaBossEventOf}. */
    public async showBossBar(change: BossBarChange, bar: ShownBossBar): Promise<void> {
        this.send(BossEvent, javaBossEventOf(change, bar, this.withFallbacks));
    }

    /** Sends the title packet the instruction names; see {@link sendJavaTitle}. */
    public async showTitle(title: ShownTitle): Promise<void> {
        sendJavaTitle(this.send, title, this.withFallbacks);
    }

    /** Tells the client of an objective, or of its new display name, before a slot shows it. */
    private declareObjective({ name, displayName }: ShownObjective): void {
        const known = this.objectives.get(name);
        if (known === displayName) return;
        this.objectives.set(name, displayName);
        if (known === undefined) this.holders.set(name, new Set());
        this.send(SetObjective, {
            objective: name,
            change: {
                method: known === undefined ? JavaObjectiveMethod.Add : JavaObjectiveMethod.Change,
                displayName,
                renderType: JavaObjectiveRenderType.Integer,
                numberFormat: null
            }
        });
    }

    /** Takes an objective no slot shows any more off the client, so a later display starts clean. */
    private forgetUnshown(objective: string): void {
        if ([...this.slots.values()].includes(objective) || !this.objectives.delete(objective)) return;
        this.holders.delete(objective);
        this.send(SetObjective, { objective, change: { method: JavaObjectiveMethod.Remove } });
    }

    /**
     * Sends `Display Objective` for the slot, after `Update Objectives` for an objective the client
     * does not know, then `Update Score` for every score and `Reset Score` for each holder the
     * client still shows that the snapshot no longer has. A slot Java lacks shows nothing. Java
     * sorts the sidebar highest first whatever the sort order.
     */
    public async showDisplaySlot(slot: string, objective: ShownObjective | undefined): Promise<void> {
        const javaSlot = JAVA_DISPLAY_SLOTS.get(slot);
        if (javaSlot === undefined) return;
        const before = this.slots.get(javaSlot);
        if (objective === undefined) {
            if (before === undefined) return;
            this.slots.delete(javaSlot);
            this.send(SetDisplayObjective, { slot: javaSlot, objective: '' });
            this.forgetUnshown(before);
            return;
        }
        this.declareObjective(objective);
        this.slots.set(javaSlot, objective.name);
        this.send(SetDisplayObjective, { slot: javaSlot, objective: objective.name });
        if (before !== undefined && before !== objective.name) this.forgetUnshown(before);
        const current = new Set(objective.scores.map(({ holder }) => holder));
        for (const holder of this.holders.get(objective.name) ?? []) {
            if (!current.has(holder)) this.resetScore(objective.name, holder);
        }
        for (const { holder, value } of objective.scores) this.sendScore(objective.name, holder, value);
    }

    private sendScore(objective: string, owner: string, score: number): void {
        this.holders.get(objective)?.add(owner);
        this.send(SetScore, { owner, objective, score, displayName: null, numberFormat: null });
    }

    private resetScore(objective: string, owner: string): void {
        this.holders.get(objective)?.delete(owner);
        this.send(ResetScore, { owner, objective });
    }

    /** Sends `Update Score`, or `Reset Score` for a reset, for an objective the client knows. */
    public async showScore(
        objective: string,
        { holder }: Omit<ShownScore, 'value'>,
        value: number | undefined
    ): Promise<void> {
        if (!this.objectives.has(objective)) return;
        if (value === undefined) this.resetScore(objective, holder);
        else this.sendScore(objective, holder, value);
    }

    /** Sends `Update Objectives` removing an objective the client knows. */
    public async removeObjective(objective: string): Promise<void> {
        for (const [slot, shown] of this.slots) if (shown === objective) this.slots.delete(slot);
        if (!this.objectives.delete(objective)) return;
        this.holders.delete(objective);
        this.send(SetObjective, { objective, change: { method: JavaObjectiveMethod.Remove } });
    }

    /**
     * Sends the game events that take the client's sky to the weather: rain begins or ends, then
     * its strength and the storm's, each 0 or 1, as vanilla's join and weather cycle send them.
     * The client is only told of a change from what it was last shown; a Bedrock client's resend
     * of the same weather sends nothing.
     */
    public async showWeather(_from: Weather | undefined, to: Weather): Promise<void> {
        const shown = this.weather;
        if (shown === to) return;
        this.weather = to;
        const raining = to !== 'clear';
        const wasRaining = shown !== undefined && shown !== 'clear';
        if (raining !== wasRaining) this.send(GameEvent, { event: raining ? START_RAINING : STOP_RAINING, value: 0 });
        this.send(GameEvent, { event: RAIN_LEVEL_CHANGE, value: raining ? 1 : 0 });
        this.send(GameEvent, { event: THUNDER_LEVEL_CHANGE, value: to === 'thunder' ? 1 : 0 });
    }

    /** Sends `Change Difficulty`; Bedrock numbers the difficulties as Java does. */
    public async showDifficulty(difficulty: Difficulty, locked: boolean): Promise<void> {
        this.send(ChangeDifficulty, { difficulty, locked });
    }

    /** Sends `Set Default Spawn Position`, which the client's compass points to. */
    public async showWorldSpawn({ dimension, position, yaw }: ShownWorldSpawn): Promise<void> {
        this.send(SetDefaultSpawnPosition, { dimension: dimension.id, position, yaw, pitch: 0 });
    }

    /** Sends `Set Ticking State`, which the client runs its own ticks at. */
    public async showTicking({ rate, frozen }: ShownTicking): Promise<void> {
        this.send(TickingState, { tickRate: rate, frozen });
    }

    /** Sends `Step Tick`. */
    public async showTickStep(ticks: number): Promise<void> {
        this.send(TickingStep, { steps: ticks });
    }

    /**
     * Sends `Initialize World Border`.
     * @javaSee PlayerList.sendLevelInfo
     */
    public async showWorldBorder(border: ShownWorldBorder): Promise<void> {
        this.send(InitializeBorder, {
            newCenterX: border.centerX,
            newCenterZ: border.centerZ,
            oldSize: border.size,
            newSize: border.lerpTarget,
            lerpTime: BigInt(border.lerpTime),
            newAbsoluteMaxSize: border.absoluteMaxSize,
            warningBlocks: border.warningBlocks,
            warningTime: border.warningTime
        });
    }

    /**
     * Sends the packet for one change: `Set Border Center`, `Set Border Lerp Size`,
     * `Set Border Size`, `Set Border Warning Delay` or `Set Border Warning Distance`.
     * @javaSee PlayerList.addWorldborderListener
     */
    public async showWorldBorderChange(change: WorldBorderChange): Promise<void> {
        switch (change.kind) {
            case 'center':
                this.send(SetBorderCenter, { newCenterX: change.x, newCenterZ: change.z });
                return;
            case 'lerpSize':
                this.send(SetBorderLerpSize, {
                    oldSize: change.from,
                    newSize: change.to,
                    lerpTime: BigInt(change.ticks)
                });
                return;
            case 'size':
                this.send(SetBorderSize, { size: change.size });
                return;
            case 'warningTime':
                this.send(SetBorderWarningDelay, { warningDelay: change.ticks });
                return;
            case 'warningBlocks':
                this.send(SetBorderWarningDistance, { warningBlocks: change.blocks });
                return;
        }
    }

    /**
     * Sends the book as vanilla does. The whole book goes out at join as `Update Recipes`, then
     * `Recipe Book Settings`, then `Recipe Book Add` replacing the client's book, each entry
     * highlighted when the player has not looked at it. An unlock adds the recipes highlighted,
     * with a toast for each that shows one, and a lock sends `Recipe Book Remove`. A change that
     * names no display, or carries no registry to number them against, sends nothing but the
     * initial book.
     * @javaSee ServerRecipeBook.sendInitialRecipeBook
     * @javaSee ServerRecipeBook.addRecipes
     * @javaSee ServerRecipeBook.removeRecipes
     */
    public async showRecipeBook({ kind, recipes, registry, settings, highlighted }: RecipeBookChange): Promise<void> {
        if (registry === undefined) return;
        const displays = javaRecipeDisplaysOf(registry, this.tables.ITEMS);
        switch (kind) {
            case 'initial': {
                const marked = new Set(highlighted);
                this.send(UpdateRecipes, displays.updateRecipes);
                this.send(RecipeBookSettings, settings ?? DEFAULT_RECIPE_BOOK_SETTINGS);
                this.send(RecipeBookAdd, {
                    entries: recipes.flatMap((recipe) =>
                        displays.entriesOf(recipe).map((contents) => ({
                            contents,
                            flags: marked.has(recipe) ? RECIPE_BOOK_HIGHLIGHT : 0
                        }))
                    ),
                    replace: true
                });
                return;
            }
            case 'unlocked': {
                const entries = recipes.flatMap((id) => {
                    const recipe = registry.get(id);
                    // Every recipe pops a toast but the shaped ones whose file turns it off.
                    // @javaSee Recipe.showNotification
                    const notifies = recipe?.type !== 'minecraft:crafting_shaped' || recipe.showNotification;
                    return displays.entriesOf(id).map((contents) => ({
                        contents,
                        flags: (notifies ? RECIPE_BOOK_NOTIFICATION : 0) | RECIPE_BOOK_HIGHLIGHT
                    }));
                });
                if (entries.length > 0) this.send(RecipeBookAdd, { entries, replace: false });
                return;
            }
            case 'locked': {
                const removed = recipes.flatMap((recipe) => displays.entriesOf(recipe).map(({ id }) => id));
                if (removed.length > 0) this.send(RecipeBookRemove, { recipes: removed });
                return;
            }
        }
    }

    /**
     * Sends `Place Ghost Recipe` with the recipe's first display, or nothing for a recipe the book
     * shows no display of.
     */
    public async showGhostRecipe(window: number, recipe: Recipe): Promise<void> {
        const [display] = javaDisplaysOf(recipe, this.tables.ITEMS);
        if (display !== undefined) this.send(PlaceGhostRecipe, { window, recipe: display });
    }

    /** Sends `Transfer (play)`. */
    public async transfer(host: string, port: number): Promise<void> {
        this.send(PlayTransfer, { host, port, properties: [] });
    }

    /** The script form the client's dialog shows, until the player answers it or it is cleared. */
    private formDialog: FormDialog | undefined;

    /**
     * Sends `Show Dialog` with the form as a dialog; see {@link javaFormDialogOf}. A Java client
     * shows a dialog over any screen, so the presenter answers `UserBusy` itself, as a Bedrock
     * client does, for a form sent while the player has a dialog or a container open. A form the
     * mapping cannot read answers as malformed.
     */
    public async showForm(formId: number, json: string): Promise<void> {
        if (this.formDialog !== undefined || this.forms.busy()) {
            this.forms.answer({ formId, response: null, cancelReason: FormCancelReason.UserBusy });
            return;
        }
        const shown = javaFormDialogOf(formId, json);
        if (shown === undefined) {
            this.forms.answer({ formId, response: 'null', cancelReason: null });
            return;
        }
        this.formDialog = shown.form;
        this.send(ShowDialog, { dialog: { inline: shown.dialog } });
    }

    /** Sends `Clear Dialog` and forgets the form, which no answer settles now. */
    public async closeForms(): Promise<void> {
        this.formDialog = undefined;
        this.send(ClearDialog, {});
    }

    /**
     * The answer a `Custom Click Action` gives the form the client shows, which closes it; see
     * {@link javaFormAnswerOf}.
     * @param id - The click's id.
     * @param payload - The click's payload.
     * @returns The answer, or undefined for a click that answers no form the player has open.
     */
    public answerFormClick(id: string, payload: NBTTagCompound | null): JavaFormAnswer | undefined {
        if (id !== FORM_CLICK_ID || this.formDialog === undefined) return undefined;
        const answer = javaFormAnswerOf(this.formDialog, payload);
        if (answer !== undefined) this.formDialog = undefined;
        return answer;
    }
}
