/**
 * The slots a block stores, as something an `ItemStackRequest` can move stacks through.
 *
 * Opening a chest already worked before this: `PlayerSession.openBlockContainer` sent the screen
 * and the block's `Items` followed it. Nothing could then move a stack into or out of those
 * slots, because `ItemStackRequestHandler` owned the player's own containers and the two slots a
 * workstation keeps on the open window, and a chest's 27 were neither. This module is the store
 * it was missing.
 *
 * The slots are not copied onto the window. They live where they already live, which for every
 * block but one is the chunk's own block entity, under Bedrock's `Items` list that a vanilla tool
 * reads - so a stack put in a chest is on disk at the next save, spills when the block is broken,
 * and is what the next player to open it is sent. The one exception is the ender chest, whose
 * slots belong to the player and not to the block it was opened from.
 *
 * A request reads the whole container once, moves stacks around in that array, and writes it back
 * when the request is accepted. That is what makes a refusal total - {@link rollBack} throws the
 * array away rather than undoing steps - and it is also what keeps two players at one chest from
 * corrupting each other: each request starts from what is in the block now.
 *
 * A slot carries the whole stack and not just its name: `ItemDrop` in
 * `@jsprismarine/block-behaviors` holds the enchantments, the durability spent, an anvil name,
 * lore and a container item's own contents, and `blockentity/contentRecord.ts` writes all of it
 * into Bedrock's item compound. So an enchanted pickaxe put in a chest is an enchanted pickaxe
 * when it comes back out, which it was not while a slot was an identifier and a count.
 */
import { slotsOf, pairedPosition } from '@jsprismarine/block-behaviors';
import type { WorldActions } from '@jsprismarine/block-behaviors';
import type { Gametype } from '@jsprismarine/minecraft';

import type HumanInventory from './HumanInventory';
import type { ItemContainer } from './ItemContainer';
import { dropOfItem, restoredItem, storedItemDrop } from './persistence';
import { blockEntityDataOfItem } from '../item/blockEntityData';
import { mayEditCommandBlocks } from '../command/commandBlockAccess';
import type { CommandBlockEditor } from '../command/commandBlockAccess';
import type { Item } from '../item/Item';
import type { BlockEntityData, ContentPosition } from '../content/world/adapter';
import type { ServerContent } from '../content/ServerContent';
import { blockInteractionRangeOf } from '../item/viewQueries';

/** One slot of a block entity's `Items`, as the record carries it. */
type RecordItem = NonNullable<NonNullable<BlockEntityData['items']>[number]>;

/**
 * The slots one open screen owns, read on first use and written back once.
 *
 * Every member is synchronous, because {@link import('../input/handlers/MoveStacksHandler')}
 * and a Java click apply a whole request without awaiting: a refusal has to be able to roll the request back
 * before anything else runs.
 */
export interface OpenContainerSlots {
    /** How many slots the screen shows, which is how many the client was sent. */
    readonly size: number;
    /** What is in one slot, or null when it is empty or out of range. */
    get(slot: number): Item | null;
    /** Puts something in a slot, or empties it. */
    set(slot: number, item: Item | null): void;
    /** Throws away everything this request changed, which is what a refusal does. */
    rollBack(): void;
    /** Writes what changed back where it came from. */
    commit(): void;
}

/** Where a container's slots are kept, which is a block entity for all but the ender chest. */
interface SlotBacking {
    readonly size: number;
    read(): (Item | null)[];
    write(slots: readonly (Item | null)[]): void;
}

/**
 * The stack one record entry names, or null when no loaded pack has such an item. A pack block's
 * item counts: the block's type is all the content holds for it, and the client is sent an item
 * for every block it declares.
 */
const itemOf = (held: RecordItem | undefined, content: ServerContent): Item | null => {
    if (held === undefined) return null;
    if (!content.items.registry.has(held.identifier) && !content.blocks.types.has(held.identifier)) return null;

    return restoredItem(storedItemDrop(held), content);
};

/** The ender chest, which travels with the player rather than with the block they opened. */
const enderChestBacking = (container: ItemContainer): SlotBacking => ({
    size: container.size,
    read: () => [...container.items()],
    write: (slots) => {
        slots.forEach((item, slot) => container.set(slot, item));
    }
});

/** The two halves of a double chest, lowest on x and then z first, or the one block on its own. */
export const halvesOf = (world: WorldActions, at: ContentPosition, identifier: string): ContentPosition[] => {
    const partner = pairedPosition(world.getBlockData(at));
    if (partner === undefined) return [at];

    // Only a partner that is still the same block. A chest whose other half was replaced while
    // the record still named it would otherwise lend its slots to whatever stands there now.
    if (world.getBlock(partner)?.identifier !== identifier) return [at];

    // One order for both halves, so the player who opened the left chest and the player who
    // opened the right one are looking at the same 54 slots in the same places.
    return at.x !== partner.x
        ? [at.x < partner.x ? at : partner, at.x < partner.x ? partner : at]
        : [at.z < partner.z ? at : partner, at.z < partner.z ? partner : at];
};

