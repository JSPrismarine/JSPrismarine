/**
 * A player's right click, run through the content hooks.
 *
 * This module is the whole of a click on a block, in vanilla's order. The block the player
 * clicked gets `onPlayerInteract` first, unless the player is sneaking with something in hand,
 * which is the rule that lets a player place a block against a chest. Then, for a block with a
 * screen, the screen opens. Then the item in hand gets `onUseOn`. Any of the three may consume
 * the click. Only when all decline does the item place the block it names, through the content
 * block adapter, so `onPlace` runs and a container gets its record.
 *
 * The screen is here and not in a block behavior family because a family has no client to send
 * to; `jsprismarine:utility` says in as many words that the screens its workstations open belong
 * to the server. Before this, no block opened a container anywhere in this server.
 *
 * A placement is answered either way. The client shows the block and takes it out of its own
 * copy of the hand the moment the player clicks. A placement that goes through costs the
 * server's copy one block and resends the inventory; one that does not sends back the blocks
 * and the inventory as they are. An unpinned Bedrock Dedicated Server did both.
 */
import { BLOCK_FACES, collisionShapeOf, FULL_CUBE_SHAPE, containerOpenSound } from '@jsprismarine/blocks';
import type { BedrockCollisionBox, BlockFace, BlockStateValue, FaceLocation, HookBlock } from '@jsprismarine/blocks';
import { relative } from '@jsprismarine/engine-systems';
import { consumable, food } from '@jsprismarine/items';
import type { ItemSource } from '@jsprismarine/items';
import { bedOtherHalfOf, chestOpeningBlocked, stateBoolean } from '@jsprismarine/block-behaviors';
import { stacksOnto } from '@jsprismarine/block-behaviors/rules/javaPlacement';
import { javaBlockStateToBedrock, javaDyeColorAt } from '@jsprismarine/mapping';
import { Vector3 } from '@jsprismarine/math';
import { Gametype, LevelSoundEvent, WindowTypes } from '@jsprismarine/minecraft';

import { advancementBlockUsed, advancementItemUsedOnBlock, advancementPlacedBlock } from '../advancement/triggers';
import { blockFromContent } from '../block/Block';
import { mayEditCommandBlocks } from '../command/commandBlockAccess';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { refreshEnchantOptions } from '../enchantment/enchantingTable';
import { blockContainerOf } from '../inventory/blockContainers';
import { isRespawnBlock, respawnBlockExplodesIn, respawnBlockKind, respawnBlockWorksIn } from '../world/RespawnPoint';
import type { Sleeper } from '../world/WorldSleep';
import { Banner } from '../blockentity/BlockEntities';
import { toggleBanner } from '../world/savedMap';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';
import { fillContainerLoot } from '../inventory/containerLoot';
import { luckOf } from '../entity/luck';
import {
    openContainerContents,
    restorePlacedBlockEntityData,
    restorePlacedContents
} from '../inventory/containerStore';
import type { ContentPosition } from '../content/world/adapter';
import type { ServerContent } from '../content/ServerContent';
import type { ServerItemActorPort } from './actorPort';
import { contentStackOf } from './contentStack';
import { placementStateOf } from './placementState';
import PlayerBlockInteractedEvent from '../events/player/PlayerBlockInteractedEvent';
import PlayerEntityInteractedEvent from '../events/player/PlayerEntityInteractedEvent';
import PlayerInteractBlockEvent from '../events/player/PlayerInteractBlockEvent';
import PlayerInteractEntityEvent from '../events/player/PlayerInteractEntityEvent';
import PlayerItemUsedEvent from '../events/player/PlayerItemUsedEvent';
import PlayerBlockPlacedEvent from '../events/player/PlayerBlockPlacedEvent';
import PlayerPlaceBlockEvent from '../events/player/PlayerPlaceBlockEvent';
import PlayerItemUseStageEvent from '../events/player/PlayerItemUseStageEvent';
import PlayerUseItemEvent from '../events/player/PlayerUseItemEvent';
import { explode } from '../entity/Explosion';
import { Item } from './Item';
import { itemFromContent } from './itemFromContent';
import type { ItemStack } from '@jsprismarine/items';
import type { SystemBlock } from '../world/WorldSystems';
import type Server from '../Server';
import type { World } from '../world/World';
import type HumanInventory from '../inventory/HumanInventory';
import type PlayerSession from '../player/PlayerSession';
import type { EntityBox } from '../entity/data/facts';
import type { StoredSpawnPoint } from '../world/RespawnPoint';
import type { EnchantingPlayer } from '../enchantment/enchantingTable';
import type { ContainerViewer } from '../inventory/containerStore';
import { ITEM_PLACE_TARGETS } from './blockItems';

/**
 * What a click reads and changes of the player who made it, through its session: the hand and the
 * inventory, the world a placement and a hook act on, the body a placement must not overlap, the
 * view, the spawn point a bed moves, and the sends that tell it the outcome.
 */
