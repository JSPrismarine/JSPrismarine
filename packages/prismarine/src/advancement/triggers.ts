/**
 * The gameplay side of the 58 advancement triggers.
 *
 * One function per thing that happens in the world, each named after the
 * event rather than after the trigger, because the call site knows it just
 * killed something and should not have to know that Java calls that
 * `player_killed_entity` and raises it twice - once for the killer and once
 * for the victim. Keeping the mapping here is also what keeps the trigger
 * names out of the handlers.
 *
 * ## What is wired, and what is not
 *
 * Twenty of the 58 fire here, and a function is here only when something in this
 * server actually calls it. A helper for a trigger with no call site would
 * read as coverage while firing never, which is worth less than saying so.
 *
 * | Trigger | Raised from |
 * | --- | --- |
 * | `inventory_changed` | every changed slot of the inventory, armor and offhand, through `advancementSlotWatcher` |
 * | `thrown_item_picked_up_by_player` | a dropped stack picked up |
 * | `recipe_crafted` | a craft of the `moveStacks` intent, and a Java click that takes a grid's result |
 * | `player_killed_entity`, `entity_killed_player` | the store's `damageCommitted` host fact, on a death |
 * | `player_hurt_entity`, `entity_hurt_player` | the store's `damageCommitted` host fact |
 * | `placed_block` | `useItemOnBlock`, when the block in hand went down |
 * | `enchanted_item` | a row taken at an enchanting table |
 * | `location`, `tick` | `PlayerSession.updatePlayer`, every second |
 * | `changed_dimension` | `PlayerSession`, once a dimension change completes |
 * | `consume_item` | the `feed` action in `src/item/actorPort.ts` |
 * | `item_durability_changed` | the `consume-durability` action, beside it |
 * | `default_block_use`, `any_block_use` | `useItemOnBlock` |
 * | `item_used_on_block` | `useItemOnBlock`, when the item took the click |
 * | `started_riding` | the entity runtime's `board`, for a player |
 * | `ride_entity_in_lava` | the entity runtime's player tick, while the vehicle is in lava |
 * | `brewed_potion` | a potion taken out of a brewing stand's bottle slot |
 *
 * The other 38 have no call site, and the reason is nearly always that the
 * subsystem which would know the event does not exist. There is no status
 * effect system, so `effects_changed`, `levitation` and `used_totem` cannot
 * fire. There is no beacon, fishing, breeding, taming, trading, shearing or
 * sleeping, so none of those can. There is no recipe
 * book, so `recipe_unlocked` has nothing to unlock, and no container loot
 * generation, so `player_generates_container_loot` has nothing to report.
 */
import type { TriggerName } from '@jsprismarine/advancements';
import type { ItemStack as PredicateItemStack, Vec3 } from '@jsprismarine/predicates';

import type Server from '../Server';
import type HumanInventory from '../inventory/HumanInventory';
import type { StoreActor } from '../entity/data/storeActors';
import type { DamageSource } from '../entity/DamageSource';
import type { Item } from '../item/Item';
import type { InventoryContainer } from '../inventory/EntityInventory';
import type { SlotWatcher } from '../entity/storePlayer';
import { samePlain } from '../world/changelog/PlainData';
import { entityPredicateView, vec3Of } from '../entity/predicateView';
import { lootDamageSource } from '../entity/mobLoot';
import { raiseAdvancement } from './raise';
import type { AdvancementRaiser, RaisingPlayer } from './raise';
import { advancementSubject } from './subject';
import type { AdvancementSubjectPlayer } from './subject';

/**
 * What a trigger reads of the player it is raised for: the view its conditions see, the progress
 * it raises, and the main inventory an `inventory_changed` carries.
 */
export interface AdvancementPlayer extends AdvancementSubjectPlayer, RaisingPlayer {
    getServer(): Server;
    getInventory(): Pick<HumanInventory, 'container'>;
}

