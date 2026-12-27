/**
 * The intents a player's packets decode into
 * ([ADR 0027](../../../../docs/adr/0027-player-inputs-are-decoded-into-intents.md)).
 *
 * An intent is plain data with a `kind`, in the sense [ADR 0013](../../../../docs/adr/0013-vetoable-actions-are-staged.md)
 * uses the word: what a player asked to do, before anything has validated it against the world.
 * A decoder of one edition turns a packet into intents, and one handler per kind runs for both
 * editions. This table is the one place an intent's shape and lane are declared: the union
 * type, the handler registry and the decoders all derive from it.
 *
 * The table lives under `input/` and not `network/` because a script, a command block or a
 * replay can produce an intent with no packet behind it.
 */
import type { Lane } from '@jsprismarine/protocol/handler/Lane';
import { strictestLane } from '@jsprismarine/protocol/handler/Lane';
import type { ChatSignature } from '../chat/Chat';
import type { ShownGameRule } from '../content/world/gameRules';
import type { ContainerClick } from '../inventory/containerClicks';
import type { StackRequest, StackSlotNames } from '../inventory/stackRequest';
import type { CommandRequest, ShownStack } from '../player/presenter/SessionPresenter';
import type { DataDrivenScreenClosedReason } from '@jsprismarine/protocol/bedrock/packet/ServerboundDataDrivenScreenClosedPacket';
import type { ServerboundDataStore } from '@jsprismarine/protocol/bedrock/packet/ServerboundDataStorePacket';
import type Skin from '@jsprismarine/protocol/bedrock/wire/structures/skin/Skin';

/**
 * The animations a player plays on itself and asks the server to show everyone else, by name.
 * Each edition's decoder maps its own codes onto these.
 */
export const PLAYER_ANIMATIONS = ['swing', 'wakeUp', 'criticalHit', 'magicCriticalHit'] as const;

/** One of {@link PLAYER_ANIMATIONS}. */
export type PlayerAnimation = (typeof PLAYER_ANIMATIONS)[number];

/**
 * The steps of mining a block, which each edition's decoder maps its own actions onto.
 *
 * - `start`: mining began on the block.
 * - `continue`: the player dragged onto another block without letting go, which starts it anew.
 * - `abort`: the player let go before the block broke.
 * - `stop`: the player let go after it broke, which changes nothing.
 * - `swing`: another punch while mining, heard by the players near.
 * - `finish`: the client says the block gave way. When the server times breaks it checks this
 *   against how long the block was mined; when the client times them, the block breaks.
 * - `instant`: a creative break, at once.
 */
export const MINING_STEPS = ['start', 'continue', 'abort', 'stop', 'swing', 'finish', 'instant'] as const;

/** One of {@link MINING_STEPS}. */
export type MiningStep = (typeof MINING_STEPS)[number];

/** The recipe books a player keeps settings for, one per screen that shows one. */
export const RECIPE_BOOKS = ['crafting', 'furnace', 'blastFurnace', 'smoker'] as const;

/** One of {@link RECIPE_BOOKS}. */
export type RecipeBook = (typeof RECIPE_BOOKS)[number];

/**
 * One edit of a book and quill. Bedrock's client sends one page operation at a time and Java's
 * the whole book, so both shapes are here.
 *
 * - `replacePage`, `addPage`: a page's text, by index from 0.
 * - `deletePage`: a page goes, and the ones after it move up.
 * - `swapPages`: two pages trade places.
 * - `sign`: the book is signed with `title` under `author`'s name, and becomes a written book.
 * - `setPages`: the book's pages are these, signed with `title` when there is one.
 */
export type BookEditStep =
    | { readonly kind: 'replacePage' | 'addPage'; readonly page: number; readonly text: string }
    | { readonly kind: 'deletePage'; readonly page: number }
    | { readonly kind: 'swapPages'; readonly page: number; readonly other: number }
    | { readonly kind: 'sign'; readonly title: string; readonly author: string }
    | { readonly kind: 'setPages'; readonly pages: readonly string[]; readonly title: string | null };