export interface InteractingPlayer
    extends
        EnchantingPlayer,
        ContainerViewer,
        Pick<
            PlayerSession,
            'send' | 'sendInventory' | 'sendMessage' | 'getOpenBlockContainer' | 'openBlockContainer' | 'isOp'
        >,
        Sleeper {
    readonly presenter: Pick<
        SessionPresenter,
        | 'showEnchantOffers'
        | 'showBedNotice'
        | 'showSpawnSet'
        | 'showSleepStatus'
        | 'showStoodUp'
        | 'showAdvancementEarned'
    >;
    getRuntimeId(): bigint;
    getServer(): Server;
    getWorld(): World;
    getInventory(): HumanInventory;
    getFeetY(): number;
    getBox(): EntityBox;
    readonly yaw: number;
    readonly pitch: number;
    getSpawnPoint(): StoredSpawnPoint | undefined;
    setSpawnPoint(spawn: StoredSpawnPoint | undefined): void;
}

/** What {@link useItemOnBlock} is given about one click. */
export interface BlockInteraction {
    /** Every content registry, which is what makes this path available at all. */
    readonly content: ServerContent;
    /** The item actor port of the player's dimension; see {@link ServerItemActorPort}. */
    readonly actors: ServerItemActorPort;
    readonly player: InteractingPlayer;
    /** The block the client says was clicked. */
    readonly position: ContentPosition;
    /** Which of the block's six faces, as the client numbers them. */
    readonly face: number;
    /** Where on the face, each coordinate from 0 to 1. */
    readonly faceLocation: FaceLocation;
    /** The view used for this interaction, which may differ from the player's movement rotation. */
    readonly rotation?: InteractionRotation;
}

/** A player's view rotation, in degrees, as Bedrock reports it. */
export interface InteractionRotation {
    readonly pitch: number;
    readonly yaw: number;
}

/** What the content path did with a click. */
export type InteractionResult =
    /** A behavior consumed it, or a placement was made or refused. Nothing else should run. */
    | 'handled'
    /** Nothing in the content wanted it and the item places no block. */
    | 'declined';

/** What {@link useItemOnEntity} is given about one click on an entity. */
export interface EntityInteraction {
    readonly content: ServerContent;
    readonly actors: ServerItemActorPort;
    readonly player: InteractingPlayer;
    /** The entity the click landed on, which is what `targetOf` answers with. */
    readonly target: ItemSource;
}

/** What {@link useItemInAir} is given about one click on nothing. */
export interface AirInteraction {
    readonly content: ServerContent;
    readonly actors: ServerItemActorPort;
    readonly player: InteractingPlayer;
}

/** The block a hook reads, out of the live world, or undefined when its chunk is not loaded. */
const hookBlockAt = (player: InteractingPlayer, dimension: string, at: ContentPosition): HookBlock | undefined => {
    const world = player.getWorld();
    const block = world.loadedBlockAt(at.x, at.y, at.z);
    return (
        block && { identifier: block.name, position: at, dimension, level: world.getLevel().name, states: block.states }
    );
};

/** The block an item places, or undefined for an item with no block placement. */
const placedBlockOf = (content: ServerContent, placed: Item): string | undefined => {
    let identifier = ITEM_PLACE_TARGETS.get(placed.getName()) ?? placed.getName();
    if (BlockRuntimeIds.tryGetByName(identifier) === null) {
        const mapped = javaBlockStateToBedrock(identifier);
        if (mapped.kind !== 'mapped') return undefined;
        identifier = mapped.bedrock.name;
    }
    if (BlockRuntimeIds.tryGetByName(identifier) === null) return undefined;
    if (blockFromContent(identifier, content)?.canBePlaced() !== true) return undefined;
    return identifier;
};

/** Whether one resolved block collision box intersects the player's body. */
const collisionBoxOverlapsPlayer = (player: InteractingPlayer, at: ContentPosition, box: BedrockCollisionBox) => {
    const position = player.getPosition();
    const { width, height } = player.getBox();
    const playerMinX = position.getX() - width / 2;
    const playerMaxX = position.getX() + width / 2;
    const playerMinY = player.getFeetY();
    const playerMaxY = playerMinY + height;
    const playerMinZ = position.getZ() - width / 2;
    const playerMaxZ = position.getZ() + width / 2;
    const [blockMinX, blockMinY, blockMinZ, blockMaxX, blockMaxY, blockMaxZ] = [
        at.x + box[0],
        at.y + box[1],
        at.z + box[2],
        at.x + box[3],
        at.y + box[4],
        at.z + box[5]
    ];

    return (
        playerMinX < blockMaxX &&
        playerMaxX > blockMinX &&
        playerMinY < blockMaxY &&
        playerMaxY > blockMinY &&
        playerMinZ < blockMaxZ &&
        playerMaxZ > blockMinZ
    );
};

/** Whether the state an item would place collides with the player's body. */
const placementOverlapsPlayer = (
    content: ServerContent,
    player: InteractingPlayer,
    at: ContentPosition,
    identifier: string,
    states: Readonly<Record<string, BlockStateValue>>
): boolean => {
    const state = content.blocks.types.get(identifier)?.state(states);
    const shape = state === undefined ? FULL_CUBE_SHAPE : collisionShapeOf(state);
    return shape.some((box) => collisionBoxOverlapsPlayer(player, at, box));
};

/**
 * Puts the block an item names into the world, through the content adapter.
 *
 * The clicked position is used when its block state can be replaced; otherwise the block goes
 * against the clicked face. Resolved component and tag data decide whether a block can be
 * replaced. A face position occupied by a nonreplaceable block, or a click on air, is refused.
 *
 * @returns Where the block went down and which block it was, a wall sign for a sign in hand on
 *   a wall, or undefined when the placement is refused.
 */