/**
 * Whether any loaded criterion is listening for one trigger.
 *
 * Every call site below builds its event out of the player's inventory,
 * equipment, position and attributes, which is work a stack that declares no
 * advancement for the trigger has no use for.
 */
const listening = (player: { getServer(): Server }, trigger: TriggerName): boolean =>
    player.getServer().getContent().advancements.listensFor(trigger);

/** One entity as a trigger condition reads it, equipment included. */
const viewOf = (entity: StoreActor) =>
    entityPredicateView(entity, {
        equipment: entity.getEquipment(),
        tags: entity.getServer().getContent().tags
    });

/** Every slot of a player's main inventory, with an empty slot as undefined. */
const inventoryOf = (player: AdvancementPlayer): readonly (PredicateItemStack | undefined)[] =>
    player
        .getInventory()
        .container('inventory')
        .items()
        .map((held) => held?.asPredicateStack());

/**
 * A player's inventory changed.
 *
 * The single most important trigger in the game: 1914 of the 4045 vanilla
 * criteria use it, and it is how nearly every "get this item" advancement is
 * earned - including the ones a player gets for breaking a block, because Java
 * has no "broke a block" trigger at all. `minecraft:story/mine_stone` is an
 * `inventory_changed` on `#minecraft:stone_tool_materials`.
 *
 * @param changed - What the changed slot holds now, which is what a
 *   single-item criterion is tested against: 1913 of the 1914 take that path.
 *   Null for a slot that was emptied, which only a criterion over the whole
 *   inventory can match, as in Java.
 */
const advancementInventoryChanged = (player: AdvancementPlayer, changed: Item | null): void => {
    raiseAdvancement(player, 'inventory_changed', {
        player: advancementSubject(player),
        inventory: inventoryOf(player),
        ...(changed === null ? {} : { changed: changed.asPredicateStack() })
    });
};

/**
 * The containers of Java's player `Inventory`, whose slot changes raise `inventory_changed`. The
 * cursor, the crafting grid and the ender chest are not in it.
 */
const JAVA_INVENTORY = ['inventory', 'armor', 'offhand'] as const satisfies readonly InventoryContainer[];

/** Whether a container is one of {@link JAVA_INVENTORY}. */
const inJavaInventory = (container: InventoryContainer): container is (typeof JAVA_INVENTORY)[number] =>
    JAVA_INVENTORY.some((name) => name === container);

/**
 * Raises `inventory_changed` for every slot of a player's inventory that a write changes, which
 * is how Java raises it: `ServerPlayer`'s container listener calls it from `slotChanged` for each
 * slot of the player's `Inventory` that differs from what the client was last sent. So a stack
 * taken from a chest or a furnace's output, a creative pick, a pickup, a craft or a command that
 * fills a slot all raise it, and the `recipes/` advancements that unlock a recipe from its
 * ingredient hear every one.
 *
 * The raises wait for the change log's open unit to end, as Java's wait for the menu's next
 * `broadcastChanges`. A slot written twice in one unit raises once, with what it holds at the
 * end, and a unit that is undone raises for what its slots were put back to, which the player
 * holds whether or not they had it before.
 *
 * @javaSee ServerPlayer.containerListener
 * @param player - The player the inventory belongs to.
 * @param afterUnit - Runs work once the unit open in the player's world, if any, has ended, as
 *   `EntityStore.afterUnit` does.
 * @returns The watcher to hand the player's `StorePlayer.watchSlots`.
 */
export const advancementSlotWatcher = (
    player: AdvancementPlayer,
    afterUnit: (work: () => void) => void
): SlotWatcher => {
    const pending = new Map<string, readonly [(typeof JAVA_INVENTORY)[number], number]>();

    const raise = (): void => {
        const slots = [...pending.values()];
        // Cleared before raising, so a reward that writes a slot raises in its own round.
        pending.clear();
        const inventory = player.getInventory();
        for (const [container, slot] of slots)
            advancementInventoryChanged(player, inventory.container(container).get(slot));
    };

    return (container, slot, before, after) => {
        if (!inJavaInventory(container) || samePlain(before, after)) return;
        if (!listening(player, 'inventory_changed')) return;
        const first = pending.size === 0;
        pending.set(`${container}:${slot}`, [container, slot]);
        if (first) afterUnit(raise);
    };
};

