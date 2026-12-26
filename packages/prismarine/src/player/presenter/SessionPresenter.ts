/**
 * What the server asks one session's client to show, in no edition's terms
 * ([ADR 0026](../../../../../docs/adr/0026-java-is-a-second-protocol-family-over-one-world.md)).
 *
 * A session owns one presenter, chosen by the edition its client speaks, and the presenter turns
 * each call into that edition's packets. Nothing outside a presenter builds an outbound packet
 * for a session's own client once the contract covers it. The contract grows slice by slice, as
 * the plan in `docs/plans/java-multiprotocol.md` describes, from what each slice moves out of
 * `PlayerSession`.
 *
 * Every method queues its packets before it returns and hands back a promise that settles once
 * the transport has taken them, the way `PlayerSession`'s sends always have, so a caller in the
 * input step can hand that promise to the step's outputs.
 */
import type { TextComponent } from '@jsprismarine/text/component';
import type { TitleInstruction } from '@jsprismarine/commands';
import type { Vector3 } from '@jsprismarine/math';
import type { Weather } from '@jsprismarine/engine-systems';
import type { Difficulty, Gametype, LevelSoundEvent } from '@jsprismarine/minecraft';
import type { StackComponents } from '../../item/stackComponents';
import type { DamageCause } from '../../entity/DamageCause';
import type { StatusEffect, StatusEffectChange } from '../../entity/StatusEffect';

