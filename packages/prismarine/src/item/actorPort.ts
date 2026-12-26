/**
 * The entity half of the `items` group, over the live player sessions and the live entity index.
 *
 * `contentAdapter.ts` beside this file splits `ItemWorldAction`'s 28 variants in two. A variant
 * whose subject is a place in the world is performed there; a variant whose subject is an entity,
 * an inventory or a screen arrives here, along with queries about
 * the actor and any entity the interaction targeted.
 *
 * What a variant does here is what this server can actually do. The ones it has a system for -
 * eating, a blow, a stack into the inventory, durability, armor, a name tag, dyeing, a teleport,
 * an item cooldown - are performed against that system. The ones whose system this server has not written
 * are reported once per kind and ignored, naming what is missing, because `perform` returns
 * nothing and there is no value to guess; what would be dishonest is reporting success. `supports`
 * says the same thing ahead of time, so a behavior that would spend its item on one of them asks
 * first and keeps the item. The item cooldowns are the one piece of state the port keeps, because
 * `minecraft:use_cooldown` is the only one whose state nothing else on the server holds.
 */
import { duringItemInteraction } from './interactionContext';
import { Vector3 } from '@jsprismarine/math';
import type { MoveMode } from '../player/presenter/SessionPresenter';
import { Gametype, LevelSoundEvent } from '@jsprismarine/minecraft';

import { advancementConsumedItem, advancementDurabilityChanged } from '../advancement/triggers';
import type { AdvancementPlayer } from '../advancement/triggers';
import { mobEquipmentSlotOf } from '../entity/equipment';
import { mobEquipmentAddress } from '../inventory/EntityInventory';
import { itemDropOf, itemOfDrop, storedItem } from '../inventory/persistence';
import { damageCauseOf } from '../entity/DamageCause';
import { DamageSource } from '../entity/DamageSource';
import { normalizeStatusEffectId } from '../entity/StatusEffect';
import { eyePositionAt } from '../entity/playerEyes';
import { Item } from './Item';
import { isRecord } from '../utils/isRecord';
import { blankSavedMap } from '../world/savedMap';
import { itemFromContent } from './itemFromContent';
import { entityFitsIn, eyesInEntityOf, viewHitOf } from './viewQueries';
import type HumanInventory from '../inventory/HumanInventory';
import type { ActorItemAction, ItemActorPort } from './contentAdapter';
import type { ContentEntityAccess, ContentItemDrop, ContentLevelFacts } from '../content/world/adapter';
import type { StoreActor } from '../entity/data/storeActors';
import type { EntityItemInteraction } from '../entity/data/itemInteraction';
import type { ContentTags } from '../content/tags';
import type { ItemStack } from '@jsprismarine/items';
import type {
    AmmoStack,
    BlockPosition,
    EquipmentSlot,
    HolderSet,
    ItemSource,
    ItemWorldActionKind,
    LaunchFireworkAction,
    LaunchProjectileAction,
    SignalAction,
    SourceState
} from '@jsprismarine/item-behaviors';
import type { World } from '../world/World';
import PlayerNameEntityEvent from '../events/player/PlayerNameEntityEvent';

/**
 * What the port reads and changes of a player an action names: the inventory a stack goes into or
 * comes out of, the hunger a meal feeds, and the state a behavior's conditions read.
 */
export interface ItemPlayer extends AdvancementPlayer {
    getInventory(): HumanInventory;
    addFood(food: number, saturation?: number): void;
    isOnGround(): boolean;
    /** Whether the player glides on an elytra, which is what a firework rocket boosts. */
    isGliding(): boolean;
    getFallDistance(): number;
    setPlayerPosition(options: { position: Vector3; type?: MoveMode }): Promise<void>;
    /** Opens a screen for the player, such as a bundle's container. */
    openScreen(screen: string, item: ItemStack): void;
}

/** One taken stack as ammo: its item, and its own components, which a rocket's explosions are. */
const ammoOf = (stack: Item): AmmoStack => {
    const components = stack.getComponents();
    return Object.keys(components).length === 0 ? { id: stack.getName() } : { id: stack.getName(), components };
};

/** The live world whose entities and players this port acts on. */
export type LiveWorld = () => World | undefined;