/**
 * Whether a block's screen draws slots that belong to the player rather than to the block.
 *
 * The ender chest, and nothing else: two players at one ender chest are looking at two different
 * inventories, so neither one's change is anything the other has to be told about.
 */
export const isPerPlayerContainer = (identifier: string): boolean => identifier.endsWith('ender_chest');

/**
 * What a container screen reads of the player who opened it: the content and the dimension a
 * block's slots are read from, and the ender chest, whose slots are the player's own.
 */
export interface ContainerViewer {
    getServer(): { getContent(): ServerContent | undefined };
    getWorld(): { getDimension(): { readonly name: string }; getLevel(): { readonly name: string } };
    getInventory(): Pick<HumanInventory, 'container'>;
}

/**
 * How far past its block interaction range a player may be from a block and still use its screen.
 *
 * @javaSee Container.stillValidBlockEntity(Lnet/minecraft/world/level/block/entity/BlockEntity;Lnet/minecraft/world/entity/player/Player;)Z
 */
const CONTAINER_REACH_BUFFER = 4;

/** A block's name with a lit furnace's `lit_` taken off and every anvil's damage stage as one. */
const containerKindOf = (identifier: string): string => {
    const name = identifier.replace(/^[^:]*:/, '').replace(/^lit_/, '');
    return name.endsWith('anvil') ? 'anvil' : name;
};

/** What the still-valid check reads of a screen opened on a block. */
export interface BlockScreen {
    readonly position: { getX(): number; getY(): number; getZ(): number };
    readonly identifier: string;
    /** The world the block stands in, when the screen recorded it. */
    readonly world?: object;
}

/** What the still-valid check reads of the player: its eyes, its game mode and the blocks of its world. */
export interface ScreenUser {
    /** Where the player's eyes are: a player's position is its eyes, see `EYE_HEIGHT`. */
    getPosition(): { getX(): number; getY(): number; getZ(): number };
    getPlayer(): { readonly gamemode: Gametype };
    getWorld(): { loadedBlockAt(x: number, y: number, z: number): { readonly name: string } | undefined };
}

/** How far a point is outside the span from `min` to `min + 1`, along one axis. */
const outside = (value: number, min: number): number => Math.max(min - value, 0, value - (min + 1));

/**
 * Whether a player can still use a screen opened on a block, as Java closes one that fails: the
 * player is in the block's world, its eyes are nearer the block's box than its block interaction
 * range plus 4, and the block there is still the one the screen was opened on. A furnace that lit
 * or an anvil that wore down is still that block. The block is read from loaded chunks only, and
 * one whose chunk is not loaded is not there to use.
 *
 * @param player - The player, with where its eyes are.
 * @param screen - The screen, by the block it was opened on.
 * @javaSee Player.isWithinBlockInteractionRange
 */
export const blockScreenStillValid = (player: ScreenUser, screen: BlockScreen): boolean => {
    const world = player.getWorld();
    if (screen.world !== undefined && screen.world !== world) return false;

    const at = screen.position;
    const eyes = player.getPosition();
    const dx = outside(eyes.getX(), at.getX());
    const dy = outside(eyes.getY(), at.getY());
    const dz = outside(eyes.getZ(), at.getZ());
    const reach = blockInteractionRangeOf(player.getPlayer().gamemode) + CONTAINER_REACH_BUFFER;
    if (dx * dx + dy * dy + dz * dz >= reach * reach) return false;

    const standing = world.loadedBlockAt(at.getX(), at.getY(), at.getZ())?.name;
    return standing !== undefined && containerKindOf(standing) === containerKindOf(screen.identifier);
};

/** A block's own slots, across however many block entities the block spans. */
const blockEntityBacking = (
    player: ContainerViewer,
    at: ContentPosition,
    identifier: string
): SlotBacking | undefined => {
    const content = player.getServer().getContent();
    if (content === undefined) return undefined;

    const world = content.world.blockWorld.at(player.getWorld().getDimension().name, player.getWorld().getLevel().name);
    const per = slotsOf(identifier);
    const halves = halvesOf(world, at, identifier);

    return {
        size: per * halves.length,
        read: () =>
            halves.flatMap((position) => {
                const items = world.getBlockData(position)?.items ?? [];
                return Array.from({ length: per }, (_unused, slot) => itemOf(items[slot], content));
            }),
        write: (slots) => {
            halves.forEach((position, half) => {
                const data = world.getBlockData(position);
                const items = Array.from({ length: per }, (_unused, slot) =>
                    dropOfItem(slots[half * per + slot] ?? null)
                );
                world.setBlockData(position, { ...data, items, capacity: per });
            });
        }
    };
};

