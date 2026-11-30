/**
 * A block break, run through the content hooks.
 *
 * `World.breakBlock` is the path this server has always had: it writes air over the block and
 * drops what the block says it yields. It raises no hook, so with the content on a chest broken
 * by a player kept its contents, a double chest left its other half paired to a position holding
 * air, and the drops were rolled without the position or the dimension the break happened in.
 *
 * This module is the content path for the same break. The block's behavior family gets
 * `onBreak` before the block goes, which is what spills a container and unpairs a double chest,
 * and Java's loot table for the block decides what falls, with the breaking player's tool in the
 * roll so silk touch and fortune apply.
 *
 * Both halves drop items, so the two have to be told apart. The rule is that the table owns what
 * the block itself yields and the block entity owns the rest: a family with no Java table behind
 * it drops the block's yield on its own - `dropSelf`, the ore substitutes, the crop's seeds - and
 * a drop the family made at the broken block's own position that the block entity was not
 * holding is that stand-in, which the roll replaces. A family drop at another position stays
 * there as that block's own drop. What is left at the broken block is the container's contents,
 * and whether those spill at all stays the family's decision, which is how a shulker box keeps
 * what it holds.
 *
 * It reports what to put on the ground, or undefined to send the caller back to the drop it has
 * always made. That answer is for a block whose chunk is no longer in memory and for a block the
 * content build has no type for, so a name no pack resolved still drops what the catalog says.
 */
import type { HookActor, HookBlock, HookItem } from '@jsprismarine/blocks';
import { Gametype } from '@jsprismarine/minecraft';
import type { BlockReference, ItemSource } from '@jsprismarine/items';
import type { ItemDrop } from '@jsprismarine/block-behaviors';

import { blockFromContent } from '../block/Block';
import { blockLootTableOf, rollBlockDrops } from '../block/blockLoot';
import type { Block } from '../block/Block';
import type { ContentPosition } from '../content/world/adapter';
import type { ServerContent } from '../content/ServerContent';
import type { EntityInventory } from '../inventory/EntityInventory';
import { itemOfDrop } from '../inventory/persistence';
import { contentStackOf } from '../item/contentStack';
import { Item } from '../item/Item';
import { EXPERIENCE_ORB } from '../entity/data/experienceOrbs';
import { randomOf } from '../utils/Random';
import type { Random } from '../utils/Random';
import { isCookingStation, takeFurnaceExperience } from './cooking';
import { lootLevelOf } from './lootLevel';
import type { SystemBlock } from './WorldSystems';
import { BLOCK_DROPS, gameRuleValue } from '../content/world/gameRules';
import type { GameRuleStore } from '../content/world/gameRules';

/**
 * `minecraft:enchantments` as a block behavior reads it.
 *
 * A flat record of level by enchantment id, which is what
 * `@jsprismarine/block-behaviors`'s `enchantmentLevel` indexes. The loot grammar reads the same
 * component in Java's own `{ levels: { ... } }` shape, so the two are built separately below
 * rather than shared.
 */
const ENCHANTMENTS_COMPONENT = 'minecraft:enchantments';

/** The world one break happens in, which is every part of a `World` this module reads. */
export interface BreakWorld {
    /** The block at a position, or undefined when its chunk is not in memory. */
    loadedBlockAt(x: number, y: number, z: number): SystemBlock | undefined;
    /** The dimension, whose name the hooks and the loot conditions carry. */
    getDimension(): { readonly name: string };
    /** The level, which with the dimension names the world the hooks run in. */
    getLevel(): { readonly name: string };
    /** Ticks since the world started, which a table's `time_check` is applied to. */
    getTicks(): number;
    /** The server, for its content, its log and the chance a furnace's experience rounds by. */
    getServer(): {
        getContent?(): ServerContent | undefined;
        getLogger(): { error(error: unknown): void };
        getRandom?(): Random;
    };
    /** Notifies nearby entity sensors that this block is breaking. */
    notifyBlockBreak?(position: ContentPosition, identifier: string, sourceId?: number): void;
    /** The level's game rules, for `block_drops`; a world without them drops as the default does. */
    getGameRuleManager?(): GameRuleStore | null;
}

/**
 * Who broke a block, which is the three things a break reads off a player.
 *
 * Named structurally so this module depends on the hand and the position rather than on
 * the class that holds them; a player satisfies it.
 */
