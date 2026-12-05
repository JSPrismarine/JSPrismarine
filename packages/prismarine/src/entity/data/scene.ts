/**
 * What the three AI projections read back out of the runtime.
 *
 * `EntityRuntime` implements this; `goalWorld.ts` and `brainWorld.ts` take it.
 * It exists so the projections can be written and tested without the runtime,
 * and so the dependency runs one way: the runtime knows the projections, the
 * projections know only this.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import type {
    BlockQuery,
    GoalBlock,
    GoalItem,
    GoalItemCraft,
    GoalMob,
    GoalPickupOptions,
    NavigationView
} from '@jsprismarine/entity-goals';

import type { ServerContent } from '../../content/ServerContent';
import type { DataEntity, MobBody } from './DataEntity';
import type { EntityHostFacts, EntityWorldFacts } from './host';
import type { VillagerRaidEffect, VillagerRaidState, VillagerTask } from '@jsprismarine/entity-brains';

/** How an entity came to exist, which decides the spawn event it runs. */
export interface SpawnOptions {
    /** The event to run instead of the built-in one for the cause. */
    readonly event?: string;
    /** `born` for breeding, `transformed` for a transformation, `primed` for TNT. */
    readonly cause?: 'spawned' | 'born' | 'transformed' | 'primed';
    /** The pool whose cap the spawn counts against, when a spawn rule produced it. */
    readonly pool?: string;
    /**
     * Which way the entity faces, in degrees, for a caller that knows.
     *
     * Applied before the spawn event runs, so the body a client is first sent
     * already faces the right way. A spawn rule names no rotation and gets 0,
     * which is what every mob the spawner places has always had.
     */
    readonly yaw?: number;
    readonly pitch?: number;
    /** The entity responsible for this spawn, such as the owner of chained TNT. */
    readonly ownerId?: number;
    /** The block an end crystal's beam points at, or absent for no beam. */
    readonly beamTarget?: EntityPosition;
    /** Whether an end crystal draws its base plate; absent keeps the client default, true. */
    readonly showBottom?: boolean;
    /** Whether the entity refuses all damage, as the respawn sequence's crystals do. */
    readonly invulnerable?: boolean;
    /** Entity-specific fields supplied by the spawn source, preserved across saves. */
    readonly data?: Readonly<Record<string, unknown>>;
    /**
     * Writes host state onto the entity before it enters the change log, so the state is part of
     * the form it enters with. A dropped stack's contents are written this way.
     */
    readonly prepare?: (entity: DataEntity) => void;
    /**
     * Whether the entity, once its spawn event has run, may enter the world. A refused entity is
     * removed before any client hears of it and the spawn returns nothing.
     */
    readonly admit?: (entity: DataEntity) => boolean;
    /** The entities a bred entity came from, which its inherited components read. */
    readonly parents?: readonly DataEntity[];
}

/** The last blow that landed on an entity, as {@link EntityScene.lastDamage} reports it. */
export interface LastDamage {
    /** The damage cause, such as `entity_attack`. */
    readonly cause: string;
    /** The Java damage type the blow named, when it named one. */
    readonly damageType?: string;
    /** The runtime id of the entity that caused the blow, when one did. */
    readonly attacker?: number;
}