/** What {@link createItemActorPort} is built over. */
export interface ItemActorPortOptions {
    /** The live world, read at call time, because the content is built before any world loads. */
    readonly world: LiveWorld;
    /** The `entities` group, which is how a stack that does not fit reaches the ground. */
    readonly entities: ContentEntityAccess;
    /** The clock, which is what an item cooldown is measured against. */
    readonly level: ContentLevelFacts;
    /** The name of the level the world belongs to, or undefined for the default level. */
    readonly levelName?: string | undefined;
    /** Starts a projectile in the live entity runtime, or is absent when that runtime is unavailable. */
    readonly launchProjectile?: (action: LaunchProjectileAction, shooter: StoreActor) => boolean;
    /** Attaches a live holder to a leashable data-driven entity. */
    readonly attachLead?: (holder: ItemSource, target: ItemSource) => boolean;
    /** Whether the target is a data-driven entity that accepts a name tag. */
    readonly canNameEntity?: (target: StoreActor) => boolean;
    /** Applies a player's held item to a data-driven entity, when its components accept it. */
    readonly interactWithEntity?: (
        target: StoreActor,
        player: StoreActor,
        itemIdentifier: string,
        heldItem: ContentItemDrop
    ) => EntityItemInteraction;
    /** Names a data-driven entity after its active `minecraft:nameable` component accepts it. */
    readonly nameEntity?: (target: StoreActor, name: string) => boolean;
    /** Whether a data-driven entity accepts the requested dye. */
    readonly canDyeEntity?: (target: StoreActor, color: string) => boolean;
    /** Applies a dye to a data-driven entity. */
    readonly dyeEntity?: (target: StoreActor, color: string) => boolean;
}

/**
 * The port, plus the interaction context and data-driven entity capabilities.
 *
 * `targetOf` answers a question about an interaction that is happening now, so the interaction
 * has to say what it landed on. Scoped to the call rather than stored, so a target cannot outlive
 * the interaction that found it and be read by the next one.
 */
export interface ServerItemActorPort extends ItemActorPort {
    /** Runs a body with one interaction's target recorded, so {@link ItemActorPort.targetOf} answers. */
    duringInteraction<T>(source: ItemSource, target: ItemSource | undefined, body: () => T): T;
    /** Runs the target entity's data-defined item interaction and consumes or replaces its item. */
    interactWithEntity(source: ItemSource): boolean;
    /** Whether a live data-driven entity accepts a name tag. */
    canNameEntity?(target: ItemSource): boolean;
    /** Whether a live data-driven entity accepts the requested dye. */
    canDyeEntity?(target: ItemSource, color: string): boolean;
    /** The nearest structure in a structure tag, through the live world's generator. */
    locate(destination: string, origin: BlockPosition): BlockPosition | undefined;
    /** Whether this server performs an action of the kind, read off the same table `perform` reports from. */
    supports(action: ItemWorldActionKind): boolean;
}

/** How far `EnderEyeItem.use` searches, in chunks: `findNearestMapStructure(..., 100, false)`. */
const EYE_OF_ENDER_SEARCH_RADIUS_CHUNKS = 100;

/**
 * The thrown eye's `random.bow`, as `EnderEyeItem.use` plays it: half volume, and a pitch of
 * `0.4 / (random * 0.4 + 0.8)`, which lands between a third and a half of the bow's own.
 */
const EYE_LAUNCH_VOLUME = 0.5;
const EYE_LAUNCH_PITCH_BASE = 0.4;
const EYE_LAUNCH_PITCH_SPREAD = 0.4;
const EYE_LAUNCH_PITCH_FLOOR = 0.8;

/**
 * The kinds this server has no system for, and what each one needs.
 *
 * One table serves both `perform`, which reports from it, and `supports`, which answers from it,
 * so a kind cannot be refused in one and promised in the other. A kind performed only when an
 * optional runtime is attached is not here: `supports` reads the runtime for those.
 */
const UNWRITTEN_SYSTEMS = {
    'grant-experience': 'a player experience bar',
    'shear-entity': 'the entity components that hold it',
    brush: 'the brush system',
    fishing: 'the fishing system'
} as const satisfies Partial<Record<ActorItemAction['kind'], string>>;

/**
 * Whether the server has not written the system an item action needs, such as fishing, so a
 * behavior that asks for it does nothing.
 */
export const isUnwrittenItemAction = (kind: ItemWorldActionKind): boolean => Object.hasOwn(UNWRITTEN_SYSTEMS, kind);

/** Whether a kind is in {@link UNWRITTEN_SYSTEMS}, narrowing it to the table's keys. */
const isUnwritten = (kind: ItemWorldActionKind): kind is keyof typeof UNWRITTEN_SYSTEMS =>
    Object.hasOwn(UNWRITTEN_SYSTEMS, kind);

/**
 * The armor container slot a `minecraft:equippable` slot name writes into: the one a mob's
 * `head`, `chest`, `legs` or `feet` reads, or undefined for a hand or the body.
 */
const armorIndexOf = (slot: EquipmentSlot): number | undefined => {
    const equipment = mobEquipmentSlotOf(slot);
    const address = equipment === undefined ? undefined : mobEquipmentAddress(equipment);
    return address?.container === 'armor' ? address.slot : undefined;
};