const placeBlock = (
    interaction: BlockInteraction,
    placed: Item,
    held: string,
    face: BlockFace
): { readonly at: ContentPosition; readonly identifier: string } | undefined => {
    const { player, content } = interaction;
    const rotation = interaction.rotation ?? { pitch: player.pitch, yaw: player.yaw };
    const world = player.getWorld();
    const blocks = content.world.blockWorld.at(world.getDimension().name, world.getLevel().name);
    const canReplace = (block: SystemBlock): boolean =>
        block.name === 'minecraft:air' || blockFromContent(block.name, content, block.states)?.canBeReplaced() === true;

    const clicked = world.loadedBlockAt(interaction.position.x, interaction.position.y, interaction.position.z);
    if (clicked === undefined || clicked.name === 'minecraft:air') return undefined;

    // Java's `canBeReplaced` also lets a slab, a candle or snow take more of itself, which
    // depends on the click and the item in hand.
    const stacks = (block: SystemBlock, replacingClicked: boolean): boolean =>
        stacksOnto({ identifier: block.name, states: block.states }, held, {
            face,
            faceLocation: interaction.faceLocation,
            sneaking: player.isSneaking(),
            replacingClicked
        });
    const target =
        canReplace(clicked) || stacks(clicked, true) ? interaction.position : relative(interaction.position, face);

    // Undefined outside the dimension's height as well as in a chunk that is not in memory.
    const standing = world.loadedBlockAt(target.x, target.y, target.z);
    if (standing === undefined || !(canReplace(standing) || stacks(standing, target === interaction.position)))
        return undefined;

    const replacingClicked = target === interaction.position;
    const decided = placementStateOf(content, held, {
        world: blocks,
        position: target,
        face,
        yaw: rotation.yaw,
        pitch: rotation.pitch,
        sneaking: player.isSneaking(),
        replacingClicked,
        faceLocation: interaction.faceLocation
    });
    if (decided === null) return undefined;
    const { identifier, states } = decided;
    if (placementOverlapsPlayer(content, player, target, identifier, states)) return undefined;

    const playerPosition = player.getPosition();
    const placedBy = {
        identifier: 'minecraft:player',
        entityId: String(player.getRuntimeId()),
        position: { x: playerPosition.getX(), y: playerPosition.getY(), z: playerPosition.getZ() },
        pitch: rotation.pitch,
        yaw: rotation.yaw
    };
    // The placement's guard stage: a handler, such as a script's custom component, may refuse it
    // before anything is written.
    const refused = content.blocks.types
        .get(identifier)
        ?.state(states)
        .content.hooks.dispatchFirst('beforeOnPlayerPlace', {
            block: { identifier, position: target, dimension: world.getDimension().name, states },
            player: placedBy,
            face
        });
    if (refused === true) return undefined;
    // Java's `BlockItem.canPlace`: a block that could not stay where it goes is refused, and the
    // item stays in the hand. The family answers from its own `onPlace` and neighbor rules.
    const dimension = world.getDimension().name;
    const survives = content.blocks.types
        .get(identifier)
        ?.state(states)
        .content.hooks.dispatchFirst('survivesPlacement', {
            block: { identifier, position: target, dimension, states },
            previous: { identifier: standing.name, position: target, dimension, states: standing.states },
            placedBy,
            itemStack: contentStackOf(content, placed),
            face,
            faceLocation: interaction.faceLocation,
            sneaking: player.isSneaking(),
            replacingClicked
        });
    if (survives === false) return undefined;
    const { events } = player.getServer().getKernel();
    const placing = { ...target, name: identifier, states };
    const guard = new PlayerPlaceBlockEvent(player.getRuntimeId(), world, placing, face, interaction.faceLocation);
    events.post('playerPlaceBlock', guard);
    if (guard.isCanceled()) return undefined;

    // Through the adapter rather than through the world, so the write raises `onPlace` and the
    // neighbors are told. That hook is what gives a chest its block entity record.
    blocks.setBlock(target, identifier, states, true, {
        placedBy,
        itemStack: contentStackOf(content, placed),
        face,
        faceLocation: interaction.faceLocation,
        sneaking: player.isSneaking(),
        replacingClicked
    });
    // After the hook, which gave a container an empty record: a shulker box put back down
    // holds what it was carrying rather than what a fresh one holds.
    restorePlacedContents(blocks, target, identifier, placed);
    // And a sign or other block entity keeps the data the stack carried.
    restorePlacedBlockEntityData(blocks, target, placed, player);
    // A Bedrock placer hears it too: its client plays no sound for a block it placed until the
    // server says so. A Java client plays its own, so the Java presenter leaves out a place sound
    // its own player made. A named sound `place` played nothing, as no client has a sound by that
    // name.
    world.playBlockSound(new Vector3(target.x, target.y, target.z), LevelSoundEvent.PLACE, { madeBy: player });
    events.post('playerBlockPlaced', new PlayerBlockPlacedEvent(player.getRuntimeId(), world, placing));
    return { at: target, identifier };
};