/**
 * A player finished a recipe.
 *
 * The result raises `inventory_changed` of its own once it lands in a slot of the inventory,
 * through {@link advancementSlotWatcher}.
 */
export const advancementItemCrafted = (
    player: AdvancementPlayer,
    recipe: string,
    ingredients: readonly Item[]
): void => {
    if (!listening(player, 'recipe_crafted')) return;

    raiseAdvancement(player, 'recipe_crafted', {
        player: advancementSubject(player),
        recipe,
        ingredients: ingredients.map((stack) => stack.asPredicateStack())
    });
};

/**
 * Something died.
 *
 * Raised from both sides, which is Java's arrangement: the killer's
 * `player_killed_entity` and the victim's `entity_killed_player` are two
 * different triggers over the same event, and a player killed by a player
 * raises both.
 *
 * @param raise - What raises each trigger. The events are built in this call, so a caller that
 *   holds the raises back still raises what the two entities were at the kill.
 */
export const advancementKill = (
    victim: StoreActor,
    source: DamageSource,
    raise: AdvancementRaiser = raiseAdvancement
): void => {
    const killer = source.attacker;
    const killingPlayer = killer && listeningPlayer(killer, 'player_killed_entity');

    if (killingPlayer) {
        raise(killingPlayer, 'player_killed_entity', {
            player: advancementSubject(killingPlayer),
            entity: viewOf(victim),
            damageSource: damageSourceView(victim, source)
        });
    }

    // Only with a killer, which is Java's own condition: `entity_killed_player`
    // names the entity that did it, and falling into a hole names nobody.
    const killedPlayer = killer && listeningPlayer(victim, 'entity_killed_player');
    if (killedPlayer) {
        raise(killedPlayer, 'entity_killed_player', {
            player: advancementSubject(killedPlayer),
            entity: viewOf(killer),
            damageSource: damageSourceView(victim, source)
        });
    }
};

/**
 * A blow landed, from both sides.
 *
 * `dealt` is before armor and `taken` after, which is the pair Java's
 * `DamagePredicate` compares - the two are different numbers and a criterion
 * may name either.
 *
 * @param raise - What raises each trigger, as {@link advancementKill} takes it.
 */
export const advancementDamage = (
    victim: StoreActor,
    source: DamageSource,
    dealt: number,
    taken: number,
    blocked: boolean,
    raise: AdvancementRaiser = raiseAdvancement
): void => {
    const attacker = source.attacker;
    const hurtingPlayer = attacker && listeningPlayer(attacker, 'player_hurt_entity');

    if (hurtingPlayer) {
        raise(hurtingPlayer, 'player_hurt_entity', {
            player: advancementSubject(hurtingPlayer),
            entity: viewOf(victim),
            damageSource: damageSourceView(victim, source),
            dealt,
            taken,
            blocked
        });
    }

    const hurtPlayer = listeningPlayer(victim, 'entity_hurt_player');
    if (hurtPlayer) {
        raise(hurtPlayer, 'entity_hurt_player', {
            player: advancementSubject(hurtPlayer),
            damageSource: damageSourceView(victim, source),
            dealt,
            taken,
            blocked
        });
    }
};

/** What a player did with an item against a block, which is also how a placement is reported. */
export interface BlockUseEvent {
    readonly origin: Vec3;
    /** The block that ended up there for a placement, or the one clicked for a use. */
    readonly block: string;
    /** What was in hand. */
    readonly tool: Item;
}