/**
 * The cause for a Java damage type identifier.
 *
 * Uses the server's shared cause resolver, so Java identifiers and Bedrock cause names meet in
 * one mapping. A type this server does not name is generic damage, which is what every unmodeled
 * source already is here.
 */
const causeOf = damageCauseOf;

/** One cooldown, keyed by the entity and the group `minecraft:use_cooldown` names. */
const cooldownKey = (runtimeId: number, group: string): string => `${runtimeId}:${group}`;

/** Whether one effect belongs to a holder set in the current content stack. */
const effectInHolderSet = (effects: HolderSet, identifier: string, tags: ContentTags): boolean =>
    effects.kind === 'entries'
        ? effects.entries.some((entry) => normalizeStatusEffectId(entry) === identifier)
        : tags.includes('mob_effect', effects.tag.includes(':') ? effects.tag : `minecraft:${effects.tag}`, identifier);

/**
 * Whether the point an entity reports is in water.
 *
 * A player reports its eyes rather than its feet, which is what `eyeInWater` asks about, and a
 * player is the only thing on this server that uses an item.
 */
const inWater = (world: World, entity: StoreActor): boolean => {
    const position = entity.getPosition();
    const block = world.loadedBlockAt(
        Math.floor(position.getX()),
        Math.floor(position.getY()),
        Math.floor(position.getZ())
    );

    return block?.name === 'minecraft:water' || block?.name === 'minecraft:flowing_water';
};

