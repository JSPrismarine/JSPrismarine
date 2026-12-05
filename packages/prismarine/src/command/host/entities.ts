/**
 * The `entities` group of the server's `CommandHost`.
 *
 * Every verb here either reaches a real subsystem or refuses. The ones that
 * refuse are named in {@link import('../vanillaCommands').UNWIRED_COMMANDS}
 * together with the command they would have served, so a command whose body is
 * one of them is never advertised in the first place and the refusal is only
 * reachable through `/execute`.
 */
import type { EntityCommandHost, EntityRef, Rotation, SelectorFacts, Vector3 } from '@jsprismarine/commands';
import { matchSelector } from '@jsprismarine/commands';
import type { LookTarget } from '@jsprismarine/commands/host';
import { NbtErrors } from '@jsprismarine/errors/nbt';
import { parseSnbtCompound } from '@jsprismarine/nbt/snbt';
import type { NbtCompoundTag } from '@jsprismarine/nbt/tag';
import { mergeCompounds } from '@jsprismarine/nbt/tag';
import { javaEntityTypeToBedrock } from '@jsprismarine/mapping';
import { getGametypeId, getGametypeName } from '@jsprismarine/minecraft';

import type Server from '../../Server';
import { AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { DamageCause } from '../../entity/DamageCause';
import { DamageSource } from '../../entity/DamageSource';
import { damageSourceOfType, hasDamageType } from '../../entity/damageTypes';
import { normalizeStatusEffectId } from '../../entity/StatusEffect';
import type { StoreActor } from '../../entity/data/storeActors';
import type { ExperienceHolder } from '../../entity/Experience';
import { eyePositionAt } from '../../entity/playerEyes';
import { addExperiencePoints, pointsForNextLevel } from '../../entity/Experience';
import type HumanInventory from '../../inventory/HumanInventory';
import type { ItemContainer } from '../../inventory/ItemContainer';
import { itemFromContent } from '../../item/itemFromContent';
import { stemTarget } from '../../world/portal/DimensionTravel';
import type { World } from '../../world/World';
import { isSummonable } from '../vanillaCommands';
import { BORN_EVENT, summonedBabyOf } from './summonedBaby';
import { targetDataAccess } from './targetData';
import type { Scoreboard } from '../../world/Scoreboard';
import type { ShownLookAt } from '../../player/presenter/SessionPresenter';
import { scoreFactOf } from './scoreboard';
import type { CommandPlayer } from './support';
import {
    carryOut,
    dimensionIdOf,
    entityRefOf,
    javaDimensionIdOf,
    splitCommandDimension,
    refuse,
    resolveEntity,
    resolvePlayer,
    resolveTarget,
    unsupported,
    vectorOf,
    worldOf
} from './support';

/**
 * The Java attribute names `/attribute` and `execute store` use, mapped onto
 * the ids this server's `Attributes` allocates.
 *
 * Only the ones this server actually tracks. Java has 40 attributes and the
 * `Attributes` table here has a handful, so an unmapped name answers undefined
 * and the command reports that the entity has no such attribute, which is the
 * truth.
 */
const ATTRIBUTE_IDS: Readonly<Record<string, string>> = {
    'minecraft:max_health': AttributeIds.Health,
    'minecraft:movement_speed': AttributeIds.Movement,
    'minecraft:follow_range': AttributeIds.FollowRange,
    'minecraft:knockback_resistance': AttributeIds.KnockbackResistence,
    'minecraft:attack_damage': AttributeIds.AttackDamage,
    'minecraft:absorption': AttributeIds.Absorption,
    'minecraft:luck': AttributeIds.Luck
};

/**
 * The store's attributes of an entity, where `max_health` is kept: as the maximum of its `health`
 * attribute, written through the store so the change log records it. The legacy table an actor
 * answers for `attributes` is not read for health while the entity is in a store.
 */
const storeAttributesOf = (entity: StoreActor) => entity.entity.instance.attributes;

/**
 * The compound `/summon … <nbt>` names, read as Java reads it.
 *
 * @throws {CommandSyntaxException} When it is not an SNBT compound.
 */
const summonNbtOf = (snbt: string): NbtCompoundTag => {
    try {
        return parseSnbtCompound(snbt);
    } catch (error) {
        if (error instanceof NbtErrors.SnbtSyntax) refuse(error.message);
        throw error;
    }
};

const attributeIdOf = (name: string): string | undefined =>
    ATTRIBUTE_IDS[name.includes(':') ? name : `minecraft:${name}`];

/** The game mode a selector's `gamemode=` compares against, in Mojang's lower-case spelling. */
const gameModeNameOf = (player: CommandPlayer): string => getGametypeName(player.gamemode).toLowerCase();

/**
 * A player's experience as the two attributes Bedrock carries it in.
 *
 * `minecraft:player.level` is a whole number and `minecraft:player.experience`
 * is the bar from 0 to 1, while every rule that grants or spends experience
 * counts points. {@link import('../../entity/Experience')} holds the curve
 * that converts between them.
 */
const experienceOf = (player: CommandPlayer): ExperienceHolder => player.getExperience();

/** What `/xp query` answers, in the unit it was asked in. */
const readExperience = (holder: ExperienceHolder, unit: 'points' | 'levels'): number => {
    const level = Math.max(0, Math.trunc(holder.getLevel()));
    if (unit === 'levels') return level;
    return Math.round(holder.getProgress() * pointsForNextLevel(level));
};

/**
 * The bar fraction `/xp set <n> points` leaves behind.
 *
 * Java clamps it just below full rather than to 1, so setting the points to
 * exactly what the level costs does not promote the player - which is what
 * Java's `ServerPlayer.setExperiencePoints` does with its `(f - 1) / f` ceiling.
 *
 * @javaSource ServerPlayer.setExperiencePoints
 */
const barFractionOf = (level: number, points: number): number => {
    const needed = pointsForNextLevel(Math.max(0, Math.trunc(level)));
    return Math.max(0, Math.min(points / needed, (needed - 1) / needed));
};

/**
 * The type families of one entity, which is what `@e[family=...]` compares.
 *
 * Answered from the store entity's live instance, because a component group added at runtime
 * brings its own `minecraft:type_family` with it and a zombie villager mid-conversion is in
 * different families than the one its file declares.
 */
const familiesOf = (entity: StoreActor): readonly string[] => entity.entity.instance.families();

/**
 * The facts an `EntityRef` does not carry, as far as this server can answer
 * them.
 */
const selectorFacts = (server: Server, scoreboard: () => Scoreboard): Partial<SelectorFacts> => ({
    gameMode: (ref) => {
        const player = resolvePlayer(server, ref);
        return player === undefined ? undefined : gameModeNameOf(player);
    },
    level: (ref) => resolvePlayer(server, ref)?.attributes.getValue(AttributeIds.PlayerLevel),
    score: scoreFactOf(scoreboard),
    tags: (ref) => resolveEntity(server, ref)?.getTags() ?? [],
    families: (ref) => {
        const entity = resolveEntity(server, ref);
        return entity === undefined ? [] : familiesOf(entity);
    }
});

/**
 * Summons an entity through the data-driven runtime, when the world has one.
 *
 * The runtime is the only thing that builds and drives entities through their
 * components, goals, and brain.
 *
 * The typed identifier has to be summonable. The command argument already
 * refuses the others at parse; the host checks again so that a caller that
 * never went through the parser cannot spawn a projectile, or a player with
 * no session behind it. The flag is read before the legacy rename in
 * {@link spawnIdentifierOf}: `villager_v2` is not summonable, but `villager`
 * is, and it is what `/summon villager` spawns.
 *
 * @param typed - The identifier as the command named it, namespaced.
 * @param spawnEvent - The definition event to run in place of `minecraft:entity_spawned`.
 * @returns The summoned entity, or undefined when the loaded pack does not
 *   declare the identifier, does not allow summoning it, or gives it no such spawn event.
 */
const summonDataEntity = (
    world: World,
    typed: string,
    position: Vector3,
    rotation: Rotation,
    name: string | undefined,
    nbt: NbtCompoundTag | undefined,
    spawnEvent: string | undefined
): EntityRef | undefined => {
    const live = world.dataEntities();
    if (live === undefined) return undefined;
    const { registry } = live.runtime.content().entities;
    if (!isSummonable(registry.get(typed))) return undefined;

    const identifier = spawnIdentifierOf(typed);
    const type = registry.get(identifier);
    if (type === undefined) return undefined;
    if (spawnEvent !== undefined && !type.entity.events.has(spawnEvent)) return undefined;

    const baby = nbt === undefined ? undefined : summonedBabyOf(type, nbt);
    const spawned = live.runtime.spawn(
        identifier,
        { x: position.x, y: position.y, z: position.z },
        {
            yaw: rotation.yaw,
            pitch: 0,
            ...(spawnEvent !== undefined ? { event: spawnEvent } : baby === undefined ? {} : { event: BORN_EVENT })
        }
    );
    if (spawned === undefined) return undefined;
    // The born event starts the baby's growth at the pack's full duration; `Age` says how much is
    // left. A pack baby with no `minecraft:ageable`, such as the skeleton horse's, never grows.
    if (typeof baby === 'number' && spawned.instance.hasComponent('minecraft:ageable'))
        spawned.instance.componentState.write('minecraft:ageable', { remaining: baby, paused: false });

    // The runtime showed the spawn while it was still inside `spawn`, so its actor is already
    // there by the time this reads it back.
    const actor = live.actors.actorOf(spawned.id);
    if (actor === undefined) return undefined;

    if (name !== undefined) actor.setName(name);
    return entityRefOf(actor);
};

/**
 * The containers `/clear` empties and its count reads: the main inventory and hotbar, the armor,
 * the off hand and the stack the pointer holds. The ender chest stays out, as it does in Java.
 * @javaSee Inventory.clearOrCountMatchingItems
 * @javaSee ClearInventoryCommands.clearInventory
 * @param inventory - The player's inventory.
 */
const clearableContainers = (inventory: HumanInventory): ItemContainer[] => [
    inventory.container('inventory'),
    inventory.container('armor'),
    inventory.container('offhand'),
    inventory.container('cursor')
];

/**
 * The identifier a typed entity name actually spawns under.
 *
 * Five Bedrock entities kept a legacy identifier when Mojang rewrote their
 * file, and Mojang's own `EntityType` command enum still lists the old
 * spelling: it has `villager` and no `villager_v2`. Typed as-is, `/summon
 * villager` would reach `minecraft:villager`, the pre-1.11 entity the vanilla
 * behavior pack still ships for world compatibility, rather than the villager
 * with the brain, the professions and the trades. The rename sends it to
 * `minecraft:villager_v2`, which is what Bedrock itself spawns.
 *
 * The rename comes from `@jsprismarine/mapping`, which owns the Java to
 * Bedrock identifier seam, rather than from an alias table written here.
 * That is the same source `brainMobFor` reads for the same five renames, so
 * the command and the runtime cannot disagree about which villager they
 * mean. A Bedrock-only identifier such as `minecraft:villager_v2` is not a
 * Java type, so it resolves to `unknown` and is used as typed.
 */
const spawnIdentifierOf = (identifier: string): string => {
    const mapped = javaEntityTypeToBedrock(identifier);
    return mapped.kind === 'mapped' ? mapped.bedrock : identifier;
};

/**
 * Builds the `entities` group.
 *
 * @param server - The live server every verb reads and writes through.
 * @param scoreboard - The scoreboard a selector's `scores=` reads.
 */
export const entityCommandHost = (server: Server, scoreboard: () => Scoreboard): EntityCommandHost => {
    const refsOf = (entities: readonly StoreActor[]): EntityRef[] => entities.map(entityRefOf);

    /**
     * Who a selector may name.
     *
     * A player-only base looks at every player on the server, as Java's
     * `@a` does; anything else looks at the dimension the command is running
     * in, because that is the only place an `@e` can reach.
     */
    const candidatesFor = (base: string, dimension: string): readonly StoreActor[] =>
        base === '@a' || base === '@p' || base === '@r'
            ? server
                  .getSessionManager()
                  .getSessions()
                  .flatMap((session) => session.getActor() ?? [])
            : // Java's `EntitySelector.ENTITY_STILL_ALIVE`: `@e` passes over a mob in its death
              // animation, which is still in the world but no longer alive.
              worldOf(server, dimension)
                  .getActors()
                  .filter((actor) => actor.isAlive() || actor.getMaxHealth() <= 0);

    const applyAttribute = (
        ref: EntityRef,
        attribute: string,
        read: (id: string, entity: StoreActor) => number | undefined
    ) => {
        const id = attributeIdOf(attribute);
        const entity = resolveEntity(server, ref);
        if (id === undefined || entity === undefined) return undefined;
        return read(id, entity);
    };

    return {
        select: (selector, source) =>
            matchSelector(selector, source, {
                candidates: refsOf(candidatesFor(selector.base, source.dimension)),
                facts: selectorFacts(server, scoreboard),
                random: () => server.getRandom()()
            }),

        related: () => unsupported('entity relationship tracking'),

        summon: (type: string, position: Vector3, rotation: Rotation, options): EntityRef | undefined => {
            // Read before anything spawns, so a typo in it summons nothing.
            const nbt = options.nbt === undefined ? undefined : summonNbtOf(options.nbt);

            const typed = type.includes(':') ? type : `minecraft:${type}`;
            const world = worldOf(server, options.dimension ?? 'minecraft:overworld');

            const summoned = summonDataEntity(world, typed, position, rotation, options.name, nbt, options.spawnEvent);
            if (summoned === undefined || nbt === undefined) return summoned;
            // Java loads the tag onto the new entity, as `/data merge entity` would.
            const target = { kind: 'entity', entity: summoned } as const;
            const data = targetDataAccess(server);
            data.write(target, mergeCompounds(data.read(target), nbt));
            return summoned;
        },

        kill: (ref) => {
            const entity = resolveEntity(server, ref);
            if (entity === undefined) return false;

            // An item stack or a painting has no health to take away, so the
            // only way to kill it is to take it out of the world. The cause is
            // the one nothing turns aside: the ender dragon's damage rules
            // refuse a generic attacker-less blow, and `/kill` must not be one.
            // A dead player is on the death screen, not an entity to clear away: taking it out of
            // the store leaves it out when it respawns, and no `@s` finds it again.
            if (!entity.isAlive() && resolvePlayer(server, ref) !== undefined) return false;

            // An entity dies through the store's damage pipeline, and one with no health, such as
            // a boat, leaves the store.
            const live = entity.getWorld().dataEntities();
            if (entity.isAlive()) live.killEntity(entity, DamageSource.of(DamageCause.SelfDestruct), 'command');
            else live.runtime.remove(entity.entity.id, 'body removed');
            return true;
        },

        fireEvent: (ref, event) => {
            const entity = resolveEntity(server, ref);
            const instance = entity?.entity.instance;
            if (instance === undefined || !instance.type.entity.events.has(event)) return false;
            // At once, as Bedrock Dedicated Server's `/event` lands before the command answers.
            instance.fire(event);
            instance.applyQueuedEvents();
            return true;
        },

        damage: (ref, amount, damageType, origin) => {
            const entity = resolveEntity(server, ref);
            if (entity === undefined || !entity.isAlive()) return false;

            // The type is data the loaded packs declare, and its tags decide what the blow
            // bypasses. A bare `/damage` has no source entity: `execute as @p run damage` does
            // not make @p the attacker, as Java does not.
            const content = server.getContent();
            const type = damageType.includes(':') ? damageType : `minecraft:${damageType}`;
            if (!hasDamageType(content, type)) return false;

            const by = origin?.by === undefined ? undefined : resolveEntity(server, origin.by);
            const from = origin?.from === undefined ? undefined : resolveEntity(server, origin.from);
            const source = damageSourceOfType(content, type, {
                ...(by === undefined ? {} : { by }),
                ...(from === undefined ? {} : { from }),
                ...(origin?.at === undefined ? {} : { at: vectorOf(origin.at) })
            });
            entity.getWorld().dataEntities().damageEntity(entity, amount, source, 'command');
            return true;
        },

        teleport: (ref, position, rotation, dimension, facing) => {
            // What a client turns its player toward; the entity it faces, when it is still here.
            const lookOf = ({ position: at, from, entity: faced }: LookTarget): ShownLookAt => {
                const runtimeId = faced === undefined ? undefined : resolveEntity(server, faced.ref)?.getRuntimeId();
                return {
                    from,
                    at: { x: at.x, y: at.y, z: at.z },
                    ...(faced === undefined || runtimeId === undefined
                        ? {}
                        : { entity: { runtimeId, anchor: faced.anchor } })
                };
            };
            const entity = resolveEntity(server, ref);
            if (entity === undefined) return false;
            const target = resolveTarget(server, ref);

            // A thunk rather than a promise: `setPosition` starts the moment it is
            // called, and a cross-dimension move has to know its destination first.
            //
            // The coordinates are feet, as Java reads them. A player's position is their
            // eyes, so it is raised here the way `changeWorld` raises its arrival; every
            // other entity's position is already its feet.
            const move = async () => {
                if (target !== undefined) {
                    await target.player.setPlayerPosition({
                        position: eyePositionAt(vectorOf(position)),
                        type: 'teleport',
                        yaw: rotation.yaw,
                        pitch: rotation.pitch,
                        headYaw: rotation.yaw
                    });
                    // Java's `LookAt.perform` turns a player after its teleport, and tells its client.
                    if (facing !== undefined) await target.session.presenter.showLookAt(lookOf(facing));
                    return;
                }

                // Any other entity moves in the store, and clients are shown a teleport.
                const driven = entity.entity;
                driven.body.yaw = rotation.yaw;
                driven.body.pitch = rotation.pitch;
                driven.body.teleportTo({ x: position.x, y: position.y, z: position.z });
            };

            // Only a player can change world here; any other entity's move keeps
            // the world it is in, which is why `/tp` across dimensions is a
            // player-only move on this server. The move is a message the next input
            // step carries out, so the command waits for nothing: the destination is
            // built outside every tick if the level has its stem and nobody has entered
            // it yet, and the player arrives at the requested position in one move
            // rather than at the world's spawn and then at the position.
            if (target !== undefined && dimensionIdOf(target.player.getWorld()) !== javaDimensionIdOf(dimension)) {
                const named = splitCommandDimension(dimension);
                const stem = server.getWorldManager().stemFor(named.dimension, named.level);
                if (stem === undefined) refuse(`This level has no ${dimension} dimension`);
                const landed = server.getDimensionTravel().moveTo(
                    target.session,
                    stemTarget(stem.level, stem.stemId, {
                        position: vectorOf(position),
                        yaw: rotation.yaw,
                        pitch: rotation.pitch
                    })
                );
                // The command waits for nothing, so the player hears of a move that was dropped,
                // such as one into a world that could not be built.
                void landed.then((moved) => {
                    if (moved && facing !== undefined)
                        target.session.released(target.session.presenter.showLookAt(lookOf(facing)));
                    if (moved || !target.session.isConnected()) return;
                    target.session.released(target.session.sendMessage(`§cCould not move you to ${dimension}`));
                });
                return true;
            }

            return carryOut(move(), true);
        },

        ride: (riderRef, vehicleRef) => {
            const rider = resolveEntity(server, riderRef);
            if (rider === undefined) return false;
            const { runtime } = rider.getWorld().dataEntities();
            if (vehicleRef === undefined) return runtime.leaveVehicle(rider.entity.id);
            const vehicle = resolveEntity(server, vehicleRef);
            if (vehicle === undefined || vehicle.getWorld() !== rider.getWorld()) return false;
            // Forced, as Java's `RideCommand` calls `startRiding(vehicle, true, true)`.
            return runtime.board(rider.entity.id, vehicle.entity.id, true);
        },

        vehicleOf: (ref) => {
            const entity = resolveEntity(server, ref);
            if (entity === undefined) return undefined;
            const world = entity.getWorld();
            const vehicleId = world.dataEntities().runtime.vehicleIdOf(entity.entity.id);
            const vehicle = vehicleId === undefined ? null : world.getActor(BigInt(vehicleId));
            return vehicle === null ? undefined : entityRefOf(vehicle);
        },

        setGameMode: (ref, gameMode) => {
            const player = resolvePlayer(server, ref);
            if (player === undefined) return false;

            // `default` means the server's configured mode, which is what the
            // Bedrock enum spells and what a player joining is given.
            const wanted = gameMode === 'default' ? server.getConfig().getGamemode() : gameMode;
            return carryOut(player.setGamemode(getGametypeId(wanted)), true);
        },

        giveItem: (ref, identifier, count) => {
            const target = resolveTarget(server, ref);
            if (target === undefined) return 0;
            const { player, session } = target;

            const item = itemFromContent(
                identifier.includes(':') ? identifier : `minecraft:${identifier}`,
                server.getContent()
            );
            if (item === null) return 0;

            const stack = item.withCount(count);
            const leftover = player.getInventory().container('inventory').add(stack);
            const given = count - leftover;
            if (given === 0) return 0;

            return carryOut(session.sendInventory(), given);
        },

        clearItems: (ref, identifier, _data, maxCount) => {
            const target = resolveTarget(server, ref);
            if (target === undefined) return 0;
            const { player, session } = target;

            const wanted =
                identifier === undefined
                    ? undefined
                    : identifier.includes(':')
                      ? identifier
                      : `minecraft:${identifier}`;
            let removed = 0;

            for (const container of clearableContainers(player.getInventory())) {
                for (let slot = 0; slot < container.size && removed < maxCount; slot += 1) {
                    const held = container.get(slot);
                    if (held === null) continue;
                    if (wanted !== undefined && held.getName() !== wanted) continue;

                    const take = Math.min(held.getAmount(), maxCount - removed);
                    removed += take;
                    // A smaller copy written into the slot, which a count of zero empties. Lowering
                    // the count in place would be a change the change log never hears.
                    container.set(slot, held.withCount(held.getAmount() - take));
                }
            }

            if (removed === 0) return 0;
            return carryOut(session.sendInventory(), removed);
        },

        countItems: (ref, identifier, _data) => {
            const player = resolvePlayer(server, ref);
            if (player === undefined) return 0;

            const wanted =
                identifier === undefined
                    ? undefined
                    : identifier.includes(':')
                      ? identifier
                      : `minecraft:${identifier}`;
            return clearableContainers(player.getInventory())
                .flatMap((container) => container.stacks())
                .filter((held) => wanted === undefined || held.getName() === wanted)
                .reduce((found, held) => found + held.getAmount(), 0);
        },

        addEffect: (ref, effect, seconds, amplifier, hideParticles) => {
            const entity = resolveEntity(server, ref);
            if (entity === undefined) return false;

            const id = normalizeStatusEffectId(effect);
            if (seconds === 0) return entity.removeStatusEffect(id);
            return entity.addStatusEffect({
                id,
                durationTicks: Math.min(seconds, 1_000_000) * 20,
                amplifier,
                showParticles: !hideParticles,
                showIcon: !hideParticles
            });
        },
        clearEffect: (ref, effect) => {
            const entity = resolveEntity(server, ref);
            if (entity === undefined) return 0;
            if (effect === undefined) return entity.clearStatusEffects();
            return entity.removeStatusEffect(normalizeStatusEffectId(effect)) ? 1 : 0;
        },

        enchant: (ref, enchantment, level) => {
            const target = resolveTarget(server, ref);
            if (target === undefined) return false;
            const { player, session } = target;

            const inventory = player.getInventory();
            const held = inventory.equipment('mainhand');
            if (held === null) return refuse(`${ref.name} is not holding anything`);

            const id = enchantment.includes(':') ? enchantment : `minecraft:${enchantment}`;
            // Java's three checks, made only for an enchantment the stack
            // declares. For one it does not, the level still lands on the
            // stack and the combat and mining code reads it; what is missing
            // is the refusal, not the effect.
            const registry = server.getContent().enchantments;
            if (registry.get(id) !== undefined) {
                if (!registry.supports(held.asPredicateStack(), id)) {
                    refuse(`${held.getName()} cannot carry ${id}`);
                }
                const limit = registry.maxLevelOf(id) ?? level;
                if (level > limit) refuse(`${id} goes up to level ${limit}`);
                for (const carried of held.getEnchantments().keys()) {
                    if (!registry.areCompatible(carried, id)) refuse(`${id} conflicts with ${carried}`);
                }
            }

            const enchanted = held.withEnchantments(new Map([...held.getEnchantments(), [id, level]]));
            inventory.setEquipment('mainhand', enchanted);
            return carryOut(session.sendInventory(), true);
        },

        changeExperience: (ref, amount, unit, mode) => {
            const target = resolveTarget(server, ref);
            if (target === undefined) return 0;
            const { player, session } = target;

            const holder = experienceOf(player);
            if (unit === 'levels') {
                const level = Math.max(0, mode === 'set' ? amount : holder.getLevel() + amount);
                holder.setLevel(level);
                // Java zeroes the bar only when the change took the player to
                // or below level zero; adding a level keeps the bar it had.
                if (level === 0) holder.setProgress(0);
            } else if (mode === 'set') {
                holder.setProgress(barFractionOf(holder.getLevel(), amount));
            } else {
                addExperiencePoints(holder, amount);
            }

            return carryOut(session.sendAttributes(), readExperience(holder, unit));
        },

        queryExperience: (ref, unit) => {
            const player = resolvePlayer(server, ref);
            return player === undefined ? 0 : readExperience(experienceOf(player), unit);
        },

        addTag: (ref, tag) => resolveEntity(server, ref)?.addTag(tag) ?? false,
        removeTag: (ref, tag) => resolveEntity(server, ref)?.removeTag(tag) ?? false,
        listTags: (ref) => resolveEntity(server, ref)?.getTags() ?? [],

        getAttributeBase: (ref, attribute) =>
            applyAttribute(ref, attribute, (id, entity) =>
                id === AttributeIds.Health
                    ? storeAttributesOf(entity).get('health')?.max
                    : entity.attributes.getAttribute(id)?.getDefault()
            ),
        setAttributeBase: (ref, attribute, value) => {
            const id = attributeIdOf(attribute);
            const entity = resolveEntity(server, ref);
            if (id === undefined || entity === undefined) return false;
            if (id === AttributeIds.Health) {
                const health = storeAttributesOf(entity);
                const before = health.get('health')?.max;
                const after = health.setMax('health', value);
                return after !== undefined && after !== before;
            }
            // A player logs the write through the component field the attribute is kept in.
            const player = resolvePlayer(server, ref);
            return player !== undefined ? player.setAttributeValue(id, value) : entity.attributes.setValue(id, value);
        },
        getAttributeValue: (ref, attribute) =>
            applyAttribute(ref, attribute, (id, entity) =>
                id === AttributeIds.Health
                    ? storeAttributesOf(entity).get('health')?.max
                    : entity.attributes.getAttribute(id)?.getValue()
            ),
        addAttributeModifier: () => unsupported('attribute modifiers'),
        removeAttributeModifier: () => unsupported('attribute modifiers'),
        getAttributeModifier: () => unsupported('attribute modifiers')
    };
};