/**
 * A player placed a block.
 *
 * The `location` field of this trigger evaluates in Java's
 * `advancement_location` key set, so the block state and the tool both reach
 * the conditions. The state goes out under its Bedrock identifier, which is
 * the same string as Java's for the great majority of blocks and is not for
 * the handful the two editions name differently; translating the other way is
 * not something `@jsprismarine/mapping` does.
 */
export const advancementPlacedBlock = (player: AdvancementPlayer, event: BlockUseEvent): void => {
    if (!listening(player, 'placed_block')) return;

    raiseAdvancement(player, 'placed_block', {
        player: advancementSubject(player),
        origin: event.origin,
        blockState: { name: event.block },
        tool: event.tool.asPredicateStack()
    });
};

/**
 * A player finished eating or drinking something.
 *
 * The whole of `husbandry/root`, whose single criterion is a `consume_item`
 * with no item condition at all - so the first thing a player eats opens that
 * branch of the tree.
 */
export const advancementConsumedItem = (player: AdvancementPlayer, item: Item): void => {
    if (!listening(player, 'consume_item')) return;

    raiseAdvancement(player, 'consume_item', {
        player: advancementSubject(player),
        item: item.asPredicateStack()
    });
};

/**
 * A tool lost or regained durability.
 *
 * @param remaining - Durability left after the change, which is what the
 *   `durability` condition compares.
 * @param delta - Durability lost, negative for a repair, which is Java's sign
 *   convention for the field of the same name.
 */
export const advancementDurabilityChanged = (
    player: AdvancementPlayer,
    item: Item,
    remaining: number,
    delta: number
): void => {
    if (!listening(player, 'item_durability_changed')) return;

    raiseAdvancement(player, 'item_durability_changed', {
        player: advancementSubject(player),
        item: item.asPredicateStack(),
        durability: remaining,
        delta
    });
};

/**
 * A player right-clicked a block and the block took the click.
 *
 * Two triggers over one event, which is Java's arrangement: `any_block_use`
 * fires for every interaction with a block and `default_block_use` only when
 * the block's own use ran, as opposed to the item in hand acting on it. Both
 * evaluate their conditions in the `block_use` parameter set, which carries
 * the position and the block state and not the tool.
 *
 * @param defaultUse - Whether the block's own behavior consumed the click.
 */
export const advancementBlockUsed = (
    player: AdvancementPlayer,
    event: Omit<BlockUseEvent, 'tool'>,
    defaultUse: boolean
): void => {
    const any = listening(player, 'any_block_use');
    const byDefault = defaultUse && listening(player, 'default_block_use');
    if (!any && !byDefault) return;

    const raised = { player: advancementSubject(player), origin: event.origin, blockState: { name: event.block } };
    if (any) raiseAdvancement(player, 'any_block_use', raised);
    if (byDefault) raiseAdvancement(player, 'default_block_use', raised);
};

/**
 * A player used the item in hand against a block.
 *
 * The same `advancement_location` key set as `placed_block`, so the tool
 * reaches the conditions - which is the difference between this and
 * {@link advancementBlockUsed}, and the reason Java keeps them apart.
 */
export const advancementItemUsedOnBlock = (player: AdvancementPlayer, event: BlockUseEvent): void => {
    if (!listening(player, 'item_used_on_block')) return;

    raiseAdvancement(player, 'item_used_on_block', {
        player: advancementSubject(player),
        origin: event.origin,
        blockState: { name: event.block },
        tool: event.tool.asPredicateStack()
    });
};

/** An enchanting table gave a player an enchanted item, with what it cost. */
export const advancementEnchantedItem = (player: AdvancementPlayer, item: Item, levels: number): void => {
    if (!listening(player, 'enchanted_item')) return;

    raiseAdvancement(player, 'enchanted_item', {
        player: advancementSubject(player),
        item: item.asPredicateStack(),
        levels
    });
};