export interface Breaker {
    /** The mode they are in, because creative takes a block away without its own yield. */
    readonly gamemode: number;
    getInventory(): Pick<EntityInventory, 'equipment'>;
    getPosition(): { getX(): number; getY(): number; getZ(): number };
}

/** What {@link breakBlockWithContent} is given about one break. */
export interface BlockBreak {
    readonly world: BreakWorld;
    /** The block being broken. */
    readonly position: ContentPosition;
    /** Who broke it, absent for a break the world itself performed. */
    readonly player?: Breaker;
    /** The runtime id of the entity that caused the break, when known. */
    readonly sourceId?: number;
    /**
     * The radius of the blast that broke it, for a block an explosion took out.
     *
     * Java's `LootContextParams.EXPLOSION_RADIUS`. Every vanilla block table reads it through
     * `minecraft:explosion_decay`, which keeps each item of a rolled stack with a chance of
     * `1 / radius`, so stone caught by a radius-4 TNT blast yields cobblestone one time in
     * four. Absent for a break nothing exploded, which keeps every item.
     *
     * @javaSee LootContextParams.EXPLOSION_RADIUS
     */
    readonly explosionRadius?: number;
    /**
     * Whether the block's own yield is rolled at all, true unless the caller says otherwise.
     *
     * False is Java's `Level.removeBlock(pos, false)`, which fire and a replaced block take:
     * the hook still runs, so a burning chest spills what it held, and the block itself
     * leaves nothing. The two are separable because the loot table owns the block's yield and
     * the block entity owns the rest.
     *
     * @javaSee Level.removeBlock
     */
    readonly dropsBlock?: boolean;
}

/**
 * The break collecting what its block's family drops, while one is running.
 *
 * `onBreak` runs inside one synchronous dispatch, and a behavior drops through the same
 * `World.dropContents` as everything else, so the break records its own-position drops here for
 * the length of that dispatch and takes what falls. A drop at another position goes to the
 * ground there. Scoped the way `ServerItemActorPort.duringInteraction` records an interaction's
 * target: set for the dispatch and cleared in a `finally`.
 */
let collecting:
    { readonly world: BreakWorld; readonly position: ContentPosition; readonly drops: Array<Block | Item> } | undefined;

/**
 * Offers one world's drops to the break collecting them.
 *
 * @param world - The world doing the break.
 * @param position - The block the family dropped the contents from.
 * @param contents - The stacks to collect.
 * @returns True when a break took them, so the caller must not put them on the ground.
 */
export const collectBreakDrops = (
    world: BreakWorld,
    position: ContentPosition,
    contents: ReadonlyArray<Block | Item | null>
): boolean => {
    if (collecting === undefined || collecting.world !== world) return false;
    if (
        position.x !== collecting.position.x ||
        position.y !== collecting.position.y ||
        position.z !== collecting.position.z
    ) {
        return false;
    }

    for (const drop of contents) {
        if (drop !== null) collecting.drops.push(drop);
    }
    return true;
};

/**
 * Runs one dispatch with its own-position drops collected rather than dropped.
 * @param world - The world doing the break.
 * @param position - The block the dispatch is breaking.
 * @param dispatch - The synchronous hook dispatch.
 */
const whileCollecting = (world: BreakWorld, position: ContentPosition, dispatch: () => void): Array<Block | Item> => {
    const drops: Array<Block | Item> = [];
    const outer = collecting;

    collecting = { world, position, drops };
    try {
        dispatch();
    } finally {
        collecting = outer;
    }

    return drops;
};

/** The namespaced identifier of one drop, whichever of the two kinds it is. */
const nameOf = (drop: Block | Item): string => drop.getName();

/** How many a drop is, which a `Block` is always one of. */
const countOf = (drop: Block | Item): number => (drop instanceof Item ? drop.getAmount() : 1);

/**
 * The item in hand as a block hook reads one, or undefined for a bare hand.
 *
 * The stack's own enchantments come first and the item type answers the rest, so a pickaxe's
 * silk touch is the one this player's pickaxe carries rather than the component the type
 * declares for every pickaxe on the server. The type is read through the stack as it stands,
 * so `minecraft:damage` is the durability this one has spent.
 */