/**
 * Puts the stack a behavior handed back into the hand.
 *
 * This is the one carry-back for every hook result: without it bone meal, a fire charge, a spawn
 * egg and every other consumable used on a block, an entity or the air stayed at full count. A
 * stack of the item held only resizes it, so its durability and enchantments stay. A stack of
 * another item replaces it: the water bucket an empty bucket became, or the bucket a water bucket
 * poured out of. Writing only the count kept the old item, so a bucket picked up and poured out
 * liquid without ever changing.
 */
const putBackStack = (player: InteractingPlayer, used: Item, stack: ItemStack | undefined): void => {
    if (stack === undefined) return;

    const inventory = player.getInventory();
    // The hand changed under the behavior, as when the actor port puts a blank map where the last
    // empty one was, and what is there now is already the outcome.
    const held = inventory.equipment('mainhand');
    if (held?.getName() !== used.getName()) return;

    if (stack.identifier === held.getName()) {
        inventory.setEquipmentCount('mainhand', stack.count);
        return;
    }

    if (stack.count <= 0) {
        inventory.setEquipment('mainhand', null);
        return;
    }
    const replacement = itemFromContent(stack.identifier, player.getServer().getContent());
    if (replacement !== null) inventory.setEquipment('mainhand', replacement.withCount(stack.count));
};

/**
 * Whether either of a player's hands holds an item, which is what turns a sneaking click from a
 * use of the block into a use of the item.
 *
 * @javaSee ServerPlayerGameMode.useItemOn
 */
const holdsSomething = (inventory: HumanInventory): boolean =>
    (['mainhand', 'offhand'] as const).some((slot) => {
        const item = inventory.equipment(slot);
        return item !== null && item !== undefined && item.getName() !== 'minecraft:air' && item.getAmount() > 0;
    });

/** Sends a player their inventory, without holding up the click that changed it. */
const resendInventory = (player: InteractingPlayer): void => {
    void player.sendInventory().catch((error: unknown) => player.getServer().getLogger().error(error));
};

/**
 * Takes one of the held item out of the hand, for anyone but a creative player: the block a
 * placement put down, or the item a block hook reported the click cost.
 */
const spendHeldItem = (player: InteractingPlayer): void => {
    if (player.gamemode === Gametype.CREATIVE) return;

    const inventory = player.getInventory();
    const held = inventory.equipment('mainhand');
    if (held === null) return;
    inventory.setEquipmentCount('mainhand', held.getAmount() - 1);
};

/**
 * Turns one of the held item into another, for a block hook that names what it becomes: the
 * empty bucket a water bucket leaves in a cauldron, or the water bucket an empty one fills from it.
 *
 * The new item replaces the last one held. Beside a larger stack it goes into the inventory, and
 * onto the ground when that is full. A creative player keeps the held item and gets the new one
 * only when the inventory holds none.
 *
 * @javaSee ItemUtils.createFilledResult(Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/entity/player/Player;Lnet/minecraft/world/item/ItemStack;Z)Lnet/minecraft/world/item/ItemStack;
 */
/** Hands the player an item, into the inventory or onto the ground when that is full. */
const giveItem = ({ content, actors, player }: BlockInteraction, identifier: string, count: number): void => {
    const given = itemFromContent(identifier, content);
    if (given === null) return;
    const item = contentStackOf(content, given, count);
    if (item === undefined) return;
    actors.perform({
        kind: 'give-item',
        source: { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) },
        item
    });
};

const exchangeHeldItem = ({ content, actors, player }: BlockInteraction, identifier: string): void => {
    const inventory = player.getInventory();
    const held = inventory.equipment('mainhand');
    const replacement = itemFromContent(identifier, content);
    if (held === null || replacement === null) return;

    const give = (): void => {
        const item = contentStackOf(content, replacement, 1);
        if (item === undefined) return;
        const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };
        actors.perform({ kind: 'give-item', source, item });
    };

    if (player.gamemode === Gametype.CREATIVE) {
        const holds = inventory
            .container('inventory')
            .stacks()
            .some((stack) => stack.getName() === identifier);
        if (!holds) give();
        return;
    }

    if (held.getAmount() <= 1) {
        inventory.setEquipment('mainhand', replacement.withCount(1));
        return;
    }
    inventory.setEquipmentCount('mainhand', held.getAmount() - 1);
    give();
};

/**
 * Tells a client that the block it predicted was not placed.
 *
 * Both positions the client could have put it in go back as they are: the clicked block, which it
 * fills when it reads that block as replaceable, and the one against the clicked face. The
 * inventory goes back too, because the client already took the block out of its own copy of the
 * hand. Without this the predicted block stayed on screen until something else happened there.
 */
const refusePlacement = (interaction: BlockInteraction, face: BlockFace): void => {
    const { player, position } = interaction;
    for (const at of [position, relative(position, face)]) player.getWorld().resendBlock(at.x, at.y, at.z);
    resendInventory(player);
};

/** The clicked block's position as the advancement conditions read one. */
const origin = (interaction: BlockInteraction) => ({
    x: interaction.position.x,
    y: interaction.position.y,
    z: interaction.position.z
});

/**
 * Opens the screen the clicked block draws, and clears an enchanting table's three rows.
 *
 * Fire and forget, because the click is decided synchronously and the packets are not: the
 * caller has to answer the transaction now, and a window that arrives a tick later still
 * arrives. A throw on the way reaches the log rather than the caller, for the same reason a
 * behavior that throws must not cost the player the click.
 *
 * @returns Whether the block has a screen at all, which is what makes the click handled.
 */