/** The command block modes, in the block behavior family's words. */
export const COMMAND_BLOCK_MODES = ['impulse', 'repeat', 'chain'] as const;

/** One of {@link COMMAND_BLOCK_MODES}. */
export type CommandBlockModeName = (typeof COMMAND_BLOCK_MODES)[number];

/**
 * What each intent carries beside its `kind`. Every field is plain data
 * ([ADR 0011](../../../../docs/adr/0011-a-world-exchanges-only-plain-data.md)), so an intent can
 * be recorded, replayed and compared.
 */
export interface IntentPayloads {
    /** The player pressed the inventory button. */
    readonly openInventory: Record<never, never>;
    /** The player opened an NPC's dialogue, naming the actor by runtime id. */
    readonly openNpc: { readonly target: bigint };
    /**
     * The player animated itself. `data` is what the animation carries, zero for the ones that
     * carry nothing, and `swingSource` names what caused a swing, or is null.
     */
    readonly animate: {
        readonly animation: PlayerAnimation;
        readonly data: number;
        readonly swingSource: string | null;
    };
    /**
     * The player asked about a boss bar it has on screen. A Bedrock client names the bar's actor,
     * which its decoder turns into the bar's id (`ShownBossBar.id`).
     */
    readonly queryBossBar: { readonly bar: number };
    /** The player started eating. `item` is the item's network id, as the Bedrock client reports it. */
    readonly eat: { readonly item: number };
    /**
     * The player played an emote, by the emote piece's uuid, for `lengthTicks`. `platformId` and
     * `flags` are what the client sent; the handler adds the server's own account id and flag.
     */
    readonly emote: {
        readonly emote: string;
        readonly lengthTicks: number;
        readonly platformId: string;
        readonly flags: number;
    };
    /**
     * The player equipped emotes, by each emote piece's uuid, in the order its client listed them,
     * which other players' clients download.
     */
    readonly equipEmotes: { readonly emotes: readonly string[] };
    /**
     * The player made a sound at a point, which the server relays to the players near it. The
     * fields are the sound as the Bedrock client reports it: `sound` is the level sound id,
     * `type` the actor identifier it attributes the sound to, and `actor` its unique id or -1.
     */
    readonly playSound: {
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly sound: number;
        readonly data: number;
        readonly type: string;
        readonly baby: boolean;
        readonly global: boolean;
        readonly actor: bigint;
        readonly firedAt: { readonly x: number; readonly y: number; readonly z: number } | null;
    };
    /**
     * The player typed a chat message, already cut to what a chat box could have produced, with
     * its client's signature when it signed it.
     */
    readonly chat: { readonly message: string; readonly signature?: ChatSignature };
    /**
     * The player asked for a view distance in chunks. `maxRadius` is the most its client can
     * render, or zero when it stated none.
     */
    readonly setViewDistance: { readonly radius: number; readonly maxRadius: number };
    /** The player picked the server's difficulty, as a `Difficulty` id or any number a client sent. */
    readonly setDifficulty: { readonly difficulty: number };
    /** The player locked the server's difficulty from its options screen, or asked to unlock it. */
    readonly lockDifficulty: { readonly locked: boolean };
    /** The player picked a game mode for itself, as a `Gametype` id or any number a client sent. */
    readonly changeGameMode: { readonly gamemode: number };
    /**
     * The player asked to change one of its own abilities, by the ability's name and the value
     * it sent: a boolean, a number, or null when the request carried none.
     */
    readonly requestAbility: { readonly ability: string; readonly value: boolean | number | null };
    /** The player reported the end credits finished. */
    readonly finishCredits: Record<never, never>;
    /**
     * The client opened the loading screen of a world change, by the id the server gave the
     * screen when it sent the change.
     */
    readonly openLoadingScreen: { readonly id: number };
    /** The client closed the loading screen of a world change, by the id the server gave it. */
    readonly closeLoadingScreen: { readonly id: number };
    /** The player picked a default game mode for the server, as a `Gametype` id or any number a client sent. */
    readonly setDefaultGameMode: { readonly gamemode: number };
    /**
     * The player asked to set another player's permission level. `level` is a
     * `PlayerPermissionLevel`, and `customFlags` the flag set a custom level carries.
     */
    readonly setPlayerPermission: { readonly target: bigint; readonly level: number; readonly customFlags: number };
    /**
     * The player issued a command line, with or without its leading slash. `request` is the
     * request a client numbered the line with and waits on the answer to, as Bedrock's chat screen
     * does; a line sent with none is answered by its messages alone.
     */
    readonly runCommand: { readonly command: string; readonly request?: CommandRequest };
    /**
     * The player's client asked what the command line it is typing could go on with, numbering
     * the request so the answer can name it. The line has its slash.
     */
    readonly completeCommand: { readonly request: number; readonly line: string };
    /** The player's advancements screen opened a tab, by its root's id. */
    readonly selectAdvancementsTab: { readonly tab: string };
    /** The player opened its statistics screen, which lists its statistics. */
    readonly requestStatistics: Record<never, never>;
    /** An operator's client opened its game rules screen, which lists the world's rules. */
    readonly requestGameRules: Record<never, never>;
    /**
     * An operator changed game rules from its game rules screen, each by its 1.21.11 id with the
     * value it chose, already read as the rule's type.
     */
    readonly setGameRules: { readonly rules: readonly ShownGameRule[] };
    /** The client's scripts sent the server's scripts a message. */
    readonly scriptMessage: { readonly id: string; readonly value: string };
    /**
     * A dead player's client is ready to spawn and asks where it will come back, which Bedrock's
     * death screen does before it offers the respawn button.
     */
    readonly respawn: Record<never, never>;
    /** A dead player pressed the respawn button on its death screen. */
    readonly pressRespawn: Record<never, never>;
    /** The client finished spawning and has a player to show. */
    readonly playerInitialized: Record<never, never>;
    /**
     * The player closed a container screen, by window id. `containerType` is the Bedrock
     * container type the client sent, which the reply echoes until the presenter owns the reply.
     */
    readonly closeContainer: { readonly window: number; readonly containerType: number };
    /**
     * The player clicked a slot of a window, by window id: the slot, the button and how the click
     * moves stacks, which the server works out the moves of as vanilla's container menu does.
     */
    readonly clickContainer: ContainerClick & { readonly window: number };
    /**
     * The player named moves of stacks between slots, as requests each applied all or nothing
     * (`inventory/stackRequest.ts`). `names` says how the client knows the slots the server
     * touches on its own, which the answers name them by.
     */
    readonly moveStacks: { readonly requests: readonly StackRequest[]; readonly names: StackSlotNames };
    /** The player picked an offer on an open trade screen, by its place in the offers. */
    readonly selectTrade: { readonly index: number };
    /** The player typed a name into an open anvil's field: the whole field as it stands. */
    readonly renameItem: { readonly name: string };
    /**
     * The player chose an open beacon's effects, each by namespaced id, such as `minecraft:speed`,
     * or null for none, and pays for them with the stack in the beacon's payment slot.
     */
    readonly setBeaconEffects: { readonly primary: string | null; readonly secondary: string | null };
    /**
     * The player pressed one of a window's buttons, by window id and the id the screen gives the
     * button: an enchanting table's rows are 0 to 2.
     */
    readonly pressContainerButton: { readonly window: number; readonly button: number };
    /** The player moved its hand to a hotbar slot, 0 to 8. */
    readonly selectHotbarSlot: { readonly slot: number };
    /**
     * The player mined a block, one step at a time. `face` is the face struck, 0 to 5 for down,
     * up, north, south, west and east, which both editions number alike.
     *
     * `serverTimed` says the server times the break and checks the client's `finish` against it,
     * as it does for every Java client and for a Bedrock one under
     * `server-authoritative-block-breaking`; otherwise the client times it and reports the break
     * another way. `breaksIfInstant` is set for a client that starts mining a block that gives
     * way at once and sends nothing more for it, as Java's does; Bedrock's reports it as a `finish`.
     * `serverBreaks` is set for a client that cannot time the block at all and never reports
     * the break, as a Java client mining a borrowed block state does: the server breaks the
     * block itself once its time is up.
     */
    readonly mineBlock: {
        readonly step: MiningStep;
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly face: number;
        readonly serverTimed: boolean;
        readonly breaksIfInstant: boolean;
        readonly serverBreaks?: boolean;
    };
    /**
     * The player used the item in hand on a block: `face` the face clicked, 0 to 5 as both
     * editions number them, and `faceLocation` where on it, each coordinate from 0 to 1.
     */
    readonly useItemOnBlock: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly face: number;
        readonly faceLocation: { readonly x: number; readonly y: number; readonly z: number };
        /**
         * Which way the player faced when it clicked, as a Bedrock client reports it with the
         * tick's input; absent, the player's own rotation, which a Java client's moves keep.
         */
        readonly rotation?: { readonly pitch: number; readonly yaw: number };
    };
    /**
     * The player used the item in hand at nothing. `held` says the client reports a button held
     * down since an earlier tick rather than a new click, as Bedrock's does each tick of a draw.
     */
    readonly useItem: { readonly held: boolean };
    /** The player hit an actor, by runtime id, with the item in hand. */
    readonly attackEntity: { readonly target: bigint };
    /** The player used the item in hand on an actor, by runtime id, which is how a spawn egg or a lead works. */
    readonly interactEntity: { readonly target: bigint };
    /** The player asked to get off what it rides. */
    readonly stopRiding: Record<never, never>;
    /**
     * The player's client moved the vehicle the player steers, which a client moves itself: where
     * its feet went and which way it faces.
     */
    readonly moveVehicle: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly yaw: number;
        readonly pitch: number;
        readonly onGround: boolean;
    };
    /** The player rows its boat with the left paddle, the right one, both or neither. */
    readonly paddleBoat: { readonly left: boolean; readonly right: boolean };
    /**
     * The movement keys the player holds, each time they change, which push a minecart the player
     * sits in front of.
     */
    readonly holdMoveKeys: {
        readonly forward: boolean;
        readonly backward: boolean;
        readonly left: boolean;
        readonly right: boolean;
    };
    /**
     * The player let go of jump on the mount it steers, which leaps with `strength`, from 1 to
     * 100, as long as the jump key was held.
     */
    readonly startRidingJump: { readonly strength: number };
    /** The player's mount landed from the leap it started. */
    readonly stopRidingJump: Record<never, never>;
    /** The player asked for the inventory screen of the mount it rides. */
    readonly openMountInventory: Record<never, never>;
    /**
     * The player let go of the item it was using: `release` for a bow's arrow leaving or a meal
     * cut short, `consume` for a client saying the use ran its course.
     */
    readonly releaseItem: { readonly action: 'release' | 'consume' };
    /** The player's anvil screen asked for the anvil it worked at to wear down. */
    readonly damageAnvil: { readonly position: { readonly x: number; readonly y: number; readonly z: number } };
    /** The player turned one of a crafter's nine slots off, or on again, by index from 0. */
    readonly toggleCrafterSlot: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly slot: number;
        readonly disabled: boolean;
    };
    /** An Education Edition player worked a lab table; `action` names the step, as the client does. */
    readonly useLabTable: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly action: string;
    };
    /**
     * The player changed a recipe book's settings: whether the book is open, or null when the
     * client does not say, and whether it shows only the recipes the player can make.
     */
    readonly setRecipeBook: { readonly book: RecipeBook; readonly open: boolean | null; readonly filtering: boolean };
    /**
     * The player answered a form a script showed it, by form id: `response` is the answer's
     * JSON, or null for a form closed without one, when `cancelReason` says why, as the Script
     * API's `FormCancelationReason` numbers it.
     */
    readonly answerForm: {
        readonly formId: number;
        readonly response: string | null;
        readonly cancelReason: number | null;
    };
    /**
     * The player wrote to a data-driven screen a script showed it: a button's click, or a new
     * value for a toggle, a slider, a dropdown or a text field. The write is the client's update
     * as its packet decoded, which the screen's bookkeeping reads to drop a stale one. Only a
     * Bedrock client shows these screens.
     */
    readonly writeScreenData: { readonly write: ServerboundDataStore };
    /**
     * The player's data-driven screen closed: dismissed, unshowable, or closed by the server, as
     * the reason says.
     */
    readonly closeScreen: { readonly formId: number; readonly reason: DataDrivenScreenClosedReason };
    /**
     * A Bedrock Editor network payload (opaque named variant). Editor handshake/UI/movement.
     */
    readonly editorNetwork: {
        readonly routeToManager: boolean;
        readonly variant: string;
        readonly data: string;
    };
    /**
     * The player changed its skin mid-session, naming itself by the UUID the packet carried.
     * The skin is the server's skin model, which a Java player's profile textures are read into
     * at login, and the two names are the ones the client gave the new skin and the old one.
     */
    readonly changeSkin: {
        readonly uuid: string;
        readonly skin: Skin;
        readonly skinName: string;
        readonly previousSkinName: string;
    };
    /** The player changed which parts of its skin show, as Java's model customisation bits. */
    readonly setSkinParts: { readonly parts: number };
    /** The player changed its language, as a locale such as `en_US`. */
    readonly setLocale: { readonly locale: string };
    /** The player edited the book and quill in a slot of its inventory, the hotbar's 9 first. */
    readonly editBook: { readonly slot: number; readonly edit: BookEditStep };
    /**
     * The player set a command block's command and options on its screen. A field a client does
     * not send, as Java's sends no name, tick delay or first-tick setting, is left as it was.
     */
    readonly editCommandBlock: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly mode: CommandBlockModeName;
        readonly conditional: boolean;
        /** Off is always active. */
        readonly needsRedstone: boolean;
        readonly command: string;
        readonly trackOutput: boolean;
        readonly customName?: string;
        readonly tickDelay?: number;
        readonly executeOnFirstTick?: boolean;
    };
    /**
     * The player wrote a sign. A Bedrock client sends both faces each time and a Java client the
     * face it edited, so a face left out keeps its text.
     */
    readonly editSign: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly front?: string;
        readonly back?: string;
    };
    /** The player left a structure block's screen with `structure` as the structure's name. */
    readonly editStructureBlock: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly structure: string;
    };
    /**
     * The player asked a structure block to act on its structure: save it, load it, scan the area
     * for its corners, or query or export a saved one. `operation` names it as the client does.
     */
    readonly useStructureBlock: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly structure: string;
        readonly operation: string;
    };
    /** The player set the command a command block minecart runs, naming the cart by runtime id. */
    readonly editCommandMinecart: {
        readonly target: bigint;
        readonly command: string;
        readonly trackOutput: boolean;
        readonly customName?: string;
    };
    /**
     * The player pressed the drop key: one item of the stack in its hand, or with `all` the whole
     * stack, which it throws ahead of itself.
     */
    readonly dropHeldItem: { readonly all: boolean };
    /** The player pressed the swap hands key: the stack in its hand and the one in its off hand trade places. */
    readonly swapHands: Record<never, never>;
    /**
     * A creative player put a stack in a slot of its own inventory, or emptied it, as a Java
     * client says outright. `container` is the inventory's 36 slots (the hotbar's 9 first),
     * `armor` (head first) or `offhand`; `item` names the stack by its Bedrock identifier, with what
     * it changes from the item's defaults.
     */
    readonly setCreativeSlot: {
        readonly container: 'inventory' | 'armor' | 'offhand';
        readonly slot: number;
        readonly item: ShownStack | null;
    };
    /**
     * Where the client says its player is and which way it faces. The server does not simulate
     * movement, so it takes the client's word, through the `playerMove` event.
     */
    readonly move: {
        /** The player's eyes, as every client reports them. */
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly pitch: number;
        readonly yaw: number;
        readonly headYaw: number;
        readonly onGround: boolean;
        /** Whether the client says it handled the last teleport, so the move is from after it. */
        readonly handledTeleport: boolean;
    };
    /** The player jumped. */
    readonly jump: Record<never, never>;
    /** The client finished a tick, which the server times its movement checks by. */
    readonly clientTickEnd: Record<never, never>;
    /** The player started or stopped sprinting. */
    readonly setSprinting: { readonly sprinting: boolean };
    /** The player started or stopped sneaking. */
    readonly setSneaking: { readonly sneaking: boolean };
    /** The player started or stopped flying, which the server allows or refuses. */
    readonly setFlying: { readonly flying: boolean };
    /**
     * The player started or stopped gliding on an elytra, which the server allows only off the
     * ground, out of water and with something to glide on.
     */
    readonly setGliding: { readonly gliding: boolean };
    /**
     * The player asked to get out of the bed it lies in. Lying down is the server's to decide,
     * when the player uses a bed.
     */
    readonly leaveBed: Record<never, never>;
    /** Which of the buttons scripts hear of the player holds: the jump and sneak buttons. */
    readonly holdButtons: { readonly jump: boolean; readonly sneak: boolean };
    /**
     * The player middle-clicked a block to take its item into the hand, and with `withData` asked
     * for the block's data on the item too.
     */
    readonly pickBlock: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly withData: boolean;
    };
    /**
     * The player middle-clicked an actor, by runtime id, to take its spawn egg into the hand, and
     * with `withData` asked for the actor's data too.
     */
    readonly pickEntity: { readonly target: bigint; readonly withData: boolean };
    /** The player turned the book on a lectern to `page`, of the book's `totalPages`. */
    readonly turnLecternPage: {
        readonly position: { readonly x: number; readonly y: number; readonly z: number };
        readonly page: number;
        readonly totalPages: number;
    };
    /**
     * The player clicked a recipe in the book of an open window, by its Java recipe id: fill the
     * window's grid with one craft's ingredients from the inventory, or with `useMaxItems` as many
     * crafts as the inventory holds.
     */
    readonly placeRecipe: { readonly window: number; readonly recipe: string; readonly useMaxItems: boolean };
    /** The player looked at a recipe its book highlighted, by its Java recipe id. */
    readonly seeRecipe: { readonly recipe: string };
    /**
     * The player stabbed with the spear in its main hand, which hits every entity along the
     * spear's reach.
     */
    readonly stab: Record<never, never>;
    /**
     * The player picked a stack in a bundle's tooltip: the slot of its open window the bundle is
     * in, numbered as the window numbers its slots, and the stack's place in the bundle, or -1
     * for none.
     */
    readonly selectBundleItem: { readonly slot: number; readonly index: number };
}