const brokenWith = (content: ServerContent, item: Item | null): HookItem | undefined => {
    if (item === null || item.getName() === 'minecraft:air') return undefined;

    const identifier = item.getName();
    const type = contentStackOf(content, item);
    const levels = item.getEnchantments();
    const enchantments = Object.fromEntries(levels);

    return {
        identifier,
        get: (component) =>
            component === ENCHANTMENTS_COMPONENT && levels.size > 0 ? enchantments : type?.get(component)
    };
};

/** The breaking player as a block hook sees one, or undefined for a break nobody made. */
const brokenBy = (player: Breaker | undefined, sourceId: number | undefined): HookActor | undefined => {
    if (player === undefined) return undefined;

    const position = player.getPosition();
    return {
        identifier: 'minecraft:player',
        ...(sourceId === undefined ? {} : { entityId: String(sourceId) }),
        position: { x: position.getX(), y: position.getY(), z: position.getZ() }
    };
};

/**
 * The container contents among the drops a family made.
 *
 * Every drop the block entity was holding is kept, counted down slot by slot so a chest holding
 * a chest spills the one it held. Everything else is the family standing in for the loot table,
 * and the roll replaces it.
 * @param captured - Drops the family made at the broken block's position.
 * @param contents - The block entity's slots before the hook ran.
 */
const spilledContents = (
    captured: readonly (Block | Item)[],
    contents: readonly (ItemDrop | undefined)[]
): Array<Block | Item> => {
    const held = new Map<string, number>();
    for (const slot of contents) {
        if (slot === undefined) continue;
        held.set(slot.identifier, (held.get(slot.identifier) ?? 0) + slot.count);
    }

    const spilled: Array<Block | Item> = [];
    for (const drop of captured) {
        const identifier = nameOf(drop);
        const count = countOf(drop);
        const remaining = held.get(identifier) ?? 0;
        if (remaining < count) continue;

        held.set(identifier, remaining - count);
        spilled.push(drop);
    }

    return spilled;
};

/**
 * Runs the content hooks for one block break and answers what it yields.
 *
 * A player in creative gets none of the block's own yield, but a container's contents still
 * spill and a shulker box that held anything still leaves as itself, as in Java.
 *
 * The hook runs before the caller writes air, because a family reads the block entity it is
 * about to lose: a chest spills what it holds and a double chest unpairs its other half. A
 * behavior that throws is logged and costs the player nothing, because the break then falls back
 * to the drop the server has always made.
 *
 * @returns What to put on the ground, empty for a break that yields nothing, or undefined when
 *   the content declined the break and {@link import('./World').World.breakBlock} should drop
 *   what the block itself says it does.
 * @javaSee ShulkerBoxBlock.playerWillDestroy
 * @javaSee ShulkerBoxBlockEntity.preRemoveSideEffects
 */