/**
 * The slots the screen a player has open owns, or undefined when it owns none.
 *
 * @param player - Whose screen it is, which decides an ender chest and names the dimension.
 * @param at - The block the screen was opened from.
 * @param identifier - The block standing there, which decides how many slots it has.
 */
export const openContainerSlots = (
    player: ContainerViewer,
    at: ContentPosition,
    identifier: string
): OpenContainerSlots | undefined => {
    const backing = isPerPlayerContainer(identifier)
        ? enderChestBacking(player.getInventory().container('ender_chest'))
        : blockEntityBacking(player, at, identifier);

    if (backing === undefined || backing.size === 0) return undefined;

    let slots: (Item | null)[] | undefined;
    let dirty = false;
    const held = (): (Item | null)[] => (slots ??= backing.read());

    return {
        size: backing.size,
        get: (slot) => (slot >= 0 && slot < backing.size ? (held()[slot] ?? null) : null),
        set: (slot, item) => {
            if (slot < 0 || slot >= backing.size) return;
            held()[slot] = item;
            dirty = true;
        },
        rollBack: () => {
            slots = undefined;
            dirty = false;
        },
        commit: () => {
            if (!dirty || slots === undefined) return;
            backing.write(slots);
            dirty = false;
        }
    };
};

/**
 * Puts what a container item was holding into the block it just placed.
 *
 * A shulker box carries its slots with it, so breaking one and putting it back down has to
 * give the block the same items back. The block's own family cannot do it: `onPlace` reads
 * the item's declared components, and what the stack is carrying is on the stack rather than
 * on its type. So the family gives the block an empty record and this writes over it.
 *
 * Does nothing for a stack holding nothing, which is every item but a filled container.
 *
 * @param at - Where the block went down.
 * @param identifier - The block standing there, which decides how many slots it has.
 * @param placed - The stack that placed it.
 */
export const restorePlacedContents = (
    world: WorldActions,
    at: ContentPosition,
    identifier: string,
    placed: Item
): void => {
    const contents = placed.getContents();
    if (contents.length === 0) return;

    const per = slotsOf(identifier);
    if (per === 0) return;

    const items = Array.from({ length: per }, (_unused, slot) => dropOfItem(contents[slot] ?? null));
    world.setBlockData(at, { ...world.getBlockData(at), items, capacity: per });
};

/**
 * Puts the block entity data a placed item was carrying back into the block it just placed.
 *
 * A sign picked with its data carries its text as `minecraft:block_entity_data`; placing it
 * writes that record back so the new block entity shows the same text.
 *
 * Does nothing for a stack carrying no block entity data, which is every ordinary item.
 * Command-block configuration is only restored for a player who may edit command blocks.
 * @javaSee BlockItem.updateCustomBlockEntityTag
 */
export const restorePlacedBlockEntityData = (
    world: WorldActions,
    at: ContentPosition,
    placed: Item,
    placer?: CommandBlockEditor
): void => {
    const data = blockEntityDataOfItem(placed);
    if (data === undefined) return;

    const record: Record<string, unknown> = { ...data };
    if (record.commandBlock !== undefined && (placer === undefined || !mayEditCommandBlocks(placer))) {
        delete record.commandBlock;
    }
    if (Object.keys(record).length === 0) return;

    world.setBlockData(at, { ...world.getBlockData(at), ...record });
};

/**
 * Which block a screen's slots are filed under, which is not always the block that was clicked.
 *
 * Either half of a double chest opens the same 54 slots, so a caller comparing two open screens
 * has to compare what they hold rather than where they were opened from. The answer is the half
 * the slots are ordered from, which is the one {@link openContainerSlots} reads first.
 */
export const containerAnchorOf = (
    player: ContainerViewer,
    at: ContentPosition,
    identifier: string
): ContentPosition => {
    const content = player.getServer().getContent();
    if (content === undefined || isPerPlayerContainer(identifier)) return at;

    const world = content.world.blockWorld.at(player.getWorld().getDimension().name, player.getWorld().getLevel().name);
    return halvesOf(world, at, identifier)[0] ?? at;
};

/**
 * What a block is holding, one stack or null per slot, for the `InventoryContent` that follows an open.
 *
 * The same read the request path uses, so the slots a player is shown and the slots they can
 * then move a stack through are the same slots in the same order. A double chest is 54 entries
 * here for the same reason.
 */
export const openContainerContents = (
    player: ContainerViewer,
    at: ContentPosition,
    identifier: string
): (Item | null)[] => {
    const slots = openContainerSlots(player, at, identifier);
    if (slots === undefined) return [];

    return Array.from({ length: slots.size }, (_unused, slot) => slots.get(slot));
};