/** Builds the port over one live world. */
export const createItemActorPort = (options: ItemActorPortOptions): ServerItemActorPort => {
    const {
        world,
        entities,
        level,
        launchProjectile,
        attachLead,
        canNameEntity,
        interactWithEntity,
        nameEntity,
        canDyeEntity,
        dyeEntity
    } = options;

    /** Game tick each cooldown runs out at. */
    const cooldowns = new Map<string, number>();

    /** What the interaction being performed landed on, by the runtime id of whoever started it. */
    const targets = new Map<number, ItemSource>();

    const entityOf = (source: ItemSource): StoreActor | null => world()?.getActor(BigInt(source.runtimeId)) ?? null;
    /**
     * The player a source names, found through its session in the same world, or undefined for
     * any other entity. This is the one place the port asks for it.
     */
    const playerOf = (source: ItemSource): ItemPlayer | undefined => world()?.viewerOf(BigInt(source.runtimeId));

    const useItemOnEntity = (source: ItemSource): boolean => {
        const player = playerOf(source);
        // The player as an entity, which is what the target's components are handed.
        const actor = entityOf(source);
        const targetSource = targets.get(source.runtimeId);
        const target = targetSource === undefined ? null : entityOf(targetSource);
        if (player === undefined || actor === null || target === null || interactWithEntity === undefined) return false;

        const inventory = player.getInventory();
        const held = inventory.equipment('mainhand');
        let itemIdentifier: string;
        let heldItem: ContentItemDrop;
        if (held === null) {
            itemIdentifier = 'minecraft:air';
            heldItem = { identifier: itemIdentifier, count: 0 };
        } else {
            const stored = storedItem(held);
            if (stored === null) return false;
            itemIdentifier = held.getName();
            heldItem = itemDropOf(stored);
        }
        const outcome = interactWithEntity(target, actor, itemIdentifier, heldItem);
        // A refusal leaves the item in hand but still spends the click, so a wild horse that
        // refused a saddle is not boarded by the same click.
        if (!outcome.accepted) return outcome.refused === true;

        for (const drop of outcome.addedItems ?? []) giveDrop(source, drop);

        if (outcome.takenItem !== undefined) {
            const takenItem = itemOfDrop(outcome.takenItem, player.getServer().getContent());
            if (takenItem !== null) {
                inventory.setEquipment('mainhand', takenItem);
            } else {
                const position = player.getPosition();
                if (position !== undefined)
                    entities.drop(
                        {
                            x: Math.floor(position.getX()),
                            y: Math.floor(position.getY()),
                            z: Math.floor(position.getZ())
                        },
                        outcome.takenItem
                    );
            }
            return true;
        }
        if (held === null) return true;

        let resultItem: Item | undefined;
        if (outcome.resultItem !== undefined) {
            const item = itemFromContent(outcome.resultItem, player.getServer().getContent());
            if (item === null) return false;
            resultItem = outcome.resultItemData === undefined ? item : item.withMeta(outcome.resultItemData);
        }

        if (player.gamemode === Gametype.CREATIVE) {
            const alreadyHasResult =
                resultItem !== undefined &&
                inventory
                    .container('inventory')
                    .stacks()
                    .some(
                        (stack) => stack.getName() === resultItem.getName() && stack.getMeta() === resultItem.getMeta()
                    );
            if (resultItem !== undefined && !alreadyHasResult) {
                inventory.container('inventory').add(resultItem.withCount(1));
            }
            return true;
        }

        // Spent before the count is written, which resizes the worn copy now in the hand, so writing
        // the count back does not undo the wear.
        if (outcome.hurtItem !== undefined && outcome.hurtItem > 0 && held.getMaxDurability() > 0) {
            const broke = held.getDurability() <= outcome.hurtItem;
            spend(source, outcome.hurtItem, broke);
            if (broke) return true;
        }

        if (outcome.consumeItem === false) return true;

        if (resultItem !== undefined) {
            const replacement = resultItem.withCount(1);
            if (held.getAmount() === 1) inventory.setEquipment('mainhand', replacement);
            else {
                inventory.setEquipmentCount('mainhand', held.getAmount() - 1);
                const leftOver = inventory.container('inventory').add(replacement);
                const position = player.getPosition();
                if (leftOver > 0 && position !== undefined) {
                    entities.drop(
                        {
                            x: Math.floor(position.getX()),
                            y: Math.floor(position.getY()),
                            z: Math.floor(position.getZ())
                        },
                        { identifier: resultItem.getName(), count: leftOver }
                    );
                }
            }
        } else {
            inventory.setEquipmentCount('mainhand', held.getAmount() - 1);
        }
        return true;
    };

    /** What is reported for a system this server has not written, once per kind. */
    const reported = new Set<string>();
    const missing = (action: ActorItemAction, system: string): void => {
        if (reported.has(action.kind)) return;
        reported.add(action.kind);

        world()?.getServer().getLogger().debug(`an item behavior asked for ${action.kind}, which needs ${system}`);
    };

    /** The server's own item for a stack an item behavior built, or null when nothing has it. */
    const itemOf = (stack: ItemStack): Item | null => {
        const loaded = world();
        if (loaded === undefined) return null;

        const content = loaded.getServer().getContent();
        const registered = itemFromContent(stack.identifier, content);
        if (registered === null) return null;

        return new Item({
            name: registered.getName(),
            meta: registered.getMeta(),
            count: stack.count,
            content
        });
    };

    const give = (source: ItemSource, stack: ItemStack): void => {
        const entity = entityOf(source);
        const item = itemOf(stack);
        if (item === null) return;

        const position = entity?.getPosition();
        const player = playerOf(source);
        if (player === undefined) {
            if (position === undefined) return;
            entities.drop(
                { x: Math.floor(position.getX()), y: Math.floor(position.getY()), z: Math.floor(position.getZ()) },
                { identifier: stack.identifier, count: stack.count }
            );
            return;
        }

        // What would not fit goes on the ground, which is what vanilla does with a full
        // inventory, and `add` reports how many of them that is.
        const leftOver = player.getInventory().container('inventory').add(item);
        if (leftOver > 0 && position !== undefined) {
            entities.drop(
                { x: Math.floor(position.getX()), y: Math.floor(position.getY()), z: Math.floor(position.getZ()) },
                { identifier: stack.identifier, count: leftOver }
            );
        }
    };

    /** Adds a loot drop to a player's inventory, dropping any overflow at their feet. */
    const giveDrop = (source: ItemSource, drop: ContentItemDrop): void => {
        const entity = playerOf(source);
        if (entity === undefined) return;

        const item = itemOfDrop(drop, entity.getServer().getContent());
        if (item === null) return;

        const position = entity.getPosition();
        const leftOver = entity.getInventory().container('inventory').add(item);
        if (leftOver > 0 && position !== undefined) {
            entities.drop(
                { x: Math.floor(position.getX()), y: Math.floor(position.getY()), z: Math.floor(position.getZ()) },
                { ...drop, count: leftOver }
            );
        }
    };

    /**
     * Wears one of the held item in an armor slot, as Java's `Equippable.swapWithEquipmentSlot`
     * does.
     *
     * One of the held stack moves, so its durability, enchantments and name go with it. What the
     * slot held goes to the hand when the hand empties, and to the inventory when it does not. A
     * creative hand keeps its item unless the swap hands it the worn one.
     *
     * @javaSource Equippable.swapWithEquipmentSlot
     */
    const swapFromHand = (entity: ItemPlayer, index: number): boolean => {
        const inventory = entity.getInventory();
        const held = inventory.equipment('mainhand');
        if (held === null) return false;

        const armor = inventory.container('armor');
        const worn = armor.get(index);
        const creative = entity.gamemode === Gametype.CREATIVE;
        const count = held.getAmount();

        // The worn piece is the hand's own stack only when the hand gives all of it up. Otherwise it
        // is a new stack, which must not share the hand's stack network id.
        const piece = held.withCount(1);
        if (count > 1 || (creative && worn === null)) piece.stackNetworkId = 0;
        armor.set(index, piece);

        if (count <= 1) {
            if (worn !== null) inventory.setEquipment('mainhand', worn);
            else if (!creative) inventory.setEquipment('mainhand', null);
            return true;
        }

        if (!creative) inventory.setEquipmentCount('mainhand', count - 1);
        if (worn === null) return true;

        const leftOver = inventory.container('inventory').add(worn);
        const position = entity.getPosition();
        const stored = storedItem(worn.withCount(leftOver));
        if (stored !== null && position !== undefined) {
            entities.drop(
                { x: Math.floor(position.getX()), y: Math.floor(position.getY()), z: Math.floor(position.getZ()) },
                itemDropOf(stored)
            );
        }
        return true;
    };

    const equip = (source: ItemSource, slot: EquipmentSlot, stack: ItemStack, fromHand: boolean): boolean => {
        const entity = playerOf(source);
        if (entity === undefined) return false;

        const armorIndex = armorIndexOf(slot);
        if (fromHand && armorIndex !== undefined) return swapFromHand(entity, armorIndex);

        const item = itemOf(stack);
        if (item === null) return false;

        const inventory = entity.getInventory();

        if (slot === 'offhand') return inventory.setEquipment('offhand', item);
        if (slot === 'hand' || slot === 'mainhand') return inventory.setEquipment('mainhand', item);
        if (armorIndex === undefined) return false;

        return inventory.container('armor').set(armorIndex, item);
    };

    /**
     * Spends durability on whatever the source is holding.
     *
     * The amount is already through `spendDurability`, so Unbreaking and an item with no
     * `minecraft:max_damage` are accounted for. A stack the hit finished off is cleared, which is
     * what `broke` says happened.
     */
    const spend = (source: ItemSource, amount: number, broke: boolean): void => {
        const entity = playerOf(source);
        if (entity === undefined) return;

        const inventory = entity.getInventory();
        const held = inventory.equipment('mainhand');
        if (held === null) return;
        // A worn copy written into the hand, so the change log hears the slot change.
        const worn = held.withDurability(Math.max(0, held.durability - amount));

        // A tool that broke leaves the hand empty.
        inventory.setEquipment('mainhand', broke ? null : worn);

        const actor = broke ? entityOf(source) : null;
        if (actor !== null) world()?.showItemBreak(actor, held.getName());

        // After the write, so what the trigger reports is the stack as it now
        // stands rather than as it stood before the hit.
        advancementDurabilityChanged(entity, worn, worn.durability, amount);
    };

    /**
     * Makes a map of the area the player stands in, Java's `EmptyMapItem.use`: a blank map at
     * zoom 0 centered on the grid cell of the player's block, which tracks its holders.
     *
     * The last empty map in the hand becomes the filled map, as Java's `heldItemTransformedTo`
     * does; the behavior's write of the spent stack back to the hand then finds no empty map
     * there and leaves it. Otherwise the map goes into the inventory, or on the ground when there
     * is no room.
     *
     * @javaSource EmptyMapItem.use
     */
    const createMap = (source: ItemSource): void => {
        const player = playerOf(source);
        const entity = entityOf(source);
        const loaded = world();
        if (player === undefined || entity === null || loaded === undefined) return;

        const position = entity.getPosition();
        const id = loaded.getLevel().addMap(
            blankSavedMap({
                dimension: loaded.getDimension().id,
                x: Math.floor(position.getX()),
                z: Math.floor(position.getZ()),
                scale: 0
            })
        );
        const map = new Item({
            name: 'minecraft:filled_map',
            count: 1,
            mapId: id,
            content: loaded.getServer().getContent()
        });

        const inventory = player.getInventory();
        const held = inventory.equipment('mainhand');
        const creative = player.gamemode === Gametype.CREATIVE;
        if (!creative && held?.getName() === 'minecraft:empty_map' && held.getAmount() === 1) {
            inventory.setEquipment('mainhand', map);
        } else if (inventory.container('inventory').add(map) > 0) {
            entities.drop(
                { x: Math.floor(position.getX()), y: Math.floor(position.getY()), z: Math.floor(position.getZ()) },
                { identifier: 'minecraft:filled_map', count: 1, mapId: id }
            );
        }
        loaded.playNamedSoundAt(position, 'ui.cartography_table.take_result');
    };

    /**
     * Throws an eye of ender.
     *
     * Java's `EnderEyeItem.use` after the search: the eye starts at `player.getY(0.5)`, half the
     * body up from the feet, is signaled at the point, and the launch sound plays. The sound is
     * named rather than sent as the actor's `LAUNCH`: the client's sound tables have no entry
     * for `eye_of_ender_signal`, so `LAUNCH` resolved to a firework going up. Vanilla Bedrock
     * plays `random.bow` at half volume and a low pitch, Java's `0.4 / (random * 0.4 + 0.8)`,
     * which lands between a third and a half.
     *
     * @javaSource EnderEyeItem.use
     */
    const signal = (action: SignalAction): void => {
        const thrower = entityOf(action.source);
        const loaded = world();
        const item = itemOf(action.item);
        const stack = item === null ? null : storedItem(item);
        if (thrower === null || loaded === undefined || stack === null) return;

        const at = thrower.getPosition();
        const from = { x: at.getX(), y: thrower.getFeetY() + thrower.getBox().height / 2, z: at.getZ() };
        const eye = loaded.dataEntities().runtime.eyesOfEnder.launch(from, action.target, stack);
        if (eye === undefined) return;

        loaded.playNamedSoundAt(new Vector3(from.x, from.y, from.z), 'random.bow', {
            volume: EYE_LAUNCH_VOLUME,
            pitch:
                EYE_LAUNCH_PITCH_BASE /
                (loaded.getServer().getRandom()() * EYE_LAUNCH_PITCH_SPREAD + EYE_LAUNCH_PITCH_FLOOR)
        });
    };

    /**
     * Sets a firework rocket off for whoever used it: from where the action says, or from a
     * glider's feet to ride along with it, as Java's `FireworkRocketEntity` takes its owner's
     * `getX`, `getY` and `getZ`.
     */
    const launchFirework = (action: LaunchFireworkAction): void => {
        const loaded = world();
        if (loaded === undefined) return;
        const user = entityOf(action.source);
        const feet =
            action.attached && user !== null
                ? { x: user.getPosition().getX(), y: user.getFeetY(), z: user.getPosition().getZ() }
                : action.position;
        loaded.dataEntities().runtime.fireworkRockets.launch(feet, {
            fireworks: isRecord(action.fireworks) ? action.fireworks : undefined,
            owner: action.source.runtimeId,
            ...(action.attached ? { attachedTo: action.source.runtimeId } : {})
        });
    };

    const teleportRandomly = (source: ItemSource, radius: number): void => {
        const entity = entityOf(source);
        const loaded = world();
        if (entity === null || loaded === undefined) return;

        const from = entity.getPosition();
        const x = from.getX() + (loaded.getServer().getRandom()() * 2 - 1) * radius;
        const z = from.getZ() + (loaded.getServer().getRandom()() * 2 - 1) * radius;

        // Onto whatever is standing at the column, because dropping a player inside terrain is
        // worse than not teleporting them at all.
        const surface = loaded.getLoadedChunk(Math.floor(x) >> 4, Math.floor(z) >> 4)
            ? loaded
                  .getLoadedChunk(Math.floor(x) >> 4, Math.floor(z) >> 4)!
                  .getHighestBlockAt(Math.floor(x) & 0xf, Math.floor(z) & 0xf)
            : null;
        if (surface === null) return;

        const feet = new Vector3(x + 0.5, surface + 1, z + 0.5);
        // A player's own client is told through its session: replication shows the teleport to
        // everyone else, and a client never told kept its old position and its next move put the
        // player back. A player's position is its eyes.
        const player = playerOf(source);
        if (player !== undefined) {
            void player
                .setPlayerPosition({ position: eyePositionAt(feet), type: 'teleport' })
                .catch((error: unknown) => loaded.getServer().getLogger().error(error));
            return;
        }

        // The entity moves in the store, which shows clients a teleport.
        entity.entity.body.teleportTo({ x: feet.getX(), y: feet.getY(), z: feet.getZ() });
    };

    const perform = (action: ActorItemAction): void => {
        switch (action.kind) {
            case 'feed': {
                const entity = playerOf(action.target);
                if (entity === undefined) return;

                entity.addFood(action.nutrition, action.saturation);

                // The action names the nutrition and not the food, so what was
                // eaten is read out of the hand. `minecraft:consumable` raises
                // this while the stack is still there: the behavior returns the
                // reduced stack to its caller, which writes it back afterwards.
                const eaten = entity.getInventory().equipment('mainhand');
                if (eaten !== null) advancementConsumedItem(entity, eaten);
                return;
            }
            case 'damage-entity': {
                const entity = entityOf(action.target);
                if (entity === null) return;

                const source = DamageSource.of(causeOf(action.damageType));
                // A data-driven entity takes the blow through the entity store's damage pipeline.
                if (entity.getWorld().dataEntities().damageEntity(entity, action.amount, source, 'item') !== undefined)
                    return;
                void entity
                    .damage(action.amount, source)
                    .catch((error: unknown) => world()?.getServer().getLogger().error(error));
                return;
            }
            case 'give-item':
                give(action.source, action.item);
                return;
            case 'equip':
                if (!equip(action.target, action.slot, action.item, action.fromHand === true))
                    missing(action, `an equipment slot for ${action.slot}`);
                return;
            case 'consume-durability':
                spend(action.source, action.amount, action.broke);
                return;
            case 'name-entity': {
                const target = entityOf(action.target);
                if (target === null || nameEntity === undefined) {
                    missing(action, 'a live data-driven nameable entity');
                    return;
                }
                const previousName = target.getName();
                if (!nameEntity(target, action.name)) return;
                const namer = [...targets].find(([, named]) => named.runtimeId === action.target.runtimeId)?.[0];
                const { events } = target.getServer().getKernel();
                if (namer !== undefined && events.hasListeners('playerNameEntity')) {
                    events.post(
                        'playerNameEntity',
                        new PlayerNameEntityEvent(BigInt(namer), target, previousName, action.name)
                    );
                }
                return;
            }
            case 'teleport-randomly':
                teleportRandomly(action.target, action.radius);
                return;
            case 'start-cooldown':
                cooldowns.set(cooldownKey(action.source.runtimeId, action.group), level.gameTime() + action.ticks);
                return;
            case 'launch-firework':
                launchFirework(action);
                return;
            case 'launch-projectile': {
                const shooter = entityOf(action.source);
                if (shooter === null || launchProjectile === undefined || !launchProjectile(action, shooter))
                    missing(action, 'a live data-driven projectile runtime');
                return;
            }
            case 'apply-effects': {
                const target = entityOf(action.target);
                if (target === null) return;
                for (const effect of action.effects) {
                    target.addStatusEffect({
                        id: effect.id,
                        durationTicks: effect.durationTicks,
                        amplifier: effect.amplifier,
                        showParticles: true,
                        showIcon: effect.showIcon
                    });
                }
                return;
            }
            case 'remove-effects': {
                const target = entityOf(action.target);
                if (target === null) return;
                if (action.effects === undefined) {
                    target.clearStatusEffects();
                    return;
                }

                const tags = world()?.getServer().getContent().tags;
                if (tags === undefined) return;
                for (const effect of target.getStatusEffects()) {
                    if (effectInHolderSet(action.effects, effect.id, tags)) target.removeStatusEffect(effect.id);
                }
                return;
            }
            case 'attach-lead': {
                if (attachLead === undefined) {
                    missing(action, 'a live data-driven leash runtime');
                    return;
                }
                if (!attachLead(action.source, action.target)) return;

                const target = entityOf(action.target);
                if (target !== null) target.getWorld().sendActorSound(target, LevelSoundEvent.LEAD_LEASH);
                return;
            }
            case 'dye-entity': {
                const target = entityOf(action.target);
                if (target === null || dyeEntity === undefined) {
                    missing(action, 'a live data-driven dyeable entity');
                    return;
                }
                dyeEntity(target, action.color);
                return;
            }
            case 'signal':
                signal(action);
                return;
            case 'map':
                // An empty map is the only item that asks; a cartography table copies, zooms and
                // locks maps through its screen rather than through an item behavior.
                if (action.operation === 'create') createMap(action.source);
                else missing(action, `a map ${action.operation} outside a cartography table`);
                return;
            case 'blocking':
            case 'disable-shield':
                // The entity runtime decides both on the damage path: a shield is raised while its
                // player sneaks, and an axe disables one only through a blow the shield blocked, as
                // Java's `Player.blockUsingItem` does, not through every blow that lands.
                return;
            case 'grant-experience':
            case 'shear-entity':
            case 'brush':
            case 'fishing':
                return missing(action, UNWRITTEN_SYSTEMS[action.kind]);
            case 'open-screen': {
                const player = playerOf(action.source);
                if (player === undefined) return;
                player.openScreen(action.screen, action.item);
                return;
            }
        }
    };

    /**
     * What `perform` would do with a kind, before it is asked to. The four kinds that need the
     * live entity runtime are performed only when it was attached, which is what the optional
     * members say.
     */
    const supports = (kind: ItemWorldActionKind): boolean => {
        if (isUnwritten(kind)) return false;
        switch (kind) {
            case 'launch-projectile':
                return launchProjectile !== undefined;
            case 'attach-lead':
                return attachLead !== undefined;
            case 'name-entity':
                return nameEntity !== undefined;
            case 'dye-entity':
                return dyeEntity !== undefined;
            default:
                return true;
        }
    };

    return {
        takeAmmo: (source, accepted, keeps, heldOnly = []) => {
            const player = playerOf(source);
            if (player === undefined) return undefined;
            const inventory = player.getInventory();
            const creative = player.gamemode === Gametype.CREATIVE;
            for (const hand of ['offhand', 'mainhand'] as const) {
                const held = inventory.equipment(hand);
                if (held === null || (!accepted.includes(held.getName()) && !heldOnly.includes(held.getName())))
                    continue;
                if (!keeps(held.getName())) {
                    if (held.getAmount() > 1) inventory.setEquipmentCount(hand, held.getAmount() - 1);
                    else inventory.setEquipment(hand, null);
                }
                return ammoOf(held);
            }
            const pack = inventory.container('inventory');
            const items = pack.items();
            for (let slot = 0; slot < items.length; slot++) {
                const stack = items[slot];
                if (stack === null || stack === undefined || !accepted.includes(stack.getName())) continue;
                if (!keeps(stack.getName()))
                    pack.set(slot, stack.getAmount() > 1 ? stack.withCount(stack.getAmount() - 1) : null);
                return ammoOf(stack);
            }
            return creative ? { id: 'minecraft:arrow' } : undefined;
        },
        stateOf: (source): SourceState => {
            const entity = entityOf(source);
            const loaded = world();
            const position = entity?.getPosition();
            const player = playerOf(source);
            const session = loaded?.viewerOf(BigInt(source.runtimeId));
            const now = level.gameTime();

            const waiting: string[] = [];
            for (const [key, expiry] of cooldowns) {
                if (expiry <= now) {
                    cooldowns.delete(key);
                    continue;
                }
                const [runtimeId, group] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
                if (Number(runtimeId) === source.runtimeId) waiting.push(group);
            }

            return {
                position: {
                    x: Math.floor(position?.getX() ?? 0),
                    y: Math.floor(position?.getY() ?? 0),
                    z: Math.floor(position?.getZ() ?? 0)
                },
                creative: player?.gamemode === Gametype.CREATIVE,
                onGround: player?.isOnGround() ?? true,
                eyeInWater: entity !== null && loaded !== undefined ? inWater(loaded, entity) : false,
                // Only a player glides, once the server allowed its glide.
                gliding: player?.isGliding() ?? false,
                // No weather reaches an item's user on this server, so nothing is rained on.
                inWaterOrRain: entity !== null && loaded !== undefined ? inWater(loaded, entity) : false,
                fallDistance: player?.getFallDistance() ?? 0,
                effects: entity?.getStatusEffects().map(({ id, amplifier }) => ({ id, amplifier })) ?? [],
                cooldownGroups: waiting,
                foodLevel: player?.getFood() ?? 20,
                ...(session === undefined ? {} : { yaw: session.getPlayer().yaw })
            };
        },
        targetOf: (source) => targets.get(source.runtimeId),
        boostMount: (source, item) => world()?.dataEntities().runtime.boostMount(source.runtimeId, item) ?? false,
        canNameEntity: (source) => {
            const target = entityOf(source);
            return target !== null && (canNameEntity?.(target) ?? false);
        },
        canDyeEntity: (source, color) => {
            const target = entityOf(source);
            return target !== null && (canDyeEntity?.(target, color) ?? false);
        },
        interactWithEntity: useItemOnEntity,
        // A player wears it as its own equipment. A mob's slots take an item only through its own
        // interaction, which had the item first and turned it down, as a wild horse turns down a
        // saddle: Java's `AbstractHorse.canUseSlot` opens the saddle slot to a tamed adult alone.
        equipOnTarget: (target, slot, item) => playerOf(target) !== undefined && equip(target, slot, item, false),
        // The tag goes to the world as the item spells it. `World.locateStructure` reads a
        // `#tag` by its members off the generator, as `/locate` does, so the vanilla tag finds
        // the stronghold and a tag the generator does not carry finds nothing.
        locate: (destination, origin) => {
            const found = world()?.locateStructure(
                destination,
                { x: origin.x, z: origin.z },
                EYE_OF_ENDER_SEARCH_RADIUS_CHUNKS
            );
            return found === undefined ? undefined : { x: found.x, y: found.y, z: found.z };
        },
        viewHit: (source, fluid) => {
            const loaded = world();
            return loaded === undefined ? undefined : viewHitOf(loaded, source, fluid);
        },
        eyesInEntity: (source) => {
            const loaded = world();
            return loaded !== undefined && eyesInEntityOf(loaded, source);
        },
        entityFits: (identifier, position) => {
            const loaded = world();
            return loaded === undefined || entityFitsIn(loaded, identifier, position);
        },
        supports,
        perform,
        duringInteraction: (source, target, body) => {
            const previous = targets.get(source.runtimeId);
            if (target === undefined) targets.delete(source.runtimeId);
            else targets.set(source.runtimeId, target);

            try {
                // The level beside the dimension: two levels can hold the same dimension, and the
                // item's actions have to land in the one its block writes go to.
                return duringItemInteraction({ dimension: level.dimension, level: options.levelName }, body);
            } finally {
                if (previous === undefined) targets.delete(source.runtimeId);
                else targets.set(source.runtimeId, previous);
            }
        }
    };
};