/** The runtime as the AI projections read it. */
export interface EntityScene {
    readonly world: EntityWorldFacts;
    readonly host: EntityHostFacts;
    /** The built content, read back lazily because the adapter exists before the content does. */
    content(): ServerContent;
    /** Every live entity, in spawn order, walked in place. */
    entities(): Generator<DataEntity, void, undefined>;
    /**
     * Every live entity within a radius of a position, unsorted.
     *
     * `families` narrows the candidates to entities whose data-driven family
     * list intersects the hint, without excluding any possible match.
     */
    near(center: EntityPosition, radius: number, families?: readonly string[]): readonly DataEntity[];
    /** Every entity whose collision box intersects the given AABB, in spawn order. */
    inBox(min: EntityPosition, max: EntityPosition): readonly DataEntity[];
    byId(id: number): DataEntity | undefined;
    spawn(identifier: string, at: EntityPosition, options?: SpawnOptions): DataEntity | undefined;
    remove(id: number, reason: string): void;
    /** The blocks as the path finder reads them. */
    navigation(): NavigationView;
    /** Whether a solid block lies between two eye positions. */
    hasLineOfSight(from: EntityPosition, to: EntityPosition): boolean;
    /**
     * One entity or player, by runtime id, as a goal sees it.
     *
     * The two live in different indexes, so this is the one place that looks
     * in both: a damager, an owner or a rider is a runtime id and the goal
     * does not care which index answered.
     */
    mobById(id: number): GoalMob | undefined;
    /** The blows an entity or a player remembers dealing and taking, which its goal mob answers. */
    combatOf(id: number): Pick<GoalMob, 'lastHurt' | 'lastHurtBy'>;
    /**
     * Java's `LivingEntity::wasHurtRecently`: whether a blow took health from the entity in the
     * last 10 ticks, while Java's `hurtTime` counts down from `hurtDuration`.
     */
    wasHurtRecently(entity: DataEntity): boolean;
    /**
     * Java's `LivingEntity::getLastDamageSource`: the last blow that landed on the entity, for 40
     * ticks after it landed.
     */
    lastDamage(entity: DataEntity): LastDamage | undefined;
    /** Item stacks lying within a radius, nearest first. */
    items(center: EntityPosition, radius: number): readonly GoalItem[];
    /** Blocks matching a query around a position, nearest first and up to its optional limit. */
    blocks(center: EntityPosition, query: BlockQuery): readonly GoalBlock[];
    /** The nearest point of interest of a kind, for the eleven goals that ask. */
    poi(kind: string, center: EntityPosition, radius: number): EntityPosition | undefined;
    /** Deals one entity's melee damage to another, or `damage` in its place. */
    attack(attacker: MobBody, target: GoalMob, damage?: number): void;
    /** Fires one entity's projectile at a mob. */
    shoot(shooter: MobBody, target: GoalMob, projectile: string | undefined): void;
    /** Knocks a mob away from the entity. */
    knockback(source: MobBody, target: GoalMob, horizontal: number, vertical: number): void;
    /**
     * Adds to another mob's velocity, Java's `Entity.push`.
     *
     * @javaSee Entity.push(Lnet/minecraft/world/phys/Vec3;)V
     */
    pushMob(source: MobBody, target: GoalMob, velocity: EntityPosition): void;
    /** Detonates an entity, which is what its `minecraft:explode` component declares. */
    explode(source: MobBody): void;
    /** Puts an entity on a mob as a rider, if the mob has a seat free for it. */
    mount(rider: MobBody, vehicle: GoalMob): void;
    /** Takes an entity off whatever it rides. */
    dismount(rider: MobBody): void;
    /** Throws every rider off an entity. */
    ejectRiders(vehicle: MobBody): void;
    /** Tames a mount for the player whose ride won its temper roll. */
    tameMount(mount: MobBody, player: GoalMob): void;
    /** Angers a mount that threw its rider off, which rears a horse. */
    makeMad(mount: MobBody): void;
    /** What an entity rides, or undefined when it rides nothing. */
    vehicleOf(rider: MobBody): GoalMob | undefined;
    /** The entity holding this one's leash, or undefined when it is not leashed. */
    leashHolderOf(entity: MobBody): GoalMob | undefined;
    /** Who rides an entity, in the order they got on. */
    ridersOf(vehicle: MobBody): readonly GoalMob[];
    /** Puts one of an item in a mob's main hand, or empties the hand for undefined. */
    setHeldItem(body: MobBody, identifier: string | undefined): void;
    /** Takes an item stack lying in the world into an entity's inventory. */
    pickUp(taker: MobBody, item: GoalItem, count?: number, options?: GoalPickupOptions): void;
    /** Whether a mob that picks up by chance may pick up at all, rolled once per mob. */
    canPickUpLoot(taker: MobBody): boolean;
    /** Enchants what a mob holds and wears in some slots through a Java enchantment provider. */
    enchantEquipmentFromProvider(entity: DataEntity, provider: string, slots: readonly string[]): void;
    /** Moves one item from an entity's inventory to another entity. */
    giveItem(giver: MobBody, taker: GoalMob, identifier: string, count?: number): void;
    /** Finds a loaded crafting recipe that converts one item into another. */
    craftInto(
        inputIdentifier: string,
        outputIdentifier: string,
        availableInput: number,
        wantedOutput: number
    ): GoalItemCraft | undefined;
    /** Consumes a prepared recipe's inputs and gives its output to another entity. */
    giveCraftedItem(giver: MobBody, taker: GoalMob, craft: GoalItemCraft): void;
    /** Breaks a block and drops what its loot table rolls. */
    breakBlock(at: EntityPosition): void;
    /** Opens one entity's trade screen for a player. */
    openTrade(trader: MobBody, player: GoalMob): void;
    /** Whether two entities may breed with each other now. */
    canBreedWith(parent: MobBody, mate: GoalMob): boolean;
    /** Produces the offspring of a successful breeding. */
    breedWith(parent: MobBody, mate: GoalMob): void;
    /** Rolls a loot table and drops what it produced. */
    dropLoot(table: string, at: EntityPosition): void;
    /** The block beneath the sniffer's head, or undefined if its body is not indexed. */
    snifferDigPosition(body: MobBody): EntityPosition | undefined;
    /** Rolls and drops the sniffer's seed loot at its head. */
    dropSnifferSeed(body: MobBody): void;
    /** Applies one warden sonic boom to a live entity or host-owned entity. */
    sonicBoom(body: MobBody, targetId: number): void;
    /** The host raid state at a villager's position, when a raid owner is connected. */
    villagerRaidState(body: MobBody): VillagerRaidState | undefined;
    /** Performs a raid effect through the host that owns that world state. */
    villagerRaidEffect(body: MobBody, effect: VillagerRaidEffect): void;
    /** Lays a body down in the bed at `bed`, marking it occupied: whether it lay down. */
    startSleeping(entity: DataEntity, bed: EntityPosition): boolean;
    /** Gets a body out of bed and stands it beside the bed: where it stood up, if it was in one. */
    stopSleeping(entity: DataEntity): EntityPosition | undefined;
    /** Restocks a villager's trades, within the day's allowance. */
    villagerRestock(body: MobBody): void;
    /** Gives a villager a profession, `minecraft:none` for none, and builds its brain again for it. */
    setVillagerProfession(body: MobBody, profession: string): void;
    /** A villager's profession, such as `minecraft:farmer`, or undefined for one with none. */
    villagerProfession(entity: DataEntity): string | undefined;
    /** A villager's trading level and the experience its trades earned it. */
    villagerStanding(body: MobBody): { readonly level: number; readonly experience: number } | undefined;
    /** The Java points of interest of the accepted types near a position. */
    javaPointsOfInterest(
        center: EntityPosition,
        radius: number,
        matches: (type: string) => boolean
    ): readonly { readonly pos: EntityPosition; readonly type: string; readonly hasSpace: boolean }[];
    /** Takes a ticket on a point of interest. */
    claimPoi(pos: EntityPosition, claimant: number): boolean;
    /** Gives a ticket back. */
    releasePoi(pos: EntityPosition, claimant: number): void;
    /** Where a farmer has farming to do. */
    villagerWorkSpot(body: MobBody, task: 'harvest_farmland' | 'use_bonemeal'): EntityPosition | undefined;
    /** Carries out one piece of villager work. */
    villagerTask(body: MobBody, task: VillagerTask, target?: EntityPosition | number): boolean;
    /** Shows a trade in the villager's hand, or empties it. */
    villagerShowTrade(body: MobBody, shown: boolean): void;
    /** Whether a player carries Hero of the Village. */
    isVillageHero(playerId: number): boolean;
    /** Whether two villagers may have a child now. */
    villagerCanBreed(body: MobBody, partnerId: number): boolean;
    /** Fires an entity event on a named subject, which `trigger` with a target does. */
    trigger(source: MobBody, event: string, target: string): void;
    /** Records what the runtime met and could not carry out. */
    report(message: string): void;
}