const openContainer = (interaction: BlockInteraction, block: HookBlock): boolean => {
    const { player } = interaction;
    const container = blockContainerOf(block.identifier);
    if (container === undefined) return false;
    // A command block's screen is an operator's in creative, as Java's `canUseGameMasterBlocks`
    // has it. Anybody else's click passes on, so a block in their hand goes against it.
    if (container.screen === WindowTypes.COMMAND_BLOCK && !mayEditCommandBlocks(player)) return false;
    // Java's chest takes the click and stays shut under a block that conducts redstone.
    const blocks = interaction.content.world.blockWorld.at(
        player.getWorld().getDimension().name,
        player.getWorld().getLevel().name
    );
    if (chestOpeningBlocked(blocks, block)) return true;

    const at = new Vector3(interaction.position.x, interaction.position.y, interaction.position.z);
    // Before the read, because this is the open that fills a generated chest: a structure
    // leaves the table and the seed on the block entity and the first open rolls them.
    fillContainerLoot(
        interaction.content,
        player.getWorld(),
        interaction.position,
        block.identifier,
        luckOf(player.getStatusEffects?.() ?? [])
    );

    // Read through the same module the request path writes through, so the slots a player is
    // shown and the slots they can then move a stack through are one list in one order.
    const contents = container.slots === 0 ? [] : openContainerContents(player, interaction.position, block.identifier);
    const session = player;
    // Repeated interaction packets can arrive before the client closes this container.
    const current = session.getOpenBlockContainer();
    const alreadyOpen =
        current?.identifier === block.identifier &&
        current.position.getX() === at.getX() &&
        current.position.getY() === at.getY() &&
        current.position.getZ() === at.getZ();
    const openSound = interaction.content.blocks.types
        .get(block.identifier)
        ?.state(block.states)
        .content.params(containerOpenSound);
    const blockWorld = interaction.content.world.blockWorld.at(
        player.getWorld().getDimension().name,
        player.getWorld().getLevel().name
    );

    void (async () => {
        const opened = await session.openBlockContainer(at, block.identifier, contents);
        if (!alreadyOpen && opened !== undefined && openSound !== undefined) {
            blockWorld.playSound(interaction.position, openSound);
        }

        // A table's offers depend on the stack in its input slot, and nothing is in it the
        // moment it opens - so this clears the rows rather than leaving the client's own
        // placeholders, and `refreshEnchantOptions` is called again once something goes in.
        if (container.screen === WindowTypes.ENCHANTMENT && opened !== undefined) {
            await refreshEnchantOptions(session, opened, interaction.content.enchantments, session.getWorld());
        }
    })().catch((error: unknown) => player.getServer().getLogger().error(error));

    return true;
};

/**
 * Lays the player down in a bed they clicked, or moves their spawn point to a respawn anchor.
 *
 * This is the server's job rather than a block behavior's for the same reason the screens are:
 * a behavior family has no player to put in a bed or move the spawn of, and no client to tell.
 * A bed's click goes to the world's sleep (`WorldSleep.useBed`), which checks the bed the way
 * Java does, sets the spawn and lays the player down.
 *
 * A bed sets a spawn only where the dimension type's bed rule allows it, and an anchor only
 * where `respawn_anchor_works` is set: the Overworld and the Nether respectively for the
 * vanilla types. Elsewhere Java blows the block up: a bed in both halves, and an anchor once it
 * holds a charge, as `BedBlock.useWithoutItem` and `RespawnAnchorBlock.explode` do, each a power
 * 5 blast that sets fire and drops nothing of the block itself.
 *
 * @returns Whether the block was one that holds a spawn.
 */
/** The power of the blast a bed or a respawn anchor makes where it cannot work, Java's 5. */
const RESPAWN_BLOCK_BLAST = 5;

/** Removes a bed or a charged anchor that cannot work here and sets off its blast. */
const blowUpRespawnBlock = (interaction: BlockInteraction, block: HookBlock): void => {
    const world = interaction.player.getWorld();
    const { position } = interaction;
    const blocks = interaction.content.world.blockWorld.at(world.getDimension().name, world.getLevel().name);
    if (block.identifier === 'minecraft:respawn_anchor') {
        // `RespawnAnchorBlock.useItemOn` explodes only an anchor holding a charge.
        if (Number(block.states['respawn_anchor_charge'] ?? 0) === 0) return;
    } else {
        // The other half of the bed goes with it, the way the bed faces from its foot.
        const other = bedOtherHalfOf(block);
        if (other !== undefined && blocks.getBlock(other)?.identifier === block.identifier) {
            blocks.setBlock(other, 'minecraft:air', {});
        }
    }
    blocks.setBlock(position, 'minecraft:air', {});
    explode(world, new Vector3(position.x + 0.5, position.y + 0.5, position.z + 0.5), {
        power: RESPAWN_BLOCK_BLAST,
        fire: true
    });
};