/** A player took a brewed potion out of a brewing stand's bottle slot. */
export const advancementBrewedPotion = (player: AdvancementPlayer, potion: Item): void => {
    if (!listening(player, 'brewed_potion')) return;

    raiseAdvancement(player, 'brewed_potion', {
        player: advancementSubject(player),
        potion: potion.asPredicateStack()
    });
};

/**
 * A player picked a dropped stack up off the ground. The slots it landed in raise
 * `inventory_changed` through {@link advancementSlotWatcher}.
 */
export const advancementPickedUpItem = (player: AdvancementPlayer, item: Item, thrower?: StoreActor): void => {
    if (!listening(player, 'thrown_item_picked_up_by_player')) return;

    raiseAdvancement(player, 'thrown_item_picked_up_by_player', {
        player: advancementSubject(player),
        item: item.asPredicateStack(),
        ...(thrower === undefined ? {} : { entity: viewOf(thrower) })
    });
};

/**
 * A player's periodic check, which is how the 67 `location` criteria are
 * earned.
 *
 * Java runs this every 20 ticks for every player, and `tick` with it; the
 * location conditions are about where the player is standing rather than
 * about anything that happened, so there is nothing else to hang them on.
 */
export const advancementPlayerTick = (player: AdvancementPlayer): void => {
    const location = listening(player, 'location');
    const tick = listening(player, 'tick');
    if (!location && !tick) return;

    const subject = advancementSubject(player);
    if (location) raiseAdvancement(player, 'location', { player: subject });
    if (tick) raiseAdvancement(player, 'tick', { player: subject });
};

/** A player moved between dimensions. */
export const advancementChangedDimension = (player: AdvancementPlayer, from: string, to: string): void => {
    if (from === to || !listening(player, 'changed_dimension')) return;

    raiseAdvancement(player, 'changed_dimension', { player: advancementSubject(player), from, to });
};

/**
 * A player got on a vehicle, as Java's `ServerPlayer.startRiding` raises `started_riding`.
 *
 * @javaSee ServerPlayer.startRiding
 */
export const advancementStartedRiding = (player: AdvancementPlayer): void => {
    if (!listening(player, 'started_riding')) return;

    raiseAdvancement(player, 'started_riding', { player: advancementSubject(player) });
};

/**
 * A player's vehicle is in lava, which it entered at `start`, as Java's
 * `ServerPlayer.trackEnteredOrExitedLavaOnVehicle` raises `ride_entity_in_lava` each tick after
 * the first.
 *
 * @javaSee ServerPlayer.trackEnteredOrExitedLavaOnVehicle
 */
export const advancementRodeInLava = (player: AdvancementPlayer, start: Vec3): void => {
    if (!listening(player, 'ride_entity_in_lava')) return;

    raiseAdvancement(player, 'ride_entity_in_lava', { player: advancementSubject(player), startPosition: start });
};

/**
 * The player an entity is, when an advancement listens for the trigger, or undefined for any
 * other entity. Tested by type rather than by class, which would import the class into a module
 * it loops through, and then found through its session by entity id, because a blow and a death
 * name the player's entity, not the player.
 */
const listeningPlayer = (entity: StoreActor, trigger: TriggerName): AdvancementPlayer | undefined =>
    entity.getType() === 'minecraft:player' && listening(entity, trigger)
        ? entity.getWorld().viewerOf(entity.getRuntimeId())
        : undefined;

/**
 * The blow as the damage source conditions read it.
 *
 * The real type and its tags come from the content build, because `lootDamageSource`
 * is what resolves a `DamageCause` into a Java damage type and looks its
 * `damage_type` tags up. A cause the stack declares no damage type for falls
 * back to the catch-all, which keeps the required `damage_source` parameter
 * present rather than absent, and that is the difference between a condition
 * reporting and a condition failing.
 */
const damageSourceView = (victim: StoreActor, source: DamageSource) => {
    return (
        lootDamageSource(victim.getServer().getContent(), source) ?? {
            type: 'minecraft:generic',
            tags: [],
            position: vec3Of(victim.getPosition())
        }
    );
};
