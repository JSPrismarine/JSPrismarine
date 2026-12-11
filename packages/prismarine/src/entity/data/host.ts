/**
 * What the data-driven entity runtime reads from the rest of the server.
 *
 * The entity subsystem owns three of the eleven groups of
 * `ServerWorldAdapter`: `entities`, `spawning` and `ai`. It cannot build them
 * out of nothing, because a spawn site is a fact about blocks and a player is
 * not in the entity index, so it takes the groups the other three subsystems
 * own as its input and returns its own three. The assembly step then spreads
 * one over the other.
 *
 * Nothing here is optional with a default. A fact the runtime cannot establish
 * is reported as absent rather than guessed, which is the same rule
 * `src/content/world/notWired.ts` applies at the other seam.
 */
import type { BlockProjectileHitEvent } from '@jsprismarine/blocks';
import type { EntityPosition, FilterEntityView, FilterItemView } from '@jsprismarine/entities';
import type { LevelSoundEvent } from '@jsprismarine/minecraft';
import type { LevelView } from '@jsprismarine/predicates';
import type { VillagerRaidEffect, VillagerRaidState } from '@jsprismarine/entity-brains';
import type { StatusEffectInput } from '../StatusEffect';
import type { PlayerMining } from '../playerComponents';
import type { DeathStage, StepSound } from '../../world/changelog/ChangeEntry';
import type { WorldBorder } from '../../world/WorldBorder';
import type { ShownPlayerEvent } from '../../player/presenter/SessionPresenter';
import type { DataEntity } from './DataEntity';
import type { DamageIntent } from './damagePipeline';
import type { DamageMitigation } from './damageStages';
import type {
    ContentBlockAccess,
    ContentEffectSink,
    ContentEntity,
    ContentItemDrop,
    ContentLevelFacts,
    ContentPosition,
    RandomSource
} from '../../content/world/adapter';

/** A blow that hurt an entity, as its hurt feedback reads it. */
export interface HurtBlow {
    /** The Java damage type it stands for, such as `minecraft:player_attack`. */
    readonly damageType: string;
    /** The runtime id of the entity answerable for it, when there is one. */
    readonly attacker?: number;
    /** The runtime id of the projectile that landed it, when one did. */
    readonly projectile?: number;
    /** Where it came from, which it shoves the entity away from, when it came from somewhere. */
    readonly origin?: EntityPosition;
    /** Whether a living entity is answerable for it, which puts a player in combat. */
    readonly byLiving: boolean;
}

/** One item stack lying in the world, as the pickup goals read it. */
export interface ContentItemEntity {
    /** The runtime id, which is what {@link EntityHostFacts.takeItem} takes. */
    readonly id: number;
    readonly position: ContentPosition;
    readonly item: ContentItemDrop;
    /** Tags, auxiliary data, and components the entity pickup rules read. */
    readonly filterView?: FilterItemView;
    /**
     * Ticks before anything may pick the stack up, Java's `ItemEntity.pickupDelay`. Left out by a
     * host that keeps none, which reads as no delay.
     *
     * @javaSee ItemEntity.pickupDelay
     */
    readonly pickupDelay?: number;
}

/** The groups the blocks, world and network subsystems own, as the entity runtime reads them. */
export interface EntityWorldFacts {
    readonly level: ContentLevelFacts;
    readonly blocks: ContentBlockAccess;
    readonly effects: ContentEffectSink;
    readonly random: RandomSource;
}

/** What a player holds in each hand, by item identifier; an empty hand is left out. */
export interface PlayerHands {
    readonly mainhand?: string;
    readonly offhand?: string;
}

/**
 * The facts about entities that the data-driven index does not hold.
 *
 * Players are the server's, not the runtime's: a player is driven by a
 * network session rather than by a component set, so it never enters the
 * entity index and has to be asked for. Item drops are the item subsystem's
 * for the same reason.
 */