export const breakBlockWithContent = (breaking: BlockBreak): Array<Block | Item> | undefined => {
    const { world, position, player, sourceId } = breaking;
    const server = world.getServer();
    try {
        const standing = world.loadedBlockAt(position.x, position.y, position.z);
        if (standing === undefined) return undefined;

        world.notifyBlockBreak?.(position, standing.name, sourceId);

        const content = server.getContent?.();
        if (content === undefined) return undefined;

        const type = content.blocks.types.get(standing.name);
        if (type === undefined) return undefined;

        const dimension = world.getDimension().name;
        const broken: HookBlock = {
            identifier: standing.name,
            position,
            dimension,
            level: world.getLevel().name,
            states: standing.states
        };

        const held = player?.getInventory().equipment('mainhand') ?? null;
        const tileDrops = gameRuleValue(world.getGameRuleManager?.() ?? null, BLOCK_DROPS) !== false;
        const correctTool =
            player === undefined ||
            (blockFromContent(standing.name, content, standing.states)?.isCompatibleWithTool(held) ?? true);
        const blocks = content.world.blockWorld.at(dimension, world.getLevel().name);

        // Read before the hook runs, because what spills a container is the hook itself. The
        // record also carries a bed's or banner's color, which picks the table that rolls.
        const record = blocks.getBlockData(position);
        const contents = record?.items ?? [];

        // Java's `AbstractFurnaceBlockEntity.preRemoveSideEffects`: a furnace taken out pays
        // what it cooked since a player last took from it, at the block's center, whoever or
        // whatever broke it.
        if (record !== undefined && isCookingStation(standing.name)) {
            const paid = takeFurnaceExperience(content, record, randomOf(server));
            const center = { x: position.x + 0.5, y: position.y + 0.5, z: position.z + 0.5 };
            for (const value of paid?.payouts ?? []) blocks.spawnEntity(center, EXPERIENCE_ORB, { value });
        }

        const captured = whileCollecting(world, position, () => {
            type.state(standing.states).content.hooks.dispatch('onBreak', {
                block: broken,
                brokenBlock: broken,
                brokenBy: brokenBy(player, sourceId),
                itemStack: brokenWith(content, held),
                correctTool,
                // Java's `ServerPlayerGameMode.destroyBlock` runs `playerDestroy`, which gives the
                // experience, only for a survival player able to harvest the block.
                dropsExperience:
                    player !== undefined && player.gamemode !== Gametype.CREATIVE && correctTool && tileDrops,
                preventsDrops: player?.gamemode === Gametype.CREATIVE
            });
        });

        // Creative takes the block itself away and leaves none of its own yield behind, but a
        // container still spills what it held, as Java's `BaseContainerBlockEntity` does on any
        // removal. A shulker box spills nothing and instead leaves as itself, still holding its
        // contents, when it held any: the family's drop that carries contents is that box.
        if (player?.gamemode === Gametype.CREATIVE) {
            return [
                ...spilledContents(captured, contents),
                ...captured.filter((drop) => drop instanceof Item && drop.getContents().some((slot) => slot !== null))
            ];
        }

        // A block that yields nothing of itself still spills what it was holding, which is
        // the chest a fire burns through or a stream of water washes away. With `block_drops`
        // off, Java's `Block.popResource` drops nothing either, and a container still spills.
        if (breaking.dropsBlock === false || !tileDrops) return spilledContents(captured, contents);
        if (!correctTool) return spilledContents(captured, contents);

        // A block the stack has no table for is one the families are the only drop rule for,
        // which is every Bedrock-only block and the whole of a stack with no Java half.
        if (blockLootTableOf(content, standing.name, standing.states, record) === undefined) {
            return [...captured];
        }

        const rolled = rollBlockDrops(
            content,
            { identifier: standing.name, states: standing.states },
            {
                position,
                tool: held?.asPredicateStack(),
                level: lootLevelOf(world),
                explosionRadius: breaking.explosionRadius,
                // What the block was holding before the hook ran, for the tables that copy
                // it onto what falls: a shulker box leaves with its contents this way.
                blockEntity: { ...record, items: contents }
            }
        );

        return [...rolled.flatMap((drop) => itemOfDrop(drop, content) ?? []), ...spilledContents(captured, contents)];
    } catch (error: unknown) {
        // A behavior that throws must not cost the player the block, and it must not go
        // unreported either. The drop the server has always made stands in, and the throw
        // reaches the log.
        server.getLogger().error(error);
        return undefined;
    }
};

/** What {@link wearBreakingTool} is given about one break. */
export interface ToolWear {
    readonly world: BreakWorld;
    /** The player who broke the block, as the item runtime names one. */
    readonly source: ItemSource;
    /** What they broke it with, read before the break. */
    readonly tool: Item;
    /** The block as it stood before it broke. */
    readonly block: BlockReference;
}

/**
 * Wears the tool a player broke a block with, through the item's own `onMineBlock`.
 *
 * That hook is Java's `Item.mineBlock`, which `@jsprismarine/item-behaviors` implements: a tool
 * spends its `damage_per_block`, one unless the item says otherwise and two for a sword, and
 * nothing on a block that breaks at once. The four cases measured on an unpinned Bedrock Dedicated
 * Server agree: a wooden pickaxe wore by one a block on cobblestone and on dirt and by none on
 * short grass, and a wooden sword wore by two a block on dirt. Nothing raised the hook before,
 * so no tool wore.
 *
 * Nothing is sent. The client wears its own copy as it predicts the break, and BDS sent no
 * inventory while a pickaxe mined. With no content loaded, this hook is skipped. A behavior that
 * throws is logged and costs the player nothing.
 *
 * @javaSource Item.mineBlock
 */
export const wearBreakingTool = ({ world, source, tool, block }: ToolWear): void => {
    const server = world.getServer();

    try {
        const content = server.getContent?.();
        if (content === undefined) return;

        const stack = contentStackOf(content, tool);
        stack?.dispatch('onMineBlock', { itemStack: stack, source, block });
    } catch (error: unknown) {
        server.getLogger().error(error);
    }
};