/** What the table declares about one intent. */
export interface IntentDefinition {
    /** When the intent's handler runs; see `Lane`. */
    readonly lane: Lane;
}

/**
 * Every intent and its lane. Adding an intent means adding its payload to {@link IntentPayloads}
 * and its row here; the `satisfies` fails the build when the two disagree.
 */
export const Intents = {
    openInventory: { lane: 'input' },
    // Reading the actor's position is a world read, and the handler records the open.
    openNpc: { lane: 'input' },
    // Logs an occurrence that replication relays to the players that see the sender.
    animate: { lane: 'input' },
    // Reads the bar the player already has and answers only the asking player.
    queryBossBar: { lane: 'read' },
    // Relays to the players that see the sender, so it is an input though it writes nothing.
    eat: { lane: 'input' },
    // Logs an occurrence that replication relays to the players that see the sender.
    emote: { lane: 'input' },
    // Tells every other player of the emotes no player was told of before, which the server keeps.
    equipEmotes: { lane: 'input' },
    // Logs an occurrence that replication relays to the players near the sound.
    playSound: { lane: 'input' },
    // The chat event calls the plugins' listeners in the input's unit.
    chat: { lane: 'input' },
    // Sets the player's view distance, which decides the chunks the world keeps loaded.
    setViewDistance: { lane: 'input' },
    changeGameMode: { lane: 'input' },
    // Writes the server's difficulty, which every player is shown.
    setDifficulty: { lane: 'input' },
    // Writes the difficulty's lock, which every player is shown.
    lockDifficulty: { lane: 'input' },
    requestAbility: { lane: 'input' },
    // Completes a held world change.
    finishCredits: { lane: 'input' },
    // Lets the arrival columns of a world change go out, which the step waits for.
    openLoadingScreen: { lane: 'input' },
    // Finishes a world change, which may file the next one for the input step.
    closeLoadingScreen: { lane: 'input' },
    setDefaultGameMode: { lane: 'input' },
    setPlayerPermission: { lane: 'input' },
    runCommand: { lane: 'input' },
    // Reads the command tree and the world a selector names, and answers only the asking player.
    completeCommand: { lane: 'read' },
    // Keeps the tab the player's screen is on, which only the asking player is told of.
    selectAdvancementsTab: { lane: 'read' },
    // Reads the player's own statistics and answers only the asking player.
    requestStatistics: { lane: 'read' },
    // Reads the player's world's rules and answers only the asking player.
    requestGameRules: { lane: 'read' },
    // Writes the world's rules, which every player in it is shown.
    setGameRules: { lane: 'input' },
    // Raised on the input lane so the scripts hear it in the tick it arrived in.
    scriptMessage: { lane: 'input' },
    respawn: { lane: 'input' },
    // Brings the player back once the respawn search answers.
    pressRespawn: { lane: 'input' },
    // Puts the player into its world.
    playerInitialized: { lane: 'input' },
    // Writes the inventory and may drop items into the world.
    closeContainer: { lane: 'input' },
    // Moves stacks between the player's slots and a block's, and may throw some into the world.
    clickContainer: { lane: 'input' },
    // Moves stacks, crafts, trades and pays a beacon, and may throw some stacks into the world.
    moveStacks: { lane: 'input' },
    // Enchants the stack in a table, spending the player's levels and lapis.
    pressContainerButton: { lane: 'input' },
    // Keeps the name on the open anvil, which the result it shows is worked out from.
    renameItem: { lane: 'input' },
    // Spends the beacon's payment and writes its effects into the block entity.
    setBeaconEffects: { lane: 'input' },
    // Moves the payment for the picked offer between the player's slots and the trade screen's.
    selectTrade: { lane: 'input' },
    // Writes the hand slot, which replication shows the players that see the sender.
    selectHotbarSlot: { lane: 'input' },
    // Breaks blocks and times the mining in the world.
    mineBlock: { lane: 'input' },
    // Writes the inventory, which replication shows the players that see the sender.
    setCreativeSlot: { lane: 'input' },
    // Writes the inventory and drops an item into the world.
    dropHeldItem: { lane: 'input' },
    // Writes the inventory, which replication shows the players that see the sender.
    swapHands: { lane: 'input' },
    // Places blocks and runs the block's and the item's behaviors in the world.
    useItemOnBlock: { lane: 'input' },
    // Runs the item's behavior, which may throw it, start a draw or begin a meal.
    useItem: { lane: 'input' },
    // Lands a blow, which writes the target's health and the attacker's hunger.
    attackEntity: { lane: 'input' },
    // Runs the content's behaviors for the actor and the item, which may write the world.
    interactEntity: { lane: 'input' },
    // Takes the player off its vehicle, which every player that sees the two is shown.
    stopRiding: { lane: 'input' },
    // Moves the vehicle, which every other player that sees it is shown.
    moveVehicle: { lane: 'input' },
    // Writes the boat's paddles, which the players that see it watch turn.
    paddleBoat: { lane: 'input' },
    // Records the keys, which the player's minecart reads on its next tick.
    holdMoveKeys: { lane: 'input' },
    // Plays the mount's jump, which the players near it hear.
    startRidingJump: { lane: 'input' },
    // Changes nothing a mount of this server keeps.
    stopRidingJump: { lane: 'input' },
    // Opens a window, which the session files before the handler returns.
    openMountInventory: { lane: 'input' },
    // Ends a draw, which looses an arrow into the world.
    releaseItem: { lane: 'input' },
    // The screens' requests read the block they name; none of them is stored yet.
    damageAnvil: { lane: 'read' },
    // Writes the crafter's block entity, which every player at the crafter is shown.
    toggleCrafterSlot: { lane: 'input' },
    useLabTable: { lane: 'read' },
    // Writes the player's recipe book settings, which the record saves.
    setRecipeBook: { lane: 'input' },
    // Settles a script's form, which changes what the scripts do next.
    answerForm: { lane: 'input' },
    // Settles a script's screen or changes an observable, which changes what the scripts do next.
    writeScreenData: { lane: 'input' },
    closeScreen: { lane: 'input' },
    // Editor handshake/UI/movement payloads.
    editorNetwork: { lane: 'input' },
    // Writes the player's skin, which the player list keeps and every other player is shown.
    changeSkin: { lane: 'input' },
    // Writes the player's skin parts, which the players tracking it are shown.
    setSkinParts: { lane: 'input' },
    // Writes the player's locale, which scripts read.
    setLocale: { lane: 'input' },
    // Reads the slot it names; books are not stored yet.
    editBook: { lane: 'read' },
    // Change a block and its block entity, or a cart's stored command.
    editCommandBlock: { lane: 'input' },
    editSign: { lane: 'input' },
    editCommandMinecart: { lane: 'input' },
    // Read the block they name; structure blocks and templates are not stored yet.
    editStructureBlock: { lane: 'read' },
    useStructureBlock: { lane: 'read' },
    // Moves the player, which replication shows the players that see it.
    move: { lane: 'input' },
    // Tires the player.
    jump: { lane: 'input' },
    // Marks the end of a client tick, which the server times its movement checks by.
    clientTickEnd: { lane: 'input' },
    setSprinting: { lane: 'input' },
    setSneaking: { lane: 'input' },
    setFlying: { lane: 'input' },
    setGliding: { lane: 'input' },
    leaveBed: { lane: 'input' },
    // Raised on the input lane so the scripts hear it in the tick it arrived in.
    holdButtons: { lane: 'input' },
    // Writes the inventory and the hand slot.
    pickBlock: { lane: 'input' },
    // Writes the inventory and the hand slot.
    pickEntity: { lane: 'input' },
    // Reads the block at the lectern's position; the page is not stored.
    turnLecternPage: { lane: 'read' },
    // Moves stacks between the inventory and the open window's grid, and may drop some.
    placeRecipe: { lane: 'input' },
    // Writes the player's recipe book, which the record saves.
    seeRecipe: { lane: 'input' },
    // Hurts the entities the spear reaches, which writes their health.
    stab: { lane: 'input' },
    // Writes the pick onto the bundle's stack, which the next right click on it reads.
    selectBundleItem: { lane: 'input' }
} as const satisfies { readonly [K in keyof IntentPayloads]: IntentDefinition };