export interface EntityHostFacts {
    /** Every player in the dimension. */
    players(): readonly ContentEntity[];
    /**
     * The world border of the dimension, which hurts a player outside it. Left out, nothing is
     * hurt for standing anywhere.
     */
    worldBorder?(): Pick<WorldBorder, 'damageAt'> | undefined;
    /** One player in the dimension by runtime id, when the host can index players directly. */
    playerById?(id: number): ContentEntity | undefined;
    /** A live player's full entity-filter view, or undefined when the player has left. */
    playerView?(id: number): FilterEntityView | undefined;
    /** Stable identity of a player runtime id, or undefined when it names no player. */
    playerIdentityOf?(id: number): string | undefined;
    /** Current runtime id of a stable player identity, or undefined while that player is offline. */
    playerIdForIdentity?(identity: string): number | undefined;
    /** Drops an item stack as an entity at a position. */
    drop(at: ContentPosition, item: ContentItemDrop): void;
    /**
     * Raises a block's `onBreak` and puts what it yields on the ground.
     *
     * The write is still the caller's: this is the half of a destruction the runtime cannot
     * do itself. Raising the hook is what spills a chest a creeper blew up, and the drops a
     * family makes while it runs have to be told apart from the loot table's own roll,
     * which needs the world those drops go to. `src/world/blockDestroy.ts` is the one place
     * that knows how.
     *
     * Call it before writing over the block, because a family reads the block entity it is
     * about to lose.
     *
     * Left out by a host with no live world behind it, which makes the caller roll the
     * table itself and leave the hook unraised, the way it did before this existed.
     *
     * @param options.dropsBlock - Whether the block yields anything of itself, which is the
     *   `doTileDrops` game rule. It still spills what it was holding either way.
     * @returns True when the host took the drops, so the caller owes nothing more for them.
     */
    destroyBlock?(
        at: ContentPosition,
        options: { explosionRadius?: number; dropsBlock?: boolean; sourceId?: number }
    ): boolean;
    /**
     * Every item stack lying in the dimension.
     *
     * Left out by a server whose item entities are not indexed, which makes
     * the pickup goals find nothing rather than find a guess.
     */
    items?(): readonly ContentItemEntity[];
    /**
     * Item stacks whose horizontal positions may be inside a pickup radius.
     *
     * The runtime still applies the exact three-dimensional radius and nearest-first ordering.
     * A live host can use its spatial index here; hosts without one retain {@link items}.
     */
    itemsNear?(center: ContentPosition, radius: number): readonly ContentItemEntity[];
    /**
     * Takes items from one item entity, removing it when the whole stack was taken.
     *
     * @param id - The runtime id of the dropped stack.
     * @param count - The maximum number to take, or all items when omitted.
     * @returns What was taken, or undefined when nothing of that id is lying
     *   there, which is what two mobs reaching for the same stack get.
     */
    takeItem?(id: number, count?: number): ContentItemDrop | undefined;
    /**
     * Gives a dropped stack to a player: the inventory, the take animation and the advancement.
     *
     * @param playerId - The runtime id of the player taking it.
     * @param itemId - The runtime id of the dropped stack, which the take animation names.
     * @param item - The stack.
     * @returns How many of the stack's items did not fit. Left out, nothing is ever taken.
     */
    givePlayerItem?(playerId: number, itemId: number, item: ContentItemDrop): number;
    /**
     * Gives a player one experience orb, Java's `ExperienceOrb.playerTouch`: Mending repairs what
     * it can of the player's gear and the rest of the points are experience. Left out, an orb a
     * player takes is lost.
     *
     * @javaSee ExperienceOrb.playerTouch
     * @param playerId - The runtime id of the player taking it.
     * @param orbId - The runtime id of the orb.
     * @param value - The points one orb is worth.
     */
    takeExperienceOrb?(playerId: number, orbId: number, value: number): void;
    /** Tells clients that a dropped stack now holds `count` items, after a merge or a partial take. */
    itemStackChanged?(itemId: number, count: number): void;
    /** Plays the hiss of a dropped stack that lava burned away, at the point it lay. */
    itemBurnedAway?(itemId: number, at: EntityPosition): void;
    /**
     * The item a store player holds in its main hand, by identifier, or undefined for an empty
     * hand. Left out by a host that keeps no inventory for store players, such as a test's.
     */
    heldItemOf?(playerId: number): string | undefined;
    /**
     * The world as a loot roll reads it, which a trade's `exploration_map` searches for its
     * structure. Left out, or answering undefined, an explorer map trade finds nothing and makes
     * no offer.
     */
    lootLevel?(): LevelView | undefined;
    /**
     * What a store player holds in each hand, by identifier, which the store does not model yet.
     * Left out, or answering undefined, the entity's own equipment stands for it.
     */
    handsOf?(playerId: number): PlayerHands | undefined;
    /**
     * Spends durability of what a store player holds in one hand, as a blocked blow wears a
     * shield. A stack worn through breaks. Left out, the entity's own equipment is worn.
     */
    wearHeldItem?(playerId: number, hand: keyof PlayerHands, amount: number): void;
    /**
     * Uses up one death protection item, a totem of undying, from a store player's main hand or
     * else its off hand, and answers with its `minecraft:death_protection` component. Undefined
     * when neither hand holds one. Left out, a store player's totems save nothing.
     */
    useDeathProtection?(playerId: number): unknown;
    /**
     * Finishes a store player's meal: the item in hand runs `onConsume`, which feeds the player
     * and hands back what the meal leaves. Left out, a finished meal does nothing.
     */
    finishMeal?(playerId: number, item: string): void;
    /**
     * Breaks the block a store player mines for a client that never reports the break, once the
     * player has mined it for long enough, through the input step as the client's own report of
     * the break would. Called every tick of such mining; the break ends it. Left out, such a
     * block never breaks.
     */
    breakMinedBlock?(playerId: number, mining: PlayerMining): void;
    /**
     * Plays a named sound at an exact point, for an entity rather than a block, which
     * `ContentEffectSink.playSound` centers on.
     */
    playSoundAt?(at: ContentPosition, sound: string): void;
    /** Plays a level event at a point, such as the burst of an eye of ender that shatters. */
    levelEvent?(at: ContentPosition, event: number, data: number): void;
    /** Plays a firework rocket's launch where it starts, on its first tick. */
    fireworkLaunched?(id: number, at: ContentPosition): void;
    /** Shows a firework rocket's explosion to the players that see it, before it leaves the world. */
    fireworkExploded?(id: number): void;
    /**
     * Tells a gliding player's client that a firework rocket boosts it for `ticks`; the client
     * flies the boost, as it moves its own player.
     */
    boostGlider?(id: number, ticks: number): void;
    /**
     * Deals damage to something the entity index does not hold.
     *
     * A player is the case that matters: a zombie's `melee_attack` goal names
     * its target by runtime id, and a player's id belongs to the server's own
     * entity list rather than to this index. Left out by a server that cannot
     * route damage, which makes a mob swing and connect with nothing rather
     * than silently pretending it hit.
     *
     * @param id - The runtime id of whatever is being hurt.
     * @param sourceId - The runtime id of the entity answerable for the blow.
     */
    hurt?(id: number, amount: number, cause: string, sourceId: number | undefined, deathMessageOverride?: string): void;
    /** Plays the attack sound for a data-driven entity. */
    attackSound?(id: number): void;
    /**
     * Plays a level sound event as a data-driven entity's own, such as the `ambient` an entity
     * file's `play_sound` names, which a client plays in the entity type's voice. Left out, the
     * name plays as a sound definition.
     * @param id - The entity's runtime id.
     * @param event - The level sound event.
     */
    entitySound?(id: number, event: LevelSoundEvent): void;
    /**
     * Plays a step a walking entity made, which only a Java client is sent: a Bedrock client
     * works the steps out itself, and a player's own client plays its own.
     * @param id - The entity's runtime id.
     * @param sounds - The sounds the step plays.
     */
    entityStep?(id: number, sounds: readonly StepSound[]): void;
    /** Applies a data-defined melee effect to a live entity or player. */
    applyStatusEffect?(id: number, effect: StatusEffectInput): void;
    /** Applies an effect and reports whether its active state changed. */
    applyStatusEffectIfChanged?(id: number, effect: StatusEffectInput): boolean;
    /** Removes one effect from a live entity or player. */
    removeStatusEffect?(id: number, identifier: string): boolean;
    /** Deals damage to an entity with the projectile and its owner preserved as the source. */
    hurtByProjectile?(id: number, amount: number, projectileId: number, ownerId: number | undefined): void;
    /**
     * Sends the hurt animation and entity-attributed sound for one runtime-applied hit.
     * @param id - The data-driven entity's runtime id.
     * @param blow - What hurt it.
     */
    hurtFeedback?(id: number, blow: HurtBlow): void;
    /**
     * Tells a player's client something that happened to the player alone, such as a pufferfish's
     * sting or an elder guardian's curse.
     * @param playerId - The player's runtime id.
     * @param event - What happened.
     */
    playerEvent?(playerId: number, event: ShownPlayerEvent): void;
    /**
     * A falling block came to rest as a block, which the players tracking it are shown at once,
     * before the block change reaches them.
     * @param id - The falling block's runtime id, which is gone by the time it is shown.
     * @param at - The block it became.
     */
    fallingBlockLanded?(id: number, at: ContentPosition): void;
    /**
     * Gets a player out of bed the way anything but morning wakes it, as a blow does: the players
     * that see it watch it get up, its client is put beside the bed, and the count of sleepers
     * is told again.
     * @param id - The player's runtime id.
     * @returns Whether the player's world woke it; a player in no world is left to the runtime.
     */
    wakePlayer?(id: number): boolean;
    /**
     * Puts a player its vehicle let off where the vehicle sets it down, as Java's
     * `ServerPlayer.dismountTo` teleports the player there.
     * @param id - The player's runtime id.
     * @param at - Where the vehicle lets it off.
     */
    riderDismounted?(id: number, at: EntityPosition): void;
    /**
     * A player got on a vehicle.
     * @param id - The player's runtime id.
     */
    playerStartedRiding?(id: number): void;
    /**
     * A player's vehicle is in lava, and has been since `start`, where the player was when the
     * vehicle went in.
     * @param id - The player's runtime id.
     * @param start - Where the player was when its vehicle went into the lava.
     */
    playerRidingInLava?(id: number, start: EntityPosition): void;
    /**
     * Runs the `onStepOn` hook of the block at `at`, which a body's box has just moved into, as
     * Java's `Entity.checkInsideBlocks` calls `entityInside`.
     * @param at - The block's position.
     * @param entity - The body that moved into it.
     * @javaSee Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I
     */
    stepOn?(at: EntityPosition, entity: DataEntity): void;
    /**
     * Runs the `onStepOn` hook of the block at `at`, which a body on the ground stands on, with
     * `standing` set, as Java's `Entity.applyEffectsFromBlocks` calls `Block.stepOn` every tick.
     * @param at - The block's position, 0.2 under the body's feet.
     * @param entity - The body standing on it.
     * @param sneaking - Whether the body steps carefully, a sneaking player.
     * @javaSee Entity.applyEffectsFromBlocks(Ljava/util/List;Z)V
     */
    standOn?(at: EntityPosition, entity: DataEntity, sneaking: boolean): void;
    /**
     * Runs the `onExplosionHit` hook of the block at `at`, which a blast that triggers blocks
     * reached, as Java's `ServerExplosion.interactWithBlocks` does for a wind charge's burst.
     * Left out by a host with no live world, where nothing is triggered.
     * @param at - The block's position.
     * @javaSee ServerExplosion.interactWithBlocks
     */
    explosionHit?(at: ContentPosition): void;
    /**
     * Does a lightning strike's work on the blocks: a fire where the bolt stands and four more
     * round it when `fire` holds, and the lightning rod under it powered.
     * @param at - The block the bolt stands in.
     * @param fire - Whether the strike sets fire, which the runtime decides from the difficulty and
     *   how far fire spreads from a player.
     * @javaSee LightningBolt.spawnFire
     */
    lightningStruck?(at: ContentPosition, fire: boolean): void;
    /**
     * Runs the `onProjectileHit` hook of the block at `at`, which a projectile flew into, as Java's
     * `Projectile.onHitBlock` does. Left out by a host with no live world.
     * @param at - The block's position.
     * @param hit - What the block's rule reads of the projectile.
     * @javaSee Projectile.onHitBlock
     */
    projectileHitBlock?(at: ContentPosition, hit: Omit<BlockProjectileHitEvent, 'block'>): void;
    /**
     * Starts an item cooldown on a player's client, as Java's `ItemCooldowns.addCooldown` reaches
     * it with a cooldown packet. Nothing is sent for a runtime id no client watches as itself.
     * @param id - The player's runtime id.
     * @param category - The Bedrock cooldown category, such as `shield`.
     * @param ticks - How long the cooldown runs.
     * @javaSee ItemCooldowns.addCooldown(Lnet/minecraft/resources/Identifier;I)V
     */
    itemCooldown?(id: number, category: string, ticks: number): void;
    /**
     * Shows a step of a living entity's death to the players that see it: the death animation
     * starting, the body vanishing at its end, or a dead player standing again.
     * @param id - The runtime id of the entity that died, or of the player that came back.
     * @param stage - Which step it is.
     */
    showDeath?(id: number, stage: DeathStage): void;
    /**
     * Announces that an entity's data-defined death hold began, so clients play the long
     * death animation. Only the ender dragon's `minecraft:behavior.dragondeath` starts one.
     * @param id - The data-driven entity's runtime id.
     */
    startDeathAnimation?(id: number): void;
    /** Applies projectile knockback to an entity outside the data-driven index. */
    knockback?(id: number, directionX: number, directionZ: number, strength: number): void;
    /** Hurts an external target, then applies the warden's three-dimensional impulse if it lands. */
    applySonicBoom?(id: number, amount: number, sourceId: number, impulse: ContentPosition): void;
    /** The raid facts at a position, supplied by the world raid owner. */
    villagerRaidStateAt?(at: ContentPosition): VillagerRaidState | undefined;
    /** Performs a world-owned effect requested by a villager raid behavior. */
    villagerRaidEffect?(id: number, effect: VillagerRaidEffect): void;
    /** Whether a named mob event, such as `minecraft:pillager_patrols_event`, is running. */
    mobEventActive(event: string): boolean;
    /**
     * How far a position is from the nearest village border, negative inside
     * it and undefined when no village is near. Left out by a server with no
     * village index, which makes `minecraft:player_in_village_filter` refuse
     * rather than match everywhere.
     */
    villageBorderDistance?(at: ContentPosition): number | undefined;
    /** Whether Java structure spawn data reserves this type at one position. */
    structureSpawnOverrideAt?(identifier: string, at: ContentPosition): boolean | undefined;
    /** What a data-driven entity wears against one blow: armor points, toughness and protection. */
    damageMitigation?(target: DataEntity, intent: DamageIntent): DamageMitigation | undefined;
    /**
     * Whether an enchantment on what a data-driven entity has equipped makes it immune to one
     * blow, as a `damage_immunity` effect declares. Left out, nothing is.
     *
     * @javaSee EnchantmentHelper.isImmuneToDamage
     */
    damageImmunity?(target: DataEntity, intent: DamageIntent): boolean;
    /**
     * Hears every committed blow on a data-driven entity, after its health changed and before a
     * death it caused removes it. The host raises its damage and death events and its advancement
     * triggers from here.
     */
    damageCommitted?(commit: DamageCommit): void;
}

/** One committed blow, as {@link EntityHostFacts.damageCommitted} hears it. */
export interface DamageCommit {
    /** The entity that was hit, still in the store. */
    readonly target: DataEntity;
    /** The intent as the guards left it. */
    readonly intent: DamageIntent;
    /** The blow after the grace period and before armor, which Java's `DamagePredicate` calls dealt. */
    readonly dealt: number;
    /** What came off the health. */
    readonly taken: number;
    /** Whether the blow killed the entity. */
    readonly died: boolean;
}