const claimRespawnBlock = (interaction: BlockInteraction, block: HookBlock): boolean => {
    if (!isRespawnBlock(block.identifier)) return false;

    const { player, position } = interaction;
    const type = player.getWorld().getDimension();
    if (respawnBlockExplodesIn(block.identifier, type.java.attributes)) {
        blowUpRespawnBlock(interaction, block);
        return true;
    }
    if (respawnBlockKind(block.identifier) === 'bed') {
        useBed(interaction, block);
        return true;
    }
    // An anchor where anchors do not work and it holds no charge takes the click and sets no spawn.
    if (!respawnBlockWorksIn(block.identifier, type.java.attributes)) return true;

    const already = player.getSpawnPoint();
    const dimension = type.name;
    player.setSpawnPoint({ x: position.x, y: position.y, z: position.z, dimension });

    // Only when it moved. Vanilla says it once, and a player clicking the same anchor twice is the
    // ordinary way to find out whether it took.
    const moved =
        already === undefined ||
        already.x !== position.x ||
        already.y !== position.y ||
        already.z !== position.z ||
        already.dimension !== dimension;
    if (!moved) return true;

    void player
        .sendMessage({ message: 'tile.bed.respawnSet', kind: 'translation', needsTranslation: true })
        .catch((error: unknown) => player.getServer().getLogger().error(error));

    return true;
};

/**
 * Offers a clicked bed to the world's sleep by both its halves: the head the sleeper lies in,
 * found the way the bed faces when the foot was clicked. A half whose other half is gone is no
 * bed to lie in.
 * @javaSee AbstractBedBlock.useWithoutItem
 */
const useBed = (interaction: BlockInteraction, block: HookBlock): void => {
    const { player, position } = interaction;
    const other = bedOtherHalfOf(block);
    if (other === undefined) return;
    const world = player.getWorld();
    const otherBlock = world.loadedBlockAt(other.x, other.y, other.z);
    if (otherBlock?.name !== block.identifier) return;
    // The catalog stores a bool state as 1 or 0, so read it as `bedOtherHalfOf` does.
    const clickedHead = stateBoolean(block, 'head_piece_bit');
    const head = clickedHead ? position : other;
    const headBlock = clickedHead ? block : { ...block, states: otherBlock.states };
    world.getSleep().useBed(player, {
        identifier: block.identifier,
        head: { x: head.x, y: head.y, z: head.z },
        foot: clickedHead ? { x: other.x, y: other.y, z: other.z } : { x: position.x, y: position.y, z: position.z },
        occupied: stateBoolean(headBlock, 'occupied_bit')
    });
};

/**
 * Runs the content hooks for one right click on a block, and places the block in hand when none
 * of them takes the click.
 *
 * @returns Whether anything consumed the click, a placement refused included, or `declined` when
 *   nothing did and the item in hand places no block.
 */