import type { ListedPlayer } from '../../network/playerListEntry';
import type { AbilityTarget } from '../../network/replica/firstSight';
import type { ChunkWire } from '../ChunkView';
import type PlayerSession from '../PlayerSession';
import type { OpenBlockContainer } from '../PlayerSession';
import type { Item } from '../../item/Item';
import type { StackAnswer } from '../../inventory/stackRequest';
import type { ShownActor, ShownEntity } from '../../world/ShownActor';
import type { StepSound } from '../../world/changelog/ChangeEntry';
import type { NBTTagCompound } from '@jsprismarine/nbt';
import type Skin from '@jsprismarine/protocol/bedrock/wire/structures/skin/Skin';
import type { DimensionType } from '../../world/DimensionType';
import type Chunk from '../../world/chunk/Chunk';
import type { MapUpdate } from '../../world/mapCarriers';
import type { SavedMap } from '../../world/savedMap';
import type { ShownWorldBorder, WorldBorderChange } from '../../world/WorldBorder';
import type { Attribute } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { GameRule } from '@jsprismarine/protocol/bedrock/wire/structures/GameRule';
import type { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import type { FlattenedCommand } from '@jsprismarine/commands';
import type { CommandGraph } from '@jsprismarine/commands/commandGraph';
import type { ChatSignature } from '../../chat/Chat';
import type { CommandSuggestions } from '../../command/CommandManager';
import type { ShownGameRule } from '../../content/world/gameRules';
import type { ShownStatistic } from '../statistics';
import type { ShownAdvancements } from '../../advancement/shown';
import type { AdvancementDisplay } from '@jsprismarine/advancements';
import type { Recipe, RecipeBook as RecipeRegistry } from '@jsprismarine/recipes';
import type { RecipeBook } from '../../input/Intent';

/**
 * How a message is shown.
 *
 * `raw` is a line the server already formatted. `chat` is a player's own message, which the client
 * draws with its author. `translation` is a key the client looks up. `rawText` is a JSON text object
 * the client renders itself, the one `/tellraw` takes. `packLine` is a line a behavior pack wrote,
 * whose `§` codes mean what they mean on Bedrock.
 */
export type MessageKind =
    'raw' | 'chat' | 'translation' | 'system' | 'announcement' | 'whisper' | 'rawText' | 'packLine';

/**
 * What produced a player's movement: `normal` movement, a `respawn`, a `teleport`, or a turn of the
 * head alone (`headRotation`), which a client in a vehicle reports.
 */
export type MoveMode = 'normal' | 'respawn' | 'teleport' | 'headRotation';

/** One enchantment at one level, by its namespaced id. */
export interface ShownEnchantment {
    readonly enchantment: string;
    readonly level: number;
}

/** One of an enchanting table's three rows, as a presenter shows it. */
export interface ShownEnchantOffer {
    /** The level the row asks for, or 0 for a row the table shows empty. */
    readonly cost: number;
    /** The one enchantment the row shows as its hint, or undefined for an empty row. */
    readonly clue?: ShownEnchantment;
    /** Every enchantment taking the row applies, with the slot groups each one works in. */
    readonly picks: readonly (ShownEnchantment & { readonly slots: readonly string[] })[];
}

/** One player's place and facing, as a session's client is told it. */
export interface ShownMove {
    readonly runtimeId: bigint;
    /** Where the player's eyes are. */
    readonly position: Vector3;
    readonly pitch: number;
    readonly yaw: number;
    readonly headYaw: number;
    readonly onGround: boolean;
    readonly mode: MoveMode;
    /**
     * The client's last input tick when the player is its own, so the client rewinds to it and
     * replays its predictions from there, and zero for anyone else.
     */
    readonly inputTick: bigint;
}

/** How the night's sleep stands in a dimension, as its players are told it. */
export interface ShownSleepStatus {
    /** The players asleep. */
    readonly sleeping: number;
    /** How many have to be for the night to pass. */
    readonly needed: number;
    /** Whether that many are, so the night passes once they have slept long enough. */
    readonly skipping: boolean;
}

/** A player earning an advancement that announces itself, as everyone who hears of it is told. */
export interface ShownAdvancementMade {
    /** The name of the player who earned it. */
    readonly player: string;
    /** Its display: the frame picks Java's wording, and the title is the datapack's text component. */
    readonly display: AdvancementDisplay;
    /** Its title in English, for a client that has no string for the title's translation key. */
    readonly name: string;
}

/** One message for a session's client. */
export interface ShownMessage {
    /** The text, or the translation key when `needsTranslation` is set. */
    readonly message: string;
    /** Rich text, which a presenter can show with clicks and hovers when the kind allows it. */
    readonly component?: TextComponent;
    readonly kind: MessageKind;
    /** What the client substitutes into a translated message. */
    readonly parameters: readonly string[];
    readonly needsTranslation: boolean;
    /** The author's name, for a player's own chat, and empty otherwise. */
    readonly sourceName: string;
    /** The author's XUID, for a player's own chat, and empty without one. */
    readonly xuid: string;
    /** The author's UUID and its client's signature, for a player's own chat. */
    readonly sender?: ShownChatSender;
}

/** Who wrote a player's own chat line, and how its client signed it. */
export interface ShownChatSender {
    readonly uuid: string;
    /** The signature, when the author's client signed the line. */
    readonly signature?: ChatSignature;
}

/** One entity's move this tick, as plain data. */
export interface ShownEntityMove {
    readonly runtimeId: bigint;
    /** Where Bedrock positions it: a player's eyes, any other entity's feet. */
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    readonly yaw: number;
    readonly pitch: number;
    readonly headYaw: number;
    readonly onGround: boolean;
}

/** One block's new state this tick, as plain data. */
export interface ShownBlockChange {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** The block's Bedrock runtime id. */
    readonly runtimeId: number;
    /** Whether water shares the block, which Bedrock keeps in its second storage layer. */
    readonly waterlogged: boolean;
    /**
     * The facing the block keeps in its block entity rather than its state, Bedrock's `facing`
     * byte, which a shulker box does. Java keeps it in the block state.
     */
    readonly facing?: number;
}

/** The cracks on one block, as a client is shown them. */
export interface ShownBlockCracks {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** How far the cracks have gone, 0 to 9 tenths, or null once they are gone. */
    readonly stage: number | null;
}

/** A blow an entity took, as a client is shown it. */
export interface ShownHurt {
    /** The entity that took it. */
    readonly runtimeId: bigint;
    /** The Java damage type it stands for, such as `minecraft:player_attack`. */
    readonly damageType: string;
    /** The entity answerable for it, such as an archer, when there is one. */
    readonly cause?: bigint;
    /** What landed it, such as the arrow, when there is anything. */
    readonly direct?: bigint;
    /**
     * Which way the blow came from, as the yaw in degrees from where the hurt entity faces, which
     * tilts a player's own camera that way.
     */
    readonly yaw: number;
}

/** A player's new skin, as the other clients are shown it. */
export interface ShownSkin {
    /** The player's UUID. */
    readonly uuid: string;
    readonly skin: Skin;
    /** The name the client gave the new skin. */
    readonly skinName: string;
    /** The name the client gave the skin it replaced. */
    readonly previousSkinName: string;
}

/** An animation one entity plays, as a client is shown it. */
export type ShownAnimation = 'swing' | 'critical' | 'magic-critical';

/** Something that happened to one entity that its viewers see, as a client is shown it. */
export type ShownEntityEvent = 'love-hearts';

/**
 * Something that happened to the player alone, which its client is told: its respawn point gone,
 * its arrow landing on another player, a pufferfish's sting or an elder guardian's curse.
 */
export type ShownPlayerEvent = 'spawn-point-lost' | 'arrow-hit-player' | 'pufferfish-sting' | 'elder-guardian-curse';

/** A change of whether the player is in combat, and how long the combat lasted when it ends. */
export type ShownCombat = { readonly kind: 'enter' } | { readonly kind: 'end'; readonly durationTicks: number };

/** A block-defined event, such as a chest's lid opening, as Java's block reads it. */
export interface ShownBlockEvent {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly type: number;
    readonly value: number;
    /** The runtime id of the block it happened to. */
    readonly block: number;
}

/** A numbered effect at a block, such as a block's break particles and sound. */
export type ShownLevelEvent =
    | {
          readonly kind: 'block-broken';
          readonly x: number;
          readonly y: number;
          readonly z: number;
          /** The runtime id of the block that broke. */
          readonly block: number;
          /** The player whose own client already played it, or undefined. */
          readonly madeBy?: bigint;
      }
    | {
          readonly kind: 'door-knocked' | 'door-broken' | 'eye-of-ender-shattered';
          readonly x: number;
          readonly y: number;
          readonly z: number;
      };

/** A particle effect, by the Bedrock name content names it with, at a point. */
export interface ShownParticle {
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The light of a chunk column's sections that changed, each 4096 levels or undefined for dark. */
export interface ShownLight {
    readonly chunkX: number;
    readonly chunkZ: number;
    /** The world the chunk is in, whose Java height numbers the client's light sections. */
    readonly dimension: Pick<DimensionType, 'java'>;
    /** The sky light of each changed section, by section y. */
    readonly sky: ReadonlyMap<number, Uint8Array | undefined>;
    /** The block light of each changed section, by section y. */
    readonly block: ReadonlyMap<number, Uint8Array | undefined>;
}

/** A chunk whose biomes changed, as a client that holds it is shown them. */
export type ShownBiomeChunk = Pick<Chunk, 'getX' | 'getZ' | 'getBiome' | 'getDimension'>;

/** An explosion, as a client near it is shown it. */
export interface ShownExplosion {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly radius: number;
    /** How many blocks it broke. */
    readonly blockCount: number;
    /** Whether it is the large kind, which breaks blocks and has a radius of 2 or more. */
    readonly large: boolean;
}

/** Where a sound plays: the point a Bedrock client is told, a block's sound at the block's center. */
interface ShownSoundAt {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/**
 * A sound near the client, as plain data, in the Bedrock terms the world makes it in: a level
 * sound event of an entity or of a block, which a Bedrock client works out the sound of itself,
 * or a sound by name.
 */
export type ShownSound =
    | (ShownSoundAt & {
          readonly kind: 'entity';
          readonly event: LevelSoundEvent;
          /** The entity's Bedrock type, such as `minecraft:zombie`, or empty for a sound of no type. */
          readonly entityType: string;
          /**
           * The Bedrock runtime id of a block the sound is of, such as the one a client says its
           * player stepped on, or undefined for none.
           */
          readonly block?: number;
      })
    | (ShownSoundAt & {
          /** One sound of a walking entity's step, which only a Java client is sent. */
          readonly kind: 'step';
          /** The entity's Bedrock type, whose sound category the step plays in. */
          readonly entityType: string;
          readonly sound: StepSound;
      })
    | (ShownSoundAt & {
          readonly kind: 'block';
          readonly event: LevelSoundEvent;
          /** The Bedrock runtime id of the block that makes it. */
          readonly block: number;
          /** The entity id of the player whose action made it, such as placing the block. */
          readonly madeBy?: bigint;
      })
    | (ShownSoundAt & {
          readonly kind: 'named';
          /** A Java sound event, such as `minecraft:item.bottle.fill`, or a Bedrock definition, such as `random.fizz`. */
          readonly name: string;
          /** A multiplier on the sound's volume. */
          readonly volume: number;
          /** A multiplier on the sound's pitch. */
          readonly pitch: number;
          /**
           * The entity id of the player whose click made it, such as a comparator switched by
           * hand. Java's block class plays it with that player as the source.
           */
          readonly madeBy?: bigint;
          /** The entity it comes from and follows as it moves, which the client tracks. */
          readonly entity?: bigint;
      });

/** The dimension a world is, as plain data. */
export interface ShownDimension {
    /** The Java `dimension_type` id, `minecraft:the_nether` for the Nether. */
    readonly id: string;
    /** The world's sea level. */
    readonly seaLevel: number;
    /** The Bedrock `Dimension ID`, 1 for the Nether, or a custom id the level announced. */
    readonly bedrockId: number;
}

/** A player spawned again on its client: after a death, or into another world. */
export interface ShownRespawn {
    /** The player's game mode. */
    readonly gamemode: Gametype;
    /** The dimension the player is in from now on. */
    readonly dimension: ShownDimension;
    /** Where the player's feet are from now on. */
    readonly feet: { readonly x: number; readonly y: number; readonly z: number };
    /**
     * Whether the player lives on, as a change of world keeps it, rather than coming back from a
     * death, which keeps nothing.
     */
    readonly keepData: boolean;
    /**
     * Whether the player left another world of the same dimension, such as the Overworld of
     * another level, whose chunks the client still holds under the same name.
     */
    readonly replacesWorld: boolean;
}

/** A player moved into another world: what {@link ShownRespawn} carries, and where it came from. */
export interface ShownWorldChange extends ShownRespawn {
    /** The dimension the player left. */
    readonly from: ShownDimension;
    /** Where the player's eyes are from now on. */
    readonly eyes: { readonly x: number; readonly y: number; readonly z: number };
}

/** How a client finishes a change of world. */
export interface WorldChangeShown {
    /** Settles once the transport has framed what the change sent. */
    readonly sent: Promise<void>;
    /**
     * The loading screen the client shows until it has loaded into the new world, which the
     * session waits for it to close; undefined for a client that is in the new world as soon as
     * the packets go out.
     */
    readonly loadingScreen: number | undefined;
}

/** Where a dead player comes back, as the death screen is told it. */
export interface ShownRespawnPoint {
    /**
     * Where the player's own spawn point last stood it, when that point stopped holding and had a
     * standing spot recorded: shown before the block the player comes back at instead.
     */
    readonly lost?: { readonly x: number; readonly y: number; readonly z: number };
    /** The block the player comes back at, which the screen is told first; absent to send only the eyes. */
    readonly block?: { readonly x: number; readonly y: number; readonly z: number };
    /** Where the player's eyes are once it is back. */
    readonly eyes: { readonly x: number; readonly y: number; readonly z: number };
}

/** One command a player may run, as its client is offered it. */
export interface ShownCommand {
    readonly command: FlattenedCommand;
    /** The level to show: the lower of what the command needs and what the player has. */
    readonly level: number;
}

/** The commands a player may run, and the names a player argument completes from. */
export interface ShownCommands {
    readonly commands: readonly ShownCommand[];
    /** Every connected player's name, which `/ban` and `/pardon` complete from. */
    readonly players: readonly string[];
    /**
     * The same commands as the tree itself, with only the nodes the player may use, built when a
     * presenter that sends the tree asks.
     */
    readonly graph: () => CommandGraph;
}

/**
 * The request a client numbered a command line with and waits on the answer to, as Bedrock's
 * chat screen does: the UUID of this run of the command, the id the client chose for the request,
 * and the unique entity id of the player it stands for. The answer names all three.
 */
export interface CommandRequest {
    readonly uuid: string;
    readonly requestId: string;
    readonly playerEntityId: bigint;
}

/**
 * The answers to a player's stack requests (`inventory/stackRequest.ts`), gathered one request at
 * a time and shown together.
 */
export interface StackAnswers {
    /**
     * Keeps how one request went. Called as soon as the request has run, before the next one
     * does, so what the answer reads of each slot's stack is the stack as that request left it.
     */
    add(answer: StackAnswer): void;
    /** Shows every answer kept, in the order they were kept. */
    show(): Promise<void>;
}

/** How a command line a client waits on the answer to went. */
export interface CommandOutcome {
    readonly request: CommandRequest;
    /** The line as the client sent it. */
    readonly line: string;
    /** Whether the command ran. */
    readonly ran: boolean;
    /** Whether the server lets a client earn achievements, which a client is told a command's use for. */
    readonly achievements: boolean;
}

/**
 * A stack as plain data: the item's Bedrock identifier and how many, and what it changes from the
 * item's defaults. A field left out is the item's own.
 */
export interface ShownStack {
    readonly name: string;
    readonly count: number;
    /** The name an anvil or a command gave it. */
    readonly customName?: string;
    readonly lore?: readonly string[];
    /** How much durability it has spent, for an item that wears. */
    readonly damage?: number;
    /** Its enchantments' levels, by Java enchantment id; an enchanted book's are the ones it applies. */
    readonly enchantments?: ReadonlyMap<string, number>;
    /** Its other Java data components, in Java's JSON form. */
    readonly components?: StackComponents;
    /** What a container item holds, one entry per slot and null for an empty one. */
    readonly contents?: readonly (ShownStack | null)[];
    /** What a bundle holds, newest first, left out for an empty bundle. */
    readonly bundle?: readonly ShownStack[];
    /** The saved map a filled map shows, by its id in the level. */
    readonly mapId?: number;
}

/** A saved map's changes, which a client holding the map is sent. */
export interface ShownMapData {
    /** The map's id in its level, which the map item names. */
    readonly id: number;
    readonly map: SavedMap;
    /** The number a Bedrock client knows the map's dimension by. */
    readonly dimension: number;
    /** What changed since the client was last sent the map. */
    readonly update: MapUpdate;
}

/** What an entity holds and wears, by slot; a slot left out is empty. */
export type ShownEquipment = Partial<
    Record<'mainhand' | 'offhand' | 'head' | 'chest' | 'legs' | 'feet' | 'body', ShownStack>
>;

/** How an entity carries itself, as every edition draws it. */
export interface ShownEntityState {
    readonly onFire: boolean;
    readonly sneaking: boolean;
    readonly sprinting: boolean;
    readonly swimming: boolean;
    readonly invisible: boolean;
    readonly gliding: boolean;
    readonly sleeping: boolean;
    /**
     * Whether it is a baby, for an edition that draws a baby's own model rather than the adult's
     * scaled down. Left out for a grown entity.
     */
    readonly baby?: boolean;
    /**
     * Whether the entity makes no sound, for an edition whose clients read it from the entity's
     * data. Left out where it is not known.
     */
    readonly silent?: boolean;
    /**
     * The bed the entity lies in, or null for one that has lain in a bed and got up, for an
     * edition that turns a sleeper the way its bed faces. Left out for an entity that never slept.
     */
    readonly bed?: { readonly x: number; readonly y: number; readonly z: number } | null;
    /** What a villager's outfit and badge are drawn from, for an edition that sends them apart. */
    readonly villager?: ShownVillager;
    /**
     * The block an end crystal's beam points at, or null for a crystal with no beam. Left out
     * for anything that is not an end crystal.
     */
    readonly beam?: { readonly x: number; readonly y: number; readonly z: number } | null;
    /**
     * The runtime id of the entity or player holding its leash, for an edition that sends the
     * lead apart from the rest of the state. Left out for an entity nothing leads.
     */
    readonly leashHolder?: bigint;
    /**
     * The paddles a boat's rower rows with, for an edition whose clients turn them from the
     * entity's data. Left out while neither turns.
     */
    readonly paddles?: { readonly left: boolean; readonly right: boolean };
    /**
     * Whether a horse stands on its hind legs, for an edition whose clients draw it from the
     * entity's data. Left out while it does not.
     */
    readonly standing?: boolean;
    /** Whether a camel dashes, for an edition whose clients draw it from the entity's data. Left out while it does not. */
    readonly dashing?: boolean;
}

/** A villager as a client draws it: the biome it dresses for, its profession and its level. */
export interface ShownVillager {
    /** The Java villager type, such as `minecraft:desert`. */
    readonly type: string;
    /** The Java profession, `minecraft:none` for none. */
    readonly profession: string;
    /** Its trading level, from one. */
    readonly level: number;
}

/** The containers of a player's own inventory that a client shows. */
export type ShownContainer = 'inventory' | 'armor' | 'offhand' | 'cursor';

/** A player's own inventory as plain stacks, an empty slot null. */
export interface ShownInventory {
    /** The inventory's 36 slots: the hotbar's 9, then the 27 above it. */
    readonly inventory: readonly (ShownStack | null)[];
    /** Head, chest, legs and feet. */
    readonly armor: readonly (ShownStack | null)[];
    readonly offhand: ShownStack | null;
    /** The hotbar slot the hand holds, 0 to 8. */
    readonly handSlot: number;
    /**
     * The inventory's own 2x2 crafting grid, row by row, and the stack it makes, for an edition
     * whose inventory window shows them. Left out when the grid is empty.
     */
    readonly crafting?: { readonly grid: readonly (ShownStack | null)[]; readonly result: ShownStack | null };
}

/** One slot of the player's inventory, 0 to 35, and what it holds. */
export interface ShownOwnSlot {
    readonly slot: number;
    readonly stack: ShownStack | null;
}

/** A player's own health, food level and saturation. */
export interface ShownVitals {
    readonly health: number;
    readonly food: number;
    readonly saturation: number;
}

/** A player's own experience: whole levels, and how far along the next one the bar is, from 0 to 1. */
export interface ShownExperience {
    readonly level: number;
    readonly progress: number;
}

/**
 * A kill the client's player took part in, which a Bedrock client is told of the way a Bedrock
 * Dedicated Server tells it: `killedMob` when the player dealt the killing blow, `killedBy` when
 * an entity dealt it to the player.
 */
export type ReportedKill =
    | {
          readonly kind: 'killedMob';
          /** The player's runtime id. */
          readonly player: bigint;
          /** The runtime id of the entity that died. */
          readonly victim: bigint;
          readonly cause: DamageCause;
          /** The identifier of the projectile that dealt the blow, when one did. */
          readonly projectile: string | undefined;
      }
    | {
          readonly kind: 'killedBy';
          /** The player's runtime id. */
          readonly player: bigint;
          /** The identifier of the entity that dealt the blow. */
          readonly killer: string;
          readonly cause: DamageCause;
      };

/** Why a player died, as a translation: the key without Bedrock's `%`, and what fills it. */
export interface ShownDeath {
    readonly key: string;
    readonly parameters: readonly string[];
    /** Where the player will come back, which Bedrock's death screen waits for before it offers the button. */
    readonly respawnAt: { readonly x: number; readonly y: number; readonly z: number };
}

/** What {@link SessionPresenter.showActorData} reads of an entity: its id, its actor data and its synced properties. */
export type ShownActorData = Pick<ShownActor, 'getRuntimeId' | 'metadata' | 'getSyncedProperties'>;

/** A boss bar's color. Bedrock has a `rebeccaPurple` that Java lacks. */
export type ShownBossBarColor = 'pink' | 'blue' | 'red' | 'green' | 'yellow' | 'purple' | 'rebeccaPurple' | 'white';

/** How a boss bar is divided: one undivided bar, or 6, 10, 12 or 20 notches. */
export type ShownBossBarStyle = 'progress' | 'notched6' | 'notched10' | 'notched12' | 'notched20';

/**
 * What changed about a boss bar: it appeared, it went away, or its fill or its title changed.
 * A change of color goes as a `remove` and an `add`.
 */
export type BossBarChange = 'add' | 'remove' | 'progress' | 'name';

/** One boss bar as it is now. */
export interface ShownBossBar {
    /** The bar, the same number for as long as it exists, which tells one bar from another. */
    readonly id: number;
    /**
     * The actor a Bedrock client binds the bar to, or absent for a bar that belongs to no entity,
     * which a Bedrock presenter binds to a client-only actor of its own.
     */
    readonly actorUniqueId?: bigint;
    /** The title above the bar. */
    readonly title: TextComponent;
    /** How full the bar is, 0 to 1. */
    readonly progress: number;
    readonly color: ShownBossBarColor;
    readonly style: ShownBossBarStyle;
}

/** Where the player's own feet are, as the server took them from its client or set them. */
export interface ShownOwnPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/**
 * A title instruction: text for the title, the subtitle or the action bar, the timing, or a clear
 * or reset of what the screen shows. `/title`, `/titleraw` and the scripts' `ScreenDisplay` send
 * these.
 */
export type ShownTitle = TitleInstruction;

/** One holder's line in an objective. */
export interface ShownScore {
    /** The holder's name, which a Java client keys the line by. */
    readonly holder: string;
    /** The scoreboard's id for the holder, which a Bedrock client keys the line by. */
    readonly identity: bigint;
    readonly value: number;
}

/** The objective a display slot shows, and every score in it. */
export interface ShownObjective {
    readonly name: string;
    readonly displayName: string;
    readonly criterion: string;
    readonly sortOrder: 'ascending' | 'descending';
    readonly scores: readonly ShownScore[];
}

/** The time on a level's clock. */
export interface ShownTime {
    /** The time of day in ticks, which draws the sun and the sky. */
    readonly dayTime: number;
    /** The ticks since the level was created. */
    readonly gameTime: number;
    /** Whether the time of day moves on with the game time, or is held still. */
    readonly advancing: boolean;
}

/** A world's spawn: the point a compass shows, in the world it is in. */
export interface ShownWorldSpawn {
    /** The world's dimension, by its Java id and its Bedrock number. */
    readonly dimension: { readonly id: string; readonly bedrockId: number };
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    readonly yaw: number;
}

/** The rate the server ticks at, and whether its worlds are frozen. */
export interface ShownTicking {
    readonly rate: number;
    readonly frozen: boolean;
}

/** One screen's recipe book: open beside the screen or not, and listing only what the player can make or not. */
export interface RecipeBookSetting {
    readonly open: boolean;
    readonly filtering: boolean;
}

/** Each screen's recipe book, as the player last left it. */
export type RecipeBookSettings = Readonly<Record<RecipeBook, RecipeBookSetting>>;

/**
 * A change to a player's recipe book, naming recipes by their Java recipe ids. `initial` is the
 * whole book, sent once at join, and `unlocked` and `locked` are deltas.
 */
export interface RecipeBookChange {
    readonly kind: 'initial' | 'unlocked' | 'locked';
    readonly recipes: readonly string[];
    /**
     * The server's recipes. A Java client numbers its book's entries against all of them and is
     * sent what its furnace and stonecutter screens take from them, so a change without them shows
     * a Java client nothing.
     */
    readonly registry?: RecipeRegistry;
    /** Each screen's book as the player last left it; the initial change only. */
    readonly settings?: RecipeBookSettings;
    /** The recipes the player has not looked at since they were unlocked; the initial change only. */
    readonly highlighted?: readonly string[];
}

/** What changes a player's own movement beside its attributes, which a client is shown with them. */
export interface ShownMovement {
    /** The player's effects; Speed and Slowness change its movement. */
    readonly effects: readonly Pick<StatusEffect, 'id' | 'amplifier'>[];
    /** Whether the player sprints, which a Java client adds to its movement itself. */
    readonly sprinting: boolean;
    /**
     * The amount of powder snow's slowdown on the player's movement, Java's `minecraft:powder_snow`
     * modifier, 0 or less; 0 or left out for none.
     */
    readonly frost?: number;
}

/**
 * What the client's own player turns to face, as `/teleport ... facing` turns it: a point, seen
 * from its feet or its eyes, and the entity there when it faces one.
 */
export interface ShownLookAt {
    /** The point of the player it looks from. */
    readonly from: 'eyes' | 'feet';
    /** The point it faces. */
    readonly at: { readonly x: number; readonly y: number; readonly z: number };
    /** The entity it faces and the point of it, which a client that knows it aims at itself. */
    readonly entity?: { readonly runtimeId: bigint; readonly anchor: 'eyes' | 'feet' };
}

/** Where a vehicle's feet are and which way it faces. */
export interface ShownVehiclePose {
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    readonly yaw: number;
    readonly pitch: number;
}

/** The outbound contract of one session. */
export interface SessionPresenter {
    /**
     * The edition the client speaks. Bedrock clients share the world's encoded batches, which the
     * replicator builds once per codec; a client of another edition is handed the same changes as
     * plain data instead.
     */
    readonly edition: 'bedrock' | 'java';

    /** How the client is sent chunks. The session's `ChunkView` decides which, and when. */
    readonly chunkWire: ChunkWire;

    /**
     * Tells the client the time on its level's clock.
     *
     * @param time - The time.
     */
    sendTime(time: ShownTime): Promise<void>;

    /**
     * Tells the client its own game mode.
     *
     * @param gamemode - The game mode the player now has.
     */
    sendGamemode(gamemode: Gametype): Promise<void>;

    /**
     * Tells the client the server's default game mode.
     *
     * @param gamemode - The default the server holds.
     */
    sendDefaultGameMode(gamemode: Gametype): Promise<void>;

    /**
     * Tells the client which game mode a player has, its own included, for an edition whose
     * client keeps every player's game mode.
     *
     * @param runtimeId - The player whose game mode it is.
     * @param gamemode - The player's game mode.
     * @param inputTick - The client's last input tick when the player is its own, so it can
     *   reconcile what it predicted meanwhile, and zero for anyone else.
     */
    sendPlayerGameMode(runtimeId: bigint, gamemode: Gametype, inputTick: bigint): Promise<void>;

    /**
     * Tells the client what its own game mode lets it do to the world and to other players.
     *
     * @param gamemode - The client's own game mode.
     */
    sendInteractionSettings(gamemode: Gametype): Promise<void>;

    /**
     * Tells the client what a player may do: fly, build, take damage and run commands.
     *
     * @param target - The player, the client's own or one it sees.
     */
    sendAbilities(target: AbilityTarget): Promise<void>;

    /**
     * Answers a client that closed a container screen.
     *
     * An edition whose client waits for the server to confirm a close answers here; one whose
     * client does not sends nothing.
     *
     * @param window - The window the client closed.
     * @param clientContainerType - The container type the client named with the close, which an
     *   edition that echoes it puts in the answer.
     */
    containerClosed(window: number, clientContainerType: number): Promise<void>;

    /**
     * Shows the client an entity that came into its view.
     *
     * @param entity - The entity, with the Bedrock spawn it builds itself and its plain facts.
     * @param session - The session the client is on, which a Bedrock spawn is queued through.
     */
    showEntity(entity: ShownEntity, session: PlayerSession): Promise<void>;

    /**
     * Takes an entity out of the client's view.
     *
     * @param runtimeId - The entity.
     */
    hideEntity(runtimeId: bigint): Promise<void>;

    /**
     * Shows an entity the client sees, its own player included, dying: it falls over in its
     * death animation.
     *
     * @param runtimeId - The entity.
     */
    showEntityDying(runtimeId: bigint): Promise<void>;

    /**
     * Shows a dead entity's death animation ending: the body vanishes. The client keeps tracking
     * the entity, which a mob's removal or a player's revival ends. Never sent for the client's own
     * player.
     *
     * @param runtimeId - The entity.
     */
    showEntityGone(runtimeId: bigint): Promise<void>;

    /**
     * Shows who rides an entity now, in the order they got on, the first of them steering it. The
     * list holds only riders this client is shown, its own player among them; a rider that was on
     * the vehicle and is missing from it got off.
     *
     * @param vehicle - The entity ridden.
     * @param riders - Who rides it, empty once nobody does.
     */
    showRiders(vehicle: bigint, riders: readonly bigint[]): Promise<void>;

    /**
     * Puts the vehicle this client's player steers back where the server holds it, after the
     * server turned down the client's move of it.
     *
     * @param vehicle - The vehicle.
     * @param pose - Where its feet are and which way it faces.
     */
    showVehiclePosition(vehicle: bigint, pose: ShownVehiclePose): Promise<void>;

    /**
     * Moves entities the client sees, for a client the shared Bedrock batches do not reach.
     *
     * @param moves - This tick's moves of entities the client tracks.
     */
    moveEntities(moves: readonly ShownEntityMove[]): Promise<void>;

    /**
     * Changes blocks the client sees, for a client the shared Bedrock batches do not reach.
     *
     * @param changes - This tick's changes to the blocks in the client's view, in the order made.
     */
    showBlocks(changes: readonly ShownBlockChange[]): Promise<void>;

    /**
     * Shows the cracks on blocks being mined, for a client the shared Bedrock level events do
     * not reach, which is told each stage rather than the rate the cracks grow at.
     *
     * @param cracks - The blocks near the client whose cracks changed this tick.
     */
    showBlockCracks(cracks: readonly ShownBlockCracks[]): Promise<void>;

    /**
     * Plays a sound near the client, for a client the shared Bedrock sound packets do not reach.
     *
     * @param sound - The sound.
     */
    playSound(sound: ShownSound): Promise<void>;

    /**
     * Shows an entity hurt: it flashes and plays its hurt sound, and the player's own camera
     * tilts toward the blow. For a client the replicator's Bedrock actor events do not reach.
     *
     * @param hurt - The blow, to the player itself or to an entity it tracks.
     */
    showHurt(hurt: ShownHurt): Promise<void>;

    /** Shows another player's new skin, which that player changed mid-session. */
    showSkin(skin: ShownSkin): Promise<void>;

    /**
     * Stops the sounds playing on the client, as `/stopsound` does.
     *
     * @param sound - The one sound to stop, by its Java event or its Bedrock definition, or
     * undefined for every sound.
     */
    stopSound(sound: string | undefined): Promise<void>;

    /**
     * Shows an entity's animation, such as an arm swing or a critical hit, for a client the
     * replicator's Bedrock packets do not reach.
     *
     * @param runtimeId - The entity that plays it: the one swinging, or the one hit.
     * @param animation - The animation.
     */
    showAnimation(runtimeId: bigint, animation: ShownAnimation): Promise<void>;

    /**
     * Shows something that happened to an entity, such as an animal falling in love, for a client
     * the replicator's Bedrock actor events do not reach.
     *
     * @param runtimeId - The entity it happened to.
     * @param event - What happened.
     */
    showEntityEvent(runtimeId: bigint, event: ShownEntityEvent): Promise<void>;

    /** Sends the player the changes of a map it carries: its pixels and markers. */
    showMapData(data: ShownMapData): Promise<void>;

    /**
     * Tells the client of emote pieces another player equipped, by uuid, so it can download them
     * before that player plays one. An edition with no emotes sends nothing.
     *
     * @param runtimeId - The player who equipped them.
     * @param emotes - The pieces' uuids.
     */
    showEquippedEmotes(runtimeId: bigint, emotes: readonly string[]): Promise<void>;

    /** Tells the player of something that happened to it alone. */
    showPlayerEvent(event: ShownPlayerEvent): Promise<void>;

    /** Tells the player it entered combat or left it, which a Java client's narrator reads. */
    showCombat(combat: ShownCombat): Promise<void>;

    /** Shows a block-defined event, such as a chest's lid opening, for a client the Bedrock packets do not reach. */
    showBlockEvent(event: ShownBlockEvent): Promise<void>;

    /** Shows a numbered effect at a block, for a client the replicator's Bedrock level events do not reach. */
    showLevelEvent(event: ShownLevelEvent): Promise<void>;

    /** Shows a particle effect at a point, for a client the replicator's Bedrock packets do not reach. */
    showParticle(particle: ShownParticle): Promise<void>;

    /**
     * Shows a block entity's data after it changed, such as a sign's text, for a client the
     * replicator's Bedrock packets do not reach.
     *
     * @param position - The block entity's block.
     * @param compound - Its compound, as the world keeps it.
     */
    showBlockEntity(
        position: { readonly x: number; readonly y: number; readonly z: number },
        compound: NBTTagCompound
    ): Promise<void>;

    /**
     * Shows the light that changed in a chunk the client holds, for a client that keeps its own
     * copy of the light. A Bedrock client works out its light itself.
     */
    showLight(light: ShownLight): Promise<void>;

    /**
     * Shows the biomes of chunks the client holds, after a command such as `/fillbiome` changed
     * them. A chunk still on its way is not shown: the session sends it again once it lands.
     */
    showBiomes(chunks: readonly ShownBiomeChunk[]): Promise<void>;

    /**
     * Shows the block a falling block the client tracks came to rest as, before the block change
     * reaches it, so the client draws no gap between the two. A Bedrock client has no such packet.
     *
     * @param block - Where, and the block's runtime id.
     */
    showTransientBlock(block: ShownBlockChange): Promise<void>;

    /** Shows an explosion near the client, for a client the replicator's Bedrock level events do not reach. */
    showExplosion(explosion: ShownExplosion): Promise<void>;

    /**
     * Shows the player its whole inventory, for a client the session's Bedrock sends do not reach.
     *
     * @param inventory - What the player carries.
     */
    showInventory(inventory: ShownInventory): Promise<void>;

    /**
     * Shows the player its inventory after a screen that closed put the stacks it held back into
     * it: the crafting grid's, a workstation's or a trade's inputs and the cursor's.
     *
     * @param putBack - Each inventory slot a stack went into, 0 to 35, and what it holds now.
     * @param inventory - What the player carries.
     */
    showPutBack(putBack: readonly ShownOwnSlot[], inventory: ShownInventory): Promise<void>;

    /**
     * Shows the player what one of its own slots holds now, for a client the session's Bedrock
     * sends do not reach.
     *
     * @param container - The container.
     * @param slot - The slot within it.
     * @param stack - What it holds, or null.
     */
    showOwnSlot(container: ShownContainer, slot: number, stack: ShownStack | null): Promise<void>;

    /**
     * Moves the player's hand to a hotbar slot the server chose, such as the one a picked block
     * went to.
     *
     * @param slot - The hotbar slot, 0 to 8.
     */
    showHeldSlot(slot: number): Promise<void>;

    /**
     * Opens the player's own inventory screen, as the client asked. A client that opens it without
     * the server, as Java's does, has nothing to send.
     */
    openOwnInventory(): Promise<void>;

    /**
     * Opens the screen of a block, which the session has recorded as `window`, and shows what the
     * block holds, one entry per slot. `inventory` is the player's own, for an edition whose
     * window shows it below the block's slots. `properties` are a station's progress by property
     * id, as {@link showContainerData} takes them, which each edition sends around the open as its
     * servers do; none for a block without them.
     */
    openContainer(
        window: OpenBlockContainer,
        contents: readonly (Item | null)[],
        inventory: ShownInventory,
        properties?: ReadonlyMap<number, number>
    ): Promise<void>;

    /**
     * Opens the screen of the trader `window.trade` names, which the session has recorded as
     * `window`, with the trader's offers as they stand.
     *
     * @param window - The trade screen.
     * @param inventory - The player's own inventory, for an edition whose screen shows it below the payment.
     */
    openTrade(window: OpenBlockContainer, inventory: ShownInventory): Promise<void>;

    /**
     * Opens the inventory screen of the mount `window.mount` names, which the session has
     * recorded as `window`, with what its slots hold in the screen's order: the saddle, the armor
     * or carpet, then the chest slots.
     *
     * @param window - The mount's screen.
     * @param contents - What each of the screen's own slots holds.
     * @param inventory - The player's own inventory, for an edition whose screen shows it below the mount's slots.
     */
    openMountInventory(
        window: OpenBlockContainer,
        contents: readonly (Item | null)[],
        inventory: ShownInventory
    ): Promise<void>;

    /**
     * Opens an item's screen for the player: a bundle's container, a book's editor or reader.
     * @param title - The title the client draws for the screen.
     * @param contents - What the screen holds, one entry per slot, for a bundle its contents.
     * @returns The window id and virtual session id assigned to the open, or undefined when the
     *   screen cannot be announced to this client, such as an older protocol with no wire id for it.
     */
    openScreen(
        title: string,
        contents: readonly Item[]
    ): Promise<{ readonly windowId: number; readonly sessionId: bigint } | undefined>;

    /** Shows the open trade screen the trader's offers as they stand, after a trade or a restock. */
    showTradeOffers(window: OpenBlockContainer): Promise<void>;

    /**
     * Shows an open enchanting table's three rows, or clears them when `offers` is empty.
     *
     * @param window - The open table.
     * @param offers - The rows, cheapest first.
     * @param seed - The player's enchantment seed, which a Java client draws the rows' runes from.
     */
    showEnchantOffers(window: OpenBlockContainer, offers: readonly ShownEnchantOffer[], seed: number): Promise<void>;

    /**
     * Shows an open anvil's result and the levels it costs, as the server works them out from the
     * two inputs and the typed name, for a client that does not work them out itself.
     *
     * @param window - The open anvil.
     * @param result - The result, or null when the anvil refuses the two inputs.
     * @param cost - The levels taking the result costs.
     */
    showAnvilResult(window: OpenBlockContainer, result: ShownStack | null, cost: number): Promise<void>;

    /** Shows the properties of the open screen that changed, by id, which is how a progress bar moves. */
    showContainerData(window: OpenBlockContainer, properties: ReadonlyMap<number, number>): Promise<void>;

    /**
     * Starts the answers to the stack requests of one packet, which the `moveStacks` intent's
     * handler adds to as each request runs and shows once all of them have.
     */
    answerStackRequests(): StackAnswers;

    /** Shows what some slots of the open block's screen hold now, numbered as its block entity numbers them. */
    showContainerSlots(
        window: OpenBlockContainer,
        slots: readonly { readonly slot: number; readonly item: Item | null }[]
    ): Promise<void>;

    /**
     * Shows what an entity the client sees holds and wears now, for a client the replicator's
     * Bedrock packets do not reach.
     *
     * @param runtimeId - The entity.
     * @param equipment - Everything it holds and wears; every other slot is empty.
     */
    showEquipment(runtimeId: bigint, equipment: ShownEquipment): Promise<void>;

    /**
     * Shows how an entity the client sees carries itself now, for a client the replicator's
     * Bedrock packets do not reach.
     *
     * @param runtimeId - The entity.
     * @param state - Its state.
     */
    showEntityState(runtimeId: bigint, state: ShownEntityState): Promise<void>;

    /**
     * Shows which parts of a player's skin are drawn, the cape first, one bit each, when its
     * client's settings change them.
     */
    showSkinParts(runtimeId: bigint, parts: number): Promise<void>;

    /**
     * Shows the player its own health, food and saturation, for a client the session's Bedrock
     * attribute sends do not reach.
     *
     * @param vitals - The values now.
     */
    showVitals(vitals: ShownVitals): Promise<void>;

    /**
     * Shows the player that the items of a cooldown category cannot be used for `ticks` ticks,
     * which the client draws over them.
     *
     * @param category - The category, as an item's `minecraft:cooldown` component names it, such as `shield`.
     * @param ticks - How long the cooldown lasts.
     */
    showItemCooldown(category: string, ticks: number): Promise<void>;

    /**
     * Shows the player its own experience bar and level, for a client the session's Bedrock
     * attribute sends do not reach.
     *
     * @param experience - The values now.
     */
    showExperience(experience: ShownExperience): Promise<void>;

    /**
     * Shows an item, an arrow or an orb flying into the entity that picked it up, which the client
     * draws before the item leaves its view.
     *
     * @param item - The runtime id of what was picked up.
     * @param collector - The runtime id of the entity that took it.
     * @param count - How many of the stack it took.
     */
    showPickUp(item: bigint, collector: bigint, count: number): Promise<void>;

    /**
     * Shows a dropped item's new count, after a merge with a stack beside it grew it, for a client
     * the world's stack size event does not reach.
     *
     * @param item - The item entity's runtime id.
     * @param count - How many items its stack holds now.
     */
    showItemCount(item: bigint, count: number): Promise<void>;

    /**
     * Sends the client its own player's state again after the server refused a glide the client
     * started on its own, so the client stops gliding. The state is the same one it was last sent,
     * so this sends it whether or not it changed.
     *
     * @param player - The client's own player.
     */
    showGlideRefused(player: ShownActorData): Promise<void>;

    /**
     * Shows a firework rocket exploding, for a client the world's `FIREWORKS_EXPLODE` actor event
     * does not reach.
     *
     * @param rocket - The rocket's runtime id.
     */
    showFireworkExplosion(rocket: bigint): Promise<void>;

    /**
     * Tells the client a firework rocket boosts its own gliding player for `ticks`, which the
     * client flies itself.
     */
    showGlideBoost(ticks: number): Promise<void>;

    /**
     * Opens the client's death screen, for a client the session's Bedrock respawn exchange does
     * not reach.
     *
     * @param death - Why the player died.
     */
    showDeath(death: ShownDeath): Promise<void>;

    /**
     * Shows the attributes of an entity that changed, the player's own or another's. A client
     * that has its own vitals and experience shown through {@link showVitals} and
     * {@link showExperience}, and other entities' with their replication, has nothing to send.
     *
     * @param runtimeId - Whose attributes these are.
     * @param attributes - The attributes as the server keeps them, without the effects.
     * @param own - For the player's own attributes, what changes its movement beside them.
     */
    showAttributes(runtimeId: bigint, attributes: readonly Attribute[], own?: ShownMovement): Promise<void>;

    /**
     * Shows a change to one of an entity's status effects: an effect added, updated or removed.
     *
     * @param runtimeId - Whose effect it is, the player's own or another entity's.
     * @param effect - The effect, as the change left it.
     * @param change - Whether it was added, updated or removed.
     */
    showStatusEffect(runtimeId: bigint, effect: StatusEffect, change: StatusEffectChange): Promise<void>;

    /** Shows the player's own velocity, in blocks a tick, after a knockback or an impulse. */
    showMotion(motion: { readonly x: number; readonly y: number; readonly z: number }): Promise<void>;

    /** Shows an entity's actor data, its own by default: its flags, its values and its synced properties. */
    showActorData(entity: ShownActorData, metadata?: Metadata): Promise<void>;

    /** Shows the player alive again after a respawn, at `health`, before its attributes and actor data. */
    showRespawned(health: number): Promise<void>;

    /** Shows the game rules that changed, spelled as the client spells them. */
    showGameRules(rules: readonly GameRule[]): Promise<void>;

    /**
     * Fills an operator's game rules screen with the world's rules, which a client that has one
     * asked for.
     *
     * @param rules - Each rule by its 1.21.11 id, with its value.
     */
    showGameRuleValues(rules: readonly ShownGameRule[]): Promise<void>;

    /**
     * Fills the client's statistics screen with the player's statistics, which it asked for.
     *
     * @param statistics - Each statistic by its type and entry, with its total.
     */
    showStatistics(statistics: readonly ShownStatistic[]): Promise<void>;

    /**
     * Shows the client what changed of the advancements the player may see: the ones added, each
     * placed in its tab, the ones taken away, and the player's progress on them, which a client
     * that has advancements toasts once an advancement is done.
     *
     * @param change - The change; the first of a join replaces whatever the client had.
     */
    showAdvancements(change: ShownAdvancements): Promise<void>;

    /**
     * Opens the client's advancements screen on a tab, by its root's id, or on none.
     *
     * @param tab - The root, or null.
     */
    showAdvancementsTab(tab: string | null): Promise<void>;

    /**
     * Tells the client of a kill its player took part in, for an edition whose client counts
     * kills itself, as Bedrock's does for Xbox achievements.
     *
     * @param kill - Who killed what, and how.
     */
    reportKill(kill: ReportedKill): Promise<void>;

    /**
     * Whether the client stands its player at the point {@link showRespawnPoint} named, so the
     * respawn moves nothing and spawns nothing again. False for a client the respawn spawns again
     * with {@link showRespawn}, which holds no chunks afterwards.
     */
    readonly placesItselfOnRespawn: boolean;

    /**
     * Spawns the player again on its client after a death, before the session moves it to where
     * it comes back, for a client that does not place itself ({@link placesItselfOnRespawn}).
     *
     * @param respawn - The dimension the player is in and where it stands.
     */
    showRespawn(respawn: ShownRespawn): Promise<void>;

    /**
     * Tells a dead player's client where it comes back, which its death screen waits for before
     * it offers the respawn button, and again once the button is pressed.
     *
     * @param point - The block and the eyes, or the eyes alone for a player already alive.
     */
    showRespawnPoint(point: ShownRespawnPoint): Promise<void>;

    /**
     * Moves the client into another world, after the session moved the player there. Every
     * packet is queued before this returns, so the session's chunks follow it.
     *
     * @param change - The world the player is in now, the one it left and where it stands.
     * @returns What was sent, and the loading screen the session waits on, if any.
     */
    showWorldChange(change: ShownWorldChange): WorldChangeShown;

    /**
     * Tells the client the player has spawned, once the terrain it spawns into is on the wire.
     */
    showSpawned(): Promise<void>;

    /**
     * Rolls the end credits on the client, whose finish the session waits for before the player
     * leaves the End.
     */
    showCredits(): Promise<void>;

    /**
     * Offers the client the commands the player may run, again whenever they change.
     *
     * @param commands - The commands, each at the level to show, and the players' names.
     */
    showCommands(commands: ShownCommands): Promise<void>;

    /**
     * Answers a client's request for what the command line it is typing could go on with.
     *
     * @param request - The number the client gave the request.
     * @param suggestions - The span of the line they replace, and each suggestion.
     */
    showCommandSuggestions(request: number, suggestions: CommandSuggestions): Promise<void>;

    /**
     * Answers a command line the client numbered, once the command has run. The command's own
     * messages have already gone out, so the answer carries only whether it ran.
     *
     * @param outcome - The request, the line and whether the command ran.
     */
    showCommandOutcome(outcome: CommandOutcome): Promise<void>;

    /**
     * Gives a joining client the whole player list.
     *
     * @param players - Everyone listed, the client's own player included.
     */
    sendPlayerList(players: readonly ListedPlayer[]): Promise<void>;

    /**
     * Moves a player on the client, the client's own one included.
     *
     * @param move - The player's place and facing, and what moved it.
     */
    sendMove(move: ShownMove): Promise<void>;

    /**
     * Shows the client a chat line or a system message.
     *
     * @param message - The message, which the session has checked is not empty.
     */
    sendMessage(message: ShownMessage): Promise<void>;

    /**
     * Shows the client a line of chat with clicks and hovers, as far as its edition has them.
     *
     * @param text - The text, whose fields the caller has checked when it came from outside.
     */
    sendText(text: TextComponent): Promise<void>;

    /**
     * Tells the player why a bed would not take it, or that someone else lies in it.
     *
     * @param key - Java's translation key for it, such as `block.minecraft.bed.too_far_away`,
     *   which a Bedrock client is told under its own.
     */
    showBedNotice(key: string): Promise<void>;

    /** Tells the player that using a bed moved its spawn there. */
    showSpawnSet(): Promise<void>;

    /**
     * Tells the player in chat that somebody, the player included, earned an advancement.
     *
     * @param made - Who earned it, and the advancement's display and English title.
     */
    showAdvancementMade(made: ShownAdvancementMade): Promise<void>;

    /**
     * Tells the player's own client that the player earned an advancement. A Bedrock client is
     * awarded the Xbox achievement the advancement stands for, when it has one.
     *
     * @param id - The advancement's id, such as `minecraft:story/smelt_iron`.
     */
    showAdvancementEarned(id: string): Promise<void>;

    /**
     * Tells the player how the night's sleep stands in its dimension, each time it changes while
     * somebody sleeps.
     *
     * @param status - How many sleep, how many have to, and whether that is enough already.
     */
    showSleepStatus(status: ShownSleepStatus): Promise<void>;

    /**
     * Plays a sleeper getting out of bed, on another player or on the client's own one, whose
     * screen comes out of the dark with it.
     *
     * @param runtimeId - The sleeper.
     */
    showWakeUp(runtimeId: bigint): Promise<void>;

    /**
     * Puts the client's own player where it stood up from a bed, for a client that does not stand
     * itself up.
     *
     * @param move - Where it stands and which way it faces.
     */
    showStoodUp(move: ShownMove): Promise<void>;

    /**
     * Turns the client's own player to face a point or an entity, after the teleport that turned
     * it on the server, for a client that turns itself.
     *
     * @param look - What it faces and from where.
     */
    showLookAt(look: ShownLookAt): Promise<void>;

    /**
     * Shows the client a change to a boss bar at the top of its screen.
     *
     * @param change - What changed.
     * @param bar - The bar as it is after the change; a `remove` still names everything it showed.
     */
    showBossBar(change: BossBarChange, bar: ShownBossBar): Promise<void>;

    /**
     * Tells the presenter where the player now is, after the client moved it or the server
     * placed it. The client knows where its own player is, so a presenter sends nothing about
     * the player; a Bedrock one keeps its client-only actors beside the player.
     *
     * @param position - The player's feet.
     */
    showOwnPosition(position: ShownOwnPosition): Promise<void>;

    /**
     * Shows the client a title, a subtitle or action bar text, sets how long titles show, or
     * clears them.
     *
     * @param title - The instruction.
     */
    showTitle(title: ShownTitle): Promise<void>;

    /**
     * Draws one display slot of the scoreboard from scratch: the objective it shows with every
     * score, or nothing.
     *
     * @param slot - The slot, such as `sidebar`; a client of an edition without it shows nothing.
     * @param objective - What it shows, or undefined to empty it.
     */
    showDisplaySlot(slot: string, objective: ShownObjective | undefined): Promise<void>;

    /**
     * Shows a change to one score of an objective a slot shows.
     *
     * @param objective - The objective.
     * @param holder - Whose score changed.
     * @param value - The new score, or undefined when the score was reset.
     */
    showScore(objective: string, holder: Omit<ShownScore, 'value'>, value: number | undefined): Promise<void>;

    /**
     * Takes an objective that was removed off the client's scoreboard.
     *
     * @param objective - The objective.
     */
    removeObjective(objective: string): Promise<void>;

    /**
     * Shows the client the weather of the world it is in.
     *
     * @param from - The weather the client was last shown, or undefined when it may hold any.
     * @param to - The weather now.
     */
    showWeather(from: Weather | undefined, to: Weather): Promise<void>;

    /**
     * Shows the client the server's difficulty, and whether its options screen may change it.
     *
     * @param difficulty - The difficulty.
     * @param locked - Whether the difficulty is locked.
     */
    showDifficulty(difficulty: Difficulty, locked: boolean): Promise<void>;

    /**
     * Shows the client a world's spawn, which its compass points to.
     *
     * @param spawn - The spawn.
     */
    showWorldSpawn(spawn: ShownWorldSpawn): Promise<void>;

    /**
     * Shows the client the tick rate and whether the game is frozen, which a client that runs
     * its own ticks follows.
     *
     * @param ticking - The state.
     */
    showTicking(ticking: ShownTicking): Promise<void>;

    /**
     * Shows the client a step of a frozen game.
     *
     * @param ticks - How many ticks it runs, or 0 when a step ends.
     */
    showTickStep(ticks: number): Promise<void>;

    /**
     * Shows the client the whole world border of the dimension it is in, at join and on a change
     * of world.
     *
     * @param border - The border.
     */
    showWorldBorder(border: ShownWorldBorder): Promise<void>;

    /**
     * Shows the client a change to the world border of the dimension it is in.
     *
     * @param change - What changed.
     */
    showWorldBorderChange(change: WorldBorderChange): Promise<void>;

    /**
     * Shows the client a change to the player's recipe book.
     *
     * @param change - The recipes the book now holds, or the ones it gained or lost.
     */
    showRecipeBook(change: RecipeBookChange): Promise<void>;

    /**
     * Shows a recipe faded into a window's grid, as the answer to a click in the recipe book
     * that the inventory could not fill.
     *
     * @param window - The window the player clicked the book of.
     * @param recipe - The recipe.
     */
    showGhostRecipe(window: number, recipe: Recipe): Promise<void>;

    /**
     * Sends the client to another server, as `/transfer` does. The client leaves this one and
     * connects to that one as it would from its server list.
     *
     * @param host - The other server's host name or address.
     * @param port - Its port.
     */
    transfer(host: string, port: number): Promise<void>;

    /**
     * Shows the player a behavior pack script's `@minecraft/server-ui` form. The client's answer
     * comes back as the `answerForm` intent, with the JSON and cancel reason a Bedrock client sends.
     *
     * @param formId - The id the answer names.
     * @param json - The form as Bedrock Dedicated Server writes it.
     */
    showForm(formId: number, json: string): Promise<void>;

    /** Closes every form the player has open, as `uiManager.closeAllForms` does. It answers none of them. */
    closeForms(): Promise<void>;
}