/** The name of an intent, as its `kind` field carries it. */
export type IntentKind = keyof IntentPayloads;

/**
 * One intent of kind `K`: its payload with the `kind` beside it. Written as a distributive
 * conditional so that `Intent<'a' | 'b'>` is a union of two shapes, and a generic `Intent<K>`
 * is assignable to `Intent` through its constraint.
 */
export type Intent<K extends IntentKind = IntentKind> = K extends IntentKind
    ? { readonly kind: K } & IntentPayloads[K]
    : never;

/** The lane the table declares for intent kind `K`. */
export type IntentLane<K extends IntentKind> = (typeof Intents)[K]['lane'];

/** Every intent kind, in table order. `Object.keys` loses the key type, hence the cast. */
export const INTENT_KINDS = Object.keys(Intents) as readonly IntentKind[];

/**
 * The lane a handler that may produce any of `kinds` has to run in: the strictest of theirs,
 * since running in a stricter lane is always safe and running in a looser one is not.
 *
 * @param kinds - The intent kinds, at least one.
 * @returns The strictest lane among them, or `connection` for none.
 */
export const laneOfIntents = (kinds: readonly IntentKind[]): Lane =>
    kinds.reduce<Lane>((lane, kind) => strictestLane(lane, Intents[kind].lane), 'connection');

/**
 * Whether a `kind` string names an intent in the table.
 *
 * @param kind - Any string, such as one read from a plugin or a trace.
 */
export const isIntentKind = (kind: string): kind is IntentKind => Object.hasOwn(Intents, kind);