export const useItemOnBlock = (interaction: BlockInteraction): InteractionResult => {
    const { content, actors, player } = interaction;

    const face = BLOCK_FACES[interaction.face];
    if (face === undefined) return 'declined';

    const dimension = player.getWorld().getDimension().name;
    const block = hookBlockAt(player, dimension, interaction.position);
    if (block === undefined) return 'declined';

    const inventory = player.getInventory();
    // An empty hand clicks as an empty stack, which no hook declares and no block is placed from.
    const held = inventory.equipment('mainhand') ?? Item.air();
    const stack = contentStackOf(content, held);
    const placedBlock = placedBlockOf(content, held);
    const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };
    const position = player.getPosition();

    // The guard stage of the click, which a plugin or a script's
    // `world.beforeEvents.playerInteractWithBlock` may cancel before anything takes it.
    const { events } = player.getServer().getKernel();
    const { x, y, z } = interaction.position;
    const click = new PlayerInteractBlockEvent(
        player.getRuntimeId(),
        player.getWorld(),
        { x, y, z, name: block.identifier, states: block.states },
        face,
        interaction.faceLocation,
        held
    );
    events.post('playerInteractBlock', click);
    if (click.isCanceled()) {
        refusePlacement(interaction, face);
        return 'handled';
    }
    // A click with something in hand is a use of it on the block, which begins and, as the client
    // reports no hold on a block, ends with the click.
    if (held.getName() !== 'minecraft:air' && held.getAmount() > 0 && events.hasListeners('playerItemUseStage')) {
        const on = { at: { x, y, z, name: block.identifier, states: block.states }, face };
        for (const stage of ['startOn', 'stopOn'] as const) {
            events.post(
                'playerItemUseStage',
                new PlayerItemUseStageEvent(player.getRuntimeId(), player.getWorld(), stage, held, 0, on)
            );
        }
    }

    // A block interaction landed on no entity, which is what `targetOf` has to say while the
    // hooks below run. Recorded for the length of the click rather than kept.
    const result = actors.duringInteraction(source, undefined, (): InteractionResult => {
        // Sneaking with anything in either hand skips the block, Java's `suppressUsingBlock` in
        // `ServerPlayerGameMode.useItemOn`: it is how a player places against a chest, or uses
        // flint and steel on a door, instead of opening it. Sneaking with empty hands still
        // opens it.
        const skipBlock = player.isSneaking() && holdsSomething(inventory);

        if (!skipBlock) {
            const hooks = content.blocks.types.get(block.identifier)?.state(block.states).content.hooks;
            const consumed = hooks?.dispatchFirst('onPlayerInteract', {
                block,
                player: {
                    identifier: 'minecraft:player',
                    entityId: String(player.getRuntimeId()),
                    position: { x: position.getX(), y: position.getY(), z: position.getZ() }
                },
                sneaking: player.isSneaking(),
                face,
                faceLocation: interaction.faceLocation,
                itemStack: stack
            });

            // After the hook and whatever the hook said, because for a container block the two
            // are different halves of one click: a barrel's family sets `open_bit` and returns
            // `true`, a chest's plays the open sound and declines, and neither opens a screen -
            // `jsprismarine:utility` says in as many words that the screens belong here.
            const opened = openContainer(interaction, block);
            const claimed = claimRespawnBlock(interaction, block);
            if (opened || claimed || consumed === true || typeof consumed === 'object') {
                // A hook has no inventory, so one that reports the click cost the held item -
                // the eye of ender a portal frame took - is charged here, outside creative.
                if (typeof consumed === 'object' && consumed.givesItem !== undefined) {
                    giveItem(interaction, consumed.givesItem.identifier, consumed.givesItem.count);
                    resendInventory(player);
                }
                if (typeof consumed === 'object' && consumed.heldItemBecomes !== undefined) {
                    exchangeHeldItem(interaction, consumed.heldItemBecomes);
                    resendInventory(player);
                } else if (typeof consumed === 'object' && consumed.consumesHeldItem === true) {
                    spendHeldItem(player);
                    resendInventory(player);
                }
                advancementBlockUsed(player, { origin: origin(interaction), block: block.identifier }, true);
                return 'handled';
            }
        }

        if (stack !== undefined) {
            const used = stack.dispatchFirst('onUseOn', {
                itemStack: stack,
                source,
                useDuration: 0,
                block: {
                    identifier: block.identifier,
                    states: block.states,
                    position: block.position,
                    dimension: block.dimension
                },
                blockFace: face,
                faceLocation: interaction.faceLocation
            });
            if (used !== undefined) {
                putBackStack(player, held, used.stack);
                // The client changed its own copy of the hand when it clicked, a bucket into a
                // water bucket, and has to hear what the server made of it.
                resendInventory(player);

                // Java raises both: `any_block_use` for every interaction with a block, and
                // `item_used_on_block` for the item that did it, whose conditions see the tool.
                const event = { origin: origin(interaction), block: block.identifier, tool: held };
                advancementBlockUsed(player, event, false);
                advancementItemUsedOnBlock(player, event);
                return 'handled';
            }

            // Java's MapItem.useOn: using a filled map on a banner toggles a banner mark on it.
            const mapId = held.getMapId();
            if (mapId !== undefined) {
                const world = player.getWorld();
                const chunk = world.getLoadedChunk(block.position.x >> 4, block.position.z >> 4);
                const blockEntity = chunk?.getBlockEntity(block.position.x, block.position.y, block.position.z);
                if (blockEntity instanceof Banner) {
                    const level = world.getLevel();
                    const map = level.getMap(mapId);
                    if (map !== undefined) {
                        const colorIndex = blockEntity.getBaseColor();
                        const javaColor = javaDyeColorAt(15 - colorIndex);
                        if (javaColor !== undefined) {
                            const name = blockEntity.getCustomName();
                            const toggled = toggleBanner(map, {
                                pos: block.position,
                                color: javaColor,
                                ...(name !== null ? { name } : {})
                            });
                            level.setMap(mapId, toggled);
                            return 'handled';
                        }
                    }
                }
            }
        }

        if (placedBlock === undefined) return 'declined';

        const placement = placeBlock(interaction, held, placedBlock, face);
        if (placement === undefined) {
            refusePlacement(interaction, face);
            return 'handled';
        }

        // Java's order: the trigger sees the stack the block came out of, then the stack pays.
        // The block that went down, which may be a wall sign rather than the sign in hand.
        advancementPlacedBlock(player, { origin: placement.at, block: placement.identifier, tool: held });
        spendHeldItem(player);
        resendInventory(player);
        return 'handled';
    });
    if (result === 'handled') {
        events.post('playerBlockInteracted', new PlayerBlockInteractedEvent(click, inventory.equipment('mainhand')));
    }
    return result;
};

/**
 * Runs the content hooks for one right click on an entity.
 *
 * There is no entity hook to dispatch: Mojang's `ItemCustomComponent` has none, so a behavior
 * that acts on an entity reads `targetOf` from inside `onUse` instead. That is why this records
 * the target and dispatches `onUse` rather than something named for the entity.
 *
 * @returns Whether a behavior consumed the click.
 */
export const useItemOnEntity = (interaction: EntityInteraction): InteractionResult => {
    const { content, actors, player, target } = interaction;

    const inventory = player.getInventory();
    const held = inventory.equipment('mainhand') ?? Item.air();
    const stack = contentStackOf(content, held);
    const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };

    // The guard stage of the click, which a plugin or a script's
    // `world.beforeEvents.playerInteractWithEntity` may cancel before anything takes it.
    const { events } = player.getServer().getKernel();
    const click = new PlayerInteractEntityEvent(
        player.getRuntimeId(),
        player.getWorld(),
        { runtimeId: BigInt(target.runtimeId), type: target.identifier },
        held
    );
    events.post('playerInteractEntity', click);
    if (click.isCanceled()) {
        resendInventory(player);
        return 'handled';
    }

    const result = actors.duringInteraction(source, target, (): InteractionResult => {
        if (actors.interactWithEntity(source)) return 'handled';
        if (stack === undefined) return 'declined';

        const used = stack.dispatchFirst('onUse', { itemStack: stack, source, useDuration: 0 });
        if (used === undefined) return 'declined';

        // Targeted item use has no later inventory path, so carry its stack result back now.
        // Spawn eggs use this to spend one egg after creating their entity at the target.
        putBackStack(player, held, used.stack);

        return 'handled';
    });
    if (result === 'handled') {
        events.post('playerEntityInteracted', new PlayerEntityInteractedEvent(click, inventory.equipment('mainhand')));
    }
    return result;
};

/**
 * Runs the content hooks for one right click on nothing, which is Bedrock's `Use` action.
 *
 * The item in hand gets `onUse` with no target recorded, so a behavior that acts on an entity
 * declines and one that acts from the hand, an eye of ender or a snowball, runs. The stack it
 * hands back goes into the hand and the inventory is resent either way, because the client
 * took the item out of its own copy of the hand the moment it clicked and has to be told
 * whether the server agrees.
 *
 * @returns Whether a behavior consumed the click.
 */
export const useItemInAir = (interaction: AirInteraction, useDuration: number = 0): InteractionResult => {
    const { content, actors, player } = interaction;

    const held = player.getInventory().equipment('mainhand') ?? Item.air();
    if (!usePastGuards(player, held)) {
        resendInventory(player);
        return 'handled';
    }
    const stack = contentStackOf(content, held);
    if (stack === undefined) return 'declined';
    const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };

    return actors.duringInteraction(source, undefined, () => {
        const used = stack.dispatchFirst('onUse', { itemStack: stack, source, useDuration });
        if (used === undefined) return 'declined';

        putBackStack(player, held, used.stack);
        resendInventory(player);
        return 'handled';
    });
};

/**
 * The guard stage of a player's use of an item on nothing: `playerUseItem`, which a plugin or a
 * script's `world.beforeEvents.itemUse` may cancel, then `playerItemUsed` for a use that went on,
 * whether or not the item has a behavior. An empty hand uses nothing.
 *
 * @returns Whether the use goes on.
 */
export const usePastGuards = (
    player: Pick<InteractingPlayer, 'getRuntimeId' | 'getServer' | 'getWorld'>,
    item: Item
): boolean => {
    if (item.getName() === 'minecraft:air' || item.getAmount() <= 0) return true;
    const { events } = player.getServer().getKernel();
    const guard = new PlayerUseItemEvent(player.getRuntimeId(), player.getWorld(), item);
    events.post('playerUseItem', guard);
    if (guard.isCanceled()) return false;
    events.post('playerItemUsed', new PlayerItemUsedEvent(player.getRuntimeId(), player.getWorld(), item));
    return true;
};

/** How long eating or drinking takes when the item's `minecraft:consumable` does not say, Java's 1.6 s. */
const DEFAULT_CONSUME_SECONDS = 1.6;

/** Server ticks per second, to turn a meal's seconds into ticks. */
const TICKS_PER_SECOND = 20;

/**
 * How many ticks the item in hand takes to eat or drink, or undefined when it is not a consumable.
 *
 * Read from `minecraft:consumable.consume_seconds`, which is how a dried kelp is quicker than a
 * steak. The client never says when a meal is over, so the server has to count this out itself.
 */
export const consumeTicksOf = (
    content: ServerContent,
    player: { getInventory(): Pick<HumanInventory, 'equipment'> }
): number | undefined => {
    const held = player.getInventory().equipment('mainhand');
    const stack = held === null ? undefined : contentStackOf(content, held);
    if (stack === undefined) return undefined;
    if (stack.params(food) === undefined && stack.params(consumable) === undefined) return undefined;

    const seconds = stack.params(consumable)?.consume_seconds ?? DEFAULT_CONSUME_SECONDS;
    return Math.max(1, Math.round(seconds * TICKS_PER_SECOND));
};

/**
 * Finishes a meal: the item in hand runs `onConsume`, which feeds the player, applies its
 * effects and hands back the stack with one fewer, or the bowl or bottle it leaves behind.
 *
 * @returns Whether a behavior took the meal.
 */
export const consumeHeldItem = (interaction: AirInteraction): boolean => {
    const { content, actors, player } = interaction;

    const held = player.getInventory().equipment('mainhand');
    if (held === null) return false;
    const stack = contentStackOf(content, held);
    if (stack === undefined) return false;
    const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };

    return actors.duringInteraction(source, undefined, () => {
        const consumed = stack.dispatchFirst('onConsume', { itemStack: stack, source });
        if (consumed === undefined) return false;

        putBackStack(player, held, consumed.stack);
        resendInventory(player);
        return true;
    });
};

/**
 * Eats or drinks an item the player is not holding, as a script's `Player.eatItem` does: the item
 * runs `onConsume`, which feeds the player and applies its effects, and nothing in the inventory
 * changes.
 *
 * @returns Whether a behavior took the meal.
 */
export const consumeItem = ({ content, actors, player }: AirInteraction, item: Item): boolean => {
    const stack = contentStackOf(content, item, 1);
    if (stack === undefined) return false;
    const source = { identifier: 'minecraft:player', runtimeId: Number(player.getRuntimeId()) };
    return actors.duringInteraction(
        source,
        undefined,
        () => stack.dispatchFirst('onConsume', { itemStack: stack, source }) !== undefined
    );
};
